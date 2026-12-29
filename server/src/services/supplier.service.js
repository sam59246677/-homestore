
const pool = require('../config/db');
const bcrypt = require('bcrypt');

const userRepository = require('../repositories/user.repository');
const supplierRepository = require('../repositories/supplier.repository');

const createSupplierAccount = async (accountData) => {
  const {
    first_name,
    last_name,
    email,
    password,
    phone,
  } = accountData;

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock the supplier row
    const supplier = await supplierRepository.findByIdForUpdate(
      1,
      client
    );

    if (!supplier) {
      throw new Error('SUPPLIER_NOT_FOUND');
    }

    if (!supplier.is_active) {
      throw new Error('SUPPLIER_INACTIVE');
    }

    if (supplier.user_id) {
      throw new Error('SUPPLIER_ACCOUNT_ALREADY_EXISTS');
    }

    // Check duplicate email
    const existingUser = await userRepository.findByEmail(
      email,
      client
    );

    if (existingUser) {
      throw new Error('EMAIL_ALREADY_EXISTS');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Create supplier user
    const newUser = await userRepository.create(
      {
        role_id: 4,
        first_name,
        last_name,
        email,
        password_hash: passwordHash,
        phone,
      },
      client
    );

    // Link user to supplier
    const linkedSupplier = await supplierRepository.linkUser(
      supplier.id,
      newUser.id,
      client
    );

    if (!linkedSupplier) {
      throw new Error('SUPPLIER_ACCOUNT_LINK_FAILED');
    }

    await client.query('COMMIT');

    return {
      supplier: {
        id: linkedSupplier.id,
        name: linkedSupplier.name,
        is_active: linkedSupplier.is_active,
      },
      user: newUser,
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;

  } finally {
    client.release();
  }
};
const getSupplierForUser = async (userId) => {
  const supplier = await supplierRepository.findByUserId(userId);

  if (!supplier) {
    throw new Error('SUPPLIER_NOT_FOUND');
  }

  if (!supplier.is_active) {
    throw new Error('SUPPLIER_INACTIVE');
  }

  return {
    id: supplier.id,
    name: supplier.name,
    is_active: supplier.is_active,
  };
};

module.exports = {
  createSupplierAccount,
  getSupplierForUser,
};