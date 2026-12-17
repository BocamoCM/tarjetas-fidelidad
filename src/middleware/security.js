const crypto = require('crypto');

/** Token CSRF por sesión. Formularios: campo _csrf. fetch(): cabecera x-csrf-token. */
function csrf(req, res, next) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('base64url');
  res.locals.csrf = req.session.csrf;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  // Los formularios multipart (subida de imágenes) envían el token en la URL porque el cuerpo se lee después.
  const sent = (req.body && req.body._csrf) || req.get('x-csrf-token')
    || (req.is('multipart/form-data') ? req.query._csrf : undefined);
  if (typeof sent !== 'string') return deny(res);
  if (sent && sent.length === req.session.csrf.length
      && crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(req.session.csrf))) return next();
  return deny(res);
}

function deny(res) {
  res.status(403);
  return res.render('error', { title: 'Sesión caducada', message: 'El formulario ha caducado. Vuelve atrás, recarga la página e inténtalo de nuevo.' });
}

/** Limitador muy simple en memoria (suficiente para un único servidor). */
function rateLimit({ windowMs, max }) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const n = (hits.get(key) || 0) + 1;
    hits.set(key, n);
    if (n > max) {
      res.status(429);
      return res.render('error', { title: 'Demasiados intentos', message: 'Espera unos minutos y vuelve a intentarlo.' });
    }
    return next();
  };
}

function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  next();
}

module.exports = { csrf, rateLimit, securityHeaders };
