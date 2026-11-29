import { createAiEditor } from './ai-editor.js';
import { createAxisFields } from './axis-fields.js';
import { createDiagramLabelFields } from './diagram-label-fields.js';
import { diagramLabels, editDiagramLabels } from './diagram-source.js';
import { axisBoundsError, axisOptions, graphBoundsError, graphSource, legendOptions, textLabel } from './graph-source.js';
import { isPlotExpression } from './plot-expression.js';
import { presetGroups } from './presets.js';

const modes = {
  diagram: { language: 'TikZ / CircuiTikZ', progress: 'Compiling diagram…', render: value => renderTikz(value, 'circuitikz', 'TikZ or CircuiTikZ') },
  equation: { language: 'MathJax', progress: 'Typesetting equation…', render: renderEquation },
  graph: { language: 'PGFPlots', progress: 'Compiling graph…', render: value => renderTikz(value, 'pgfplots', 'PGFPlots') },
};

const byId = id => document.getElementById(id);
const source = byId('source');
const functionForm = byId('function-form');
const functionError = byId('function-error');
const graphSettingsForm = byId('graph-settings-form');
const graphSettingsError = byId('graph-settings-error');
const graphAxes = createAxisFields(graphSettingsForm);
const diagramForm = byId('diagram-label-form');
const diagramFields = createDiagramLabelFields(diagramForm);
let labelEdits = [];
let graphPreset;
let availablePresets;
const lines = byId('line-numbers');
const preset = byId('preset');
const stage = byId('stage');
const preview = byId('preview');
const message = byId('preview-message');
const dimensions = byId('dimensions');
const scale = byId('scale');
const status = byId('status');
const host = byId('render-host');
const renderButton = byId('render');
const copyButton = byId('copy');
const pngButton = byId('download-png');
const svgButton = byId('download-svg');
const modeButtons = document.querySelectorAll('[data-mode]');
const inkButtons = document.querySelectorAll('[data-ink]');
const drafts = {};
const svgNS = 'http://www.w3.org/2000/svg';
const vendor = new URL('vendor/', document.baseURI);
const fontCache = new Map();
let diagramEngine;
let equationEngine;
let mode;
let ink = 'dark';
let renderId = 0;
let vector;
let renderedSource;
let output;
let displayURL;
const aiEditor = createAiEditor({
  prepareDrawing, resetPreview: render,
  displayDrawing(prepared, drawing) {
    ++renderId;
    presentDrawing(prepared, drawing);
    say();
  },
});

function manualGraphSource(settings, expression) {
  if (graphPreset.series) return graphSource({ ...graphPreset, ...settings });
  const options = ['width=9cm, height=5.5cm', ...axisOptions(settings, label =>
    label === 'x' || label === 'y' ? `$${label}$` : textLabel(label))];
  let plot = graphPreset.plot;
  if (graphPreset.expression) {
    options.push('samples=201, trig format plots=rad, enlargelimits=false, unbounded coords=jump',
      `domain=${settings.xMin}:${settings.xMax}`);
    plot = String.raw`\addplot[black, thick, no marks] {${expression}};`;
  } else {
    options.push(
      `enlarge x limits=${settings.xMin === undefined && settings.xMax === undefined ? graphPreset.xPadding : 'false'}`,
      `enlarge y limits=${settings.yMin === undefined && settings.yMax === undefined ? graphPreset.yPadding : 'false'}`,
      ...graphPreset.options,
    );
  }
  options.push(settings.grid ? 'grid=major' : 'grid=none');
  if (settings.legend === 'below' || settings.legend === 'right') {
    const label = graphPreset.expression ? `y = ${expression}` : graphPreset.yLabel || 'Series 1';
    options.push(...legendOptions(settings, [label]));
    plot += `\n    \\addlegendentry{${textLabel(label)}}`;
  }
  return String.raw`\begin{tikzpicture}
  \begin{axis}[
    ${options.join(',\n    ')}
  ]
    ${plot}
  \end{axis}
\end{tikzpicture}`;
}

function loadPreset(name) {
  const selected = availablePresets[name];
  if (mode !== 'graph') {
    source.value = selected;
    if (mode === 'diagram') syncDiagramLabels();
    return;
  }

  graphPreset = selected;
  const input = functionForm.elements.expression;
  byId('function-entry').hidden = !selected.expression;
  input.disabled = !selected.expression;
  input.value = selected.expression ?? '';
  graphAxes.set(selected, Boolean(selected.expression || selected.series));
  byId('plot-graph').textContent = selected.action ?? 'Plot function';
  functionError.hidden = true;
  graphSettingsError.hidden = true;
  source.value = manualGraphSource(graphAxes.read(), input.value);
}

