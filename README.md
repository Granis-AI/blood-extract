# blood-extract

Pure, zero-capability (`caps: []`), zero-`unsafe` HTML main-content & 4-field metadata extractor written in [Blood](https://blood-lang.org) (`0.0.22`) by **Granis AI**.

One Blood codebase compiling cleanly to three targets:
1. **Pure Blood package** (`core`, `caps: []`) — zero network, zero filesystem, zero env, zero crypto, zero `unsafe`.
2. **Zero-import WebAssembly** (`wasm32-unknown-unknown`) — runs in Cloudflare Workers, Bun, Node.js, Deno, and browsers.
3. **Native CLI & C11 `cdylib`** — standalone binary and `bun:ffi` / C-ABI library with generated header.

> **Status: Phase 0 Technical Spike Verified (`2026-12-25`).** Checkpoint parsing/scoring (`weights.blood`) and byte-level HTML pruning + React `$RC`/`$RS` stream replay (`prune.blood`) are complete and verified bit-exact against WebSift & JS oracles. Phase 1 will port the remaining DOM tree, date/metadata rankers, feature matrix, selection, and YAML frontmatter modules.

---

## Verified Phase 0 Results (Apple M4 Max, macOS arm64, Blood `0.0.22`)

### Bit-Exact Parity vs JS & Rust Oracles
- **10-head forest scoring (`fixtures/forests.json`, 4 checkpoints × 32 seeds × 10 heads):** **`1,280 / 1,280` exact matches (`max_abs_diff = 0.0`)**
- **HTML pruning & React stream replay (`fixtures/prune.json`):** **`15 / 15` exact matches**
- **Pure `core` unit tests (`blood test core`):** **`7 / 7` passing** (including malformed HTML no-trap checks)

### Built Artifacts & Measured Latency

| Target | Artifact Size | Gzip-9 / Brotli | Key Measurements |
| --- | ---: | ---: | --- |
| **Native CLI** (`dist/blood-extract`) | **311 KB** | — | Cold start: **`2.18 ms` p50 / `2.89 ms` p95** (`n=10`) · `trim_page + score_forest`: **`1.71 µs` p50 / `1.96 µs` p95** (`n=1,000`) |
| **C11 `cdylib`** (`dist/libblood_extract.dylib` + `1.8 KB` `.h`) | **180 KB** | — | Verified via `bun:ffi`: `diff = 0`, `blood_last_trap_code() = 0` |
| **WebAssembly** (`dist/blood_extract.wasm`) | **38,957 B** | **16,755 B gz / 14,538 B br** | **`wasm imports: []`** (zero WASI/host imports) · `diff = 0` · uncached parse+score+prune `102.3 µs` p50* |
| **WASM + `tiny-v10c-mc.bin` (48,520 B)** | **87,477 B** | **53,501 B gz / 49,390 B br** | Self-contained payload under 54 KB gzipped |

\*Phase 0 `be_score_head` re-parses the 48.5 KB checkpoint on every call; Phase 1 will add a persistent parsed-weights handle.

---

## Workspace Layout

```text
blood-extract/
├── workspace.blood       # Blood 0.0.22 workspace (core, be_ffi, cli)
├── core/                 # Pure compute library (caps: [], zero FFI, zero unsafe)
│   └── src/
│       ├── core.blood
│       ├── weights.blood
│       ├── prune.blood
│       ├── weights_tests.blood
│       └── prune_tests.blood
├── ffi/                  # Thin @export C-ABI / WASM adapter (caps: [])
│   └── src/ffi.blood
├── cli/                  # CLI + Phase 0 parity verifier (caps: [.Stdio, .Fs, .Env, .Clock])
│   └── src/cmd.blood
├── weights/              # Quantized checkpoints (tiny.bin + tiny-v10{c,d,e}-mc.bin)
└── fixtures/             # Parity oracles (forests.json, prune.json)
```

---

## Reproduce Phase 0 Locally

Requires Blood `0.0.22` (`blood`) and `wasm-ld` (`lld@21` on macOS for WebAssembly builds).

```bash
blood check
blood test core --show-output
blood run cli.main --release -- verify-phase0

# Build all 3 targets
blood build cli.main --release -o dist/blood-extract
blood build be_ffi --release --emit cdylib --emit-header dist/blood_extract.h -o dist/libblood_extract.dylib
BLOOD_WASM_LD="$(command -v wasm-ld)" blood build be_ffi \
  --target wasm32-unknown-unknown --emit cdylib --release --opt z --lto thin -o dist/blood_extract.wasm
```

---

## Attribution & License

Released under the [MIT License](LICENSE). Built by **Granis AI** on top of [WebSift](https://github.com/light-merlin-dark/websift) (`websift-core` & `tiny-v10c-mc.bin`, 86.5% blind WCXB F1) and Tae Kim's MIT-licensed [`taehnkim/webxtract`](https://github.com/taehnkim/webxtract).
