const express = require('express');
const app = express();

// No CSRF middleware - csurf not imported or used

app.use(express.urlencoded({ extended: true }));

app.post('/admin/settings', (req, res) => {
  // No CSRF token validation
  const { siteName, adminEmail } = req.body;
  res.json({ updated: true, siteName, adminEmail });
});

app.post('/admin/users/delete', (req, res) => {
  const { userId } = req.body;
  res.json({ deleted: true, userId });
});

app.listen(3000);
