const { test } = require("node:test");
const assert = require("node:assert/strict");
const { render, advice, growth } = require("../src/panel");
const { open } = require("../src/languages");
const vm = require("node:vm");
test("chart samples", () => {
  assert.deepEqual(
    ["O(1)", "O(n)", "O(n^2)", "O(log n)", "O(n log n)", "O(2^n)", "?"].map(
      (l) => growth(l, 8),
    ),
    [1, 8, 64, 3, 24, 256, null],
  );
});
test("practice hides answer, compares guesses without grading, updates chart, escapes source", () => {
  const html = render(
    {
      name: "</script><script>alert()",
      time: "O(n)",
      space: "O(1)",
      notes: [{ line: 1, reason: "<img>" }],
    },
    "",
    false,
    true,
    "123",
  );
  assert.ok(!html.includes("<img>") && !html.includes("<script>alert"));
  assert.ok(html.includes('id="answer" hidden'));
  const nodes = {
    time: { textContent: "O(n)" },
    space: { textContent: "O(1)" },
    size: { value: "8" },
    guess0: { value: "O(n)" },
    guess1: { value: "O(1)" },
  };
  const document = {
    documentElement: { lang: "en" },
    getElementById(id) {
      return (nodes[id] ??= {
        setAttribute(k, v) {
          this[k] = v;
        },
      });
    },
  };
  vm.runInNewContext(html.match(/<script nonce="123">([\s\S]+)<\/script>/)[1], {
    document,
  });
  assert.equal(nodes.v0.textContent, "8");
  nodes.size.value = "16";
  nodes.size.oninput();
  assert.equal(nodes.v0.textContent, "16");
  nodes.check.onclick();
  assert.equal(nodes.answer.hidden, false);
  assert.match(nodes.score.textContent, /No grading/);
  assert.ok(nodes.score.textContent.includes("O(n) → O(n)"));
});
test("suggest a set for nested membership, not for producing all pairs", async () => {
  const f = await open(
    "def f(a):\n    return [x for x in a if x in a]",
    "python",
  );
  try {
    assert.match(advice(f.at(5), false), /hash set/);
  } finally {
    f.dispose();
  }
  assert.match(advice({ time: "O(n^2)", space: "O(n^2)" }, true), /çiftleri/);
});
