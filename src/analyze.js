"use strict";
const { span, whileCost } = require("./bounds");
const ts = require("typescript");
const K = ts.SyntaxKind;
const { one, linear, log, multiply, max, bigO } = require("./cost");
function parse(text, language = "javascript") {
  const kind = {
    javascript: "JS",
    javascriptreact: "JSX",
    typescript: "TS",
    typescriptreact: "TSX",
  }[language];
  return ts.createSourceFile(
    "input." + kind.toLowerCase(),
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind[kind],
  );
}
const isFunction = (n) => ts.isFunctionLike(n) && n.body;
function activeFunction(file, offset) {
  let result;
  function find(node) {
    if (node.end < offset || node.getStart(file) > offset) return;
    if (isFunction(node) && !(result && ts.isCallExpression(node.parent)))
      result = node;
    ts.forEachChild(node, find);
  }
  find(file);
  return result;
}

function loopCost(node, file) {
  const { initializer: init, condition: test, incrementor: step } = node;
  if (!init || !test || !step || !ts.isBinaryExpression(test)) return;
  const decl = ts.isVariableDeclarationList(init)
    ? init.declarations[0]
    : undefined;
  const id = decl?.name.getText(file);
  if (!id || !decl.initializer || test.left.getText(file) !== id) return;
  const dir = { "<": 1, "<=": 1, ">": -1, ">=": -1 }[
    test.operatorToken.getText(file)
  ];
  if (!dir) return;
  const start = decl.initializer,
    end = test.right;
  const fixed = ts.isNumericLiteral(start) && ts.isNumericLiteral(end);
  if (ts.isPostfixUnaryExpression(step) || ts.isPrefixUnaryExpression(step)) {
    if (
      step.operand.getText(file) === id &&
      step.operator === (dir === 1 ? K.PlusPlusToken : K.MinusMinusToken)
    )
      return span(start.getText(file), end.getText(file));
  }
  if (
    !ts.isBinaryExpression(step) ||
    step.left.getText(file) !== id ||
    !ts.isNumericLiteral(step.right)
  )
    return;
  const op = step.operatorToken.getText(file),
    amount = Number(step.right.text);
  if (op === (dir === 1 ? "+=" : "-=") && amount > 0)
    return span(start.getText(file), end.getText(file));
  if (
    amount > 1 &&
    ((dir === 1 &&
      op === "*=" &&
      ts.isNumericLiteral(start) &&
      Number(start.text) > 0) ||
      (dir === -1 &&
        op === "/=" &&
        ts.isNumericLiteral(end) &&
        Number(end.text) > 0 &&
        test.operatorToken.kind === K.GreaterThanToken))
  )
    return fixed ? one : log;
}

function swapWrites(block) {
  const writes = new Set();
  if (!ts.isBlock(block)) return writes;
  const statements = block.statements;
  const assignment = (s) =>
    ts.isExpressionStatement(s) &&
    ts.isBinaryExpression(s.expression) &&
    s.expression.operatorToken.kind === K.EqualsToken
      ? s.expression
      : null;
  const slot = (n) =>
    ts.isElementAccessExpression(n) &&
    ts.isIdentifier(n.expression) &&
    ts.isIdentifier(n.argumentExpression);
  for (let i = 2; i < statements.length; i++) {
    const decl = statements[i - 2];
    if (
      !ts.isVariableStatement(decl) ||
      decl.declarationList.declarations.length !== 1
    )
      continue;
    const temp = decl.declarationList.declarations[0];
    const first = assignment(statements[i - 1]),
      second = assignment(statements[i]);
    if (
      !first ||
      !second ||
      !temp.initializer ||
      !ts.isIdentifier(temp.name) ||
      !slot(temp.initializer) ||
      !slot(first.left) ||
      !slot(first.right) ||
      !slot(second.left)
    )
      continue;
    if (
      temp.initializer.getText() === first.left.getText() &&
      first.right.getText() === second.left.getText() &&
      first.left.expression.getText() === first.right.expression.getText() &&
      second.right.getText() === temp.name.text
    ) {
      writes.add(first);
      writes.add(second);
    }
  }
  return writes;
}

