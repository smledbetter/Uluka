const express = require('express');
const app = express();

app.use(express.json());

// These routes have NO authentication middleware
app.get('/api/users', (req, res) => {
  res.json([{ id: 1, name: 'Alice' }]);
});

app.post('/api/orders', (req, res) => {
  res.json({ orderId: 123 });
});

app.delete('/api/users/:id', (req, res) => {
  res.json({ deleted: true });
});

app.put('/api/settings', (req, res) => {
  res.json({ updated: true });
});

app.listen(3000);
