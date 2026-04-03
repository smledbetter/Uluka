const express = require('express');
const { body, param, validationResult } = require('express-validator');
const router = express.Router();

router.post('/users',
  body('email').isEmail().normalizeEmail(),
  body('name').trim().isLength({ min: 2, max: 100 }),
  body('age').isInt({ min: 0, max: 150 }),
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }
    res.json({ created: true });
  }
);

router.put('/users/:id',
  param('id').isUUID(),
  body('name').optional().trim().isLength({ min: 2, max: 100 }),
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }
    res.json({ updated: true });
  }
);

module.exports = router;
