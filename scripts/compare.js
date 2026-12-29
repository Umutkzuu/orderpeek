"use strict";
const { execFileSync } = require("node:child_process");
const { extname } = require("node:path");
const { timeLabel } = require("../src/calls");
const { open } = require("../src/languages");
const languages = {
  ".py": "python",
  ".java": "java",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".cxx": "cpp",
  ".hpp": "cpp",
  ".js": "javascript",
  ".ts": "typescript",
  ".tsx": "typescriptreact",
  ".jsx": "javascriptreact",
  ".mjs": "javascript",
  ".cjs": "javascript",
};
const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
const safe = (s) => s.replace(/[^\p{L}\p{N}._/ -]/gu, "_").slice(0, 140);
async function snapshot(source, lang) {
  const out = new Map();
  if (!source) return out;
  const f = await open(source, lang);
  try {
    const offsets = f.offsets();
    if (offsets.length > 200) throw new Error("Too many functions");
    const seen = new Map();
    for (const offset of offsets) {
      const r = f.at(offset);
      if (!r) continue;
      const no = (seen.get(r.name) || 0) + 1;
      seen.set(r.name, no);
      out.set(r.name + (no > 1 ? " #" + no : ""), [
        timeLabel(r, false, true),
        r.space,
      ]);
    }
    return out;
  } finally {
    f.dispose();
  }
}
async function compare(base, head) {
  const rev = (s) =>
    git("rev-parse", "--verify", "--end-of-options", s + "^{commit}").trim();
  const a = rev(base),
    b = rev(head);
  const files = git(
    "diff",
    "--name-status",
    "-z",
    "--no-renames",
    a,
    b,
    "--",
  ).split("\0");
  const rows = [];
  let skipped = 0,
    checked = 0;
  for (let j = 0; j < files.length - 1; j += 2) {
    const status = files[j],
      path = files[j + 1],
      lang = languages[extname(path)];
    if (!lang) continue;
    if (checked >= 100) {
      skipped++;
      continue;
    }
    const read = (sha) => {
      const obj = sha + ":" + path;
      if (Number(git("cat-file", "-s", obj)) > 300000)
        throw new Error("Large file");
      return git("cat-file", "blob", obj);
    };
    try {
      const before = await snapshot(status === "A" ? "" : read(a), lang);
      const after = await snapshot(status === "D" ? "" : read(b), lang);
      checked++;
      for (const name of new Set([...before.keys(), ...after.keys()])) {
        const x = before.get(name) || ["—", "—"],
          y = after.get(name) || ["—", "—"];
        if (x[0] === y[0] && x[1] === y[1]) continue;
        rows.push(
          `| ${safe(path)} | ${safe(name)} | ${x[0]} → ${y[0]} | ${x[1]} → ${y[1]} |`,
        );
      }
    } catch {
      skipped++;
    }
  }
  return [
    "## OrderPeek · complexity changes",
    "",
    `${checked} files analyzed · ${skipped} skipped · ${rows.length} changed estimates`,
    "",
    ...(rows.length
      ? [
          "| File | Function | Time | Space |",
          "|---|---|---|---|",
          ...rows.slice(0, 200),
        ]
      : ["No changes detected in analyzed functions."]),
    "",
    "Heuristic estimates including output. Partial estimates exclude unresolved calls. ? = unresolved, — = absent. Matched by file, name and occurrence. First 200 results shown.",
  ].join("\n");
}
if (require.main === module)
  compare(process.argv[2] || "HEAD~1", process.argv[3] || "HEAD")
    .then(console.log)
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });
module.exports = { compare, snapshot };
