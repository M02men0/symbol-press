const names = new Set([
  'x', 'pi', 'e', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt',
  'abs', 'exp', 'ln', 'log10', 'floor', 'ceil', 'min', 'max',
]);

// Only numeric PGF math goes inside the generated \addplot expression.
export function isPlotExpression(value) {
  const tokens = value.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z][A-Za-z0-9]*|[^ \t]/g) ?? [];
  return tokens.length > 0 && !value.includes('^^') && tokens.every(token =>
    names.has(token) || /^[\d.]/.test(token) || /^[()+*/^,-]$/.test(token));
}
