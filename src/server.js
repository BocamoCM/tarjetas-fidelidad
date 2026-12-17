const path = require('path');
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);

const { pool } = require('./db');
const migrate = require('./migrate');
const { ensureAdmin } = require('./seed');
const { loadUser } = require('./middleware/auth');
const { csrf, securityHeaders } = require('./middleware/security');
const { UPLOAD_DIR } = require('./lib/images');
const { iconSvg, ui } = require('./lib/icons');
const { cardClasses } = require('./lib/design');

const PORT = Number(process.env.PORT || 3000);
const PROD = process.env.NODE_ENV === 'production';
const ROOT = path.join(__dirname, '..');

if (PROD && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  console.error('SESSION_SECRET debe tener al menos 32 caracteres en producción.');
  process.exit(1);
}

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(ROOT, 'views'));
app.set('trust proxy', 1);
app.disable('x-powered-by');
Object.assign(app.locals, { iconSvg, ui, cardClasses });

app.use(securityHeaders);

// Estáticos
const longCache = { maxAge: '30d', immutable: true };
app.use('/static', express.static(path.join(ROOT, 'public'), { maxAge: PROD ? '1h' : 0 }));
app.use('/uploads', express.static(UPLOAD_DIR, longCache));
app.use('/vendor/html5-qrcode.min.js', express.static(path.join(ROOT, 'node_modules/html5-qrcode/html5-qrcode.min.js'), longCache));
app.use('/fonts', express.static(path.join(ROOT, 'node_modules/@fontsource'), longCache));
app.get('/sw.js', (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.set('Service-Worker-Allowed', '/');
  res.sendFile(path.join(ROOT, 'public/js/sw.js'));
});

app.get('/healthz', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true });
});

// Rutas públicas de la tarjeta (sin sesión: van en la PWA del cliente)
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(express.json({ limit: '100kb' }));

app.use(session({
  store: new PgSession({ pool, tableName: 'session' }),
  secret: process.env.SESSION_SECRET || 'dev-secret-cambiar-en-produccion-xxxxxxxx',
  name: 'fz.sid',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: PROD && process.env.COOKIE_SECURE !== 'false', maxAge: 1000 * 60 * 60 * 24 * 30 },
}));
app.use(loadUser);
app.use((req, res, next) => {
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  res.locals.path = req.path;
  res.locals.appName = process.env.APP_NAME || 'Fideliza';
  res.locals.baseUrl = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  next();
});

// Las rutas públicas de clientes no usan CSRF de sesión (no hay sesión): se protegen por token secreto.
app.use(require('./routes/public'));
app.use(csrf);
app.use(require('./routes/auth'));
app.use('/admin', require('./routes/admin'));
app.use('/panel', require('./routes/panel'));

app.get('/', (req, res) => {
  if (!req.user) return res.redirect('/login');
  return res.redirect(req.user.role === 'admin' ? '/admin' : '/panel');
});

app.use((req, res) => res.status(404).render('error', { title: 'No encontrado', message: 'Esta página no existe.' }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).render('error', {
    title: status === 500 ? 'Error' : 'Algo no ha ido bien',
    message: status === 500 ? 'Ha ocurrido un error inesperado.' : err.message,
  });
});

async function start() {
  await migrate();
  await ensureAdmin();
  if (process.env.SEED_DEMO === 'true') await require('./seed').seedDemo();
  await require('./negocio').provisionAll();
  app.listen(PORT, () => console.log(`Fideliza escuchando en http://localhost:${PORT}`));
}

if (require.main === module) {
  start().catch((err) => { console.error(err); process.exit(1); });
}

module.exports = app;
