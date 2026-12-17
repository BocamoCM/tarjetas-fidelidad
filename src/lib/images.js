// Procesado de imágenes subidas y generación de iconos de la app con sharp.
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const { ICONS } = require('./icons');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads');

async function saveImage(businessId, kind, buffer) {
  const dir = path.join(UPLOAD_DIR, String(businessId));
  await fs.mkdir(dir, { recursive: true });
  const name = `${kind}-${Date.now()}.${kind === 'logo' ? 'png' : 'jpg'}`;
  let img = sharp(buffer, { failOn: 'error' }).rotate();
  img = kind === 'logo'
    ? img.resize(512, 512, { fit: 'inside', withoutEnlargement: true }).png()
    : img.resize(1200, 760, { fit: 'cover' }).jpeg({ quality: 82 });
  await img.toFile(path.join(dir, name));
  return `/uploads/${businessId}/${name}`;
}

async function removeImage(publicPath) {
  if (!publicPath || !publicPath.startsWith('/uploads/')) return;
  const file = path.join(UPLOAD_DIR, publicPath.replace('/uploads/', ''));
  if (!file.startsWith(UPLOAD_DIR)) return;
  await fs.unlink(file).catch(() => {});
}

const iconCache = new Map();

/** Icono cuadrado PNG para la pantalla de inicio: logo o icono de sello sobre el color del negocio. */
async function appIcon(business, size) {
  const d = business.design;
  const key = `${business.id}:${size}:${business.logo_path}:${d.bg_color}:${d.text_color}:${d.stamp_icon}`;
  if (iconCache.has(key)) return iconCache.get(key);

  const bg = `<rect width="512" height="512" fill="${d.bg_color}"/>`;
  const base = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${bg}</svg>`));
  let overlay;
  if (business.logo_path) {
    const file = path.join(UPLOAD_DIR, business.logo_path.replace('/uploads/', ''));
    overlay = await sharp(file).resize(300, 300, { fit: 'inside' }).png().toBuffer().catch(() => null);
  }
  if (!overlay) {
    const icon = ICONS[d.stamp_icon] || ICONS.star;
    overlay = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="260" height="260"><path fill="${d.text_color}" d="${icon.path}"/></svg>`)).png().toBuffer();
  }
  const png = await sharp(await base.composite([{ input: overlay, gravity: 'center' }]).png().toBuffer())
    .resize(size, size).png().toBuffer();
  if (iconCache.size > 500) iconCache.clear();
  iconCache.set(key, png);
  return png;
}

module.exports = { UPLOAD_DIR, saveImage, removeImage, appIcon };
