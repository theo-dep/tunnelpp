## [0.1.0-alpha.12](https://github.com/theo-dep/tunnelpp/compare/v0.1.0-alpha.11...v0.1.0-alpha.12) (2026-12-05)

### Bug Fixes

* **client:** forward compressed responses byte-for-byte instead of 502 ([9b7643b](https://github.com/theo-dep/tunnelpp/commit/9b7643beda7e3e715939855da0611df3d7cc43ad)), closes [#40](https://github.com/theo-dep/tunnelpp/issues/40)
* **client:** pin follow_location and compress off on the local forwarder ([9322964](https://github.com/theo-dep/tunnelpp/commit/9322964296b8904c3e59d295877317a0043fea00))

## [0.1.0-alpha.11](https://github.com/theo-dep/tunnelpp/compare/v0.1.0-alpha.10...v0.1.0-alpha.11) (2026-12-05)

### Bug Fixes

* **common:** forwards accept-encoding to the local service ([769e81c](https://github.com/theo-dep/tunnelpp/commit/769e81c0e89a642cae55a5f785a1bd8cdff4e61b))
* **server:** does not invent a content-type for responses ([33933c7](https://github.com/theo-dep/tunnelpp/commit/33933c7c71e26ec2beed7b5beec6368c7b5b0cd2))
* **server:** forwards request bodies byte-for-byte ([5ab1553](https://github.com/theo-dep/tunnelpp/commit/5ab1553385898123ee73693e620cb77348424394))

## [0.1.0-alpha.11](https://github.com/theo-dep/tunnelpp/compare/v0.1.0-alpha.10...v0.1.0-alpha.11) (2026-12-05)

### Bug Fixes

* **common:** forwards accept-encoding to the local service ([769e81c](https://github.com/theo-dep/tunnelpp/commit/769e81c0e89a642cae55a5f785a1bd8cdff4e61b))
* **server:** does not invent a content-type for responses ([33933c7](https://github.com/theo-dep/tunnelpp/commit/33933c7c71e26ec2beed7b5beec6368c7b5b0cd2))
* **server:** forwards request bodies byte-for-byte ([5ab1553](https://github.com/theo-dep/tunnelpp/commit/5ab1553385898123ee73693e620cb77348424394))

## [0.1.0-alpha.10](https://github.com/theo-dep/tunnelpp/compare/v0.1.0-alpha.9...v0.1.0-alpha.10) (2026-11-15)

### Bug Fixes

* **npm:** publish npm package with --tag ([8d5f1b3](https://github.com/theo-dep/tunnelpp/commit/8d5f1b3d7ff7c531312348ba8207a3306ea7cf52))

## [0.1.0-alpha.9](https://github.com/theo-dep/tunnelpp/compare/v0.1.0-alpha.8...v0.1.0-alpha.9) (2026-11-15)

### Features

* **npm:** publish in npmjs registry as @theo-dep/tunnelpp ([82d817b](https://github.com/theo-dep/tunnelpp/commit/82d817be9a15f6fc3de9b4ce783a099f7fe51566))

## [0.1.0-alpha.8](https://github.com/theo-dep/tunnelpp/compare/v0.1.0-alpha.7...v0.1.0-alpha.8) (2026-11-14)

### Features

* **client:** accept self-signed certificates ([81b7d69](https://github.com/theo-dep/tunnelpp/commit/81b7d696fe4142901ea7f04e9aeab9d6990094c7))

### Bug Fixes

* **client:** forward requests without encoding (already encoded by server or browser) ([a6e37d3](https://github.com/theo-dep/tunnelpp/commit/a6e37d3f14402b433d1468b5717661d3b989f062))
* **npm:** correct windows build path to pack release ([67cfc1c](https://github.com/theo-dep/tunnelpp/commit/67cfc1cc04b6c49fb94053c81943dafb6d6a7b82))

## [0.1.0-alpha.7](https://github.com/theo-dep/tunnelpp/compare/v0.1.0-alpha.6...v0.1.0-alpha.7) (2026-11-11)

### Bug Fixes

* **npm:** extract release in pure node ([ce72ce0](https://github.com/theo-dep/tunnelpp/commit/ce72ce0dbaab34c3f23afbb0343a283584c16057))
* **npm:** pack windows dll with tunnel-client.exe ([ad2a35e](https://github.com/theo-dep/tunnelpp/commit/ad2a35eb9c23de0d4aa4c14f5c832c7cd64c3b10))

## [0.1.0-alpha.6](https://github.com/theo-dep/tunnelpp/compare/v0.1.0-alpha.5...v0.1.0-alpha.6) (2026-11-09)

### Bug Fixes

* **ci:** keep linux x64 release binaries on the x86-64 baseline ([470ac9c](https://github.com/theo-dep/tunnelpp/commit/470ac9c5d5ada719dc94d7c4813ddd248d529090))

## v0.1.0-alpha.5 (2026-11-05)

### Bug Fixes

- **vcpkg**: Set x64-linux overlay triplet to force x86-64 baseline
  ([`12cd358`](https://github.com/theo-dep/tunnelpp/commit/12cd358b94c2548c7e3a458e2b46db7909740b01))


## v0.1.0-alpha.4 (2026-11-05)

### Bug Fixes

- **docker**: Use ubuntu-26.04 asset and x86-64 baseline for the server image
  ([`c8459fd`](https://github.com/theo-dep/tunnelpp/commit/c8459fd998932ea8abc88ddfb1c382d974bf829c))


## v0.1.0-alpha.3 (2026-11-04)

### Features

- **server**: Optionnally remove client public port when behind a reverse proxy
  ([`a72b87f`](https://github.com/theo-dep/tunnelpp/commit/a72b87fd686159a200a6381a2662547db7ea9c10))


## v0.1.0-alpha.2 (2026-11-03)

### Features

- Remove admin api
  ([`fada1f5`](https://github.com/theo-dep/tunnelpp/commit/fada1f501dc47e41eee815c01becd1d86564d245))

- **server**: Replace /tunnel route by /
  ([`87533b0`](https://github.com/theo-dep/tunnelpp/commit/87533b0ea50d1208f1f8aedeb9062ed8c1323007))


## v0.1.0-alpha.1 (2026-10-29)

- Initial Release
