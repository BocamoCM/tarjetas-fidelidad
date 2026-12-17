const express = require('express');
const QRCode = require('qrcode');
const db = require('../db');
const { requireBusiness } = require('../middleware/auth');
const { normalizeCode, normalizePhone } = require('../lib/codes');
const L = require('../lib/loyalty');

const router = express.Router();
router.use(requireBusiness);
router.use((req, res, next) => {
  req.biz = L.present(req.business);
  res.locals.b = req.biz;
  res.locals.fonts = req.biz.fonts;
  next();
});

const flash = (req, type, text) => { req.session.flash = { type, text }; };

async function loadCustomer(req, res, next) {
  const c = await db.one('SELECT * FROM customers WHERE id = $1 AND business_id = $2', [Number.parseInt(req.params.id, 10) || 0, req.biz.id]);
  if (!c) return res.status(404).render('error', { title: 'No encontrado', message: 'Ese cliente no existe en este negocio.' });
  req.customer = c;
  return next();
}

/** Busca un cliente a partir de lo leído en el QR (URL de la tarjeta) o del código tecleado. */
async function findByScan(businessId, raw) {
  const text = String(raw || '').trim();
  const m = text.match(/\/c\/([A-Za-z0-9_-]{10,})/);
  if (m) return db.one('SELECT * FROM customers WHERE token = $1 AND business_id = $2', [m[1], businessId]);
  const code = normalizeCode(text);
  if (code.length >= 4) return db.one('SELECT * FROM customers WHERE code = $1 AND business_id = $2', [code, businessId]);
  return null;
}

router.get('/', async (req, res) => {
  const [stats, recent] = await Promise.all([
    L.businessStats(req.biz.id),
    db.many(`SELECT e.*, c.name AS customer_name, u.name AS user_name FROM events e
             LEFT JOIN customers c ON c.id = e.customer_id LEFT JOIN users u ON u.id = e.user_id
             WHERE e.business_id = $1 ORDER BY e.created_at DESC LIMIT 15`, [req.biz.id]),
  ]);
  res.render('panel/index', { title: req.biz.name, stats, recent });
});

router.get('/scan', (req, res) => res.render('panel/scan', { title: 'Escanear tarjeta' }));

// Se usa desde el escáner (fetch) y desde el formulario de código manual.
router.get('/lookup', async (req, res) => {
  const c = await findByScan(req.biz.id, req.query.q);
  if (req.get('accept')?.includes('application/json')) {
    return res.json(c ? { ok: true, url: `/panel/customers/${c.id}` } : { ok: false });
  }
  if (!c) { flash(req, 'error', 'No hay ninguna tarjeta de este negocio con ese código.'); return res.redirect('/panel/scan'); }
  return res.redirect(`/panel/customers/${c.id}`);
});

router.get('/customers', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const params = [req.biz.id];
  let where = 'business_id = $1';
  if (q) {
    params.push(`%${q.toLowerCase()}%`, normalizeCode(q));
    where += ' AND (lower(name) LIKE $2 OR phone LIKE $2 OR lower(email) LIKE $2 OR code = $3)';
  }
  const customers = await db.many(`SELECT * FROM customers WHERE ${where} ORDER BY coalesce(last_visit_at, created_at) DESC LIMIT 200`, params);
  res.render('panel/customers', { title: 'Clientes', customers, q });
});

