// Editor de diseño de la tarjeta con vista previa en directo.
{
  const data = JSON.parse(document.getElementById('editor-data').textContent);
  const form = document.getElementById('design-form');
  const card = document.getElementById('preview');
  const phone = document.getElementById('phone');
  const stampsBox = card.querySelector('.lcard-stamps');
  const logoImg = card.querySelector('.lcard-logo');
  const nameEl = card.querySelector('.lcard-name');
  const taglineEl = card.querySelector('.lcard-tagline');
  const countEl = card.querySelector('[data-filled]');
  const required = Number(card.dataset.required);

  let filled = card.querySelectorAll('.stamp.on').length;
  let logoUrl = data.logo;
  let bgUrl = data.bgImage;

  const val = (name) => {
    const el = form.elements[name];
    if (!el) return undefined;
    if (el instanceof RadioNodeList) return el.value;
    return el.type === 'checkbox' ? el.checked : el.value;
  };

  const svg = (key) => {
    const icon = data.icons[key] || data.icons.star;
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${icon.path}"/></svg>`;
  };

  // Luminancia relativa y contraste WCAG para avisar de combinaciones ilegibles.
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const contrast = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };

  function renderStamps(icon) {
    const html = [];
    for (let i = 0; i < required; i++) {
      const inner = icon === 'logo' && logoUrl ? `<img src="${logoUrl}" alt="">` : svg(icon);
      html.push(`<div class="stamp${i < filled ? ' on' : ''}">${inner}</div>`);
    }
    stampsBox.innerHTML = html.join('');
    countEl.textContent = filled;
    card.classList.toggle('is-full', filled >= required);
  }

  function update() {
    const d = {
      bg_type: val('bg_type'), finish: val('finish'), bg_color: val('bg_color'), pattern: val('pattern'),
      text_color: val('text_color'), accent_color: val('accent_color'), stamp_icon: val('stamp_icon'),
      stamp_shape: val('stamp_shape'), font: val('font'), radius: val('radius'), header_mode: val('header_mode'),
      tagline: val('tagline'), page_bg: val('page_bg'), image_overlay: val('image_overlay'),
    };
    const removeBg = val('remove_bg');
    const removeLogo = val('remove_logo');
    const bg = removeBg ? null : bgUrl;
    const logo = removeLogo ? null : logoUrl;
    const hasImage = d.bg_type === 'image' && bg;
    const a = (d.image_overlay / 100).toFixed(2);

    let cardBg = d.bg_color;
    if (d.finish === 'glass') cardBg = `${d.bg_color}5c`;
    else if (hasImage) cardBg = `linear-gradient(rgba(0,0,0,${a}), rgba(0,0,0,${a})), url('${bg}') center/cover no-repeat ${d.bg_color}`;
    const pageImage = d.finish === 'glass' && hasImage ? `url('${bg}')` : 'none';
    const font = data.fonts[d.font] || data.fonts.system;

    const vars = {
      '--card-bg': cardBg, '--card-solid': d.bg_color, '--card-text': d.text_color, '--card-accent': d.accent_color,
      '--card-radius': `${d.radius}px`, '--card-font': font.family, '--page-bg': d.page_bg, '--page-image': pageImage,
    };
    for (const [k, v] of Object.entries(vars)) { card.style.setProperty(k, v); phone.style.setProperty(k, v); }

    card.className = `lcard finish-${d.finish} pattern-${d.pattern} shape-${d.stamp_shape}${filled >= required ? ' is-full' : ''}`;

    const showLogo = logo && d.header_mode !== 'name';
    logoImg.hidden = !showLogo;
    if (showLogo) logoImg.src = logo;
    nameEl.hidden = !(!logo || d.header_mode !== 'logo');
    taglineEl.textContent = d.tagline;
    taglineEl.hidden = !d.tagline;

    renderStamps(d.stamp_icon === 'logo' && !logo ? 'star' : d.stamp_icon);

    form.querySelectorAll('[data-show]').forEach((el) => { el.hidden = el.dataset.show !== d.bg_type; });
    form.querySelectorAll('[data-show-finish]').forEach((el) => { el.hidden = el.dataset.showFinish !== d.finish; });

    const warn = form.querySelector('.contrast-warn');
    const effectiveBg = d.finish === 'glass' ? d.page_bg : d.bg_color;
    warn.hidden = hasImage || contrast(d.text_color, effectiveBg) >= 3;
  }

  // Plantillas rápidas: rellenan el formulario.
  form.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = data.presets[btn.dataset.preset].design;
      for (const [k, v] of Object.entries(p)) {
        const el = form.elements[k];
        if (!el) continue;
        if (el instanceof RadioNodeList) {
          [...el].forEach((r) => { r.checked = r.value === String(v); });
        } else el.value = v;
      }
      update();
    });
  });

  // Vista previa de imágenes antes de subirlas.
  form.querySelector('[data-preview-logo]').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) { logoUrl = URL.createObjectURL(f); form.querySelector('[value=logo][name=stamp_icon]').disabled = false; form.querySelector('[value=logo][name=stamp_icon]').closest('label').classList.remove('disabled'); }
    update();
  });
  form.querySelector('[data-preview-bg]').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) {
      bgUrl = URL.createObjectURL(f);
      const img = form.querySelector('[name=bg_type][value=image]');
      img.checked = true;
    }
    update();
  });

  phone.querySelectorAll('[data-sim]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filled = Math.max(0, Math.min(required, filled + Number(btn.dataset.sim)));
      update();
      const s = stampsBox.children[filled - 1];
      if (Number(btn.dataset.sim) > 0 && s) s.classList.add('pop');
    });
  });

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();
}
