# Protocol

Tunnels are WebSocket connections (RFC 6455) between the client and the server, on the root path `/` of the
public listener:

```
ws://tunnel.example.com              (plain, e.g. local development)
wss://tunnel.example.com             (TLS terminated by the reverse proxy)
```

All application messages are JSON text frames. Request and response bodies are base64-encoded in the
`body_b64` field. Headers are encoded as an array of `[name, value]` pairs, so duplicate headers (e.g.
`Set-Cookie`) survive the round-trip. The protocol version is `1` (`protocol_version` in `common/protocol.h`).

## Messages

### `register` — client → server

First message on a connection. Sent within 10 seconds of the WebSocket upgrade, otherwise the server closes
the connection.

```json
{
    "type": "register",
    "version": 1,
    "subdomain": "my-app",
    "token": "shared-secret"
}
```

`subdomain` must match `^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$` (3-63 lowercase letters, digits or hyphens).
The client generates a random subdomain when the user does not request one.

### `registered` — server → client

```json
{
    "type": "registered",
    "subdomain": "my-app",
    "url": "https://my-app.tunnel.example.com"
}
```

`url` is built from `TUNNELPP_PUBLIC_SCHEME`, the subdomain, `TUNNELPP_DOMAIN` and the public port
(`TUNNELPP_PUBLIC_PORT`, or the bound `TUNNELPP_HTTP_PORT` when unset).

### `request` — server → client

```json
{
    "type": "request",
    "id": "0192f4c2-1234-4abc-8def-0123456789ab",
    "method": "POST",
    "path": "/api/items?verbose=1",
    "headers": [["Content-Type", "application/json"], ["X-Custom", "yes"]],
    "body_b64": "eyJhIjoxfQ=="
}
```

Hop-by-hop and framing headers (`Host`, `Connection`, `Transfer-Encoding`, `Content-Length`, ...) are stripped
by the server before forwarding; end-to-end headers like `Accept-Encoding` are forwarded unchanged. The tunnel
never transforms a request: `body_b64` is the request body
byte-for-byte, whatever its `Content-Type` (including `multipart/form-data`). `path` is the raw request target (already percent-encoded by the browser,
e.g. `/@fs/a+b/c%20d.css`): the client must forward it byte-for-byte, without re-encoding (`+` must stay `+`,
`%20` must not become `%2520`). The client must answer with a `response` carrying the same `id` within
`TUNNELPP_REQUEST_TIMEOUT` seconds (default 30).

### `response` — client → server

```json
{
    "type": "response",
    "id": "0192f4c2-1234-4abc-8def-0123456789ab",
    "status": 200,
    "headers": [["Content-Type", "application/json"], ["Set-Cookie", "a=1"], ["Set-Cookie", "b=2"]],
    "body_b64": "eyJpZCI6NH0="
}
```

When the local service cannot be reached, the client answers with `status: 502` and a JSON error body.

Response headers are forwarded unchanged: the tunnel does not add a `Content-Type` when the local service sends
none. Limitation: the underlying HTTP library still defaults to `text/plain` when writing a non-empty body
without a `Content-Type`, so that is what the public client receives in that case.

### `error` — both directions

```json
{
    "type": "error",
    "id": "0192f4c2-1234-4abc-8def-0123456789ab",
    "code": "invalid_token",
    "message": "invalid token"
}
```

`id` is empty for errors that are not tied to a request (registration phase). Codes:

| Code | Direction | Meaning |
| ---- | --------- | ------- |
| `invalid_token` | server → client | the register token does not match `TUNNELPP_TOKEN` |
| `invalid_subdomain` | server → client | the subdomain does not match the subdomain rules |
| `subdomain_taken` | server → client | another client is already registered on this subdomain |
| `unsupported_version` | server → client | the protocol version is not supported |
| `protocol_error` | both | unexpected message or message sequence |
| `bad_message` | server → client | the JSON could not be decoded |

Errors with `invalid_token`, `invalid_subdomain`, `unsupported_version` (or `subdomain_taken` for a
user-requested subdomain) are fatal for the client: it stops instead of retrying. `subdomain_taken` for an
auto-generated subdomain makes the client retry with a new random subdomain.

### `ping` / `pong` — both directions

```json
{ "type": "ping" }
```

Application-level keep-alive, in addition to the WebSocket protocol-level ping/pong handled by the HTTP
library.

## Limits

- WebSocket frames are capped at 64 MiB (`CPPHTTPLIB_WEBSOCKET_MAX_PAYLOAD_LENGTH=67108864`, set in
  `common/CMakeLists.txt`). The cap applies to the whole JSON text frame, so a base64-encoded body
  (`body_b64`, ~4/3 of the raw size) must stay well below ~48 MiB. Larger requests or responses cannot
  cross the tunnel.
- Independently, the client's local forwarder caps a single local response at 100 MB (cpp-httplib default
  payload max length); above that the client answers `status: 502`.

## Registration sequence

```mermaid
sequenceDiagram
    participant C as client
    participant S as server
    C->>S: WebSocket upgrade /
    C->>S: register {version, subdomain, token}
    alt token invalid
        S-->>C: error {code: "invalid_token"}
        S-->>C: close
    else subdomain taken
        S-->>C: error {code: "subdomain_taken"}
        S-->>C: close
    else ok
        S-->>C: registered {subdomain, url}
    end
```