function plotGraph(event) {
  event.preventDefault();
  functionError.hidden = true;
  graphSettingsError.hidden = true;
  if (!functionForm.reportValidity() || !graphSettingsForm.reportValidity()) return;

  const settings = graphAxes.read();
  const expression = functionForm.elements.expression.value.trim().replace(/^y\s*=\s*/i, '');
  let error = graphPreset.series ? graphBoundsError({ ...graphPreset, ...settings }) : axisBoundsError(settings);
  if (graphPreset.expression && !isPlotExpression(expression)) {
    error = 'Enter a function such as x^2 - 2, 2*x + 1, or sin(x).';
  }
  if (error) {
    const feedback = event.currentTarget === functionForm ? functionError : graphSettingsError;
    feedback.textContent = error;
    feedback.hidden = false;
    return;
  }

  source.value = manualGraphSource(settings, expression);
  preset.value = 'Custom';
  updateLineNumbers();
  render();
}

function loadScript(path) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(path, vendor);
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error('The renderer could not load. Try Render again.'));
    };
    document.head.append(script);
  });
}

function loadDiagramEngine() {
  window.TikzJaxOptions = {
    assetBaseUrl: new URL('tikzjax/', vendor).href.replace(/\/$/, ''),
    workerMode: 'direct',
    renderTimeout: 25000,
    maxRetries: 0,
    theme: { adaptiveColors: false, adaptiveFills: { enabled: false } },
  };
  return loadScript('tikzjax/tikzjax.min.js').catch(error => {
    diagramEngine = undefined;
    throw error;
  });
}

function loadEquationEngine() {
  window.MathJax = {
    startup: { typeset: false },
    loader: { load: ['ui/safe'] },
    svg: { fontCache: 'local' },
    options: { enableMenu: false },
  };
  return loadScript('mathjax/tex-svg.js').then(() => window.MathJax.startup.promise).catch(error => {
    equationEngine = undefined;
    throw error;
  });
}

async function renderTikz(value, packages, syntax) {
  diagramEngine ??= loadDiagramEngine();
  await diagramEngine;
  return new Promise((resolve, reject) => {
    const container = document.createElement('div');
    const script = document.createElement('script');
    script.type = 'text/tikz';
    script.dataset.texPackages = packages;
    script.dataset.tikzLibraries = 'arrows.meta,positioning';
    script.textContent = value;
    const failed = new Error(`Check your ${syntax} source and try again.`);
    function cleanup() {
      clearTimeout(timeout);
      observer.disconnect();
    }
    function rejectJob() {
      cleanup();
      container.remove();
      reject(failed);
    }
    const observer = new MutationObserver(() => {
      if (container.querySelector('img, .tikzjax-error')) rejectJob();
    });
    const timeout = setTimeout(rejectJob, 31000);
    observer.observe(container, { childList: true, subtree: true });
    container.addEventListener('tikzjax-load-finished', event => {
      if (event.target.namespaceURI !== svgNS || event.target.localName !== 'svg') return;
      cleanup();
      resolve({ svg: event.target, container });
    }, { once: true });
    container.append(script);
    host.append(container);
  });
}

async function renderEquation(value) {
  equationEngine ??= loadEquationEngine();
  await equationEngine;
  const tex = value.replace(/^\$\$([\s\S]+)\$\$$|^\$([^$]+)\$$|^\\\[([\s\S]+)\\\]$|^\\\(([\s\S]+)\\\)$/,
    (_match, display, inline, brackets, parentheses) => display ?? inline ?? brackets ?? parentheses);
  const container = await window.MathJax.tex2svgPromise(tex, { display: true });
  const error = container.querySelector('[data-mjx-error]');
  if (error) throw new Error(error.getAttribute('data-mjx-error'));
  container.style.fontSize = '40px';
  host.append(container);
  return { svg: container.querySelector('svg'), container };
}

function embedFont(family) {
  if (!fontCache.has(family)) {
    const promise = fetch(new URL(`tikzjax/fonts/${family}.woff2`, vendor))
      .then(response => {
        if (!response.ok) throw new Error(`The ${family} label font could not load.`);
        return response.blob();
      })
      .then(blob => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(`@font-face{font-family:${family};src:url('${reader.result}') format('woff2');}`);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      }))
      .catch(error => {
        fontCache.delete(family);
        throw error;
      });
    fontCache.set(family, promise);
  }
  return fontCache.get(family);
}