router.get('/customers.csv', async (req, res) => {
  const rows = await db.many('SELECT * FROM customers WHERE business_id = $1 ORDER BY created_at', [req.biz.id]);
  const esc = (v) => {
    let s = v == null ? '' : String(v instanceof Date ? v.toISOString() : v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // evita inyección de fórmulas en Excel
    return `"${s.replace(/"/g, '""')}"`;
  };
  const head = ['codigo', 'nombre', 'telefono', 'email', 'sellos', 'sellos_totales', 'premios_canjeados', 'ultima_visita', 'alta'];
  const lines = rows.map((r) => [r.code, r.name, r.phone, r.email, r.stamps, r.total_stamps, r.rewards_redeemed, r.last_visit_at, r.created_at].map(esc).join(';'));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="clientes-${req.biz.slug}.csv"`);
  res.send(`\uFEFF${head.join(';')}\n${lines.join('\n')}\n`);
});

router.get('/customers/new', (req, res) => res.render('panel/customer-new', { title: 'Nuevo cliente', error: null, values: {} }));

router.post('/customers', async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 80);
  const phone = normalizePhone(req.body.phone);
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 120) || null;
  if (!name) return res.status(400).render('panel/customer-new', { title: 'Nuevo cliente', error: 'El nombre es obligatorio.', values: req.body });
  try {
    const c = await L.createCustomer(req.biz, { name, phone, email });
    flash(req, 'ok', `Tarjeta creada para ${c.name}. Que escanee el código para guardarla en su móvil.`);
    return res.redirect(`/panel/customers/${c.id}`);
  } catch (err) {
    if (err.code !== 'PHONE_TAKEN') throw err;
    return res.status(400).render('panel/customer-new', { title: 'Nuevo cliente', error: 'Ya hay un cliente con ese teléfono. Búscalo en la lista.', values: req.body });
  }
});

router.get('/customers/:id', loadCustomer, async (req, res) => {
  const c = req.customer;
  const cardUrl = `${res.locals.baseUrl}/c/${c.token}`;
  const [history, cardQr] = await Promise.all([
    db.many(`SELECT e.*, u.name AS user_name FROM events e LEFT JOIN users u ON u.id = e.user_id
             WHERE e.customer_id = $1 ORDER BY e.created_at DESC LIMIT 30`, [c.id]),
    QRCode.toString(cardUrl, { type: 'svg', margin: 1 }),
  ]);
  const minutesSinceVisit = c.last_visit_at ? Math.floor((Date.now() - new Date(c.last_visit_at)) / 60000) : null;
  res.render('panel/customer', { title: c.name, c, state: L.cardState(c, req.biz), history, cardUrl, cardQr, minutesSinceVisit });
});

router.post('/customers/:id/stamp', loadCustomer, async (req, res) => {
  const r = await L.addStamps(req.biz, req.customer.id, req.user.id, req.body.amount);
  const state = L.cardState(r.customer, req.biz);
  const msg = state.rewards > 0
    ? `+${r.added} sello${r.added > 1 ? 's' : ''}. ${r.customer.name} ya tiene su premio: ${req.biz.reward_text}.`
    : `+${r.added} sello${r.added > 1 ? 's' : ''} para ${r.customer.name}. Le faltan ${state.remaining}.`;
  flash(req, 'ok', msg);
  res.redirect(`/panel/customers/${req.customer.id}`);
});

router.post('/customers/:id/redeem', loadCustomer, async (req, res) => {
  const c = await L.redeem(req.biz, req.customer.id, req.user.id);
  flash(req, c ? 'ok' : 'error', c ? `Premio canjeado: ${req.biz.reward_text}. ¡Gracias!` : 'Este cliente aún no tiene sellos suficientes.');
  res.redirect(`/panel/customers/${req.customer.id}`);
});

router.post('/customers/:id/undo', loadCustomer, async (req, res) => {
  await L.removeStamps(req.biz, req.customer.id, req.user.id, req.body.amount);
  flash(req, 'ok', 'Sello retirado.');
  res.redirect(`/panel/customers/${req.customer.id}`);
});

router.post('/customers/:id/delete', loadCustomer, async (req, res) => {
  await db.query('DELETE FROM customers WHERE id = $1 AND business_id = $2', [req.customer.id, req.biz.id]);
  flash(req, 'ok', `Cliente ${req.customer.name} borrado.`);
  res.redirect('/panel/customers');
});

router.get('/poster', async (req, res) => {
  const joinUrl = `${res.locals.baseUrl}/b/${req.biz.slug}`;
  const qr = await QRCode.toString(joinUrl, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
  res.render('panel/poster', { title: `Cartel · ${req.biz.name}`, joinUrl, qr, sample: { filled: Math.min(2, req.biz.stamps_required), required: req.biz.stamps_required, rewards: 0 } });
});

module.exports = router;
