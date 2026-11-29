const bounds = ['xMin', 'xMax', 'yMin', 'yMax'];

function addStepper(input, template) {
  const wrapper = document.createElement('div');
  wrapper.className = 'range-bound';
  input.replaceWith(wrapper);
  wrapper.append(input, template.content.cloneNode(true));

  function step(delta) {
    const value = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : 0;
    const [mantissa, exponent = '0'] = input.value.toLowerCase().split('e');
    const fractionalDigits = mantissa.split('.')[1]?.length ?? 0;
    const decimals = Math.min(100, Math.max(0, fractionalDigits - Number(exponent)));
    input.valueAsNumber = Number((value + delta).toFixed(decimals));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  for (const button of wrapper.querySelectorAll('button[data-step]')) {
    const delta = Number(button.dataset.step);
    const action = delta > 0 ? 'Increase' : 'Decrease';
    button.setAttribute('aria-label', action + ' ' + input.getAttribute('aria-label'));
    button.addEventListener('click', () => {
      input.focus();
      step(delta);
    });
  }
  input.addEventListener('keydown', event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    step(event.key === 'ArrowUp' ? 1 : -1);
  });
}

export function createAxisFields(form) {
  const template = document.getElementById('axis-fields-template');
  const fieldset = form.querySelector('[data-axis-fields]');
  fieldset.append(template.content.cloneNode(true));
  const stepper = document.getElementById('range-stepper-template');
  for (const key of bounds) addStepper(form.elements[key], stepper);
  const { axisLayout, xLabel, yLabel } = form.elements;
  return {
    set(settings, required = true) {
      axisLayout.value = settings.axisLayout ?? 'box';
      xLabel.value = settings.xLabel;
      yLabel.value = settings.yLabel;
      for (const key of bounds) {
        const input = form.elements[key];
        input.value = settings[key] ?? '';
        input.required = required;
      }
    },
    read() {
      const settings = { axisLayout: axisLayout.value, xLabel: xLabel.value.trim(), yLabel: yLabel.value.trim() };
      for (const key of bounds) {
        const input = form.elements[key];
        if (input.value !== '') settings[key] = input.valueAsNumber;
      }
      return settings;
    },
    set disabled(value) {
      fieldset.disabled = value;
      form.querySelector('button[type="submit"]').disabled = value;
    },
  };
}
