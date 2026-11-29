import { coordinate, textLabel } from './graph-source.js';

export const bipoles = {
  resistor: 'R', capacitor: 'C', inductor: 'L', diode: 'D', led: 'led', battery: 'battery1',
  'voltage source': 'V', 'current source': 'I', switch: 'normal open switch', wire: 'short',
};
export const nodes = ['ground', 'nmos', 'pmos', 'npn', 'pnp', 'op amp'];

export function circuitSource(drawing) {
  const commands = drawing.parts.map(part => {
    const name = textLabel(part.label);
    if ('from' in part) {
      const options = bipoles[part.component] + (name ? `, l={${name}}` : '');
      return `  \\draw ${coordinate(part.from)} to[${options}] ${coordinate(part.to)};`;
    }
    const labelOption = name ? `, label=right:{${name}}` : '';
    return `  \\node[${part.component}, rotate=${part.rotation}${labelOption}] at ${coordinate(part.at)} {};`;
  });
  return `\\begin{circuitikz}[american, thick]\n${commands.join('\n')}\n\\end{circuitikz}`;
}

// Preserve source offsets while masking TeX comments and escaped delimiters.
const skipSyntax = /\\[\\{}%[\](),$]|%[^\r\n]*/g;
const pair = { '{': '}', '[': ']', '(': ')' };

function endOfGroup(text, start) {
  const open = text[start];
  let depth = 1;
  for (let i = start + 1; i < text.length; i++) {
    const char = text[i];
    if (char === open) depth++;
    else if (char === pair[open] && --depth === 0) return i;
    else if (char === '{') {
      i = endOfGroup(text, i);
      if (i < 0) break;
    }
  }
  return -1;
}

export function diagramLabels(source) {
  const text = source.replace(skipSyntax, token => (token.startsWith('%') ? ' ' : '_').repeat(token.length));
  const labels = [];

  function addLabel(start, end, wrap = false) {
    const value = source.slice(start, end).trim().replace(/\s*[\r\n]\s*/g, ' ');
    if (value) labels.push({ start, end, value, wrap });
  }

  function option(start, end) {
    const match = /^\s*(l[_^]?|label)\s*=\s*/.exec(text.slice(start, end));
    if (!match) return;
    start += match[0].length;
    while (start < end && /\s/.test(text[end - 1])) end--;
    let wrap = true;
    if (text[start] === '{' && endOfGroup(text, start) === end - 1) {
      start++;
      end--;
      wrap = false;
    }
    if (match[1] === 'label') {
      const position = /^(?:\[[^\]]*\])?[^{}:]*:/.exec(text.slice(start, end));
      start += position?.[0].length ?? 0;
      if (text[start] === '{' && endOfGroup(text, start) === end - 1) {
        start++;
        end--;
        wrap = false;
      }
    }
    addLabel(start, end, wrap);
  }

  function options(start, end) {
    let item = start + 1;
    let math = false;
    for (let i = item; i < end; i++) {
      if (text[i] === '$') math = !math;
      if (text[i] in pair) {
        const close = endOfGroup(text, i);
        if (close >= 0 && close < end) i = close;
      } else if (text[i] === ',' && !math) {
        option(item, i);
        item = i + 1;
      }
    }
    option(item, end);
  }

  let consumed = 0;
  for (const match of text.matchAll(/\\node\b|(?<![\w\\])node(?=\s*(?:\[|\(|\{|at\b))|\[/g)) {
    let start = match.index;
    if (start < consumed) continue;

    if (text[start] === '[') {
      const end = endOfGroup(text, start);
      if (end < 0) continue;
      options(start, end);
      consumed = end + 1;
      continue;
    }

    start += match[0].length;
    while (start < text.length) {
      const next = /^(?:\s|at(?=\s*\())*/.exec(text.slice(start))[0];
      start += next.length;
      const char = text[start];
      if (!(char in pair)) break;
      const end = endOfGroup(text, start);
      if (end < 0) break;
      if (char === '[') options(start, end);
      if (char === '{') addLabel(start + 1, end);
      start = end + 1;
      if (char === '{') break;
    }
    consumed = start;
  }
  return labels;
}

export function editDiagramLabels(source, labels, values) {
  for (let i = labels.length - 1; i >= 0; i--) {
    const { start, end, value, wrap } = labels[i];
    if (values[i] === value) continue;
    const replacement = wrap ? '{' + values[i] + '}' : values[i];
    source = source.slice(0, start) + replacement + source.slice(end);
  }
  return source;
}
