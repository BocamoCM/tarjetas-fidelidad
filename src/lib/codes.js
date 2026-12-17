const crypto = require('crypto');

// Sin 0/O/1/I para que se pueda dictar y teclear sin errores.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const newToken = () => crypto.randomBytes(18).toString('base64url');
const newCode = (len = 6) => {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
};
const normalizeCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const slugify = (s) => String(s || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

const normalizePhone = (s) => {
  const digits = String(s || '').replace(/[^\d+]/g, '');
  return digits.length >= 6 ? digits : null;
};

module.exports = { newToken, newCode, normalizeCode, slugify, normalizePhone };
