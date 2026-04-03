// Configuration with hardcoded secrets
const config = {
  database: {
    host: 'db.example.com',
    port: 5432,
    user: 'admin',
  },
  // Hardcoded API key - contradicts README claim
  api_key: "sk-proj-abcdefghijklmnopqrstuvwxyz123456",
  secret: "mysupersecretvalue1234567890abcdef",
};

function getStripeKey() {
  // Should use process.env but it's hardcoded
  return config.api_key;
}

module.exports = { config, getStripeKey };
