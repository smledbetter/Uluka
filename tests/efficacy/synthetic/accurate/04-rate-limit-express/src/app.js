const express = require('express');
const rateLimit = require('express-rate-limit');

const app = express();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

app.use(limiter);
app.use(express.json());

app.get('/api/data', (req, res) => {
  res.json({ items: [] });
});

app.post('/api/submit', (req, res) => {
  res.json({ received: true });
});

app.listen(3000);
