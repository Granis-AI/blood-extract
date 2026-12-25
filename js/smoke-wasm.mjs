import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { performance } from "node:perf_hooks";

const wasmBytes = readFileSync("dist/blood_extract.wasm");
const mcBytes = readFileSync("weights/tiny-v10c-mc.bin");
const stockBytes = readFileSync("weights/tiny.bin");
const htmlBytes = readFileSync("examples/article.html");
const urlBytes = Buffer.from("https://example.org/blog/batched-writes", "utf8");

const mod = await WebAssembly.compile(wasmBytes);
const imports = WebAssembly.Module.imports(mod);
assert.equal(imports.length, 0, `expected zero WASM imports, got ${JSON.stringify(imports)}`);

const inst = await WebAssembly.instantiate(mod, {});
const ex = inst.exports;
if (typeof ex.__wasm_call_ctors === "function") {
  ex.__wasm_call_ctors();
}

const alloc = (len) => {
  const ptr = ex.blood_alloc(Math.max(len, 1), 16) >>> 0;
  assert.notEqual(ptr, 0, "blood_alloc returned 0");
  return ptr;
};
const free = (ptr, len) => ex.blood_free(ptr, Math.max(len, 1));
const u8 = () => new Uint8Array(ex.memory.buffer);

const outCap = 64 * 1024;
const pHtml = alloc(htmlBytes.length);
const pMc = alloc(mcBytes.length);
const pStock = alloc(stockBytes.length);
const pUrl = alloc(urlBytes.length);
const pOut = alloc(outCap);

u8().set(htmlBytes, pHtml);
u8().set(mcBytes, pMc);
u8().set(stockBytes, pStock);
u8().set(urlBytes, pUrl);

// Verify be_extract_json (single bundle)
const nSingle = ex.be_extract_json(
  pHtml, htmlBytes.length,
  pStock, stockBytes.length,
  1, 0, 0,
  0, 0,
  pOut, outCap,
);
assert.ok(nSingle > 0, `be_extract_json failed: ${nSingle}`);
const singleJson = JSON.parse(new TextDecoder().decode(u8().subarray(pOut, pOut + nSingle)));
assert.equal(singleJson.title, "Why we batched our writes");
assert.equal(singleJson.author, "Tae Kim");
assert.equal(singleJson.date, "2026-05-04");
assert.equal(singleJson.is_article, true);

// Verify be_extract_stock_json (V10C + stock fallback, markdown + frontmatter)
const nMd = ex.be_extract_stock_json(
  pHtml, htmlBytes.length,
  pMc, mcBytes.length,
  pStock, stockBytes.length,
  0, 1, 1,
  pUrl, urlBytes.length,
  pOut, outCap,
);
assert.ok(nMd > 0, `be_extract_stock_json markdown failed: ${nMd}`);
const mdJson = JSON.parse(new TextDecoder().decode(u8().subarray(pOut, pOut + nMd)));
assert.equal(mdJson.title, "Why we batched our writes");
assert.equal(mdJson.author, "Tae Kim");
assert.equal(mdJson.date, "2026-05-04");
assert.equal(mdJson.is_article, true);
assert.ok(mdJson.body?.startsWith("---\n"), "expected YAML frontmatter");
assert.ok(mdJson.body?.includes("batched our writes"), "expected article body");

// Warmup + n=50 latency benchmark (V10C + stock, text JSON)
for (let i = 0; i < 5; i++) {
  const n = ex.be_extract_stock_json(
    pHtml, htmlBytes.length,
    pMc, mcBytes.length,
    pStock, stockBytes.length,
    0, 0, 0,
    0, 0,
    pOut, outCap,
  );
  assert.ok(n > 0);
}
const samples = [];
for (let i = 0; i < 50; i++) {
  const t0 = performance.now();
  const n = ex.be_extract_stock_json(
    pHtml, htmlBytes.length,
    pMc, mcBytes.length,
    pStock, stockBytes.length,
    0, 0, 0,
    0, 0,
    pOut, outCap,
  );
  const t1 = performance.now();
  assert.ok(n > 0);
  samples.push(t1 - t0);
}
samples.sort((a, b) => a - b);
const p50 = samples[24];
const p95 = samples[47];

free(pHtml, htmlBytes.length);
free(pMc, mcBytes.length);
free(pStock, stockBytes.length);
free(pUrl, urlBytes.length);
free(pOut, outCap);

const br = (buf) => brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
const combined = Buffer.concat([wasmBytes, mcBytes]);
console.log(`wasm imports: []`);
console.log(`wasm bare: raw=${wasmBytes.length} B gz=${gzipSync(wasmBytes, { level: 9 }).length} B br=${br(wasmBytes)} B`);
console.log(`wasm + tiny-v10c-mc.bin: raw=${combined.length} B gz=${gzipSync(combined, { level: 9 }).length} B br=${br(combined)} B`);
console.log(`wasm bench V10C+stock article.html n=50 p50=${p50.toFixed(3)} ms p95=${p95.toFixed(3)} ms`);
console.log(`wasm smoke: ok (title="${mdJson.title}", author="${mdJson.author}", date="${mdJson.date}")`);
