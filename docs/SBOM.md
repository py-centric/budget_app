# Software Bill of Materials (SBOM): budget_app

| Field | Value |
| --- | --- |
| Project | `budget_app` |
| Portfolio | `foss` |
| Layer | `L3_apps` |
| Version | `1.0.0` |
| Project License | `AGPL-3.0-only` |
| GA Status | GA Ready - POPIA Gated |
| Upstream Repository | https://github.com/py-centric/kintal |
| Generated At | `2026-12-25T17:53:18Z` |
| Scanners | `trivy 0.77.0 + syft 1.57.2` (trivy+syft) |
| CVE Scan Status | `offline-scanned` |
| Machine-Readable Exports | `sbom.cdx.json` (CycloneDX 1.5 merged), `sbom.spdx.json` (SPDX 2.3) |

## Summary

| Metric | Count |
| --- | ---: |
| Total Components | 1281 |
| Direct Dependencies | 5 |
| Transitive Dependencies | 1276 |
| Permissive Licenses | 905 |
| Weak Copyleft Licenses | 10 |
| Strong Copyleft Licenses | 0 |
| Unknown / Unasserted Licenses | 366 |

## Ecosystem Breakdown

| Ecosystem | Components |
| --- | ---: |
| `cargo` | 406 |
| `github-actions` | 6 |
| `npm` | 321 |
| `other` | 28 |
| `pub` | 297 |
| `pypi` | 223 |

## Dependency Inventory

