// Diseño de tarjeta por negocio: valores por defecto, plantillas y validación.
// Estética sobria tipo Apple Wallet: colores sólidos, acabado opaco o cristal.
const { ICONS } = require('./icons');

const FONTS = {
  system: { label: 'Sistema (SF Pro en iPhone)', family: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', 'Segoe UI', Roboto, sans-serif", pkg: 'inter', weights: [400, 600] },
  inter: { label: 'Inter', family: "'Inter', -apple-system, system-ui, sans-serif", pkg: 'inter', weights: [400, 600] },
  poppins: { label: 'Poppins', family: "'Poppins', -apple-system, system-ui, sans-serif", pkg: 'poppins', weights: [400, 600] },
  playfair: { label: 'Playfair Display (serif)', family: "'Playfair Display', 'New York', Georgia, serif", pkg: 'playfair-display', weights: [400, 600] },
  cormorant: { label: 'Cormorant (serif fina)', family: "'Cormorant Garamond', 'New York', Georgia, serif", pkg: 'cormorant-garamond', weights: [500, 600] },
};

const PATTERNS = { none: 'Ninguna', dots: 'Puntos finos', lines: 'Líneas finas', grid: 'Retícula' };
const BG_TYPES = { solid: 'Color', image: 'Fotografía' };
const FINISHES = { solid: 'Opaco', glass: 'Cristal' };
const STAMP_SHAPES = { circle: 'Círculo', rounded: 'Redondeado', square: 'Cuadrado' };
const HEADER_MODES = { logo_name: 'Logo y nombre', logo: 'Solo logo', name: 'Solo nombre' };

const DEFAULT_DESIGN = {
  bg_type: 'solid',
  finish: 'solid',
  bg_color: '#1d1d1f',
  pattern: 'none',
  text_color: '#f5f5f7',
  accent_color: '#ffffff',
  stamp_icon: 'star',
  stamp_shape: 'circle',
  font: 'system',
  radius: 22,
  header_mode: 'logo_name',
  tagline: '',
  page_bg: '#f5f5f7',
  image_overlay: 30,
};

const PRESETS = {
  cafe: { label: 'Cafetería', design: { bg_type: 'solid', finish: 'solid', bg_color: '#2b1d16', text_color: '#f4ede4', accent_color: '#d9b382', stamp_icon: 'coffee', stamp_shape: 'circle', font: 'playfair', radius: 22, pattern: 'none', page_bg: '#efe9e1' } },
  barber: { label: 'Barbería', design: { bg_type: 'solid', finish: 'solid', bg_color: '#161616', text_color: '#f2f2f2', accent_color: '#c9b28a', stamp_icon: 'scissors', stamp_shape: 'rounded', font: 'system', radius: 18, pattern: 'lines', page_bg: '#e8e8ea' } },
  restaurant: { label: 'Restaurante', design: { bg_type: 'solid', finish: 'solid', bg_color: '#7a1f1f', text_color: '#fbf3ee', accent_color: '#fbf3ee', stamp_icon: 'pizza', stamp_shape: 'circle', font: 'playfair', radius: 22, pattern: 'none', page_bg: '#f3ece8' } },
  beauty: { label: 'Belleza', design: { bg_type: 'solid', finish: 'solid', bg_color: '#efd9dd', text_color: '#3e1f27', accent_color: '#9c4a5f', stamp_icon: 'heart', stamp_shape: 'circle', font: 'playfair', radius: 26, pattern: 'none', page_bg: '#faf4f5' } },
  aesthetics: { label: 'Estética', design: { bg_type: 'solid', finish: 'solid', bg_color: '#ece3da', text_color: '#2e2622', accent_color: '#5c463b', stamp_icon: 'sparkle', stamp_shape: 'circle', font: 'cormorant', radius: 24, pattern: 'none', page_bg: '#f7f3ef' } },
  pets: { label: 'Mascotas', design: { bg_type: 'solid', finish: 'solid', bg_color: '#1f4a3a', text_color: '#f3f1e7', accent_color: '#e7d9a8', stamp_icon: 'paw', stamp_shape: 'rounded', font: 'poppins', radius: 24, pattern: 'dots', page_bg: '#eef1ec' } },
  gym: { label: 'Gimnasio', design: { bg_type: 'solid', finish: 'solid', bg_color: '#111315', text_color: '#ffffff', accent_color: '#ff453a', stamp_icon: 'bolt', stamp_shape: 'square', font: 'inter', radius: 16, pattern: 'grid', page_bg: '#e9eaec' } },
  natural: { label: 'Natural', design: { bg_type: 'solid', finish: 'solid', bg_color: '#e4ebe1', text_color: '#203a28', accent_color: '#3f6b4a', stamp_icon: 'leaf', stamp_shape: 'circle', font: 'system', radius: 22, pattern: 'none', page_bg: '#f6f8f4' } },
  minimal: { label: 'Minimal', design: { bg_type: 'solid', finish: 'solid', bg_color: '#ffffff', text_color: '#1d1d1f', accent_color: '#1d1d1f', stamp_icon: 'check', stamp_shape: 'circle', font: 'system', radius: 22, pattern: 'none', page_bg: '#f5f5f7' } },
  glass: { label: 'Cristal', design: { bg_type: 'solid', finish: 'glass', bg_color: '#ffffff', text_color: '#1d1d1f', accent_color: '#1d1d1f', stamp_icon: 'star', stamp_shape: 'circle', font: 'system', radius: 26, pattern: 'none', page_bg: '#c9d3de' } },
};

const HEX = /^#[0-9a-f]{6}$/i;
const color = (v, d) => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : d);
const pick = (v, options, d) => (Object.prototype.hasOwnProperty.call(options, v) ? v : d);
const int = (v, min, max, d) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};

