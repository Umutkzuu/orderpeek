"use strict";
const ts = require("typescript");
const { bind } = require("./calls");
function jsBindings(file) {
  const scopes = new Map();
  const writes = new Set();
  function add(scope, name, fn) {
    if (!name) return;
    if (!scopes.has(scope)) scopes.set(scope, new Map());
    const simple =
      fn?.body &&
      !fn.asteriskToken &&
      !fn.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword) &&
      fn.parameters.every(
        (p) => ts.isIdentifier(p.name) && !p.dotDotDotToken && !p.initializer,
      );
    bind(
      scopes.get(scope),
      name,
      simple ? { fn, arity: fn.parameters.length } : null,
    );
  }
  function declare(scope, n, fn) {
    if (ts.isIdentifier(n)) add(scope, n.text, fn);
    else if (ts.isBindingPattern(n))
      for (const e of n.elements) if (e.name) declare(scope, e.name);
  }
  function walk(n, scope) {
    if (
      ts.isFunctionDeclaration(n) ||
      (ts.isMethodDeclaration(n) && ts.isClassLike(n.parent))
    )
      add(scope, n.name?.getText(file), n);
    if (ts.isVariableDeclaration(n)) {
      const value = n.initializer;
      declare(
        scope,
        n.name,
        value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value))
          ? value
          : null,
      );
    }
    if (
      ts.isBinaryExpression(n) &&
      ts.isAssignmentOperator(n.operatorToken.kind) &&
      ts.isIdentifier(n.left)
    )
      writes.add(n.left.text);
    if (ts.isFunctionLike(n)) {
      scope = n;
      for (const p of n.parameters) declare(scope, p.name);
    } else if (ts.isBlock(n) || ts.isClassLike(n)) scope = n;
    ts.forEachChild(n, (c) => walk(c, scope));
  }
  walk(file, file);
  return (fn, site, name, method) => {
    if (!method && writes.has(name)) return null;
    for (let scope = site; scope; scope = scope.parent) {
      if (ts.isClassLike(scope) !== method) continue;
      const table = scopes.get(scope);
      if (table?.has(name)) return table.get(name);
      if (method) break;
    }
  };
}

const field = (n, k) => n?.childForFieldName(k);
function nativeBindings(root, language, functions, nameOf) {
  const owners = new Map(),
    shadowed = new Map();
  const python = language === "python";
  function scope(fn) {
    const parent =
      fn.parent?.type === "decorated_definition" ? fn.parent.parent : fn.parent;
    return parent?.type === "block" ? parent.parent : parent;
  }
  function parameters(fn) {
    return (
      (
        field(fn, "parameters") ||
        field(fn, "declarator")?.descendantsOfType("parameter_list")[0]
      )?.namedChildren.filter((p) => p.type !== "comment") || []
    );
  }
  for (const fn of root.descendantsOfType(functions)) {
    const owner = scope(fn);
    if (!owner) continue;
    if (!owners.has(owner.id)) owners.set(owner.id, new Map());
    const params = parameters(fn);
    const implicit =
      python &&
      owner.type === "class_definition" &&
      ["self", "cls"].includes(params[0]?.text);
    const simple =
      fn.parent.type !== "decorated_definition" &&
      !fn.children.some((n) => n.type === "async") &&
      !params.some((p) => /splat|variadic|default|spread/.test(p.type));
    bind(
      owners.get(owner.id),
      nameOf(fn),
      simple ? { fn, arity: params.length - Number(implicit) } : null,
    );
  }
  function shadows(fn, name) {
    if (language === "java") return false;
    if (!shadowed.has(fn.id)) {
      const names = new Set();
      for (const p of parameters(fn))
        names.add(
          (
            field(p, "declarator") ||
            field(p, "name") ||
            p.namedChild(0) ||
            p
          ).text.replace(/^[&*]+/, ""),
        );
      for (const n of fn.descendantsOfType([
        "assignment",
        "declaration",
        "for_statement",
        "for_in_clause",
        "named_expression",
        "import_statement",
        "import_from_statement",
      ])) {
        const declarator = field(n, "declarator");
        const lhs =
          field(n, "left") ||
          field(declarator, "declarator") ||
          declarator ||
          field(n, "name");
        if (lhs || n.type.startsWith("import"))
          for (const id of (lhs || n).text.match(/[A-Za-z_]\w*/g) || [])
            names.add(id);
      }
      shadowed.set(fn.id, names);
    }
    return shadowed.get(fn.id).has(name);
  }
  return (fn, site, name, method) => {
    for (let owner = fn; owner; owner = owner.parent) {
      if (!method && functions.includes(owner.type) && shadows(owner, name))
        return null;
      const isClass = [
        "class_definition",
        "class_body",
        "field_declaration_list",
      ].includes(owner.type);
      if ((method && !isClass) || (python && !method && isClass)) continue;
      const table = owners.get(owner.id);
      if (table?.has(name)) return table.get(name);
      if (method) break;
    }
  };
}
module.exports = { jsBindings, nativeBindings };
