const vscode = require("vscode");
const assert = require("node:assert/strict");
exports.run = async () => {
  const { publisher, name } = require("../package.json");
  const ext = vscode.extensions.getExtension(publisher + "." + name);
  assert.ok(ext);
  const api = await ext.activate();
  for (const [file, match, time, space] of [
    ["demo.ts", "result.push", "O(n^2)", "O(n^2)"],
    ["demo.py", "return [", "O(n^2)", "O(n^2)"],
    ["demo.py", "target - x", "O(n)", "O(n)"],
    ["demo.cpp", "++count", "O(log n)", "O(1)"],
    ["Demo.java", "if (x", "O(n^2)", "O(1)"],
  ]) {
    const doc = await vscode.workspace.openTextDocument(
      vscode.Uri.joinPath(ext.extensionUri, "examples", file),
    );
    const editor = await vscode.window.showTextDocument(
      doc,
      vscode.ViewColumn.One,
    );
    const pos = doc.positionAt(doc.getText().indexOf(match));
    editor.selection = new vscode.Selection(pos, pos);
    await vscode.commands.executeCommand("orderpeek.show");
    await new Promise((resolve) => setTimeout(resolve, 450));
    assert.ok(
      vscode.window.tabGroups.all.some((g) =>
        g.tabs.some((t) => t.label === "OrderPeek"),
      ),
    );
    const result = api.estimate();
    assert.deepEqual([result?.time, result?.space], [time, space], file);
    console.log("Verified " + file);
  }
  const content =
    "def scan(a):\n    for x in a: external(x)\ndef run(a):\n    for x in a: scan(a)";
  const doc = await vscode.workspace.openTextDocument({
    language: "python",
    content,
  });
  const editor = await vscode.window.showTextDocument(
    doc,
    vscode.ViewColumn.One,
  );
  const pos = doc.positionAt(content.lastIndexOf("scan"));
  editor.selection = new vscode.Selection(pos, pos);
  await vscode.commands.executeCommand("orderpeek.show");
  await new Promise((resolve) => setTimeout(resolve, 450));
  const result = api.estimate();
  assert.deepEqual(
    [result?.time, result?.partialTime, result?.excluded],
    ["?", "O(n^2)", ["external"]],
  );
  console.log("Verified partial call chain");
  await vscode.commands.executeCommand("orderpeek.practice");
  await vscode.commands.executeCommand("orderpeek.practice");
};
