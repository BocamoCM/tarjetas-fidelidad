const bcrypt = require('bcryptjs');
const db = require('./db');
const { PRESETS, sanitizeDesign } = require('./lib/design');
const { createCustomer, addStamps } = require('./lib/loyalty');

/** Crea el administrador inicial a partir de ADMIN_EMAIL / ADMIN_PASSWORD si no existe ninguno. */
async function ensureAdmin() {
  const exists = await db.one("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  if (exists) return;
  const email = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error('Define ADMIN_PASSWORD (mínimo 8 caracteres) en .env para crear el administrador inicial.');
  }
  await db.query("INSERT INTO users (email, name, password_hash, role) VALUES ($1, 'Administrador', $2, 'admin')",
    [email, await bcrypt.hash(password, 12)]);
  console.log(`[seed] administrador creado: ${email}`);
}

/** Datos de ejemplo: dos negocios con su personal y algunos clientes. Solo si no existen. */
async function seedDemo() {
  const demos = [
    { slug: 'cafe-aroma', name: 'Café Aroma', preset: 'cafe', stamps: 8, reward: 'Café gratis', tagline: 'Tostado en el barrio', staff: 'cafe@demo.local' },
    { slug: 'barberia-navaja', name: 'Barbería Navaja', preset: 'barber', stamps: 6, reward: 'Corte gratis', tagline: 'Desde 1998', staff: 'barberia@demo.local' },
  ];
  const hash = await bcrypt.hash('demo1234', 10);
  for (const d of demos) {
    if (await db.one('SELECT id FROM businesses WHERE slug = $1', [d.slug])) continue;
    const design = sanitizeDesign({ ...PRESETS[d.preset].design, tagline: d.tagline });
    const business = await db.one(
      `INSERT INTO businesses (slug, name, stamps_required, reward_text, design) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [d.slug, d.name, d.stamps, d.reward, design]);
    await db.query("INSERT INTO users (email, name, password_hash, role, business_id) VALUES ($1, $2, $3, 'staff', $4)",
      [d.staff, `Equipo ${d.name}`, hash, business.id]);
    const people = [['Lucía Martín', '600111222', 3], ['Javier Ruiz', '600333444', d.stamps], ['Marta Gil', null, 1]];
    for (const [name, phone, stamps] of people) {
      const c = await createCustomer(business, { name, phone, email: null });
      await addStamps(business, c.id, null, stamps);
    }
    console.log(`[seed] negocio de ejemplo: ${d.name} (personal: ${d.staff} / demo1234)`);
  }
}

module.exports = { ensureAdmin, seedDemo };

if (require.main === module) {
  seedDemo().then(() => db.pool.end()).catch((err) => { console.error(err); process.exit(1); });
}
