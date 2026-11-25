const bounds = ['xMin', 'xMax', 'yMin', 'yMax'];

export function createAxisFields(form) {
  const template = document.getElementById('axis-fields-template');
  const fieldset = form.querySelector('[data-axis-fields]');
  fieldset.append(template.content.cloneNode(true));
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
