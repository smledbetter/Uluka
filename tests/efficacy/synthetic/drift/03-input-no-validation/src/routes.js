const express = require('express');
const router = express.Router();

// No Zod or any validation library imported

router.post('/register', (req, res) => {
  // Directly using req.body without any validation
  const { username, email, password } = req.body;
  const user = { username, email, password, createdAt: new Date() };
  res.json({ success: true, user });
});

router.put('/profile', (req, res) => {
  // No schema validation on update payload
  const updates = req.body;
  res.json({ updated: true, data: updates });
});

module.exports = router;
