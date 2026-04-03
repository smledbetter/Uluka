const speakeasy = require('speakeasy');
const qrcode = require('qrcode');

function generateSecret(username) {
  const secret = speakeasy.generateSecret({
    name: `MyApp:${username}`,
    issuer: 'MyApp',
    length: 32,
  });
  return { base32: secret.base32, otpauthUrl: secret.otpauth_url };
}

async function getQRCode(otpauthUrl) {
  return qrcode.toDataURL(otpauthUrl);
}

function verifyTOTP(secret, token) {
  return speakeasy.totp.verify({
    secret: secret,
    encoding: 'base32',
    token: token,
    window: 1,
  });
}

function enrollUser(req, res) {
  const { username } = req.user;
  const { base32, otpauthUrl } = generateSecret(username);
  req.session.mfaSecret = base32;
  getQRCode(otpauthUrl).then(qr => res.json({ qr, secret: base32 }));
}

function verifyEnrollment(req, res) {
  const { token } = req.body;
  const isValid = verifyTOTP(req.session.mfaSecret, token);
  if (isValid) {
    res.json({ enrolled: true });
  } else {
    res.status(400).json({ error: 'Invalid TOTP code' });
  }
}

module.exports = { generateSecret, verifyTOTP, enrollUser, verifyEnrollment };
