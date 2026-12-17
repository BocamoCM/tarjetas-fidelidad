// Reglas de negocio: alta de clientes, sellos y canje de premios.
const db = require('../db');
const { sanitizeDesign, cardStyle, fontCss } = require('./design');
const { newToken, newCode } = require('./codes');

/** Prepara un negocio de la BD para las vistas (diseño validado + estilo CSS). */
function present(business) {
  if (!business) return null;
  const design = sanitizeDesign(business.design);
  return { ...business, design, style: cardStyle(design, business.bg_image_path), fonts: fontCss(design) };
}

const rewardsAvailable = (customer, business) => Math.floor(customer.stamps / business.stamps_required);

/** Estado público de la tarjeta (lo que ve el cliente y lo que se consulta en directo). */
function cardState(customer, business) {
  const req = business.stamps_required;
  const rewards = rewardsAvailable(customer, business);
  const filled = rewards > 0 ? req : customer.stamps % req;
  return {
    stamps: customer.stamps,
    filled,
    required: req,
    rewards,
    remaining: rewards > 0 ? 0 : req - filled,
    total_stamps: customer.total_stamps,
    rewards_redeemed: customer.rewards_redeemed,
  };
}

async function createCustomer(business, { name, phone, email }) {
  return db.tx(async (c) => {
    let customer;
    for (let attempt = 0; attempt < 5 && !customer; attempt++) {
      try {
        await c.query('SAVEPOINT ins');
        const welcome = business.welcome_stamps || 0;
        customer = (await c.query(
          `INSERT INTO customers (business_id, token, code, name, phone, email, stamps, total_stamps)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $7) RETURNING *`,
          [business.id, newToken(), newCode(), name, phone, email, welcome],
        )).rows[0];
      } catch (err) {
        await c.query('ROLLBACK TO SAVEPOINT ins');
        // Teléfono repetido: se devuelve el error al formulario.
        if (err.code === '23505' && err.constraint === 'customers_business_phone') throw Object.assign(new Error('phone_taken'), { code: 'PHONE_TAKEN' });
        if (err.code !== '23505') throw err; // colisión de código: reintentar
      }
    }
    if (!customer) throw new Error('No se pudo generar un código único');
    await c.query('INSERT INTO events (business_id, customer_id, type, amount) VALUES ($1, $2, $3, $4)',
      [business.id, customer.id, 'join', customer.stamps]);
    return customer;
  });
}

/** Añade sellos. Devuelve { customer, previousVisit } para avisar de sellos duplicados. */
async function addStamps(business, customerId, userId, amount) {
  const n = Math.max(1, Math.min(10, Number.parseInt(amount, 10) || 1));
  return db.tx(async (c) => {
    const prev = (await c.query('SELECT last_visit_at FROM customers WHERE id = $1 AND business_id = $2 FOR UPDATE', [customerId, business.id])).rows[0];
    if (!prev) return null;
    const customer = (await c.query(
      `UPDATE customers SET stamps = stamps + $1, total_stamps = total_stamps + $1, last_visit_at = now()
       WHERE id = $2 AND business_id = $3 RETURNING *`, [n, customerId, business.id])).rows[0];
    await c.query('INSERT INTO events (business_id, customer_id, user_id, type, amount) VALUES ($1, $2, $3, $4, $5)',
      [business.id, customerId, userId, 'stamp', n]);
    return { customer, previousVisit: prev.last_visit_at, added: n };
  });
}

/** Canjea un premio si hay sellos suficientes. */
async function redeem(business, customerId, userId) {
  return db.tx(async (c) => {
    const customer = (await c.query(
      `UPDATE customers SET stamps = stamps - $1, rewards_redeemed = rewards_redeemed + 1, last_visit_at = now()
       WHERE id = $2 AND business_id = $3 AND stamps >= $1 RETURNING *`,
      [business.stamps_required, customerId, business.id])).rows[0];
    if (!customer) return null;
    await c.query('INSERT INTO events (business_id, customer_id, user_id, type, amount) VALUES ($1, $2, $3, $4, $5)',
      [business.id, customerId, userId, 'redeem', business.stamps_required]);
    return customer;
  });
}

/** Quita sellos puestos por error. */
async function removeStamps(business, customerId, userId, amount) {
  const n = Math.max(1, Math.min(10, Number.parseInt(amount, 10) || 1));
  return db.tx(async (c) => {
    const customer = (await c.query(
      `UPDATE customers SET stamps = GREATEST(stamps - $1, 0), total_stamps = GREATEST(total_stamps - $1, 0)
       WHERE id = $2 AND business_id = $3 RETURNING *`, [n, customerId, business.id])).rows[0];
    if (!customer) return null;
    await c.query('INSERT INTO events (business_id, customer_id, user_id, type, amount) VALUES ($1, $2, $3, $4, $5)',
      [business.id, customerId, userId, 'undo', n]);
    return customer;
  });
}

async function businessStats(businessId) {
  return db.one(`
    SELECT
      (SELECT count(*) FROM customers WHERE business_id = $1)::int AS customers,
      (SELECT count(*) FROM customers WHERE business_id = $1 AND created_at > now() - interval '30 days')::int AS new_customers_30d,
      (SELECT coalesce(sum(amount), 0) FROM events WHERE business_id = $1 AND type = 'stamp' AND created_at > now() - interval '30 days')::int AS stamps_30d,
      (SELECT count(*) FROM events WHERE business_id = $1 AND type = 'redeem' AND created_at > now() - interval '30 days')::int AS redeems_30d,
      (SELECT count(*) FROM events WHERE business_id = $1 AND type = 'stamp' AND created_at > now() - interval '1 day')::int AS visits_today,
      (SELECT count(*) FROM customers WHERE business_id = $1 AND last_visit_at > now() - interval '30 days')::int AS active_30d
  `, [businessId]);
}

module.exports = { present, cardState, rewardsAvailable, createCustomer, addStamps, redeem, removeStamps, businessStats };
