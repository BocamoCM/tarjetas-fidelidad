const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireLogin } = require('../middleware/auth');
const { rateLimit } = require('../middleware/security');

const router = express.Router();
const safeNext = (n) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : null);

router.get('/login', (req, res) => {
  if (req.user) return res.redirect('/');
  return res.render('login', { title: 'Entrar', next: safeNext(req.query.next) || '', error: null, email: '' });
});

router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }), async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = await db.one('SELECT * FROM users WHERE email = $1 AND active', [email]);
  const ok = user && await bcrypt.compare(String(req.body.password || ''), user.password_hash);
  if (!ok) {
    res.status(401);
    return res.render('login', { title: 'Entrar', next: safeNext(req.body.next) || '', error: 'Email o contraseña incorrectos.', email });
  }
  return req.session.regenerate((err) => {
    if (err) throw err;
    req.session.userId = user.id;
    res.redirect(safeNext(req.body.next) || (user.role === 'admin' ? '/admin' : '/panel'));
  });
});

router.post('/logout', (req, res) => req.session.destroy(() => res.redirect('/login')));
router.get('/logout', (req, res) => req.session.destroy(() => res.redirect('/login')));

router.get('/cuenta', requireLogin, (req, res) => res.render('account', { title: 'Mi cuenta', error: null }));

router.post('/cuenta', requireLogin, async (req, res) => {
  const { current, password, password2 } = req.body;
  const row = await db.one('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  let error = null;
  if (!await bcrypt.compare(String(current || ''), row.password_hash)) error = 'La contraseña actual no es correcta.';
  else if (!password || password.length < 8) error = 'La nueva contraseña debe tener al menos 8 caracteres.';
  else if (password !== password2) error = 'Las contraseñas no coinciden.';
  if (error) return res.status(400).render('account', { title: 'Mi cuenta', error });
  await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(password, 12), req.user.id]);
  req.session.flash = { type: 'ok', text: 'Contraseña actualizada.' };
  return res.redirect('/cuenta');
});

module.exports = router;
