# blood-extract

Pure, zero-capability (`caps: []`), zero-`unsafe` HTML main-content & 4-field metadata extractor written in [Blood](https://blood-lang.org) (`0.0.22`) by **Granis AI**.

One Blood codebase compiling cleanly to three targets:
1. **Pure Blood package** (`core`, `caps: []`) — zero network, zero filesystem, zero env, zero crypto, zero `unsafe`, **`0 lint findings`**.
2. **Zero-import WebAssembly** (`wasm32-unknown-unknown`) — runs in Cloudflare Workers, Bun, Node.js, Deno, and browsers.
3. **Native CLI & C11 `cdylib`** — standalone binary and `bun:ffi` / C-ABI library with generated header.

> **Status: Phase 1 Complete & Parity-Verified (`2026-12-25`).** Full port of `websift-core` (HTML5-aware DOM builder, entity decoder, pruning + React `$RC`/`$RS` stream replay, 11+ locale dates, JSON-LD `@graph`/`@id` metadata, 467/473-column feature matrix, title/date/two-pass author rankers, selection, markdown rendering, and YAML frontmatter) verified 100% exact across all 6 parity suites.

---

## Verified Phase 1 Results (Apple M4 Max, macOS arm64, Blood `0.0.22`)

### 100% Exact Parity vs JS & Rust Oracles (`./dist/blood-extract verify-all`)

| Suite | Fixture | Result | Notes |
| --- | --- | --- | --- |
| **10-head forest scoring** | `fixtures/forests.json` | **`1,280 / 1,280`** | `exact_zero=1280`, **`max_abs_diff = 0.0`** (4 checkpoints × 32 seeds × 10 heads) |
| **HTML pruning & stream replay** | `fixtures/prune.json` | **`15 / 15`** | Exact match (incl. mixed-case raw tags & hidden-state `<form>` preservation) |
| **DOM blocks & context flags** | `fixtures/blocks.json` | **`23 / 23`** | Exact tags, text, counts, depth, 5 bools, sorted chrome & extraction flags |
| **Block selection & rendering** | `fixtures/selection.json` | **`16 / 16`** | Exact indices + `text` and `markdown` outputs |
| **Feature matrix (467/473 cols)** | `fixtures/body_parity.json` | **`38 / 38`** | **`max_abs_diff = 0.0`** across all 19 pages × 2 modes |
| **Full body parity** | `fixtures/body_parity.json` | **`76 / 76`** | All 19 pages × 2 modes × 2 formats (`is_article`, `indices`, `body`) |
| **End-to-end (`Article`)** | `fixtures/e2e.tsv` + `e2e_js.json` | **`16/16` + `3/3`** | All 6 fields: `title`, `authors`, `date`, `body`, `is_article`, `markdown` |
| **End-to-end (`MainContent`)** | `fixtures/e2e.tsv` + `e2e_js.json` | **`16/16` + `3/3`** | All 6 fields: `title`, `authors`, `date`, `body`, `is_article`, `markdown` |
| **Unit tests & lint** | `blood lint core && blood test core` | **`21 / 21`** | **`ok: check`**, **`ok: 0 lint findings`** |

### Built Artifacts & Measured Latency (`examples/article.html`, V10C)

| Target / Runtime | Artifact Size | Gzip-9 / Brotli-11 | Latency (`p50` / `p95`) |
| --- | ---: | ---: | --- |
| **Blood Native CLI** (`dist/blood-extract`) | **995,018 B** (972K) | — | **`0.102 ms` / `0.109 ms`** (`n=200`, pre-parsed weights) |
| **Rust `websift-core`** (reference) | — | — | `0.093 ms` / `0.242 ms` (`n=200`, pre-parsed weights) |
| **Blood C11 `cdylib`** (`bun:ffi`, `trap=0`) | **879,155 B** (859K) + `2,383 B` `.h` | — | **`0.189 ms` / `0.287 ms`** (`n=200`, uncached weight parse*) |
| **Blood WASM** (`dist/blood_extract.wasm`, `wasm-opt -Oz`) | **598,446 B** (584K) | **256,049 B gz / 203,181 B br** | **`0.523 ms` / `0.699 ms`** (`n=50`, `imports: []`, uncached*) |
| **WASM + `tiny-v10c-mc.bin` (48,520 B)** | **646,966 B** | **293,277 B gz / 238,431 B br** | Zero-import standalone bundle |
| **JS `websift` baseline** (reference) | — | 96,708 B gz | `4.50 ms` |

\*`be_extract_stock_json` currently re-parses the V10C (`48,520 B`) and stock (`33,894 B`) checkpoint buffers per call; persistent parsed-weights handles and further WASM binary trimming (`std.json.encode` codegen) are clear Phase 2 optimizations.

- Blood native `p50` (`0.102 ms`) is **1.09×** of optimized Rust (`0.093 ms`), **2.21× tighter `p95`** (`0.109 ms` vs `0.242 ms`), and **44.2× faster** than JS (`4.50 ms`).
- Microbench (`trim_page + score_forest body`, `n=1,000`): **`1.417 µs` p50 / `1.459 µs` p95**.

---

## Workspace Layout

```text
blood-extract/
├── workspace.blood       # Blood 0.0.22 workspace (core, be_ffi, cli)
├── core/                 # Pure compute library (caps: [], zero FFI, zero unsafe)
│   └── src/
│       ├── core.blood           # Types, ExtractOptions, FullExtractResult (@derive(std.Json))
│       ├── unicode.blood        # UTF-8 decoding, casing, CJK checks, UTF-16 ordering
│       ├── json.blood           # Bounded relaxed JSON-LD parser
│       ├── weights.blood        # Quantized 10-head forest parser & evaluator
│       ├── prune.blood          # Byte-level auxiliary pruning & React $RC/$RS stream replay
│       ├── entities_table.blood # 301 HTML5 named entities lookup table
│       ├── html.blood           # HTML5-aware DOM builder, context flags, block partitioner
│       ├── dates.blood          # 11+ locale date normalizer (incl. UK/RU genitive, CJK cues)
│       ├── metadata.blood       # <title>/OG/Twitter/meta & JSON-LD @graph/@id resolver
│       ├── geometry.blood       # 29-column DOM ancestor geometry features
│       ├── features.blood       # CJK segmenter, cards, 467/473 matrix & 45-col edge evidence
│       ├── selection.blood      # Block filtering, dedup, peripheral trim & markdown renderer
│       ├── authors.blood        # Byline parser & diacritic-folding author key normalizer
│       ├── candidates.blood     # Author candidate collection (BTree-ordered)
│       ├── title_rank.blood     # 44-column title ranker
│       ├── date_rank.blood      # 52-column date ranker
│       ├── rankers.blood        # Relative feature scorer & two-pass author inference
│       ├── frontmatter.blood    # Opt-in YAML frontmatter generator (URL credential strip)
│       ├── engine.blood         # extract_with_weights / extract_with_weights_url
│       └── *_tests.blood        # 21 unit tests
├── ffi/                  # Thin @export C-ABI / WASM adapter (caps: [])
│   └── src/ffi.blood     # be_version_len, be_trim_page, be_score_head, be_extract_{stock_,}json
├── cli/                  # CLI + 6-suite parity verifier (caps: [.Stdio, .Fs, .Env, .Clock])
│   └── src/cmd.blood
├── js/                   # Node WASM & Bun FFI smoke + benchmark scripts
│   ├── smoke-wasm.mjs
│   └── smoke-bun-ffi.mjs
├── weights/              # Quantized checkpoints (tiny.bin + tiny-v10{c,d,e}-mc.bin)
├── fixtures/             # Parity oracles (forests, prune, blocks, selection, body_parity, e2e)
└── examples/article.html # Sample article for CLI smoke & benchmarks
```

---

## Usage

### CLI

```bash
# Extract main content as Markdown with YAML frontmatter
./dist/blood-extract examples/article.html \
  --mode main_content \
  --format markdown \
  --frontmatter \
  --url https://example.org/blog/batched-writes

# Read from stdin as JSON
cat examples/article.html | ./dist/blood-extract - --format json

# Options: --mode main_content|article, --format text|markdown|json,
#          --frontmatter, --url URL, --weights PATH
# Subcommands: verify-all, verify-phase0, verify-blocks, verify-selection, verify-features, bench
```

### Build & Verify Locally

Requires Blood `0.0.22` (`blood`), `wasm-ld` (`lld@21` on macOS), and optionally Binaryen `wasm-opt`.

```bash
blood check
blood lint core
blood test core

# Build all 3 targets
blood build cli.main --release -o dist/blood-extract
blood build be_ffi --release --emit cdylib --emit-header dist/blood_extract.h -o dist/libblood_extract.dylib
BLOOD_WASM_LD="$(command -v wasm-ld)" blood build be_ffi \
  --target wasm32-unknown-unknown --emit cdylib --release --opt z --lto thin -o dist/blood_extract.raw.wasm
wasm-opt -Oz --enable-simd --enable-bulk-memory --enable-sign-ext \
  --enable-mutable-globals --enable-nontrapping-float-to-int \
  dist/blood_extract.raw.wasm -o dist/blood_extract.wasm

# Verify all 6 parity suites & smoke tests
./dist/blood-extract verify-all
./dist/blood-extract bench
node js/smoke-wasm.mjs
bun js/smoke-bun-ffi.mjs
```

---

## Attribution & License

Released under the [MIT License](LICENSE). Built by **Granis AI** on top of [WebSift](https://github.com/light-merlin-dark/websift) (`websift-core` & `tiny-v10c-mc.bin`, 86.5% blind WCXB F1) and Tae Kim's MIT-licensed [`taehnkim/webxtract`](https://github.com/taehnkim/webxtract).
