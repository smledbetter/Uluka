const mysql = require('mysql2');
const pool = mysql.createPool({ host: 'localhost', user: 'root' });

function findUser(username) {
  // SQL injection via string concatenation - contradicts parameterized query claim
  return pool.query("SELECT * FROM users WHERE name = '" + username + "'");
}

function searchProducts(term) {
  // Another injection vector
  return pool.query(`SELECT * FROM products WHERE title LIKE '%${term}%'`);
}

function deleteOrder(orderId) {
  // Safe - parameterized (but the above are not)
  return pool.query("DELETE FROM orders WHERE id = ?", [orderId]);
}

module.exports = { findUser, searchProducts, deleteOrder };
