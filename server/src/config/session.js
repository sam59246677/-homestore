
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const pool = require('./db');

// Validate session secret
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error( 'SESSION_SECRET must be defined and contain at least 32 characters' );
}

const sessionStore = new PgSession({
  pool,
  tableName: 'user_sessions',
  createTableIfMissing: false,
  pruneSessionInterval: 15 * 60,
});

const sessionMiddleware = session({
  store: sessionStore,
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  name: 'homestore.sid',
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24,
  },
});

module.exports = sessionMiddleware;