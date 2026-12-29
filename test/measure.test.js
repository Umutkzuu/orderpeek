"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { open } = require("../src/languages");
const { growth } = require("../src/panel");
async function compare(code, lang, marker, counts) {
  const file = await open(code, lang);
  try {
    const time = file.at(code.indexOf(marker)).time;
    const sizes = counts.map((_, i) => 2 ** (6 + i));
    const error = (label) => {
      const rates = sizes.map((n, i) => counts[i] / growth(label, n));
      return Math.max(...rates) / Math.min(...rates);
    };
    const models = ["O(1)", "O(log n)", "O(n)", "O(n log n)", "O(n^2)"];
    const closest = models.sort((a, b) => error(a) - error(b))[0];
    assert.ok(error(closest) < 1.3);
    assert.equal(time, closest);
  } finally {
    file.dispose();
  }
}
test("compare a local helper estimate against counted loop iterations", async () => {
  let steps = 0;
  function visit(xs) {
    for (const x of xs) steps++;
  }
  function run(xs) {
    for (const y of xs) visit(xs);
  }
  const counts = [64, 128, 256, 512, 1024].map((n) => {
    steps = 0;
    run(Array(n));
    return steps;
  });
  await compare(
    visit.toString() + "\n" + run.toString(),
    "javascript",
    "run(xs)",
    counts,
  );
});
test("compare heap growth against Python comparisons on four input orders", async (t) => {
  const file = path.join(__dirname, "measure.py");
  let counts;
  try {
    counts = JSON.parse(
      execFileSync("python3", ["-I", file], {
        timeout: 5000,
        encoding: "utf8",
      }),
    );
  } catch (err) {
    if (err.code === "ENOENT" && !process.env.CI)
      return t.skip("Python 3 unavailable");
    throw err;
  }
  await compare(
    fs.readFileSync(file, "utf8"),
    "python",
    "build(values)",
    counts,
  );
});
