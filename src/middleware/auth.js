const db = require('../db');

/** Carga el usuario de la sesión en req.user / res.locals.user. */
async function loadUser(req, res, next) {
  res.locals.user = null;
  if (req.session.userId) {
    const user = await db.one('SELECT id, email, name, role, business_id FROM users WHERE id = $1 AND active', [req.session.userId]);
    if (user) {
      req.user = user;
      res.locals.user = user;
    } else {
      delete req.session.userId;
    }
  }
  next();
}

function requireLogin(req, res, next) {
  if (req.user) return next();
  return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
}

function requireAdmin(req, res, next) {
  if (!req.user) return res.redirect('/login');
  if (req.user.role !== 'admin') return res.status(403).render('error', { title: 'Sin permiso', message: 'Esta sección es solo para el administrador.' });
  return next();
}

/**
 * Panel del negocio. El personal solo ve su negocio.
 * El administrador entra en cualquier negocio desde /admin (session.actingBusinessId).
 */
async function requireBusiness(req, res, next) {
  if (!req.user) return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
  const businessId = req.user.role === 'admin' ? req.session.actingBusinessId : req.user.business_id;
  if (!businessId) return res.redirect('/admin');
  const business = await db.one('SELECT * FROM businesses WHERE id = $1', [businessId]);
  if (!business) return res.redirect(req.user.role === 'admin' ? '/admin' : '/logout');
  if (!business.active && req.user.role !== 'admin') {
    return res.status(403).render('error', { title: 'Negocio desactivado', message: 'Este negocio está desactivado. Contacta con el administrador.' });
  }
  req.business = business;
  res.locals.business = business;
  return next();
}

module.exports = { loadUser, requireLogin, requireAdmin, requireBusiness };
