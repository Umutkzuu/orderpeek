"use strict";
const path = require("node:path");
const cases = require("../test/benchmark/cases.json");
const root = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const { open } = require(path.join(root, "src/languages"));
const version = require(path.join(root, "package.json")).version;
async function main() {
  const totals = { match: 0, unresolved: 0, mismatch: 0 };
  const rows = [];
  for (const [language, title, code, t, s] of cases) {
    const file = await open(code, language);
    try {
      const offsets = file.offsets();
      if (offsets.length !== 1)
        throw new Error("Expected one function in " + title);
      const { time, space } = file.at(offsets[0]);
      const expected = ["O(" + t + ")", "O(" + s + ")"];
      const result = [time, space].includes("?")
        ? "unresolved"
        : time === expected[0] && space === expected[1]
          ? "match"
          : "mismatch";
      totals[result]++;
      rows.push({
        language,
        title,
        expected: expected.join(" / "),
        actual: time + " / " + space,
        result,
      });
    } finally {
      file.dispose();
    }
  }
  console.table(rows);
  console.log(version, totals);
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
