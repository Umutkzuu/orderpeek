const one = [0, 0],
  linear = [1, 0],
  log = [0, 1];
const multiply = ([a, b], [c, d]) => [a + c, b + d];
const max = (a, b) =>
  a[0] === b[0] ? (a[1] >= b[1] ? a : b) : a[0] > b[0] ? a : b;
function bigO([p, q]) {
  const power = (s, x) => (x ? s + (x > 1 ? "^" + x : "") : "");
  return (
    "O(" +
    ([power("n", p), power("log", q) + (q ? " n" : "")]
      .filter(Boolean)
      .join(" ") || "1") +
    ")"
  );
}

module.exports = { one, linear, log, multiply, max, bigO };