function analyze(file, offset, tr = false) {
  const fn = activeFunction(file, offset);
  if (!fn) return null;
  const word = (en, turkish) => (tr ? turkish : en);
  const line = (n) => file.getLineAndCharacterOfPosition(n.getStart(file)).line;
  const name =
    (fn.name || fn.parent.name)?.getText(file) ||
    word("Anonymous function", "Anonim fonksiyon");
  let time = one,
    space = one,
    uncertainTime = false,
    uncertainSpace = false;
  const swaps = new Set();
  const notes = [],
    calls = [];
  let hint,
    guard = false;
  const param =
    fn.parameters.length === 1 ? fn.parameters[0].name.getText(file) : "";
  function note(node, reason) {
    if (notes.length < 20) notes.push({ line: line(node), reason });
  }
  function unknown(node, reason, t = true, s = true) {
    uncertainTime ||= t;
    uncertainSpace ||= s;
    note(node, reason);
  }
  function visit(node, rate) {
    if (!node || isFunction(node) || ts.isTypeNode(node)) return;
    if (
      ts.isIfStatement(node) &&
      ts.isBinaryExpression(node.expression) &&
      node.expression.left.getText(file) === param &&
      ts.isNumericLiteral(node.expression.right) &&
      ["<", "<=", "==", "==="].includes(
        node.expression.operatorToken.getText(file),
      ) &&
      (ts.isReturnStatement(node.thenStatement) ||
        node.thenStatement.statements?.some(ts.isReturnStatement))
    )
      guard = true;
    time = max(time, rate);
    const walk = (child, r = rate) => visit(child, r);
    const alloc = (cost) => {
      space = max(space, cost);
    };
    if (
      ts.isForStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isForInStatement(node)
    ) {
      const factor = ts.isForStatement(node) ? loopCost(node, file) : linear;
      if (!factor || node.awaitModifier) {
        unknown(node, word("Loop bound unresolved", "Döngü sınırı belirsiz"));
        return;
      }
      const inner = multiply(rate, factor);
      note(node, word("Loop body", "Döngü gövdesi") + " · " + bigO(inner));
      walk(node.initializer);
      walk(node.expression);
      walk(node.condition, inner);
      walk(node.incrementor, inner);
      walk(node.statement, inner);
      return;
    }
    if (ts.isWhileStatement(node) || ts.isDoStatement(node)) {
      const factor =
        ts.isWhileStatement(node) &&
        whileCost(node.expression.getText(file), node.statement);
      if (factor) {
        const inner = multiply(rate, factor);
        note(
          node,
          word("Shrinking interval", "Daralan aralık") + " · " + bigO(inner),
        );
        walk(node.expression, inner);
        for (const write of swapWrites(node.statement)) swaps.add(write);
        walk(node.statement, inner);
        return;
      }
      unknown(node, word("Data-dependent loop", "Veriye bağlı döngü"));
      return;
    }
    if (ts.isCallExpression(node)) {
      const expr = node.expression,
        args = node.arguments;
      const method = ts.isPropertyAccessExpression(expr) ? expr.name.text : "";
      const label = expr.getText(file).slice(0, 55);
      walk(expr);
      for (const arg of args) walk(arg);
      if (
        expr.getText(file) === name ||
        expr.getText(file) === "this." + name
      ) {
        calls.push({
          arg: args.length === 1 ? args[0].getText(file) : "",
          rate,
          line: line(node),
        });
        return;
      }
      if (label === "console.log") {
        note(
          node,
          word("Assumes fixed-size output", "Sabit boyutlu çıktı varsayımı"),
        );
        return;
      }
      if (rate[0] && ["includes", "indexOf"].includes(method)) hint = "lookup";
      if (
        [
          "map",
          "filter",
          "forEach",
          "reduce",
          "reduceRight",
          "some",
          "every",
          "find",
          "findIndex",
        ].includes(method)
      ) {
        const inner = multiply(rate, linear);
        time = max(time, inner);
        if (method === "map" || method === "filter") alloc(inner);
        note(node, method + " · " + bigO(inner));
        if (args[0] && isFunction(args[0])) {
          const callback = args[0];
          if (
            method.startsWith("reduce") &&
            ts.isArrayLiteralExpression(callback.body) &&
            callback.body.elements.some(
              (e) =>
                ts.isSpreadElement(e) &&
                e.expression.getText(file) ===
                  callback.parameters[0]?.name.getText(file),
            )
          ) {
            time = max(time, multiply(inner, linear));
            alloc(inner);
            note(
              node,
              word(
                "Repeated accumulator copy",
                "Tekrarlanan biriktirici kopyası",
              ) +
                " · " +
                bigO(multiply(inner, linear)),
            );
            for (const e of callback.body.elements)
              if (!ts.isSpreadElement(e)) walk(e, inner);
              else walk(e.expression, inner);
          } else walk(callback.body, inner);
        } else
          unknown(
            node,
            word("Callback cost unresolved", "Geri çağırma maliyeti belirsiz"),
          );
      } else if (
        [
          "includes",
          "indexOf",
          "slice",
          "concat",
          "reverse",
          "shift",
          "unshift",
          "splice",
        ].includes(method)
      ) {
        const scan = multiply(rate, linear);
        time = max(time, scan);
        if (["slice", "concat", "splice"].includes(method)) alloc(scan);
        if (method === "unshift") alloc(rate);
        note(node, method + " · " + bigO(scan));
      } else if (method === "sort" || method === "toSorted") {
        const comparisons = multiply(rate, [1, 1]);
        time = max(time, comparisons);
        if (method === "toSorted") alloc(multiply(rate, linear));
        unknown(
          node,
          word(
            "Sort assumes n log n comparisons. Workspace depends on the engine.",
            "Sıralamada n log n karşılaştırma varsayıldı. Bellek motora bağlı.",
          ),
          false,
          true,
        );
        if (args.length && isFunction(args[0])) walk(args[0].body, comparisons);
        else if (args.length)
          unknown(node, word("Unknown comparator", "Karşılaştırıcı belirsiz"));
      } else if (["push", "add", "set"].includes(method)) {
        alloc(rate);
        note(
          node,
          method +
            " · " +
            word("potential growth ", "olası büyüme ") +
            bigO(rate),
        );
      } else if (
        !["pop", "has", "get", "delete", "at"].includes(method) &&
        !/^Math\.(floor|ceil|round|min|max|abs|sqrt|trunc)$/.test(label)
      ) {
        unknown(
          node,
          label === name
            ? word(
                "Recursion needs a recurrence",
                "Özyineleme için bağıntı gerekli",
              )
            : word("Unknown call · ", "Bilinmeyen çağrı · ") + label,
        );
      }
      return;
    }
    if (ts.isNewExpression(node)) {
      const type = node.expression.getText(file);
      if (!["Set", "Map", "Array"].includes(type))
        unknown(node, word("Unknown constructor", "Bilinmeyen kurucu"));
      else if (node.arguments?.length) {
        const size = multiply(rate, linear);
        alloc(size);
        time = max(time, size);
        note(node, type + " · " + bigO(size));
      }
    }
    if (ts.isSpreadElement(node) || ts.isSpreadAssignment(node)) {
      const size = multiply(rate, linear);
      alloc(size);
      time = max(time, size);
      note(node, word("Spread", "Yayma") + " · " + bigO(size));
    }
    if (
      ts.isBinaryExpression(node) &&
      ts.isElementAccessExpression(node.left) &&
      !swaps.has(node) &&
      node.operatorToken.kind === K.EqualsToken
    ) {
      unknown(
        node,
        word(
          "Indexed write may grow storage",
          "İndeksli yazma belleği büyütebilir",
        ),
        false,
        true,
      );
    }
    ts.forEachChild(node, (child) => {
      walk(child);
    });
  }
  if (file.parseDiagnostics.length)
    unknown(
      fn,
      word("Fix syntax errors first", "Önce sözdizimi hatalarını düzelt"),
    );
  else {
    for (const param of fn.parameters) visit(param, one);
    visit(fn.body, one);
  }
  if (!notes.length && !calls.length)
    note(
      fn,
      word(
        "Only fixed-cost operations detected",
        "Yalnızca sabit maliyetli işlemler algılandı",
      ),
    );
  return require("./recursion").resolve(
    {
      hint,
      name,
      line: line(fn),
      time: uncertainTime ? "?" : bigO(time),
      space: uncertainSpace ? "?" : bigO(space),
      notes,
    },
    calls,
    param,
    guard,
    tr,
  );
}
function functions(file) {
  const offsets = [];
  function visit(n) {
    if (isFunction(n) && !ts.isCallExpression(n.parent))
      offsets.push(n.getStart(file));
    ts.forEachChild(n, visit);
  }
  visit(file);
  return offsets;
}
module.exports = { parse, analyze, functions };
