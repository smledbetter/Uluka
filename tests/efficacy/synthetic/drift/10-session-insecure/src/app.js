const express = require('express');
const app = express();

// No session library, no cookie security configuration

app.use(express.json());

app.post('/login', (req, res) => {
  const { username, password } = req.body;
  // Just set a plain cookie with no security flags
  res.cookie('user', username);
  res.json({ loggedIn: true });
});

app.get('/profile', (req, res) => {
  const user = req.cookies?.user;
  res.json({ user });
});

app.listen(3000);
