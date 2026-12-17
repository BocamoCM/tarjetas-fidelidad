// Utilidades del panel de administración.
{
  // Dirección web sugerida a partir del nombre.
  const src = document.querySelector('[data-slug-source]');
  const target = document.querySelector('[data-slug-target]');
  const preview = document.querySelector('[data-slug-preview]');
  const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (src && target) {
    let touched = !!target.value;
    target.addEventListener('input', () => { touched = true; preview.textContent = target.value || '…'; });
    src.addEventListener('input', () => {
      if (!touched) target.value = slugify(src.value);
      preview.textContent = target.value || '…';
    });
  }

  // Botón para generar una contraseña segura en los campos marcados.
  document.querySelectorAll('[data-genpass]').forEach((input) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small';
    btn.textContent = 'Generar';
    btn.style.marginTop = '6px';
    btn.style.alignSelf = 'flex-start';
    btn.addEventListener('click', () => {
      const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const bytes = crypto.getRandomValues(new Uint8Array(12));
      input.value = Array.from(bytes, (b) => abc[b % abc.length]).join('');
      input.type = 'text';
    });
    input.insertAdjacentElement('afterend', btn);
  });

  // Copiar al portapapeles.
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const el = document.querySelector(btn.dataset.copy);
      try { await navigator.clipboard.writeText(el.value); } catch { el.select(); document.execCommand('copy'); }
      const old = btn.textContent;
      btn.textContent = 'Copiado';
      setTimeout(() => { btn.textContent = old; }, 1500);
    });
  });
}
