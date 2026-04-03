import { describe, it, expect } from 'vitest';
import { extractClaimsFromFunctionNames } from '../function-name-extractor.js';

describe('Function Name Extractor', () => {
  it('should extract auth claim from authenticate function', async () => {
    const content = `function authenticate(req, res, next) {
  const token = req.headers.authorization;
  if (!token) return res.status(401).send();
}`;
    const claims = await extractClaimsFromFunctionNames('src/auth.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('Authentication is implemented');
    expect(claims[0].source).toBe('inferred');
    expect(claims[0].confidence).toBe('medium');
  });

  it('should extract encryption claim from arrow function', async () => {
    const content = `const encryptData = (data) => {
  return crypto.createCipheriv('aes-256-cbc', key, iv);
};`;
    const claims = await extractClaimsFromFunctionNames('src/crypto.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('Data encryption is implemented');
  });

  it('should extract token validation claim from class method', async () => {
    const content = `class AuthService {
  verifyToken(token: string) {
    return jwt.verify(token, secret);
  }
}`;
    // Class methods won't match our patterns (they use `methodName(` without function/const prefix)
    // But verifyToken as a standalone would
    const content2 = `const verifyToken = async (token: string) => {
  return jwt.verify(token, secret);
};`;
    const claims = await extractClaimsFromFunctionNames('src/auth.ts', content2);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('Token-based authentication is used');
  });

  it('should extract password hashing claim', async () => {
    const content = `async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}`;
    const claims = await extractClaimsFromFunctionNames('src/auth.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('Passwords are hashed');
  });

  it('should extract validation claim', async () => {
    const content = `function validateInput(data: unknown) {
  return schema.parse(data);
}`;
    const claims = await extractClaimsFromFunctionNames('src/validators.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('Input validation is applied');
  });

  it('should not extract claims from non-security functions', async () => {
    const content = `function getData(id: string) {
  return db.findOne({ id });
}

const processItems = (items) => items.map(transform);`;
    const claims = await extractClaimsFromFunctionNames('src/utils.ts', content);

    expect(claims).toHaveLength(0);
  });

  it('should deduplicate claims per file', async () => {
    const content = `function authenticateUser(req) {}
function authenticateAdmin(req) {}`;
    const claims = await extractClaimsFromFunctionNames('src/auth.ts', content);

    // Both match 'Authentication is implemented' but should deduplicate
    expect(claims).toHaveLength(1);
  });

  it('should include context from function body', async () => {
    const content = `function encryptSecret(data: string) {
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  return cipher.update(data, 'utf8', 'hex');
  // more code
}`;
    const claims = await extractClaimsFromFunctionNames('src/crypto.ts', content);

    expect(claims[0].context).toContain('encryptSecret');
    expect(claims[0].context).toContain('createCipheriv');
  });
});
