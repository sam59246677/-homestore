
const bcrypt = require('bcrypt');

const userRepository = require('../repositories/user.repository');

// Register a new customer
const registerUser = async (userData) => {
  const {
    first_name,
    last_name,
    email,
    password,
    phone,
  } = userData;

  // Check whether email already exists
  const existingUser = await userRepository.findByEmail(email);

  if (existingUser) {
    throw new Error('EMAIL_ALREADY_EXISTS');
  }

  // Hash password
  const saltRounds = 12;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  // Create customer account
  try {
    const newUser = await userRepository.create({
      role_id: 2,
      first_name,
      last_name,
      email,
      password_hash: passwordHash,
      phone,
    });

    return newUser;
  } catch (error) {
    // Handle duplicate email error from PostgreSQL
    if (
      error.code === '23505' &&
      error.constraint === 'users_email_key'
    ) {
      throw new Error('EMAIL_ALREADY_EXISTS');
    }

    // Pass unexpected errors to the caller
    throw error;
  }
};

// Login an existing user
const loginUser = async (email, password) => {
  // 1. Find user by email
  const user = await userRepository.findByEmail(email);

  if (!user) {
    throw new Error('INVALID_CREDENTIALS');
  }

  // 2. Check whether account is active
  if (!user.is_active) {
    throw new Error('INVALID_CREDENTIALS');
  }

  // 3. Compare password with stored hash
  const isPasswordValid = await bcrypt.compare(
    password,
    user.password_hash
  );

  if (!isPasswordValid) {
    throw new Error('INVALID_CREDENTIALS');
  }

  // 4. Return safe user data
  return {
    id: user.id,
    role_id: user.role_id,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
  };
};


module.exports = {
  registerUser,
  loginUser,
};