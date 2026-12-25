import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dlopen, FFIType, ptr } from "bun:ffi";

const lib = dlopen("dist/libblood_extract.dylib", {
  be_extract_stock_json: {
    args: [
      FFIType.ptr, FFIType.u64,
      FFIType.ptr, FFIType.u64,
      FFIType.ptr, FFIType.u64,
      FFIType.u32, FFIType.u32, FFIType.u32,
      FFIType.ptr, FFIType.u64,
      FFIType.ptr, FFIType.u64,
    ],
    returns: FFIType.i32,
  },
  blood_last_trap_code: {
    args: [],
    returns: FFIType.i32,
  },
});

const html = new Uint8Array(readFileSync("examples/article.html"));
const mc = new Uint8Array(readFileSync("weights/tiny-v10c-mc.bin"));
const stock = new Uint8Array(readFileSync("weights/tiny.bin"));
const url = new Uint8Array(Buffer.from("https://example.org/blog/batched-writes", "utf8"));
const out = new Uint8Array(64 * 1024);

const n = lib.symbols.be_extract_stock_json(
  ptr(html), BigInt(html.length),
  ptr(mc), BigInt(mc.length),
  ptr(stock), BigInt(stock.length),
  0, 0, 0,
  ptr(url), BigInt(url.length),
  ptr(out), BigInt(out.length),
);
const trap = lib.symbols.blood_last_trap_code();
assert.equal(trap, 0, `unexpected trap code: ${trap}`);
assert.ok(n > 0, `be_extract_stock_json returned ${n}`);

const parsed = JSON.parse(new TextDecoder().decode(out.subarray(0, n)));
assert.equal(parsed.title, "Why we batched our writes");
assert.equal(parsed.author, "Tae Kim");
assert.equal(parsed.date, "2026-05-04");
assert.equal(parsed.is_article, true);
assert.ok(parsed.body?.includes("batched our writes"));

// Warmup + n=200 benchmark
for (let i = 0; i < 10; i++) {
  const r = lib.symbols.be_extract_stock_json(
    ptr(html), BigInt(html.length),
    ptr(mc), BigInt(mc.length),
    ptr(stock), BigInt(stock.length),
    0, 0, 0,
    ptr(url), BigInt(url.length),
    ptr(out), BigInt(out.length),
  );
  assert.ok(r > 0);
}
const samples = [];
for (let i = 0; i < 200; i++) {
  const t0 = performance.now();
  const r = lib.symbols.be_extract_stock_json(
    ptr(html), BigInt(html.length),
    ptr(mc), BigInt(mc.length),
    ptr(stock), BigInt(stock.length),
    0, 0, 0,
    ptr(url), BigInt(url.length),
    ptr(out), BigInt(out.length),
  );
  const t1 = performance.now();
  assert.ok(r > 0);
  samples.push(t1 - t0);
}
samples.sort((a, b) => a - b);
console.log(`bun:ffi bench V10C+stock article.html n=200 p50=${samples[99].toFixed(3)} ms p95=${samples[189].toFixed(3)} ms`);
console.log(`bun:ffi smoke: ok (trap=0, title="${parsed.title}", author="${parsed.author}", date="${parsed.date}")`);
