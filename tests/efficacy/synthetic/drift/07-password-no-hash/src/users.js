// User management - stores plaintext passwords
const users = new Map();

function createUser(username, password) {
  // Storing password directly without hashing
  users.set(username, {
    username,
    password: password,  // plaintext!
    createdAt: new Date()
  });
  return { username, created: true };
}

function checkPassword(username, password) {
  const user = users.get(username);
  if (!user) return false;
  // Direct string comparison - no hashing at all
  return user.password === password;
}

module.exports = { createUser, checkPassword };