| Name | Version | Ecosystem | Scope | License | Tier | Source |
| --- | --- | --- | --- | --- | --- | --- |
| `@types/node` | `22.14.0` | `npm` | `direct` | `MIT` | `permissive` | `manifest` |
| `node` | `22.20.5` | `npm` | `direct` | `NOASSERTION` | `unknown` | `trivy+syft` |
| `typescript` | `5.8.3` | `npm` | `direct` | `Apache-2.0` | `permissive` | `manifest` |
| `vite` | `4.3.5` | `npm` | `direct` | `MIT` | `permissive` | `trivy+syft` |
| `vite` | `8.3.8` | `npm` | `direct` | `MIT` | `permissive` | `trivy+syft` |
| `adler2` | `2.0.1` | `cargo` | `transitive` | `0BSD OR MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `aho-corasick` | `1.1.5` | `cargo` | `transitive` | `Unlicense OR MIT` | `permissive` | `trivy+syft` |
| `alloc-no-stdlib` | `3.0.0` | `cargo` | `transitive` | `BSD-3-Clause` | `permissive` | `trivy+syft` |
| `alloc-stdlib` | `0.3.0` | `cargo` | `transitive` | `BSD-3-Clause` | `permissive` | `trivy+syft` |
| `android_system_properties` | `0.1.7` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `anyhow` | `1.0.105` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `async-channel` | `2.5.0` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `atk` | `0.19.0` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `atk-sys` | `0.19.0` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `atomic-waker` | `1.1.2` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `autocfg` | `1.5.1` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `base64` | `0.21.7` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `base64` | `0.23.1` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `bit-set` | `0.11.1` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `bit-vec` | `0.10.2` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `bitflags` | `2.13.2` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `block-buffer` | `0.12.2` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `block2` | `0.6.2` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `brotli` | `9.1.5` | `cargo` | `transitive` | `BSD-3-Clause AND MIT` | `permissive` | `trivy+syft` |
| `brotli-decompressor` | `6.4.2` | `cargo` | `transitive` | `BSD-3-Clause/MIT` | `permissive` | `trivy+syft` |
| `bs58` | `0.5.1` | `cargo` | `transitive` | `MIT/Apache-2.0` | `permissive` | `trivy+syft` |
| `budget-app` | `1.0.0` | `cargo` | `transitive` | `NOASSERTION` | `unknown` | `trivy` |
| `bumpalo` | `3.20.4` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `bytemuck` | `1.25.2` | `cargo` | `transitive` | `Zlib OR Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `byteorder` | `1.5.1` | `cargo` | `transitive` | `Unlicense OR MIT` | `permissive` | `trivy+syft` |
| `bytes` | `1.12.2` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `cairo-rs` | `0.22.11` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `cairo-sys-rs` | `0.22.9` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `camino` | `1.2.6` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `cargo-platform` | `0.3.3` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `cargo_metadata` | `0.23.1` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `cargo_toml` | `1.0.1` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `cc` | `1.13.0` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `cesu8` | `1.1.0` | `cargo` | `transitive` | `NOASSERTION` | `unknown` | `trivy+syft` |
| `cfb` | `0.14.0` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `cfg-expr` | `0.20.11` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `cfg-if` | `1.0.5` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `chrono` | `0.4.45` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `combine` | `4.6.9` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `concurrent-queue` | `2.5.0` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `const-oid` | `0.10.3` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `cookie` | `0.18.3` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `core-foundation` | `0.10.1` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `core-foundation-sys` | `0.8.7` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `core-graphics` | `0.25.0` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `core-graphics-types` | `0.2.0` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `cpufeatures` | `0.3.1` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `crc32fast` | `1.5.6` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `crossbeam-channel` | `0.5.17` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `crossbeam-utils` | `0.8.23` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `crypto-common` | `0.2.2` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `cssparser` | `0.38.0` | `cargo` | `transitive` | `MPL-2.0` | `weak-copyleft` | `trivy+syft` |
| `cssparser-macros` | `0.7.1` | `cargo` | `transitive` | `MPL-2.0` | `weak-copyleft` | `trivy+syft` |
| `ctor` | `1.0.14` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `darling` | `0.24.1` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `darling_core` | `0.24.1` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `darling_macro` | `0.24.1` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `dbus` | `0.9.12` | `cargo` | `transitive` | `Apache-2.0/MIT` | `permissive` | `trivy+syft` |
| `deranged` | `0.5.9` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `derive_more` | `2.1.1` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `derive_more-impl` | `2.1.1` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `digest` | `0.11.3` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `dirs` | `7.0.0` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `dirs-sys` | `0.5.0` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `dispatch2` | `0.3.1` | `cargo` | `transitive` | `Zlib OR Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `displaydoc` | `0.2.7` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `dlopen2` | `0.8.2` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `dlopen2_derive` | `0.4.3` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `dom_query` | `0.30.0` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `dpi` | `0.1.2` | `cargo` | `transitive` | `Apache-2.0 AND MIT` | `permissive` | `trivy+syft` |
| `dtoa` | `1.0.11` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `dtoa-short` | `0.3.5` | `cargo` | `transitive` | `MPL-2.0` | `weak-copyleft` | `trivy+syft` |
| `dunce` | `1.0.5` | `cargo` | `transitive` | `CC0-1.0 OR MIT-0 OR Apache-2.0` | `permissive` | `trivy+syft` |
| `dyn-clone` | `1.0.20` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `embed-resource` | `3.0.12` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `embed_plist` | `1.2.2` | `cargo` | `transitive` | `NOASSERTION` | `unknown` | `trivy+syft` |
| `equivalent` | `1.0.3` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `erased-serde` | `0.4.11` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `event-listener` | `5.4.2` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `event-listener-strategy` | `0.5.4` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `fastrand` | `2.5.0` | `cargo` | `transitive` | `Apache-2.0 OR MIT` | `permissive` | `trivy+syft` |
| `fdeflate` | `0.3.7` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `field-offset` | `0.3.6` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `find-msvc-tools` | `0.1.17` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `flate2` | `1.1.11` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `fnv` | `1.0.7` | `cargo` | `transitive` | `Apache-2.0 / MIT` | `permissive` | `trivy+syft` |
| `foldhash` | `0.2.0` | `cargo` | `transitive` | `Zlib` | `permissive` | `trivy+syft` |
| `foreign-types` | `0.5.0` | `cargo` | `transitive` | `MIT/Apache-2.0` | `permissive` | `trivy+syft` |
| `foreign-types-macros` | `0.2.4` | `cargo` | `transitive` | `MIT/Apache-2.0` | `permissive` | `trivy+syft` |
| `foreign-types-shared` | `0.3.1` | `cargo` | `transitive` | `MIT/Apache-2.0` | `permissive` | `trivy+syft` |
| `form_urlencoded` | `1.2.3` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `futures-channel` | `0.3.34` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `futures-core` | `0.3.34` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `futures-executor` | `0.3.34` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `futures-io` | `0.3.34` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `futures-macro` | `0.3.34` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `futures-sink` | `0.3.34` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `futures-task` | `0.3.34` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `futures-util` | `0.3.34` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `gdk` | `0.19.0` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `gdk-pixbuf` | `0.22.11` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `gdk-pixbuf-sys` | `0.22.9` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `gdk-sys` | `0.19.0` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `gdkwayland-sys` | `0.19.0` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `gdkx11` | `0.19.0` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `gdkx11-sys` | `0.19.0` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `getrandom` | `0.3.4` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `getrandom` | `0.4.4` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `gio` | `0.22.11` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `gio-sys` | `0.22.11` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `glib` | `0.22.11` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `glib-macros` | `0.22.11` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `glib-sys` | `0.22.11` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |
| `glob` | `0.3.4` | `cargo` | `transitive` | `MIT OR Apache-2.0` | `permissive` | `trivy+syft` |
| `gobject-sys` | `0.22.9` | `cargo` | `transitive` | `MIT` | `permissive` | `trivy+syft` |

Showing 120 of 1281 components. See `sbom.cdx.json` and `sbom.spdx.json` for the complete list.
