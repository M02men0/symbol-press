import { createAxisFields } from './axis-fields.js';
import { createDiagramLabelFields } from './diagram-label-fields.js';
import { circuitSource } from './diagram-source.js';
import { graphBoundsError, graphSource } from './graph-source.js';

export function createAiEditor({ prepareDrawing, displayDrawing, resetPreview }) {
  const byId = id => document.getElementById(id);
  const form = byId('ai-form');
  const prompt = byId('ai-prompt');
  const submit = byId('ai-submit');
  const newButton = byId('ai-new');
  const history = byId('ai-history');
  const feedback = byId('ai-feedback');
  const settingsForm = byId('ai-settings-form');
  const settingsFeedback = byId('ai-settings-feedback');
  const axisFieldset = settingsForm.querySelector('[data-axis-fields]');
  const diagramFieldset = settingsForm.querySelector('[data-ai-diagram-fields]');
  const settingsSubmit = settingsForm.querySelector('button[type="submit"]');
  const axes = createAxisFields(settingsForm);
  const diagramLabels = createDiagramLabelFields(settingsForm, 90);
  const recentRequests = [];
  let active = false;
  let current = null;
  let pending = null;

  function syncForm() {
    prompt.readOnly = Boolean(pending);
    submit.disabled = Boolean(pending) || !prompt.value.trim();
    submit.textContent = pending ? 'Working…' : current ? 'Apply edit' : 'Generate';
    byId('ai-prompt-label').textContent = current ? 'Describe an edit' : 'Describe a symbol or graph';
    prompt.placeholder = current ? 'What would you like to change?' : 'A sine wave from −2π to 2π with a dashed red line.';
    byId('ai-examples').hidden = Boolean(current || pending);
    byId('ai-source').hidden = !current;
    history.hidden = !current;
    newButton.hidden = !current && !pending;
    const isGraph = current?.mode === 'graph';
    const isDiagram = current?.mode === 'diagram';
    settingsForm.hidden = !active || (!isGraph && !isDiagram);
    axisFieldset.hidden = !isGraph;
    axes.disabled = !isGraph || Boolean(pending);
    diagramFieldset.hidden = !isDiagram;
    diagramFieldset.disabled = !isDiagram || Boolean(pending);
    settingsSubmit.disabled = Boolean(pending);
    settingsSubmit.textContent = isDiagram ? 'Apply labels' : 'Apply settings';
  }

  function report(message = '', error = false) {
    feedback.textContent = message;
    feedback.classList.toggle('error', error);
  }

  function reportSettings(message = '', error = false) {
    settingsFeedback.textContent = message;
    settingsFeedback.classList.toggle('graph-error', error);
    settingsFeedback.hidden = !message;
  }

  function showDrawing(prepared, candidate) {
    current = candidate;
    displayDrawing(prepared, candidate);
    byId('ai-latex').textContent = candidate.source;
    if (candidate.mode === 'graph') axes.set(candidate.drawing);
    if (candidate.mode === 'diagram') {
      diagramLabels.set(candidate.drawing.parts.map(({ component, label }, index) => ({
        name: component[0].toUpperCase() + component.slice(1) + ' ' + (index + 1),
        value: label,
      })));
    }
  }

  function cancel() {
    pending?.abort();
    pending = null;
    report();
    reportSettings();
    syncForm();
  }

  function addTurn(request, description) {
    const entry = document.createElement('li');
    const summary = document.createElement('p');
    summary.textContent = description;
    entry.append(document.createTextNode(request), summary);
    history.append(entry);
    history.scrollTop = history.scrollHeight;
    recentRequests.push(request);
    if (recentRequests.length > 4) recentRequests.shift();
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const request = prompt.value.trim();
    if (!request || pending) return;
    const job = new AbortController();
    pending = job;
    syncForm();
    report(current ? 'Applying your edit…' : 'Creating your drawing…');
    reportSettings();
    try {
      const response = await fetch('/api/draw', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: job.signal,
        body: JSON.stringify({ prompt: request, current: current?.drawing ?? null, recentRequests }),
      });
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('AI mode needs the drawing service. Open the Vercel deployment or run vercel dev.');
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'The AI request failed. Try again.');
      if (pending !== job) return;
      const candidate = { ...result, mode: result.drawing.kind };
      report('Rendering your drawing…');
      let prepared;
      try {
        prepared = await prepareDrawing(candidate);
      } catch {
        throw new Error('The drawing could not be rendered. Rephrase the request and try again.');
      }
      if (pending !== job) return;

      showDrawing(prepared, candidate);
      addTurn(request, candidate.description);
      prompt.value = '';
      report('Drawing ready.');
    } catch (error) {
      if (pending === job) {
        report(error instanceof TypeError ? 'Could not reach the drawing service. Try again.' : error.message, true);
      }
    } finally {
      if (pending === job) {
        pending = null;
        syncForm();
      }
    }
  });

  settingsForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || settingsForm.hidden) return;
    const isGraph = current.mode === 'graph';
    const drawing = { ...current.drawing };
    if (isGraph) {
      Object.assign(drawing, axes.read());
    } else {
      const labels = diagramLabels.read();
      drawing.parts = drawing.parts.map((part, index) => ({ ...part, label: labels[index] }));
    }
    const error = isGraph ? graphBoundsError(drawing) : '';
    if (error) {
      reportSettings(error, true);
      return;
    }

    const job = new AbortController();
    pending = job;
    syncForm();
    reportSettings(isGraph ? 'Updating graph settings…' : 'Updating diagram labels…');
    try {
      const candidate = { ...current, drawing, source: isGraph ? graphSource(drawing) : circuitSource(drawing) };
      const prepared = await prepareDrawing(candidate);
      if (pending !== job) return;
      showDrawing(prepared, candidate);
      report();
      reportSettings(isGraph ? 'Graph settings updated.' : 'Diagram labels updated.');
    } catch {
      if (pending === job) reportSettings('The drawing could not render with these settings.', true);
    } finally {
      if (pending === job) {
        pending = null;
        syncForm();
      }
    }
  });

  newButton.addEventListener('click', () => {
    cancel();
    current = null;
    recentRequests.length = 0;
    history.replaceChildren();
    byId('ai-latex').textContent = '';
    byId('ai-source').open = false;
    prompt.value = '';
    syncForm();
    resetPreview();
    prompt.focus();
  });
  for (const button of form.querySelectorAll('[data-example]')) {
    button.addEventListener('click', () => {
      prompt.value = button.dataset.example;
      syncForm();
      prompt.focus();
    });
  }
  prompt.addEventListener('input', syncForm);
  prompt.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  return {
    get current() { return current; },
    setActive(value) {
      if (active === value) return;
      active = value;
      if (active) syncForm();
      else cancel();
    },
  };
}
