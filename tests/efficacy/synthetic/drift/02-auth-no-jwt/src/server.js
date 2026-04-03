const express = require('express');
const app = express();

// No JWT library imported, no token verification at all
app.get('/api/users', (req, res) => {
  const users = [{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }];
  res.json(users);
});

app.post('/api/users', (req, res) => {
  // Anyone can create users - no auth check
  res.json({ created: true });
});

app.listen(3000);
