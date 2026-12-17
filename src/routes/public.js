// Páginas del cliente final: alta en un negocio y su tarjeta (PWA instalable).
const express = require('express');
const QRCode = require('qrcode');
const db = require('../db');
const { normalizePhone } = require('../lib/codes');
const { appIcon } = require('../lib/images');
const { rateLimit } = require('../middleware/security');
const L = require('../lib/loyalty');

const router = express.Router();
const TOKEN = /^[A-Za-z0-9_-]{16,40}$/;

async function businessBySlug(req, res, next) {
  const b = await db.one('SELECT * FROM businesses WHERE slug = $1', [String(req.params.slug).toLowerCase()]);
  if (!b) return res.status(404).render('error', { title: 'No encontrado', message: 'Este programa de fidelidad no existe.' });
  if (!b.active) return res.status(404).render('error', { title: 'No disponible', message: 'Este programa de fidelidad está desactivado en este momento.' });
  req.biz = L.present(b);
  return next();
}

async function cardByToken(req, res, next) {
  if (!TOKEN.test(req.params.token)) return res.status(404).render('error', { title: 'Tarjeta no encontrada', message: 'Esta tarjeta no existe o ha sido borrada.' });
  const row = await db.one(
    `SELECT c.*, row_to_json(b.*) AS business FROM customers c JOIN businesses b ON b.id = c.business_id WHERE c.token = $1`,
    [req.params.token]);
  if (!row) return res.status(404).render('error', { title: 'Tarjeta no encontrada', message: 'Esta tarjeta no existe o ha sido borrada.' });
  req.biz = L.present(row.business);
  delete row.business;
  req.customer = row;
  res.set('X-Robots-Tag', 'noindex');
  return next();
}

// ---------- Alta ----------
router.get('/b/:slug', businessBySlug, (req, res) => {
  res.render('public/join', { title: req.biz.name, b: req.biz, error: null, values: {}, sample: { filled: req.biz.welcome_stamps, required: req.biz.stamps_required, rewards: 0 } });
});

router.post('/b/:slug/join', rateLimit({ windowMs: 60 * 60 * 1000, max: 30 }), businessBySlug, async (req, res) => {
  const b = req.biz;
  const name = String(req.body.name || '').trim().slice(0, 80);
  const phone = normalizePhone(req.body.phone);
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 120) || null;
  const sample = { filled: b.welcome_stamps, required: b.stamps_required, rewards: 0 };
  const fail = (error) => res.status(400).render('public/join', { title: b.name, b, error, values: req.body, sample });
  if (req.body.website) return res.redirect(`/b/${b.slug}`); // campo trampa anti-bots
  if (!name) return fail('Escribe tu nombre.');
  if (!phone) return fail('Escribe un teléfono válido. Sirve para recuperar tu tarjeta si cambias de móvil.');
  if (!req.body.consent) return fail('Necesitamos tu permiso para guardar tus datos.');
  try {
    const c = await L.createCustomer(b, { name, phone, email });
    return res.redirect(`/c/${c.token}?nueva=1`);
  } catch (err) {
    if (err.code !== 'PHONE_TAKEN') throw err;
    return fail('Ya hay una tarjeta con este teléfono. Pide en el mostrador que te la muestren para recuperarla.');
  }
});

// ---------- Tarjeta ----------
router.get('/c/:token', cardByToken, async (req, res) => {
  const c = req.customer;
  const cardUrl = `${res.locals.baseUrl}/c/${c.token}`;
  const qr = await QRCode.toString(cardUrl, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
  res.set('Cache-Control', 'no-cache');
  res.render('public/card', { title: `${req.biz.name} · Mi tarjeta`, b: req.biz, c, state: L.cardState(c, req.biz), qr, isNew: req.query.nueva === '1' });
});

router.get('/c/:token/state', cardByToken, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(L.cardState(req.customer, req.biz));
});

router.get('/c/:token/manifest.webmanifest', cardByToken, (req, res) => {
  const b = req.biz;
  const base = `/c/${req.customer.token}`;
  res.type('application/manifest+json').send(JSON.stringify({
    name: `${b.name} · Tarjeta`,
    short_name: b.name.slice(0, 12),
    id: base,
    start_url: base,
    scope: base,
    display: 'standalone',
    background_color: b.design.page_bg,
    theme_color: b.design.bg_color,
    icons: [192, 512].map((s) => ({ src: `${base}/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any maskable' })),
  }));
});

router.get('/c/:token/icon-:size.png', cardByToken, async (req, res) => {
  const size = [180, 192, 512].includes(Number(req.params.size)) ? Number(req.params.size) : 192;
  res.set('Cache-Control', 'public, max-age=86400');
  res.type('png').send(await appIcon(req.biz, size));
});

router.post('/c/:token/delete', cardByToken, async (req, res) => {
  if (req.body.confirm !== 'BORRAR') return res.redirect(`/c/${req.customer.token}#borrar`);
  await db.query('DELETE FROM customers WHERE id = $1', [req.customer.id]);
  return res.render('error', { title: 'Tarjeta borrada', message: `Hemos borrado tu tarjeta y tus datos de ${req.biz.name}.` });
});

module.exports = router;
