const { test } = require("node:test");
const assert = require("node:assert/strict");
const { snapshot } = require("../scripts/compare");
test("separates repeated method names", async () => {
  const r = await snapshot(
    "class A { f(){return 1} } class B { f(){return [1].map(x=>x)} }",
    "javascript",
  );
  assert.deepEqual(
    [...r],
    [
      ["f", ["O(1)", "O(1)"]],
      ["f #2", ["O(n)", "O(n)"]],
    ],
  );
});
