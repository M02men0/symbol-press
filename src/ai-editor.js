import { createAxisFields } from './axis-fields.js';
import { graphBoundsError, graphSource } from './graph-source.js';

export function createAiEditor({ prepareDrawing, displayDrawing, resetPreview }) {
  const byId = id => document.getElementById(id);
  const form = byId('ai-form');
  const prompt = byId('ai-prompt');
  const submit = byId('ai-submit');
  const newButton = byId('ai-new');
  const history = byId('ai-history');
  const feedback = byId('ai-feedback');
  const axisForm = byId('ai-axis-form');
  const axisFeedback = byId('ai-axis-feedback');
  const axes = createAxisFields(axisForm);
  const recentRequests = [];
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
    axisForm.hidden = current?.mode !== 'graph';
    axes.disabled = Boolean(pending);
  }

  function report(message = '', error = false) {
    feedback.textContent = message;
    feedback.classList.toggle('error', error);
  }

  function reportAxes(message = '', error = false) {
    axisFeedback.textContent = message;
    axisFeedback.classList.toggle('graph-error', error);
    axisFeedback.hidden = !message;
  }

  function showDrawing(prepared, candidate) {
    current = candidate;
    displayDrawing(prepared, candidate);
    byId('ai-latex').textContent = candidate.source;
    if (candidate.mode === 'graph') axes.set(candidate.drawing);
  }

  function cancel() {
    pending?.abort();
    pending = null;
    report();
    reportAxes();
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
    reportAxes();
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

  axisForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || current?.mode !== 'graph') return;
    const drawing = { ...current.drawing, ...axes.read() };
    const error = graphBoundsError(drawing);
    if (error) {
      reportAxes(error, true);
      return;
    }

    const job = new AbortController();
    pending = job;
    syncForm();
    reportAxes('Updating graph settings…');
    try {
      const candidate = { ...current, drawing, source: graphSource(drawing) };
      const prepared = await prepareDrawing(candidate);
      if (pending !== job) return;
      showDrawing(prepared, candidate);
      report();
      reportAxes('Graph settings updated.');
    } catch {
      if (pending === job) reportAxes('The graph could not render with these settings.', true);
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
  return { get current() { return current; }, cancel };
}
