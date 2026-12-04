#include <catch2/catch_test_macros.hpp>

#include <tunnel_client.h>
#include <tunnel_server.h>

#include <httplib.h>
#include <nlohmann/json.hpp>
#include <subdomain.h>

#include <chrono>
#include <functional>
#include <string>
#include <string_view>
#include <thread>

using tunnelpp::Message;
using tunnelpp::MessageType;
using tunnelpp::Url;
using tunnelpp::client::ClientConfig;
using tunnelpp::client::TunnelClient;
using tunnelpp::server::TunnelServer;

namespace
{
    class EchoServer
    {
    public:
        EchoServer()
        {
            const auto handler{ [](const httplib::Request& req, httplib::Response& res) {
                constexpr int status_not_found{ 404 };
                if (req.target.starts_with("/missing")) {
                    res.status = status_not_found;
                    res.set_content(R"({"error":"not_found"})", "application/json");
                    return;
                }
                if (req.target.starts_with("/empty")) {
                    res.status = 200; // empty body, no set_content: httplib sends no Content-Type
                    return;
                }

                const auto body = nlohmann::json{
                    { "method", req.method },
                    { "path", req.target },
                    { "body", req.body },
                    { "x_test", req.get_header_value("X-Test") },
                    { "accept_encoding", req.get_header_value("Accept-Encoding") },
                };
                res.set_content(body.dump(), "application/json");
            } };
            _server.Get(R"((.*))", handler);
            _server.Post(R"((.*))", handler);
            _server.Put(R"((.*))", handler);
            _server.Delete(R"((.*))", handler);
            _port = _server.bind_to_any_port("127.0.0.1");
            _thread = std::thread([this] { _server.listen_after_bind(); });
        }

        ~EchoServer()
        {
            _server.stop();
            _thread.join();
        }

        int port() const
        {
            return _port;
        }

    private:
        httplib::Server _server;
        std::thread _thread;
        int _port{ 0 };
    };

    // httplib parses multipart bodies on both ContentReader overloads: hide the Content-Type
    // while reading so the raw body reaches the receiver untouched, then restore it
    std::string read_raw_body(const httplib::Request& req, const httplib::ContentReader& reader)
    {
        auto& mutable_req{ const_cast<httplib::Request&>(req) }; // NOLINT(cppcoreguidelines-pro-type-const-cast)
        const auto content_type{ mutable_req.get_header_value("Content-Type") };
        mutable_req.headers.erase("Content-Type");
        std::string body;
        reader([&body](const char* data, size_t len) {
            body.append(data, len);
            return true;
        });
        if (!content_type.empty()) {
            mutable_req.set_header("Content-Type", content_type);
        }
        return body;
    }

    // echoes the raw request body back, so the test can check it arrived byte-identical
    class RawEchoServer
    {
    public:
        RawEchoServer(const RawEchoServer&) = delete;
        RawEchoServer& operator=(const RawEchoServer&) = delete;
        RawEchoServer(RawEchoServer&&) = delete;
        RawEchoServer& operator=(RawEchoServer&&) = delete;

        RawEchoServer()
        {
            _server.Post(R"((.*))", [](const httplib::Request& req, httplib::Response& res, const httplib::ContentReader& reader) {
                res.set_content(read_raw_body(req, reader), "application/octet-stream");
            });
            _port = _server.bind_to_any_port("127.0.0.1");
            _thread = std::thread([this] { _server.listen_after_bind(); });
        }

        ~RawEchoServer()
        {
            _server.stop();
            _thread.join();
        }

        [[nodiscard]] int port() const
        {
            return _port;
        }

    private:
        httplib::Server _server;
        std::thread _thread;
        int _port{ 0 };
    };

    TunnelServer make_server()
    {
        tunnelpp::ServerConfig config;
        config.domain = "tunnel.test";
        config.token = "secret";
        config.host = "127.0.0.1";
        config.http_port = 0;
        return TunnelServer{ config };
    }

    ClientConfig make_client_config(int server_port, int local_port, const std::string& token, const std::string& subdomain)
    {
        ClientConfig config;
        config.server_url = "ws://127.0.0.1:" + std::to_string(server_port) + "/";
        config.token = token;
        config.local.scheme = "http";
        config.local.host = "127.0.0.1";
        config.local.port = local_port;
        config.local.path = "/";
        config.subdomain = subdomain;
        return config;
    }

    bool wait_for(const std::function<bool()>& condition, int timeout_seconds)
    {
        for (int i = 0; i < timeout_seconds * 100; ++i) {
            if (condition()) {
                return true;
            }
            std::this_thread::sleep_for(std::chrono::milliseconds{ 10 });
        }
        return condition();
    }
}

