"use strict";
const field = (n, k) => n?.childForFieldName(k);
function kind(text) {
  if (
    /^(?:new\s+)?(?:java\.util\.|typing\.|std::)?(?:HashSet|HashMap|LinkedHashSet|LinkedHashMap|unordered_map|unordered_set|dict|set|Dict|Set\b(?=\[))\b/.test(
      text,
    ) &&
    !/^std::set\b/.test(text)
  )
    return "hash";
  if (
    /^(?:new\s+)?(?:java\.util\.|std::)?(?:TreeSet|TreeMap|set|map)\b/.test(
      text,
    )
  )
    return "tree";
  if (
    /^(?:new\s+)?(?:ArrayList|List|list|vector)\b/.test(text) ||
    text.startsWith("[")
  )
    return "list";
}
function collections(params, language) {
  const types = new Map();
  const learn = (n) => {
    let id, value;
    if (n.type === "assignment") {
      const left = field(n, "left"),
        right = field(n, "right");
      if (left?.type !== "identifier") return;
      id = left.text;
      value = [
        "dictionary",
        "set",
        "dictionary_comprehension",
        "set_comprehension",
      ].includes(right?.type)
        ? "hash"
        : types.get(right?.text) || kind(right?.text || "");
    } else if (n.type === "variable_declarator") {
      id = field(n, "name")?.text;
      value =
        kind(field(n, "value")?.text || "") ||
        kind(field(n.parent, "type")?.text || "");
    } else if (n.type === "declaration" || n.type === "parameter_declaration") {
      id = field(n, "declarator")
        ?.text.replace(/^[&*]+/, "")
        .trim();
      const type = field(n, "type")?.text;
      value =
        type === "set" || type?.startsWith("set<") ? "tree" : kind(type || "");
    } else if (["typed_parameter", "formal_parameter"].includes(n.type)) {
      id = (field(n, "name") || n.namedChild(0))?.text;
      value = kind(field(n, "type")?.text || "");
    } else if (n.type === "assignment_expression") {
      id = field(n, "left")?.text;
      value = kind(field(n, "right")?.text || "");
    }
    if (id && /^\w+$/.test(id)) {
      let parent = n.parent;
      while (
        parent &&
        ![
          "function_definition",
          "method_declaration",
          "constructor_declaration",
        ].includes(parent.type)
      ) {
        if (
          [
            "if_statement",
            "for_statement",
            "while_statement",
            "try_statement",
            "else_clause",
          ].includes(parent.type) &&
          types.get(id) !== value
        ) {
          value = "ambiguous";
          break;
        }
        parent = parent.parent;
      }
      types.set(id, value);
    }
  };
  params.forEach(learn);
  return {
    learn,
    get: (n) =>
      n?.type === "identifier" ? types.get(n.text) : kind(n?.text || ""),
  };
}
function cacheMode(fn) {
  if (fn.parent?.type !== "decorated_definition") return;
  for (const d of fn.parent.namedChildren.filter(
    (n) => n.type === "decorator",
  )) {
    const text = d.text.replace(/\s+/g, "").replace(/^@functools\./, "@");
    if (
      text === "@cache" ||
      /^@lru_cache(?:\((?:maxsize=)?None(?:,typed=(?:True|False))?\))?$/.test(
        text,
      ) ||
      text === "@lru_cache()"
    )
      return "memo";
    if (text.startsWith("@lru_cache(")) return "bounded";
  }
}
module.exports = { collections, cacheMode };
