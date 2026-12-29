"use strict";
const { Parser, Language } = require("web-tree-sitter");
const js = require("./analyze");
const native = require("./structured");
const parsers = new Map();
const languages = ["python", "cpp", "java"];
let ready;
async function prepare(language) {
  if (!languages.includes(language)) return;
  ready ??= Parser.init();
  await ready;
  if (!parsers.has(language)) {
    parsers.set(
      language,
      Language.load(
        require.resolve(
          "tree-sitter-wasms/out/tree-sitter-" + language + ".wasm",
        ),
      ).then((grammar) => new Parser().setLanguage(grammar)),
    );
  }
  return parsers.get(language);
}
async function open(text, language) {
  const parser = await prepare(language);
  if (!parser) {
    const file = js.parse(text, language);
    return {
      at: (i, tr) => js.analyze(file, i, tr),
      offsets: () => js.functions(file),
      dispose() {},
    };
  }
  const tree = parser.parse(text);
  if (!tree) throw new Error("Incomplete parse");
  const root = tree.rootNode;
  return {
    at: (i, tr) => native.analyze(root, i, language, tr),
    offsets: () =>
      tree.rootNode
        .descendantsOfType(native.functions)
        .map((n) => n.startIndex),
    dispose: () => tree.delete(),
  };
}
module.exports = { open, languages };