TEST_CASE("e2e http request through the tunnel")
{
    EchoServer echo;
    auto server{ make_server() };
    REQUIRE(server.start());

    TunnelClient client{ make_client_config(server.public_port(), echo.port(), "secret", "e2e-app") };
    std::thread client_thread{ [&] { client.run(); } };
    REQUIRE(wait_for([&] { return client.is_registered(); }, 5));
    REQUIRE(client.assigned_url() == "http://e2e-app.tunnel.test:" + std::to_string(server.public_port()));

    httplib::Client http{ "127.0.0.1", server.public_port() };
    http.set_read_timeout(10, 0);

    const auto res{ http.Get("/hello?x=1", httplib::Headers{ { "Host", "e2e-app.tunnel.test" }, { "X-Test", "yes" }, { "Accept-Encoding", "gzip" } }) };
    REQUIRE(res);
    REQUIRE(res->status == 200);
    const auto body = nlohmann::json::parse(res->body);
    REQUIRE(body.at("method") == "GET");
    REQUIRE(body.at("path") == "/hello?x=1");
    REQUIRE(body.at("x_test") == "yes");
    REQUIRE(body.at("accept_encoding") == "gzip");

    const auto post{ http.Post("/api", httplib::Headers{ { "Host", "e2e-app.tunnel.test" } }, "payload", "text/plain") };
    REQUIRE(post);
    REQUIRE(post->status == 200);
    REQUIRE(nlohmann::json::parse(post->body).at("body") == "payload");

    const auto not_found{ http.Get("/", httplib::Headers{ { "Host", "nope.tunnel.test" } }) };
    REQUIRE(not_found);
    REQUIRE(not_found->status == 404);

    const auto wrong_host{ http.Get("/", httplib::Headers{ { "Host", "example.com" } }) };
    REQUIRE(wrong_host);
    REQUIRE(wrong_host->status == 404);

    client.stop();
    client_thread.join();
    server.stop();
}

TEST_CASE("e2e local responses are forwarded unchanged (assets 200, missing 404)")
{
    EchoServer echo;
    auto server{ make_server() };
    REQUIRE(server.start());

    TunnelClient client{ make_client_config(server.public_port(), echo.port(), "secret", "e2e-app") };
    std::thread client_thread{ [&] { client.run(); } };
    REQUIRE(wait_for([&] { return client.is_registered(); }, 5));

    httplib::Client http{ "127.0.0.1", server.public_port() };
    http.set_read_timeout(10, 0);
    const httplib::Headers host{ { "Host", "e2e-app.tunnel.test" } };

    const auto index{ http.Get("/", host) };
    REQUIRE(index);
    REQUIRE(index->status == 200);

    const auto asset{ http.Get("/main.ts?v=42", host) };
    REQUIRE(asset);
    REQUIRE(asset->status == 200);
    REQUIRE(nlohmann::json::parse(asset->body).at("path") == "/main.ts?v=42");

    const auto missing{ http.Get("/missing/300.css", host) };
    REQUIRE(missing);
    REQUIRE(missing->status == 404);
    REQUIRE(nlohmann::json::parse(missing->body).at("error") == "not_found");

    client.stop();
    client_thread.join();
    server.stop();
}

TEST_CASE("e2e response content-type is forwarded unchanged")
{
    EchoServer echo;
    auto server{ make_server() };
    REQUIRE(server.start());

    TunnelClient client{ make_client_config(server.public_port(), echo.port(), "secret", "e2e-app") };
    std::thread client_thread{ [&] { client.run(); } };
    REQUIRE(wait_for([&] { return client.is_registered(); }, 5));

    httplib::Client http{ "127.0.0.1", server.public_port() };
    http.set_read_timeout(10, 0);
    const httplib::Headers host{ { "Host", "e2e-app.tunnel.test" } };

    const auto json{ http.Get("/hello", host) };
    REQUIRE(json);
    REQUIRE(json->status == 200);
    REQUIRE(json->get_header_value("Content-Type") == "application/json");

    // httplib only defaults to text/plain for a non-empty body, so an empty body carries no
    // Content-Type: the tunnel must not invent one
    const auto empty{ http.Get("/empty", host) };
    REQUIRE(empty);
    REQUIRE(empty->status == 200);
    REQUIRE(empty->body.empty());
    REQUIRE(empty->get_header_value("Content-Type").empty());

    client.stop();
    client_thread.join();
    server.stop();
}

TEST_CASE("e2e websocket gateway on the root path")
{
    EchoServer echo;
    auto server{ make_server() };
    REQUIRE(server.start());

    TunnelClient client{ make_client_config(server.public_port(), echo.port(), "secret", "e2e-app") };
    std::thread client_thread{ [&] { client.run(); } };
    REQUIRE(wait_for([&] { return client.is_registered(); }, 5));

    // a plain GET / on the apex domain still answers the server info, not the gateway
    httplib::Client http{ "127.0.0.1", server.public_port() };
    http.set_read_timeout(10, 0);
    const auto info{ http.Get("/", httplib::Headers{ { "Host", "tunnel.test" } }) };
    REQUIRE(info);
    REQUIRE(info->status == 200);
    const auto body = nlohmann::json::parse(info->body);
    REQUIRE(body.at("name") == "tunnelpp");

    client.stop();
    client_thread.join();
    server.stop();
}

