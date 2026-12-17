const express = require('express');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');
const design = require('../lib/design');
const { ICONS } = require('../lib/icons');
const { slugify } = require('../lib/codes');
const { saveImage, removeImage } = require('../lib/images');
const { present, businessStats } = require('../lib/loyalty');

const router = express.Router();
router.use(requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 2 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(png|jpe?g|webp|gif|svg\+xml)$/.test(file.mimetype)),
});

const flash = (req, type, text) => { req.session.flash = { type, text }; };
const int = (v, min, max, d) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };

function businessFields(body) {
  return {
    name: String(body.name || '').trim().slice(0, 60),
    slug: slugify(body.slug || body.name),
    stamps_required: int(body.stamps_required, 3, 20, 10),
    reward_text: String(body.reward_text || '').trim().slice(0, 60) || 'Premio gratis',
    welcome_stamps: int(body.welcome_stamps, 0, 5, 0),
  };
}

async function loadBusiness(req, res, next) {
  const b = await db.one('SELECT * FROM businesses WHERE id = $1', [Number.parseInt(req.params.id, 10) || 0]);
  if (!b) return res.status(404).render('error', { title: 'No encontrado', message: 'Ese negocio no existe.' });
  req.biz = present(b);
  return next();
}

// ---------- Listado ----------
router.get('/', async (req, res) => {
  const businesses = (await db.many(`
    SELECT b.*,
      (SELECT count(*) FROM customers c WHERE c.business_id = b.id)::int AS customers,
      (SELECT count(*) FROM events e WHERE e.business_id = b.id AND e.type = 'stamp' AND e.created_at > now() - interval '30 days')::int AS visits_30d,
      (SELECT count(*) FROM events e WHERE e.business_id = b.id AND e.type = 'redeem' AND e.created_at > now() - interval '30 days')::int AS redeems_30d
    FROM businesses b ORDER BY b.created_at DESC`)).map(present);
  const totals = businesses.reduce((t, b) => ({ customers: t.customers + b.customers, visits: t.visits + b.visits_30d, redeems: t.redeems + b.redeems_30d }), { customers: 0, visits: 0, redeems: 0 });
  res.render('admin/index', { title: 'Negocios', businesses, totals, fonts: [...new Set(businesses.flatMap((b) => b.fonts))] });
});

// ---------- Alta ----------
router.get('/businesses/new', (req, res) => {
  res.render('admin/new', { title: 'Nuevo negocio', presets: design.PRESETS, error: null, values: { stamps_required: 10, reward_text: '', welcome_stamps: 0, preset: 'cafe' } });
});

