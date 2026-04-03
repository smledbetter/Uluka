const bcrypt = require('bcrypt');

const SALT_ROUNDS = 12;

async function hashPassword(plaintext) {
  const salt = await bcrypt.genSalt(SALT_ROUNDS);
  return bcrypt.hash(plaintext, salt);
}

async function verifyPassword(plaintext, hash) {
  return bcrypt.compare(plaintext, hash);
}

async function createUser(db, username, password) {
  const hashedPassword = await hashPassword(password);
  return db.insert({ username, password: hashedPassword });
}

async function loginUser(db, username, password) {
  const user = await db.findByUsername(username);
  if (!user) return null;
  const isValid = await verifyPassword(password, user.password);
  return isValid ? user : null;
}

module.exports = { hashPassword, verifyPassword, createUser, loginUser };
