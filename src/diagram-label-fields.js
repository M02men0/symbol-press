export function createDiagramLabelFields(form, maxLength) {
  const container = form.querySelector('[data-diagram-labels]');
  return {
    set(entries) {
      container.replaceChildren(...entries.map(({ name, value }) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        if (maxLength) input.maxLength = maxLength;
        input.value = value;
        input.spellcheck = false;
        label.append(name, input);
        return label;
      }));
    },
    read() {
      return Array.from(container.querySelectorAll('input'), input => input.value.trim());
    },
  };
}