async function prepareSVG(original, usesTikz) {
  if (!original) throw new Error('This source did not produce an image.');
  const { x, y, width, height } = original.viewBox.baseVal;
  const rendered = original.getBoundingClientRect();
  if (!width || !height || !rendered.width || !rendered.height) {
    throw new Error('The drawing is empty. Add a visible symbol and render again.');
  }
  const svg = original.cloneNode(true);
  const padding = usesTikz ? 8 : 4;
  const padX = padding * width / rendered.width;
  const padY = padding * height / rendered.height;
  svg.setAttribute('viewBox', `${x - padX} ${y - padY} ${width + 2 * padX} ${height + 2 * padY}`);
  const pixelWidth = Math.ceil(rendered.width + 2 * padding);
  const pixelHeight = Math.ceil(rendered.height + 2 * padding);
  svg.setAttribute('width', pixelWidth);
  svg.setAttribute('height', pixelHeight);
  svg.removeAttribute('style');
  svg.removeAttribute('id');

  if (usesTikz) {
    const originalText = [...original.querySelectorAll('text, tspan')];
    const families = new Set();
    svg.querySelectorAll('text, tspan').forEach((node, i) => {
      const computed = getComputedStyle(originalText[i]);
      const family = computed.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      if (/^(cm|eu|la|ms|lc|line)[a-z0-9-]+$/i.test(family)) {
        node.setAttribute('font-family', family);
        node.style.fontFamily = family;
        families.add(family);
      }
      node.style.fontSize = computed.fontSize;
    });
    if (families.size) {
      const style = document.createElementNS(svgNS, 'style');
      style.textContent = (await Promise.all([...families].map(embedFont))).join('\n');
      svg.prepend(style);
    }
  }
  return { svg, width: pixelWidth, height: pixelHeight };
}

