const path = require("node:path");
const { runTests } = require("@vscode/test-electron");
runTests({
  extensionDevelopmentPath: path.resolve(__dirname, ".."),
  extensionTestsPath: path.resolve(__dirname, "../test/host.js"),
  launchArgs: [
    "--disable-extensions",
    "--disable-gpu",
    "--skip-welcome",
    "--skip-release-notes",
  ],
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
