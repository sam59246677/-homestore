
const pool = require('../config/db');

const findByEmail = async (email, client = pool) => {
  const result = await client.query(
    `SELECT id, role_id, first_name, last_name, email,
            password_hash, phone, is_active, email_verified_at,
            created_at, updated_at
     FROM users
     WHERE email = $1`,
    [email]
  );

  return result.rows[0] || null;
};

const create = async (userData, client = pool) => {
  const {
    role_id,
    first_name,
    last_name,
    email,
    password_hash,
    phone,
  } = userData;

  const result = await client.query(
    `INSERT INTO users (
       role_id, first_name, last_name, email, password_hash, phone
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, role_id, first_name, last_name, email,
               phone, is_active, created_at`,
    [
      role_id,
      first_name,
      last_name,
      email,
      password_hash,
      phone ?? null,
    ]
  );

  return result.rows[0];
};

module.exports = {
  findByEmail,
  create,
};