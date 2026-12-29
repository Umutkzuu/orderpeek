const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, analyze } = require("../src/analyze");
const cases = [
  ["return a[0]", "1", "1"],
  ["for(const x of a) sum+=x", "n", "1"],
  ["for(let i=0;i<10;i++) a.pop()", "1", "1"],
  ["for(let i=1;i<n;i*=2) x++", "log n", "1"],
  ["for(let i=n;i>1;i/=2) x++", "log n", "1"],
  ["for(let i=0;i<n;i*=2) x++", "?", "?"],
  ["for(let i=n;i>=0;i--) out.push(i)", "n", "n"],
  ["for(const x of a) x++; for(const y of b) y++", "n", "1"],
  ["for(const x of a) for(const y of a) out.push(x+y)", "n^2", "n^2"],
  ["for(const x of a) for(let i=1;i<n;i*=2) x++", "n log n", "1"],
  ["return a.map(x=>x*2).filter(x=>x>0)", "n", "n"],
  ["return a.map(x=>a.map(y=>x+y))", "n^2", "n^2"],
  ["return a.some(x=>b.includes(x))", "n^2", "1"],
  ["return a.sort((a,b)=>a-b)", "n log n", "?"],
  ["return new Set(a)", "n", "n"],
  ["return [...a]", "n", "n"],
  ["return f(n-1)", "?", "?"],
  ["return expensive(a)", "?", "?"],
  ["while(n>0) n--", "n", "1"],
  ["return a.map(g)", "?", "?"],
  ['// while (true) {}\n return "for (x of a)"', "1", "1"],
  ["return a[", "?", "?"],
];
for (const [body, time, space] of cases)
  test(body, () => {
    const result = analyze(parse("function f(a,n){" + body + "}"), 10);
    const fmt = (x) => (x === "?" ? x : "O(" + x + ")");
    assert.deepEqual([result.time, result.space], [fmt(time), fmt(space)]);
  });
test("cursor, nested functions, TS", () => {
  const code = "  function a(){function b(x:number){return x}}";
  const file = parse(code, "typescript");
  assert.equal(analyze(file, 0), null);
  assert.equal(analyze(file, code.indexOf("return")).name, "b");
  assert.equal(analyze(file, 5).name, "a");
});
test("cursor inside a callback retains parent", () => {
  const code = "const f = a => a.map(x => x * 2)";
  assert.equal(analyze(parse(code), code.indexOf("*")).time, "O(n)");
});
test("TSX and Turkish", () => {
  const result = analyze(
    parse("const App=()=> <div/>", "typescriptreact"),
    14,
    true,
  );
  assert.match(result.notes[0].reason, /sabit/);
});
