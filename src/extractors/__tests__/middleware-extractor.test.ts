import { describe, it, expect } from 'vitest';
import { extractMiddlewareClaims } from '../middleware-extractor.js';

describe('Middleware Extractor', () => {
  it('should extract security headers claim from helmet', async () => {
    const content = `app.use(helmet());`;
    const claims = await extractMiddlewareClaims('src/app.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('HTTP security headers are configured');
    expect(claims[0].source).toBe('inferred');
    expect(claims[0].confidence).toBe('medium');
  });

  it('should extract CORS claim', async () => {
    const content = `app.use(cors({ origin: 'https://example.com' }));`;
    const claims = await extractMiddlewareClaims('src/app.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('CORS policy is configured');
  });

  it('should extract auth middleware claim from router', async () => {
    const content = `router.use(requireAuth);`;
    const claims = await extractMiddlewareClaims('src/routes.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('Routes are protected by authentication middleware');
  });

  it('should extract rate limiting claim', async () => {
    const content = `app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 100 }));`;
    const claims = await extractMiddlewareClaims('src/app.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('Rate limiting is applied');
  });

  it('should extract CSRF protection claim', async () => {
    const content = `app.use(csrf({ cookie: true }));`;
    const claims = await extractMiddlewareClaims('src/app.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('CSRF protection is enabled');
  });

  it('should extract session claim with low confidence', async () => {
    const content = `app.use(session({ secret: 'key', resave: false }));`;
    const claims = await extractMiddlewareClaims('src/app.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('Session management is configured');
    expect(claims[0].confidence).toBe('low');
  });

  it('should not extract claims from non-security middleware', async () => {
    const content = `app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));`;
    const claims = await extractMiddlewareClaims('src/app.ts', content);

    expect(claims).toHaveLength(0);
  });

  it('should extract multiple middleware claims from same file', async () => {
    const content = `app.use(helmet());
app.use(cors({ origin: '*' }));
app.use(rateLimit({ max: 100 }));`;
    const claims = await extractMiddlewareClaims('src/app.ts', content);

    expect(claims).toHaveLength(3);
  });

  it('should handle passport.authenticate middleware', async () => {
    const content = `router.use(passport.authenticate('jwt', { session: false }));`;
    const claims = await extractMiddlewareClaims('src/routes.ts', content);

    expect(claims).toHaveLength(1);
    expect(claims[0].text).toBe('Routes are protected by authentication middleware');
  });
});