router.post('/businesses', async (req, res) => {
  const f = businessFields(req.body);
  const preset = design.PRESETS[req.body.preset] || design.PRESETS.minimal;
  const staffEmail = String(req.body.staff_email || '').trim().toLowerCase();
  const staffPassword = String(req.body.staff_password || '');
  let error = null;
  if (!f.name) error = 'Pon el nombre del negocio.';
  else if (!f.slug) error = 'La dirección web (slug) no es válida.';
  else if (await db.one('SELECT 1 FROM businesses WHERE slug = $1', [f.slug])) error = `Ya existe un negocio con la dirección "${f.slug}".`;
  else if (staffEmail && staffPassword.length < 8) error = 'La contraseña del personal debe tener al menos 8 caracteres.';
  else if (staffEmail && await db.one('SELECT 1 FROM users WHERE email = $1', [staffEmail])) error = 'Ese email de personal ya está en uso.';
  if (error) {
    return res.status(400).render('admin/new', { title: 'Nuevo negocio', presets: design.PRESETS, error, values: { ...req.body } });
  }
  const business = await db.tx(async (c) => {
    const b = (await c.query(
      `INSERT INTO businesses (slug, name, stamps_required, reward_text, welcome_stamps, design)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [f.slug, f.name, f.stamps_required, f.reward_text, f.welcome_stamps, design.sanitizeDesign(preset.design)])).rows[0];
    if (staffEmail) {
      await c.query("INSERT INTO users (email, name, password_hash, role, business_id) VALUES ($1, $2, $3, 'staff', $4)",
        [staffEmail, String(req.body.staff_name || '').trim() || `Equipo ${f.name}`, await bcrypt.hash(staffPassword, 12), b.id]);
    }
    return b;
  });
  flash(req, 'ok', `Negocio "${business.name}" creado. Ahora personaliza su tarjeta.`);
  return res.redirect(`/admin/businesses/${business.id}?tab=design`);
});

// ---------- Ficha / editor ----------
router.get('/businesses/:id', loadBusiness, async (req, res) => {
  const b = req.biz;
  const joinUrl = `${res.locals.baseUrl}/b/${b.slug}`;
  const [staff, stats, joinQr] = await Promise.all([
    db.many('SELECT id, email, name, active, created_at FROM users WHERE business_id = $1 ORDER BY created_at', [b.id]),
    businessStats(b.id),
    QRCode.toString(joinUrl, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }),
  ]);
  const sample = { filled: Math.min(3, b.stamps_required), required: b.stamps_required, rewards: 0 };
  res.render('admin/business', {
    title: b.name, b, staff, stats, joinUrl, joinQr, sample,
    tab: ['info', 'design', 'staff', 'share'].includes(req.query.tab) ? req.query.tab : 'design',
    opts: design, icons: ICONS,
    fonts: Object.keys(design.FONTS).flatMap((k) => design.fontCss({ font: k })),
  });
});

router.post('/businesses/:id/info', loadBusiness, async (req, res) => {
  const f = businessFields(req.body);
  if (!f.name || !f.slug) { flash(req, 'error', 'Nombre y dirección son obligatorios.'); return res.redirect(`/admin/businesses/${req.biz.id}?tab=info`); }
  const clash = await db.one('SELECT 1 FROM businesses WHERE slug = $1 AND id <> $2', [f.slug, req.biz.id]);
  if (clash) { flash(req, 'error', `La dirección "${f.slug}" ya está en uso.`); return res.redirect(`/admin/businesses/${req.biz.id}?tab=info`); }
  await db.query('UPDATE businesses SET name=$1, slug=$2, stamps_required=$3, reward_text=$4, welcome_stamps=$5 WHERE id=$6',
    [f.name, f.slug, f.stamps_required, f.reward_text, f.welcome_stamps, req.biz.id]);
  flash(req, 'ok', 'Datos guardados.');
  return res.redirect(`/admin/businesses/${req.biz.id}?tab=info`);
});

// Formulario multipart: el token CSRF viaja en la URL (?_csrf=...).
router.post('/businesses/:id/design', upload.fields([{ name: 'logo', maxCount: 1 }, { name: 'bg_image', maxCount: 1 }]), loadBusiness, async (req, res) => {
  const b = req.biz;
  const d = design.sanitizeDesign(req.body);
  let { logo_path: logo, bg_image_path: bg } = b;
  try {
    if (req.files?.logo?.[0]) { await removeImage(logo); logo = await saveImage(b.id, 'logo', req.files.logo[0].buffer); }
    else if (req.body.remove_logo) { await removeImage(logo); logo = null; }
    if (req.files?.bg_image?.[0]) { await removeImage(bg); bg = await saveImage(b.id, 'bg', req.files.bg_image[0].buffer); }
    else if (req.body.remove_bg) { await removeImage(bg); bg = null; }
  } catch (err) {
    flash(req, 'error', 'No se pudo procesar la imagen. Prueba con un PNG o JPG.');
    return res.redirect(`/admin/businesses/${b.id}?tab=design`);
  }
  if (d.bg_type === 'image' && !bg) d.bg_type = 'solid';
  if (d.stamp_icon === 'logo' && !logo) d.stamp_icon = 'star';
  if (!logo && d.header_mode === 'logo') d.header_mode = 'name';
  await db.query('UPDATE businesses SET design=$1, logo_path=$2, bg_image_path=$3 WHERE id=$4', [d, logo, bg, b.id]);
  flash(req, 'ok', 'Diseño guardado. Los clientes lo verán al abrir su tarjeta.');
  return res.redirect(`/admin/businesses/${b.id}?tab=design`);
});

router.post('/businesses/:id/toggle', loadBusiness, async (req, res) => {
  await db.query('UPDATE businesses SET active = NOT active WHERE id = $1', [req.biz.id]);
  flash(req, 'ok', req.biz.active ? 'Negocio desactivado.' : 'Negocio activado.');
  res.redirect(`/admin/businesses/${req.biz.id}?tab=info`);
});

router.post('/businesses/:id/delete', loadBusiness, async (req, res) => {
  if (req.body.confirm !== req.biz.slug) {
    flash(req, 'error', 'Para borrar, escribe exactamente la dirección del negocio.');
    return res.redirect(`/admin/businesses/${req.biz.id}?tab=info`);
  }
  await removeImage(req.biz.logo_path);
  await removeImage(req.biz.bg_image_path);
  await db.query('DELETE FROM businesses WHERE id = $1', [req.biz.id]);
  flash(req, 'ok', `"${req.biz.name}" y todos sus clientes han sido borrados.`);
  return res.redirect('/admin');
});

// ---------- Personal ----------
router.post('/businesses/:id/staff', loadBusiness, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const back = `/admin/businesses/${req.biz.id}?tab=staff`;
  if (!/^\S+@\S+\.\S+$/.test(email)) { flash(req, 'error', 'Email no válido.'); return res.redirect(back); }
  if (password.length < 8) { flash(req, 'error', 'La contraseña debe tener al menos 8 caracteres.'); return res.redirect(back); }
  if (await db.one('SELECT 1 FROM users WHERE email = $1', [email])) { flash(req, 'error', 'Ese email ya está en uso.'); return res.redirect(back); }
  await db.query("INSERT INTO users (email, name, password_hash, role, business_id) VALUES ($1, $2, $3, 'staff', $4)",
    [email, String(req.body.name || '').trim() || email, await bcrypt.hash(password, 12), req.biz.id]);
  flash(req, 'ok', `Acceso creado para ${email}.`);
  return res.redirect(back);
});

router.post('/businesses/:id/staff/:uid/password', loadBusiness, async (req, res) => {
  const back = `/admin/businesses/${req.biz.id}?tab=staff`;
  const password = String(req.body.password || '');
  if (password.length < 8) { flash(req, 'error', 'La contraseña debe tener al menos 8 caracteres.'); return res.redirect(back); }
  await db.query('UPDATE users SET password_hash = $1 WHERE id = $2 AND business_id = $3', [await bcrypt.hash(password, 12), req.params.uid, req.biz.id]);
  await db.query("DELETE FROM session WHERE sess->>'userId' = $1", [String(req.params.uid)]);
  flash(req, 'ok', 'Contraseña cambiada.');
  return res.redirect(back);
});

router.post('/businesses/:id/staff/:uid/toggle', loadBusiness, async (req, res) => {
  await db.query('UPDATE users SET active = NOT active WHERE id = $1 AND business_id = $2', [req.params.uid, req.biz.id]);
  await db.query("DELETE FROM session WHERE sess->>'userId' = $1", [String(req.params.uid)]);
  res.redirect(`/admin/businesses/${req.biz.id}?tab=staff`);
});

// ---------- Entrar al panel del negocio como administrador ----------
router.get('/businesses/:id/panel', loadBusiness, (req, res) => {
  req.session.actingBusinessId = req.biz.id;
  res.redirect(req.query.to === 'poster' ? '/panel/poster' : '/panel');
});

module.exports = router;
