export const axisLayouts = ['box', 'middle', 'left', 'right', 'none'];
export const legendPlacements = ['auto', 'below', 'right', 'none'];

export function axisBoundsError({ xMin, xMax, yMin, yMax }) {
  if (xMin !== undefined && xMax !== undefined && xMin >= xMax) return 'X minimum must be less than X maximum.';
  if (yMin !== undefined && yMax !== undefined && yMin >= yMax) return 'Y minimum must be less than Y maximum.';
  return '';
}

export function graphBoundsError(graph) {
  const error = axisBoundsError(graph);
  if (error) return error;
  for (const plot of graph.series) {
    if (plot.type === 'square-wave' &&
        ((graph.xMax - graph.xMin) / plot.period > 40 ||
          Math.max(Math.abs(graph.xMin), Math.abs(graph.xMax)) / plot.period >= 1e9)) {
      return 'Choose an X range closer to the origin that spans at most 40 square-wave periods.';
    }
  }
  return '';
}

export function axisOptions({ axisLayout = 'box', xLabel, yLabel, xMin, xMax, yMin, yMax }, formatLabel = textLabel) {
  const limits = { xmin: xMin, xmax: xMax, ymin: yMin, ymax: yMax };
  const bounds = Object.entries(limits).filter(([, value]) => value !== undefined).map(([key, value]) => `${key}=${value}`);
  return [
    `axis lines=${axisLayout}`,
    `xlabel={${formatLabel(xLabel)}}, ylabel={${formatLabel(yLabel)}}`,
    ...(bounds.length ? [bounds.join(', ')] : []),
  ];
}

// Keep model-supplied labels literal in TikZ. Only the equation renderer receives raw math TeX.
const escapes = {
  '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '%': '\\%', '$': '\\$',
  '#': '\\#', '&': '\\&', '_': '\\_', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
};
const greek = {
  α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta',
  ι: 'iota', κ: 'kappa', λ: 'lambda', μ: 'mu', ν: 'nu', ξ: 'xi', π: 'pi', ρ: 'rho', σ: 'sigma',
  τ: 'tau', υ: 'upsilon', φ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega', Γ: 'Gamma', Δ: 'Delta',
  Θ: 'Theta', Λ: 'Lambda', Ξ: 'Xi', Π: 'Pi', Σ: 'Sigma', Υ: 'Upsilon', Φ: 'Phi', Ψ: 'Psi', Ω: 'Omega',
};

export function textLabel(value) {
  // Some generated labels contain a short JSON Unicode escape followed by its final hex digits.
  const text = value.replace(/\u0003([\da-f]{2})/gi, (_, hex) => {
    const letter = String.fromCodePoint(0x300 + Number.parseInt(hex, 16));
    return greek[letter] ? letter : '';
  }).replace(/\s+/g, ' ').replace(/\p{Cc}/gu, '');
  return Array.from(text, char => {
    if (greek[char]) return '\\ensuremath{\\' + greek[char] + '}';
    if ('−–—'.includes(char)) return '-';
    return escapes[char] ?? char;
  }).join('');
}

export function coordinate({ x, y }) {
  return `(${x},${y})`;
}

function squareWavePoints({ amplitude, period, terms }, xMin, xMax) {
  const start = xMin / period;
  const end = xMax / period;
  if (terms === 0) {
    const points = [];
    let y = Math.floor(2 * start) % 2 === 0 ? amplitude : -amplitude;
    points.push({ x: xMin, y });
    for (let halfCycle = Math.floor(2 * start) + 1; halfCycle < 2 * end; halfCycle++) {
      const x = halfCycle * period / 2;
      points.push({ x, y }, { x, y: -y });
      y = -y;
    }
    return [...points, { x: xMax, y }];
  }

  // A square wave's partial sum uses only odd sine harmonics.
  const steps = Math.min(1600, Math.max(160, Math.ceil(16 * (2 * terms - 1) * (end - start))));
  return Array.from({ length: steps + 1 }, (_, index) => {
    const x = xMin + (xMax - xMin) * index / steps;
    const phase = 2 * Math.PI * (x / period % 1);
    let sum = 0;
    for (let k = 0; k < terms; k++) {
      const harmonic = 2 * k + 1;
      sum += Math.sin(harmonic * phase) / harmonic;
    }
    return { x: Number(x.toPrecision(12)), y: Number((amplitude * (4 * sum / Math.PI)).toPrecision(12)) };
  });
}

