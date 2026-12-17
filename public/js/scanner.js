// Escáner de tarjetas con la cámara del móvil del personal.
{
  const status = document.getElementById('scan-status');
  const startBtn = document.getElementById('scan-start');
  let busy = false;
  let scanner;

  async function onScan(text) {
    if (busy) return;
    busy = true;
    status.textContent = 'Buscando tarjeta…';
    try {
      const res = await fetch(`/panel/lookup?q=${encodeURIComponent(text)}`, { headers: { accept: 'application/json' } });
      const data = await res.json();
      if (data.ok) {
        if (navigator.vibrate) navigator.vibrate(60);
        await scanner.stop().catch(() => {});
        window.location.href = data.url;
        return;
      }
      status.textContent = 'Este código no es una tarjeta de este negocio. Prueba otra vez.';
    } catch {
      status.textContent = 'Sin conexión. Inténtalo de nuevo.';
    }
    setTimeout(() => { busy = false; }, 1500);
  }

  async function start() {
    startBtn.hidden = true;
    if (!window.isSecureContext) {
      status.textContent = 'La cámara solo funciona con HTTPS. Escribe el código de la tarjeta debajo.';
      return;
    }
    try {
      scanner = new Html5Qrcode('reader', { verbose: false });
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: (w, h) => { const s = Math.floor(Math.min(w, h) * 0.7); return { width: s, height: s }; } },
        onScan,
        () => {},
      );
      status.textContent = 'Apunta la cámara al código QR de la tarjeta del cliente.';
    } catch (err) {
      status.textContent = 'No se pudo abrir la cámara. Revisa los permisos del navegador o escribe el código.';
      startBtn.hidden = false;
    }
  }

  startBtn.addEventListener('click', start);
  start();
}