TEST_CASE("e2e wrong token is rejected")
{
    EchoServer echo;
    auto server{ make_server() };
    REQUIRE(server.start());

    TunnelClient client{ make_client_config(server.public_port(), echo.port(), "wrong", "e2e-app") };
    std::thread client_thread{ [&] { client.run(); } };
    REQUIRE(wait_for([&] { return client.fatal(); }, 5));
    REQUIRE(!client.is_registered());
    client_thread.join();
    server.stop();
}

TEST_CASE("e2e subdomain conflict is rejected")
{
    EchoServer echo;
    auto server{ make_server() };
    REQUIRE(server.start());

    TunnelClient first{ make_client_config(server.public_port(), echo.port(), "secret", "e2e-app") };
    std::thread first_thread{ [&] { first.run(); } };
    REQUIRE(wait_for([&] { return first.is_registered(); }, 5));

    TunnelClient second{ make_client_config(server.public_port(), echo.port(), "secret", "e2e-app") };
    std::thread second_thread{ [&] { second.run(); } };
    REQUIRE(wait_for([&] { return second.fatal(); }, 5));
    REQUIRE(!second.is_registered());

    first.stop();
    first_thread.join();
    second_thread.join();
    server.stop();
}

TEST_CASE("e2e multipart form-data POST through the tunnel")
{
    RawEchoServer backend;
    auto server{ make_server() };
    REQUIRE(server.start());

    TunnelClient client{ make_client_config(server.public_port(), backend.port(), "secret", "e2e-app") };
    std::thread client_thread{ [&] { client.run(); } };
    REQUIRE(wait_for([&] { return client.is_registered(); }, 5));

    httplib::Client http{ "127.0.0.1", server.public_port() };
    constexpr int read_timeout_seconds{ 10 };
    http.set_read_timeout(read_timeout_seconds, 0);
    const httplib::Headers host{ { "Host", "e2e-app.tunnel.test" } };

    constexpr std::string_view boundary{ "----tunnelpp-test-boundary" };
    const std::string content_type{ "multipart/form-data; boundary=" + std::string{ boundary } };
    const auto part{ [&](const std::string& headers, const std::string& content) {
        return "--" + std::string{ boundary } + "\r\n" + headers + "\r\n" + content + "\r\n";
    } };
    const std::string close{ "--" + std::string{ boundary } + "--\r\n" };
    const std::string simple{ part("Content-Disposition: form-data; name=\"title\"", "t") + part("Content-Disposition: form-data; name=\"video\"; filename=\"v.mp4\"\r\nContent-Type: video/mp4", "x") + close };
    // fields and files interleaved, a duplicate field name and a per-part header: any reordering
    // or dropped part header shows up as a body mismatch
    const std::string interleaved{ part("Content-Disposition: form-data; name=\"tag\"", "a") + part("Content-Disposition: form-data; name=\"video\"; filename=\"v.mp4\"\r\nContent-Type: video/mp4\r\nX-Part-Header: custom", "x") + part("Content-Disposition: form-data; name=\"tag\"", "b") + part("Content-Disposition: form-data; name=\"title\"", "t") + close };

    const auto check{ [&](const std::string& sent, const httplib::Result& res, const std::string& framing) {
        REQUIRE(res);
        INFO(framing + " status: " + std::to_string(res->status) + " body: " + res->body);
        REQUIRE(res->status == 200);
        REQUIRE(res->body == sent);
    } };

    for (const auto& sent : { simple, interleaved }) {
        // with Content-Length framing
        check(sent, http.Post("/api/admin/add-video", host, sent, content_type), "content-length:");

        // with chunked transfer-encoding, like undici FormData
        httplib::ContentProviderWithoutLength provider{ [&](size_t, httplib::DataSink& sink) {
            sink.write(sent.data(), sent.size());
            sink.done();
            return true;
        } };
        check(sent, http.Post("/api/admin/add-video", host, provider, content_type), "chunked:");
    }

    client.stop();
    client_thread.join();
    server.stop();
}

TEST_CASE("e2e random subdomain")
{
    EchoServer echo;
    auto server{ make_server() };
    REQUIRE(server.start());

    TunnelClient client{ make_client_config(server.public_port(), echo.port(), "secret", "") };
    std::thread client_thread{ [&] { client.run(); } };
    REQUIRE(wait_for([&] { return client.is_registered(); }, 5));
    const auto url{ client.assigned_url() };
    const auto suffix{ ".tunnel.test:" + std::to_string(server.public_port()) };
    REQUIRE(url.starts_with("http://"));
    REQUIRE(url.ends_with(suffix));
    const auto subdomain{ url.substr(7, url.size() - 7 - suffix.size()) };
    REQUIRE(tunnelpp::is_valid_subdomain(subdomain));

    client.stop();
    client_thread.join();
    server.stop();
}
