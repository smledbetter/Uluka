const crypto = require('crypto');
const passport = require('passport');
const { Strategy: OAuth2Strategy } = require('passport-oauth2');

function generateCodeVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

function generateCodeChallenge(verifier) {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

passport.use(new OAuth2Strategy({
  authorizationURL: 'https://idp.example.com/authorize',
  tokenURL: 'https://idp.example.com/token',
  clientID: process.env.OAUTH_CLIENT_ID,
  callbackURL: '/auth/callback',
  pkce: true,
  state: true,
}, (accessToken, refreshToken, profile, done) => {
  done(null, { accessToken, profile });
}));

function startAuth(req, res) {
  const code_verifier = generateCodeVerifier();
  const code_challenge = generateCodeChallenge(code_verifier);
  req.session.code_verifier = code_verifier;
  passport.authenticate('oauth2', {
    code_challenge,
    code_challenge_method: 'S256',
  })(req, res);
}

module.exports = { startAuth, generateCodeVerifier, generateCodeChallenge };
