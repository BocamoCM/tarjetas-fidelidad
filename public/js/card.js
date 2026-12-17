// Tarjeta del cliente: actualización en directo, instalación como app y modo sin conexión.
{
  const main = document.querySelector('.public-wrap');
  const token = main.dataset.token;
  const card = document.getElementById('card');
  const banner = document.getElementById('reward-banner');
  const remaining = document.getElementById('remaining');
  let last = null;

  try { localStorage.setItem(`fz-card-${main.dataset.business}`, token); } catch {}

  function apply(state) {
    const stamps = card.querySelectorAll('.stamp');
    stamps.forEach((s, i) => {
      const on = i < state.filled;
      if (on && !s.classList.contains('on') && last) s.classList.add('pop');
      s.classList.toggle('on', on);
    });
    card.querySelector('[data-filled]').textContent = state.filled;
    card.classList.toggle('is-full', state.rewards > 0);
    banner.hidden = state.rewards === 0;
    remaining.hidden = state.rewards > 0;
    if (!remaining.hidden) {
      remaining.innerHTML = `Te ${state.remaining === 1 ? 'falta' : 'faltan'} <strong>${Number(state.remaining)}</strong> ${state.remaining === 1 ? 'sello' : 'sellos'} para tu premio`;
    }
    if (last && state.stamps > last.stamps && navigator.vibrate) navigator.vibrate([40, 60, 40]);
    last = state;
  }

  // Consulta el estado cada pocos segundos mientras la tarjeta está visible:
  // el cliente ve aparecer el sello en cuanto el negocio lo pone.
  async function poll() {
    if (document.hidden) return;
    try {
      const res = await fetch(`/c/${token}/state`, { cache: 'no-store' });
      if (res.status === 404) { window.location.reload(); return; }
      if (res.ok) apply(await res.json());
    } catch {}
  }
  setInterval(poll, 4000);
  document.addEventListener('visibilitychange', poll);
  poll();

  // Instrucciones para guardarla en la pantalla de inicio.
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ua = navigator.userAgent;
  const os = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    ? 'ios' : /android/i.test(ua) ? 'android' : 'other';
  const install = document.getElementById('install');
  if (!standalone) {
    install.hidden = false;
    install.querySelector(`[data-os="${os}"]`).hidden = false;
  }
  let deferred;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    document.getElementById('install-btn').hidden = false;
    document.getElementById('android-manual').hidden = true;
  });
  document.getElementById('install-btn').addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
  });
  window.addEventListener('appinstalled', () => { install.hidden = true; });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { scope: '/c/' }).catch(() => {});
}
