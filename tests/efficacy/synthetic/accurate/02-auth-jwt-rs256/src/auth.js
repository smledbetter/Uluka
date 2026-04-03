const jwt = require('jsonwebtoken');
const fs = require('fs');

const privateKey = fs.readFileSync('./keys/private.pem');
const publicKey = fs.readFileSync('./keys/public.pem');

function generateToken(userId) {
  return jwt.sign(
    { sub: userId, iss: 'api-service' },
    privateKey,
    { algorithm: 'RS256', expiresIn: '1h' }
  );
}

function verifyToken(token) {
  return jwt.verify(token, publicKey, { algorithms: ['RS256'], issuer: 'api-service' });
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing token' });
  }
  const decoded = verifyToken(header.slice(7));
  req.user = decoded;
  next();
}

module.exports = { generateToken, verifyToken, authMiddleware };
