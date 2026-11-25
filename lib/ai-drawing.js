import { z } from 'zod';
import { isPlotExpression } from '../src/plot-expression.js';

const label = z.string().trim().max(90);
const point = z.object({ x: z.number(), y: z.number() });
const style = {
  label,
  color: z.enum(['black', 'blue', 'red', 'teal', 'orange', 'purple', 'green', 'gray', 'magenta']),
  stroke: z.enum(['solid', 'dashed', 'dotted']),
};
const series = z.union([
  z.object({
    type: z.literal('function'), expression: z.string().max(200).refine(isPlotExpression), ...style,
  }),
  z.object({
    type: z.enum(['line', 'scatter', 'bar']), points: z.array(point).min(1).max(100), ...style,
  }),
]);
const graph = z.object({
  kind: z.literal('graph'), title: label, xLabel: label, yLabel: label,
  xMin: z.number(), xMax: z.number(), yMin: z.number(), yMax: z.number(), grid: z.boolean(),
  xTicks: z.array(z.object({ value: z.number(), label })).max(24),
  series: z.array(series).min(1).max(8),
}).refine(g => g.xMin < g.xMax && g.yMin < g.yMax);

const bipoles = {
  resistor: 'R', capacitor: 'C', inductor: 'L', diode: 'D', led: 'led', battery: 'battery1',
  'voltage source': 'V', 'current source': 'I', switch: 'normal open switch', wire: 'short',
};
const nodes = ['ground', 'nmos', 'pmos', 'npn', 'pnp', 'op amp'];
const circuit = z.object({
  kind: z.literal('diagram'),
  parts: z.array(z.union([
    z.object({ component: z.enum(Object.keys(bipoles)), from: point, to: point, label }),
    z.object({ component: z.enum(nodes), at: point, rotation: z.enum(['0', '90', '180', '270']), label }),
  ])).min(1).max(32),
});
const equation = z.object({
  kind: z.literal('equation'),
  latex: z.string().trim().min(1).max(3500),
});
export const drawingSchema = z.union([equation, graph, circuit]);
export const resultSchema = z.object({
  description: z.string().trim().min(1).max(240),
  drawing: drawingSchema,
});

// Keep model-supplied labels literal in TikZ. Only the equation renderer receives raw math TeX.
const escapes = {
  '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '%': '\\%', '$': '\\$',
  '#': '\\#', '&': '\\&', '_': '\\_', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
};
function textLabel(value) {
  return value.replace(/\s+/g, ' ').replace(/[\\{}%$#&_~^]/g, char => escapes[char]);
}

function coordinate({ x, y }) {
  return `(${x},${y})`;
}

function graphSource(drawing) {
  const { xMin, xMax, yMin, yMax, xTicks } = drawing;
  const options = [
    'width=9cm, height=5.5cm, axis lines=box, enlargelimits=false',
    `xmin=${xMin}, xmax=${xMax}, ymin=${yMin}, ymax=${yMax}`,
    `domain=${xMin}:${xMax}, samples=161, trig format plots=rad, unbounded coords=jump`,
    `grid=${drawing.grid ? 'major' : 'none'}, title={${textLabel(drawing.title)}}`,
    `xlabel={${textLabel(drawing.xLabel)}}, ylabel={${textLabel(drawing.yLabel)}}`,
  ];
  if (xTicks.length) {
    options.push(`xtick={${xTicks.map(tick => tick.value).join(',')}}`,
      `xticklabels={${xTicks.map(tick => `{${textLabel(tick.label)}}`).join(',')}}`);
  }
  const commands = drawing.series.map(plot => {
    const styles = { function: 'no marks', line: 'no marks', scatter: 'only marks, mark=*', bar: 'ybar' };
    const plotStyle = [styles[plot.type], 'thick', plot.color, plot.stroke];
    if (plot.type === 'bar') plotStyle.push(`fill=${plot.color}, fill opacity=0.4`);
    if (!plot.label) plotStyle.push('forget plot');
    const data = plot.type === 'function' ? `{${plot.expression}}` : `coordinates {${plot.points.map(coordinate).join(' ')}}`;
    const legend = plot.label ? `\n    \\addlegendentry{${textLabel(plot.label)}}` : '';
    return `    \\addplot[${plotStyle.join(', ')}] ${data};${legend}`;
  });
  return `\\begin{tikzpicture}
  \\begin{axis}[
    ${options.join(',\n    ')}
  ]
${commands.join('\n')}
  \\end{axis}
\\end{tikzpicture}`;
}

function circuitSource(drawing) {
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

export function drawingSource(drawing) {
  if (drawing.kind === 'graph') return graphSource(drawing);
  if (drawing.kind === 'diagram') return circuitSource(drawing);
  return drawing.latex;
}
