// Storage service - writes user data to disk
const fs = require('fs');

function saveUserData(userId, data) {
  // Just write it as plain JSON - no encryption at all
  const payload = JSON.stringify(data);
  fs.writeFileSync(`/data/${userId}.json`, payload);
}

function loadUserData(userId) {
  const raw = fs.readFileSync(`/data/${userId}.json`, 'utf-8');
  return JSON.parse(raw);
}

module.exports = { saveUserData, loadUserData };
