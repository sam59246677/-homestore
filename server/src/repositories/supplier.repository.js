
const pool = require('../config/db');

const findById = async (id, client = pool) => {
  const result = await client.query(
    `SELECT id, name, user_id, is_active
     FROM suppliers
     WHERE id = $1
     LIMIT 1`,
    [id]
  );

  return result.rows[0] || null;
};

const findByIdForUpdate = async (id, client) => {
  const result = await client.query(
    `SELECT id, name, user_id, is_active
     FROM suppliers
     WHERE id = $1
     FOR UPDATE`,
    [id]
  );

  return result.rows[0] || null;
};

const findByUserId = async (userId, client = pool) => {
  const result = await client.query(
    `SELECT id, name, user_id, is_active
     FROM suppliers
     WHERE user_id = $1
     LIMIT 1`,
    [userId]
  );

  return result.rows[0] || null;
};

const linkUser = async (supplierId, userId, client) => {
  const result = await client.query(
    `UPDATE suppliers
     SET user_id = $1,
         updated_at = NOW()
     WHERE id = $2
       AND user_id IS NULL
     RETURNING id, name, user_id, is_active`,
    [userId, supplierId]
  );

  return result.rows[0] || null;
};

module.exports = {
  findById,
  findByIdForUpdate,
  findByUserId,
  linkUser,
};
