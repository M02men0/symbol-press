import assert from 'node:assert/strict';
import { test } from 'node:test';
import draw from '../api/draw.js';
import { drawingSchema, drawingSource } from '../lib/ai-drawing.js';

const line = {
  kind: 'graph', title: '', axisLayout: 'box', legend: 'auto', xLabel: 'Time (s)', yLabel: 'Amplitude', grid: true,
  xMin: -3, xMax: 3, yMin: -2, yMax: 2, xTicks: [],
  series: [{ type: 'function', expression: 'sin(x)', label: '', color: 'black', stroke: 'solid' }],
};

async function request(input) {
  const req = { method: 'POST', headers: { 'content-type': 'application/json' }, body: input };
  const res = {
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  return draw(req, res);
}

test('a follow-up sends the current drawing and returns a complete, renderable revision', async t => {
  const previousKey = process.env.AI_GATEWAY_API_KEY;
  process.env.AI_GATEWAY_API_KEY = 'test-only';
  t.after(() => {
    if (previousKey === undefined) delete process.env.AI_GATEWAY_API_KEY;
    else process.env.AI_GATEWAY_API_KEY = previousKey;
  });
  const input = { prompt: 'Make the curve dashed.', current: line, recentRequests: ['Plot sine.'] };
  const edited = { ...line, series: [{ ...line.series[0], stroke: 'dashed' }] };
  const result = { description: 'A dashed sine wave.', drawing: edited };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://ai-gateway.vercel.sh/v1/chat/completions');
    const body = JSON.parse(options.body);
    assert.deepEqual(JSON.parse(body.messages.at(-1).content), input);
    assert.equal(body.response_format.json_schema.strict, true);
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }] });
  });
  const response = await request(input);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.drawing, edited);
  assert.match(response.body.source, /dashed.*\{sin\(x\)\}/);
  assert.match(response.body.source, /xmin=-3, xmax=3, ymin=-2, ymax=2/);
});

test('invalid prompts and incomplete drawing context are rejected before calling AI', async t => {
  const gateway = t.mock.method(globalThis, 'fetch', () => { throw Error('Unexpected call'); });
  for (const input of [
    { prompt: ' ', current: null, recentRequests: [] },
    { prompt: 'make it red', current: { kind: 'graph' }, recentRequests: [] },
    { prompt: 'x'.repeat(1501), current: null, recentRequests: [] },
  ]) {
    assert.equal((await request(input)).statusCode, 400);
  }
  assert.equal(gateway.mock.callCount(), 0);
});

test('graph validation checks axis order and plot syntax before building PGFPlots source', () => {
  assert.ok(drawingSchema.safeParse(line).success);
  assert.equal(drawingSchema.safeParse({ ...line, xMax: line.xMin }).success, false);
  const series = [{ ...line.series[0], expression: 'unrecognized(x)' }];
  assert.equal(drawingSchema.safeParse({ ...line, series }).success, false);
  assert.match(drawingSource({ ...line, title: 'Gain & loss (5%)' }), /Gain \\& loss \(5\\%\)/);
});

test('axis choices and edited labels reach the renderer, with box as the legacy default', () => {
  const { axisLayout, ...legacy } = line;
  assert.equal(drawingSchema.parse(legacy).axisLayout, 'box');
  assert.match(drawingSource(legacy), /axis lines=box/);
  for (const layout of ['middle', 'left', 'right', 'none']) {
    const graph = drawingSchema.parse({ ...line, axisLayout: layout, xLabel: 'Phase π', yLabel: '' });
    const source = drawingSource(graph);
    assert.ok(source.includes('axis lines=' + layout));
    assert.ok(source.includes('xlabel={Phase \\ensuremath{\\pi}}, ylabel={}'));
  }
  assert.equal(drawingSchema.safeParse({ ...line, axisLayout: 'invalid' }).success, false);
});

test('Greek and malformed Unicode labels render as safe TeX', () => {
  const source = drawingSource({
    ...line, title: 'Phase − π',
    xTicks: [{ value: 3.14, label: '2\u0003C0' }],
  });
  assert.ok(source.includes(String.raw`title={Phase - \ensuremath{\pi}}`));
  assert.ok(source.includes(String.raw`xticklabels={{2\ensuremath{\pi}}}`));
  assert.doesNotMatch(source, /\u0003|π|−/u);
});

test('Gibbs graphs include exact square-wave jumps and computed Fourier overshoot', () => {
  const square = { type: 'square-wave', period: 2 * Math.PI, amplitude: 1, terms: 0, color: 'gray', stroke: 'dashed', label: 'Square wave' };
  const graph = drawingSchema.parse({
    ...line, series: [square, { ...square, terms: 8, color: 'blue', stroke: 'solid' }],
  });
  const source = drawingSource(graph);
  assert.match(source, /\(-3,-1\) \(0,-1\) \(0,1\) \(3,1\)/);
  const partialSum = source.split('coordinates {').at(-1).split('}')[0];
  const values = Array.from(partialSum.matchAll(/\([^,]+,([^)]+)\)/g), match => Number(match[1]));
  const peak = Math.max(...values);
  assert.ok(peak > 1.17 && peak < 1.19);
});

test('generated legends are placed below the plot when series have labels', () => {
  const sine = { ...line.series[0], label: 'sin(x)' };
  const cosine = { ...sine, expression: 'cos(x)', label: 'cos(x)' };
  const source = drawingSource({ ...line, axisLayout: 'middle', series: [sine, cosine] });
  assert.match(source, /legend columns=2/);
  assert.match(source, /axis description cs:0\.5,0\)}, anchor=north, yshift=-8pt/);
  assert.match(drawingSource({ ...line, series: [sine, cosine] }), /anchor=north, yshift=-28pt/);
  assert.match(source, /\\addlegendentry\{cos\(x\)\}/);
  assert.doesNotMatch(drawingSource(line), /legend style|addlegendentry/);
});

test('legend settings can show unlabeled series at the right or hide existing entries', () => {
  const { legend, ...legacy } = line;
  assert.equal(drawingSchema.parse(legacy).legend, 'auto');
  const right = drawingSource({ ...legacy, legend: 'right' });
  assert.match(right, /axis description cs:1,0\.5\)}, anchor=west/);
  assert.ok(right.includes(String.raw`\addlegendentry{y = sin(x)}`));

  const hidden = drawingSource({ ...line, legend: 'none', series: [{ ...line.series[0], label: 'Sine' }] });
  assert.doesNotMatch(hidden, /legend style|addlegendentry/);
  assert.match(hidden, /\{sin\(x\)\}/);
});
