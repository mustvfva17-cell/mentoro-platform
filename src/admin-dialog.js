// Small modal for considered admin actions: a title, an explanation, optional fields, and (for destructive actions)
// a typed confirmation that must match before the confirm button enables. Resolves to the field values or null.
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function adminDialog({ title, intro = '', danger = false, fields = [], confirmLabel = 'Confirm', typedConfirm = null }) {
  return new Promise((resolve) => {
    const previous = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'admin-dialog-overlay';
    const inputs = fields.map((field, index) => {
      const id = 'admin-dialog-field-' + index;
      const attrs = ['id="' + id + '"', 'name="' + esc(field.name) + '"'];
      if (field.type === 'number') attrs.push('type="number"', 'min="' + (field.min ?? 0) + '"', 'max="' + (field.max ?? 999) + '"', 'step="1"');
      else attrs.push('type="text"');
      if (field.value !== undefined) attrs.push('value="' + esc(field.value) + '"');
      if (field.placeholder) attrs.push('placeholder="' + esc(field.placeholder) + '"');
      if (field.maxlength) attrs.push('maxlength="' + field.maxlength + '"');
      attrs.push('autocomplete="off"', 'aria-describedby="admin-dialog-error"');
      return '<div class="field"><label for="' + id + '">' + esc(field.label) + '</label><input ' + attrs.join(' ') + '></div>';
    }).join('');
    const typed = typedConfirm
      ? '<div class="field"><label for="admin-dialog-typed">' + esc(typedConfirm.label) + '</label><input id="admin-dialog-typed" type="text" autocomplete="off" spellcheck="false" placeholder="' + esc(typedConfirm.expected) + '"></div>'
      : '';
    overlay.innerHTML =
      '<div class="admin-dialog' + (danger ? ' admin-dialog--danger' : '') + '" role="dialog" aria-modal="true" aria-labelledby="admin-dialog-title">' +
        '<h2 id="admin-dialog-title">' + esc(title) + '</h2>' +
        (intro ? '<p class="admin-dialog-intro">' + intro + '</p>' : '') +
        '<form novalidate>' + inputs + typed +
          '<p class="admin-dialog-error" id="admin-dialog-error" role="alert" hidden></p>' +
          '<div class="admin-dialog-actions"><button type="button" class="button button--secondary" data-dialog-cancel>Cancel</button>' +
          '<button type="submit" class="button ' + (danger ? 'button--danger' : 'button--primary') + '" data-dialog-confirm>' + esc(confirmLabel) + '</button></div>' +
        '</form></div>';
    document.body.appendChild(overlay);

    const form = overlay.querySelector('form');
    const confirmButton = overlay.querySelector('[data-dialog-confirm]');
    const errorNode = overlay.querySelector('.admin-dialog-error');
    const typedInput = overlay.querySelector('#admin-dialog-typed');
    const matches = () => !typedConfirm || typedInput.value.trim().toLowerCase() === String(typedConfirm.expected).trim().toLowerCase();
    const sync = () => { confirmButton.disabled = !matches(); };
    typedInput?.addEventListener('input', sync);
    form.querySelectorAll('input').forEach((field) => field.addEventListener('input', () => {
      if (!field.hasAttribute('aria-invalid')) return;
      field.removeAttribute('aria-invalid');
      errorNode.hidden = true;
      errorNode.textContent = '';
    }));
    sync();

    const close = (value) => {
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
      if (previous && typeof previous.focus === 'function') previous.focus();
      resolve(value);
    };
    const onKey = (event) => { if (event.key === 'Escape') { event.stopPropagation(); close(null); } };
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('mousedown', (event) => { if (event.target === overlay) close(null); });
    overlay.querySelector('[data-dialog-cancel]').addEventListener('click', () => close(null));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!matches()) return;
      const values = {};
      for (const field of fields) {
        const input = form.querySelector('[name="' + field.name + '"]');
        const raw = input.value.trim();
        if (field.type === 'number') {
          const n = Number(raw);
          if (!Number.isInteger(n) || n < (field.min ?? 0) || n > (field.max ?? 999)) {
            errorNode.textContent = field.label + ' must be a whole number from ' + (field.min ?? 0) + ' to ' + (field.max ?? 999) + '.';
            errorNode.hidden = false; input.setAttribute('aria-invalid', 'true'); input.focus(); return;
          }
          values[field.name] = n;
        } else {
          if (field.required && raw.length < (field.minlength ?? 1)) {
            errorNode.textContent = field.label + ' is required' + (field.minlength ? ' (at least ' + field.minlength + ' characters)' : '') + '.';
            errorNode.hidden = false; input.setAttribute('aria-invalid', 'true'); input.focus(); return;
          }
          values[field.name] = raw;
        }
      }
      close(values);
    });
    (form.querySelector('input') || confirmButton).focus();
  });
}