/** Devuelve un diseño completo y seguro a partir de datos de un formulario o de la BD. */
function sanitizeDesign(input = {}) {
  const d = DEFAULT_DESIGN;
  return {
    bg_type: pick(input.bg_type, BG_TYPES, d.bg_type),
    finish: pick(input.finish, FINISHES, d.finish),
    bg_color: color(input.bg_color, d.bg_color),
    pattern: pick(input.pattern, PATTERNS, d.pattern),
    text_color: color(input.text_color, d.text_color),
    accent_color: color(input.accent_color, d.accent_color),
    stamp_icon: input.stamp_icon === 'logo' ? 'logo' : pick(input.stamp_icon, ICONS, d.stamp_icon),
    stamp_shape: pick(input.stamp_shape, STAMP_SHAPES, d.stamp_shape),
    font: pick(input.font, FONTS, d.font),
    radius: int(input.radius, 0, 36, d.radius),
    header_mode: pick(input.header_mode, HEADER_MODES, d.header_mode),
    tagline: String(input.tagline || '').trim().slice(0, 60),
    page_bg: color(input.page_bg, d.page_bg),
    image_overlay: int(input.image_overlay, 0, 90, d.image_overlay),
  };
}

/**
 * Variables CSS que consume la plantilla de la tarjeta.
 *  - Opaco + color: la tarjeta es un color sólido.
 *  - Opaco + foto: la foto va dentro de la tarjeta (oscurecida para leer el texto).
 *  - Cristal: la tarjeta es un cristal teñido del color elegido; detrás queda la página
 *    (su color o, si hay foto, la foto a pantalla completa).
 */
function cardStyle(design, bgImageUrl) {
  const font = FONTS[design.font] || FONTS.system;
  const hasImage = design.bg_type === 'image' && bgImageUrl;
  const a = (design.image_overlay / 100).toFixed(2);
  let cardBg = design.bg_color;
  if (design.finish === 'glass') cardBg = `${design.bg_color}5c`; // ~36 % de opacidad
  else if (hasImage) cardBg = `linear-gradient(rgba(0,0,0,${a}), rgba(0,0,0,${a})), url('${bgImageUrl}') center/cover no-repeat ${design.bg_color}`;
  const pageImage = design.finish === 'glass' && hasImage ? `url('${bgImageUrl}')` : 'none';
  return [
    `--card-bg:${cardBg}`,
    `--card-solid:${design.bg_color}`,
    `--card-text:${design.text_color}`,
    `--card-accent:${design.accent_color}`,
    `--card-radius:${design.radius}px`,
    `--card-font:${font.family}`,
    `--page-bg:${design.page_bg}`,
    `--page-image:${pageImage}`,
  ].join(';');
}

/** Hojas de estilo de fuentes necesarias (autoalojadas, sin llamadas a Google). */
function fontCss(designs) {
  const list = Array.isArray(designs) ? designs : [designs];
  const urls = new Set();
  for (const d of list) {
    const f = FONTS[d.font];
    if (f && d.font !== 'system') f.weights.forEach((w) => urls.add(`/fonts/${f.pkg}/latin-${w}.css`));
  }
  return [...urls];
}

/** Clases CSS de la tarjeta según el diseño. */
const cardClasses = (d) => `lcard finish-${d.finish} pattern-${d.pattern} shape-${d.stamp_shape}`;

module.exports = {
  FONTS, PATTERNS, BG_TYPES, FINISHES, STAMP_SHAPES, HEADER_MODES, PRESETS, DEFAULT_DESIGN,
  sanitizeDesign, cardStyle, fontCss, cardClasses,
};
