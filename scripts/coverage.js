"use strict";
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(process.argv[2] || ".");
const { open } = require(path.join(root, "src/languages"));
async function report(folder) {
  const counts = { folder, full: 0, partial: 0, unresolved: 0 };
  for (const name of fs
    .readdirSync(folder, { recursive: true })
    .filter((n) => n.endsWith(".js"))) {
    const file = await open(
      fs.readFileSync(path.join(folder, name), "utf8"),
      "javascript",
    );
    try {
      for (const offset of file.offsets()) {
        const result = file.at(offset);
        if (result)
          counts[
            result.time !== "?"
              ? "full"
              : result.partialTime
                ? "partial"
                : "unresolved"
          ]++;
      }
    } finally {
      file.dispose();
    }
  }
  console.log(counts);
}
async function main() {
  for (const folder of process.argv.slice(3)) await report(folder);
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
