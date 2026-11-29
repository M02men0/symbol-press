import { z } from 'zod';
import { isPlotExpression } from '../src/plot-expression.js';
import { axisLayouts, coordinate, graphBoundsError, graphSource, legendPlacements, textLabel } from '../src/graph-source.js';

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
    type: z.literal('square-wave'), amplitude: z.number().positive(), period: z.number().positive(),
    terms: z.number().int().min(0).max(32), ...style,
  }),
  z.object({
    type: z.enum(['line', 'scatter', 'bar']), points: z.array(point).min(1).max(100), ...style,
  }),
]);
const graph = z.object({
  kind: z.literal('graph'), title: label, xLabel: label, yLabel: label,
  axisLayout: z.enum(axisLayouts).default('box'),
  legend: z.enum(legendPlacements).default('auto'),
  xMin: z.number(), xMax: z.number(), yMin: z.number(), yMax: z.number(), grid: z.boolean(),
  xTicks: z.array(z.object({ value: z.number(), label })).max(24),
  series: z.array(series).min(1).max(8),
}).refine(graph => !graphBoundsError(graph));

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