function serializeVector() {
  const svg = vector.svg.cloneNode(true);
  const color = ink === 'light' ? '#ffffff' : '#171a20';
  svg.setAttribute('color', color);
  const defaultInk = /^(?:black|#000(?:000)?|rgb\(0,\s*0,\s*0\))$/i;
  for (const node of [svg, ...svg.querySelectorAll('*')]) {
    for (const property of ['fill', 'stroke', 'color']) {
      if (defaultInk.test(node.getAttribute(property)?.trim())) node.setAttribute(property, color);
      if (defaultInk.test(node.style?.getPropertyValue(property).trim())) node.style.setProperty(property, color);
    }
  }
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' });
}

function say(text = '', error = false) {
  status.textContent = text;
  status.classList.toggle('error', error);
}

function showMessage(text) {
  preview.hidden = true;
  message.textContent = text;
  message.hidden = false;
}

function updateDimensions() {
  const ratio = Number(scale.value);
  dimensions.textContent = output ? `${output.width * ratio} × ${output.height * ratio} px` : '—';
}

function updateExportButtons() {
  for (const button of [copyButton, pngButton, svgButton]) {
    button.disabled = !output || renderedSource !== currentDrawing()?.source;
  }
}

function setOutput(blob) {
  if (displayURL) URL.revokeObjectURL(displayURL);
  output = blob && { blob, width: vector.width, height: vector.height };
  updateExportButtons();
  updateDimensions();
  if (!output) {
    displayURL = undefined;
    preview.removeAttribute('src');
    return;
  }
  displayURL = URL.createObjectURL(blob);
  preview.src = displayURL;
  preview.style.width = `${Math.min(vector.width * 2.1, 420)}px`;
  preview.hidden = false;
  message.hidden = true;
}

function currentDrawing() {
  return mode === 'ai' ? aiEditor.current : { mode, source: source.value.trim() };
}

async function prepareDrawing(drawing) {
  const result = await modes[drawing.mode].render(drawing.source);
  try {
    return await prepareSVG(result.svg, drawing.mode !== 'equation');
  } finally {
    result.container.remove();
  }
}

function presentDrawing(prepared, drawing) {
  vector = prepared;
  renderedSource = drawing.source;
  preview.alt = drawing.description || 'Rendered LaTeX';
  setOutput(serializeVector());
}

async function render() {
  const job = ++renderId;
  const drawing = currentDrawing();
  vector = undefined;
  setOutput(null);
  say();
  renderButton.disabled = false;
  if (!drawing?.source) {
    showMessage(mode === 'ai' ? 'Your AI drawing will appear here.' : 'Enter some LaTeX to get started.');
    return;
  }
  renderButton.disabled = true;
  showMessage(modes[drawing.mode].progress);
  try {
    const prepared = await prepareDrawing(drawing);
    if (job !== renderId) return;
    presentDrawing(prepared, drawing);
    if (drawing.source !== currentDrawing()?.source) say('Source changed. Render again to update the preview.');
  } catch (error) {
    if (job !== renderId) return;
    showMessage('Rendering failed');
    say(error.message || 'The renderer stopped unexpectedly. Try Render again.', true);
  } finally {
    if (job === renderId) renderButton.disabled = false;
  }
}

async function makePNG({ blob, width, height }, ratio) {
  const w = width * ratio;
  const h = height * ratio;
  if (w > 8192 || h > 8192 || w * h > 24000000) {
    throw new Error('This PNG is too large. Choose a smaller scale or download the SVG.');
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(image, 0, 0, w, h);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(png => png ? resolve(png) : reject(new Error('PNG export failed.')), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function download(blob, extension, fileMode = currentDrawing().mode) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `symbol-press-${fileMode}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function updateLineNumbers() {
  const count = source.value.split('\n').length;
  lines.textContent = Array.from({ length: count }, (_, index) => index + 1).join('\n');
  lines.scrollTop = source.scrollTop;
}

function syncDiagramLabels() {
  labelEdits = diagramLabels(source.value);
  diagramFields.set(labelEdits.map(({ value }, index) => ({ name: 'Label ' + (index + 1), value })));
  diagramForm.querySelector('[data-labels-empty]').hidden = labelEdits.length > 0;
  diagramForm.querySelector('button[type="submit"]').hidden = labelEdits.length === 0;
}

function changeMode(next) {
  if (mode === next) return;
  if (mode && mode !== 'ai') drafts[mode] = { source: source.value, preset: preset.value };
  mode = next;
  aiEditor.setActive(mode === 'ai');
  byId('source-editor').hidden = mode === 'ai';
  byId('ai-editor').hidden = mode !== 'ai';
  functionForm.hidden = mode !== 'graph';
  graphSettingsForm.hidden = mode !== 'graph';
  diagramForm.hidden = mode !== 'diagram';
  for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  if (mode === 'ai') {
    render();
    return;
  }
  byId('language').textContent = modes[mode].language;
  const groups = presetGroups[mode];
  availablePresets = Object.assign({}, ...Object.values(groups));
  preset.replaceChildren(new Option('Custom', 'Custom'), ...Object.entries(groups).map(([label, entries]) => {
    const group = document.createElement('optgroup');
    group.label = label;
    group.append(...Object.keys(entries).map(name => new Option(name, name)));
    return group;
  }));
  preset.value = drafts[mode]?.preset ?? preset.options[1].value;
  if (drafts[mode]) {
    source.value = drafts[mode].source;
    if (mode === 'diagram') syncDiagramLabels();
  } else loadPreset(preset.value);
  updateLineNumbers();
  render();
}

functionForm.addEventListener('submit', plotGraph);
graphSettingsForm.addEventListener('submit', plotGraph);
diagramForm.addEventListener('submit', event => {
  event.preventDefault();
  source.value = editDiagramLabels(source.value, labelEdits, diagramFields.read());
  source.dispatchEvent(new Event('input'));
  render();
});
for (const button of modeButtons) button.addEventListener('click', () => changeMode(button.dataset.mode));
for (const button of inkButtons) button.addEventListener('click', () => {
  ink = button.dataset.ink;
  stage.dataset.ink = ink;
  for (const choice of inkButtons) choice.setAttribute('aria-pressed', String(choice === button));
  if (vector) setOutput(serializeVector());
});
preset.addEventListener('change', () => {
  if (preset.value === 'Custom') {
    source.focus();
    return;
  }
  loadPreset(preset.value);
  updateLineNumbers();
  render();
});
source.addEventListener('input', () => {
  preset.value = 'Custom';
  if (mode === 'diagram') syncDiagramLabels();
  updateLineNumbers();
  updateExportButtons();
  if (output) say(renderedSource !== source.value.trim() ? 'Source changed. Render again to update the preview.' : '');
});
source.addEventListener('scroll', () => { lines.scrollTop = source.scrollTop; });
source.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    if (!renderButton.disabled) render();
  }
});
scale.addEventListener('change', updateDimensions);
renderButton.addEventListener('click', render);
svgButton.addEventListener('click', () => download(output.blob, 'svg'));
pngButton.addEventListener('click', async () => {
  try {
    const fileMode = currentDrawing().mode;
    download(await makePNG(output, Number(scale.value)), 'png', fileMode);
    say('PNG downloaded.');
  } catch (error) {
    say(error.message, true);
  }
});
copyButton.addEventListener('click', async () => {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    say('Clipboard access is unavailable here. Use Download PNG.', true);
    return;
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': makePNG(output, Number(scale.value)) })]);
    say('PNG copied to your clipboard.');
  } catch (error) {
    say(error.name === 'NotAllowedError' ? 'Clipboard access was blocked. Use Download PNG.' : error.message, true);
  }
});
if (/Mac|iPhone|iPad/.test(navigator.platform)) byId('modifier').textContent = '⌘';
changeMode('diagram');
