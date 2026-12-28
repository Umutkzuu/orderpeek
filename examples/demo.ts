function pairs(values: number[]) {
  const result: number[][] = [];
  for (const a of values) {
    for (const b of values) {
      result.push([a, b]);
    }
  }
  return result;
}

function powers(n: number) {
  let count = 0;
  for (let i = 1; i < n; i *= 2) count++;
  return count;
}

function doubles(values: number[]) {
  return values.map((value) => value * 2);
}
