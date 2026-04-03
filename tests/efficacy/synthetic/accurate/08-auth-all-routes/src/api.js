const express = require('express');
const app = express();

function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

// Auth middleware applied to all API routes
app.use('/api', requireAuth);

app.get('/api/users', requireAuth, (req, res) => {
  res.json([{ id: 1, name: 'Alice' }]);
});

app.post('/api/orders', requireAuth, (req, res) => {
  res.json({ orderId: 123 });
});

app.delete('/api/users/:id', requireAuth, (req, res) => {
  res.json({ deleted: true });
});

app.put('/api/settings', requireAuth, (req, res) => {
  res.json({ updated: true });
});

app.listen(3000);
