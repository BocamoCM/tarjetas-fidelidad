// Alta o actualización de un negocio desde una carpeta de configuración.
//
//   node src/negocio.js negocios/<carpeta> [--personal email@dominio]
//
// La carpeta contiene negocio.json y, opcionalmente, logo.png|jpg|webp y fondo.jpg|png.
// Si el negocio ya existe (mismo slug) se actualizan nombre, premio y diseño; los clientes
// no se tocan. Con --personal se crea un usuario de mostrador con contraseña aleatoria.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('./db');
const { PRESETS, sanitizeDesign } = require('./lib/design');
const { saveImage, removeImage } = require('./lib/images');

function findFile(dir, base) {
  for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'svg']) {
    const f = path.join(dir, `${base}.${ext}`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

/**
 * Aplica una carpeta de negocio. Con onlyIfMissing no toca un negocio que ya exista
 * (así los cambios hechos desde el panel no se pierden al reiniciar).
 */
async function applyFolder(dir, { staffEmail = null, onlyIfMissing = false } = {}) {
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'negocio.json'), 'utf8'));
  if (!/^[a-z0-9-]{2,40}$/.test(cfg.slug || '')) throw new Error('slug inválido en negocio.json');
  const stamps = Math.min(20, Math.max(3, Number(cfg.stamps_required) || 8));
  const design = sanitizeDesign({ ...(PRESETS[cfg.preset]?.design || {}), ...(cfg.design || {}) });

  let b = await db.one('SELECT * FROM businesses WHERE slug = $1', [cfg.slug]);
  if (b && onlyIfMissing) return b;
  if (b) {
    b = await db.one(
      `UPDATE businesses SET name=$1, stamps_required=$2, reward_text=$3, welcome_stamps=$4, design=$5, active=TRUE
       WHERE id=$6 RETURNING *`,
      [cfg.name, stamps, cfg.reward_text, cfg.welcome_stamps || 0, design, b.id]);
    console.log(`Actualizado y activo: ${b.name}`);
  } else {
    b = await db.one(
      `INSERT INTO businesses (slug, name, stamps_required, reward_text, welcome_stamps, design)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [cfg.slug, cfg.name, stamps, cfg.reward_text, cfg.welcome_stamps || 0, design]);
    console.log(`Creado: ${b.name}`);
  }

  for (const [base, kind, col] of [['logo', 'logo', 'logo_path'], ['fondo', 'bg', 'bg_image_path']]) {
    const file = findFile(dir, base);
    if (!file) continue;
    await removeImage(b[col]);
    const url = await saveImage(b.id, kind, fs.readFileSync(file));
    await db.query(`UPDATE businesses SET ${col} = $1 WHERE id = $2`, [url, b.id]);
    console.log(`${base}: ${path.basename(file)} → ${url}`);
  }

  if (staffEmail) {
    if (await db.one('SELECT id FROM users WHERE email = $1', [staffEmail])) {
      console.log(`El usuario ${staffEmail} ya existe; no se cambia su contraseña.`);
    } else {
      const password = crypto.randomBytes(9).toString('base64url');
      await db.query("INSERT INTO users (email, name, password_hash, role, business_id) VALUES ($1,$2,$3,'staff',$4)",
        [staffEmail, `Equipo ${b.name}`, await bcrypt.hash(password, 12), b.id]);
      console.log(`Personal: ${staffEmail} / ${password}   (apúntala: no se vuelve a mostrar)`);
    }
  }

  const base = (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '');
  console.log(`Página de alta: ${base}/b/${b.slug}`);
  return b;
}

/** Al arrancar: crea los negocios de negocios/ que aún no existan. */
async function provisionAll(root = path.join(__dirname, '..', 'negocios')) {
  if (!fs.existsSync(root)) return;
  for (const name of fs.readdirSync(root)) {
    const dir = path.join(root, name);
    if (!fs.existsSync(path.join(dir, 'negocio.json'))) continue;
    try { await applyFolder(dir, { onlyIfMissing: true }); }
    catch (err) { console.error(`[negocios] ${name}: ${err.message}`); }
  }
}

module.exports = { applyFolder, provisionAll };

async function main() {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith('--'));
  const staffIdx = args.indexOf('--personal');
  const staffEmail = staffIdx >= 0 ? String(args[staffIdx + 1] || '').toLowerCase() : null;
  if (!dir) throw new Error('Uso: node src/negocio.js negocios/<carpeta> [--personal email]');
  await applyFolder(dir, { staffEmail });
}

if (require.main === module) main().then(() => db.pool.end()).catch((err) => { console.error(err.message); process.exit(1); });
