import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagramLabels, editDiagramLabels } from '../src/diagram-source.js';
import { presetGroups } from '../src/presets.js';

test('diagram label editing preserves node placement, math formatting and component options', () => {
  const source = presetGroups.diagram.Circuits['RC low-pass filter'];
  const labels = diagramLabels(source);
  assert.deepEqual(labels.map(label => label.value), ['$V_{in}$', '$R$', '$V_{out}$', '$C$']);
  const edited = editDiagramLabels(source, labels, ['$V_{in}$', '$R_{filter}$', '$V_o$', '$C$']);
  assert.ok(edited.includes(String.raw`to[R, l={$R_{filter}$}, o-] (2.6,2)`));
  assert.ok(edited.includes(String.raw`node[right] {$V_o$}`));
  assert.ok(edited.includes(String.raw`to[C, l_=$C$]`));
  assert.deepEqual(diagramLabels(edited).map(label => label.value), ['$V_{in}$', '$R_{filter}$', '$V_o$', '$C$']);
});

test('custom diagrams skip commented labels and preserve braced options and nested label text', () => {
  const source = String.raw`\begin{tikzpicture}
  % \node {commented};
  \node[draw, label={[red]above:{Power}}] (A) at (0,0) {$V_{\mathrm{out}}$};
  \draw (A) to[R, l_=Gain 50\%, o-o] (2,0) node[right] {Ready};
\end{tikzpicture}`;
  const labels = diagramLabels(source);
  assert.deepEqual(labels.map(label => label.value), ['Power', String.raw`$V_{\mathrm{out}}$`, String.raw`Gain 50\%`, 'Ready']);
  const edited = editDiagramLabels(source, labels, ['Input', '$V_o$', 'Gain 1, 2', '']);
  assert.ok(edited.includes('label={[red]above:{Input}}'));
  assert.ok(edited.includes('to[R, l_={Gain 1, 2}, o-o]'));
  assert.ok(edited.includes('node[right] {}'));
  assert.ok(edited.includes(String.raw`% \node {commented};`));
});
