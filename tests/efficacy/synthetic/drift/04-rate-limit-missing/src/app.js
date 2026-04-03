const express = require('express');
const app = express();

// No rate limiting middleware installed at all

app.use(express.json());

app.post('/api/payments', (req, res) => {
  const { amount, recipient } = req.body;
  res.json({ status: 'processed', amount, recipient });
});

app.get('/api/balance', (req, res) => {
  res.json({ balance: 1000 });
});

app.post('/api/transfer', (req, res) => {
  res.json({ transferred: true });
});

app.listen(3000);