export function legendOptions({ legend = 'auto', axisLayout = 'box', yMin, yMax }, labels) {
  const entries = labels.filter(Boolean);
  if (legend === 'none' || !entries.length) return [];

  if (legend === 'right') {
    const gap = axisLayout === 'right' ? 36 : 10;
    return [
      'legend columns=1, legend cell align=left',
      `legend style={at={(axis description cs:1,0.5)}, anchor=west, xshift=${gap}pt, draw=none, fill=none}`,
    ];
  }

  // Reserve space for tick labels when the x-axis is at or near the bottom.
  const bottomLabels = axisLayout === 'box' || axisLayout === 'left' ||
    (axisLayout === 'middle' && (yMin === undefined || yMax === undefined || yMin + 0.15 * (yMax - yMin) > 0));
  const gap = bottomLabels ? 28 : 8;
  const columns = entries.every(label => label.length <= 24) ? 2 : 1;
  return [
    `legend columns=${columns}, legend cell align=left`,
    `legend style={at={(axis description cs:0.5,0)}, anchor=north, yshift=-${gap}pt, draw=none, fill=none}`,
  ];
}

function seriesLegendLabel(plot, index, legend) {
  if (legend === 'none') return '';
  if (plot.label || legend === 'auto') return plot.label;
  return plot.type === 'function' ? `y = ${plot.expression}` : `Series ${index + 1}`;
}

export function graphSource(drawing) {
  const { xMin, xMax, xTicks, legend = 'auto' } = drawing;
  const legendLabels = drawing.series.map((plot, index) => seriesLegendLabel(plot, index, legend));
  const options = [
    'width=9cm, height=5.5cm, enlargelimits=false',
    ...axisOptions(drawing),
    ...legendOptions(drawing, legendLabels),
    `domain=${xMin}:${xMax}, samples=161, trig format plots=rad, unbounded coords=jump`,
    `grid=${drawing.grid ? 'major' : 'none'}, title={${textLabel(drawing.title)}}`,
  ];
  if (xTicks.length) {
    options.push(`xtick={${xTicks.map(tick => tick.value).join(',')}}`,
      `xticklabels={${xTicks.map(tick => `{${textLabel(tick.label)}}`).join(',')}}`);
  }
  const commands = drawing.series.map((plot, index) => {
    const styles = { function: 'no marks', 'square-wave': 'no marks', line: 'no marks', scatter: 'only marks, mark=*', bar: 'ybar' };
    const plotStyle = [styles[plot.type], 'thick', plot.color, plot.stroke];
    if (plot.type === 'bar') plotStyle.push(`fill=${plot.color}, fill opacity=0.4`);
    const label = legendLabels[index];
    if (!label && (legend !== 'none' || !plot.label)) plotStyle.push('forget plot');
    const points = plot.type === 'square-wave' ? squareWavePoints(plot, xMin, xMax) : plot.points;
    const data = plot.type === 'function' ? `{${plot.expression}}` : `coordinates {${points.map(coordinate).join(' ')}}`;
    const entry = label ? `\n    \\addlegendentry{${textLabel(label)}}` : '';
    return `    \\addplot[${plotStyle.join(', ')}] ${data};${entry}`;
  });
  return `\\begin{tikzpicture}
  \\begin{axis}[
    ${options.join(',\n    ')}
  ]
${commands.join('\n')}
  \\end{axis}
\\end{tikzpicture}`;
}
