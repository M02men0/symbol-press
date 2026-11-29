import { z } from 'zod';
import { bipoles, circuitSource, nodes } from '../src/diagram-source.js';
import { isPlotExpression } from '../src/plot-expression.js';
import { axisLayouts, graphBoundsError, graphSource, legendPlacements } from '../src/graph-source.js';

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

export function drawingSource(drawing) {
  if (drawing.kind === 'graph') return graphSource(drawing);
  if (drawing.kind === 'diagram') return circuitSource(drawing);
  return drawing.latex;
}
