import { describe, it, expect } from 'vitest';
import { RateLimitingVerifier } from '../type-verifiers/rate-limiting-verifier.js';
import type { Claim, CodeLocation } from '../../types/claim.js';

function makeClaim(text: string, file = 'src/test.ts'): Claim {
  return {
    id: 'test-1',
    text,
    source: 'comment',
    file,
    line: 1,
    confidence: 'high',
  };
}

describe('RateLimitingVerifier', () => {
  const verifier = new RateLimitingVerifier();
  const emptyLocations: CodeLocation[] = [];
  const noFindings: any[] = [];

  describe('canVerify', () => {
    it('should handle claims containing "rate limit"', () => {
      expect(verifier.canVerify(makeClaim('API endpoints enforce a rate limit of 100 req/min'))).toBe(true);
    });

    it('should handle claims containing "throttle"', () => {
      expect(verifier.canVerify(makeClaim('Requests are throttled to prevent abuse'))).toBe(true);
    });

    it('should handle claims containing "request limit"', () => {
      expect(verifier.canVerify(makeClaim('A request limit of 50 per second is enforced'))).toBe(true);
    });

    it('should handle claims containing "429"', () => {
      expect(verifier.canVerify(makeClaim('The API returns 429 Too Many Requests when the limit is exceeded'))).toBe(true);
    });

    it('should handle claims containing "abuse prevention"', () => {
      expect(verifier.canVerify(makeClaim('We implement abuse prevention on the login endpoint'))).toBe(true);
    });

    it('should handle case-insensitive matching', () => {
      expect(verifier.canVerify(makeClaim('RATE LIMIT applied globally'))).toBe(true);
      expect(verifier.canVerify(makeClaim('Throttle middleware protects routes'))).toBe(true);
    });

    it('should not handle unrelated claims', () => {
      expect(verifier.canVerify(makeClaim('Data is encrypted with AES-256'))).toBe(false);
      expect(verifier.canVerify(makeClaim('Passwords are hashed with bcrypt'))).toBe(false);
      expect(verifier.canVerify(makeClaim('JWT tokens are used for authentication'))).toBe(false);
      expect(verifier.canVerify(makeClaim('Inputs are validated with Zod'))).toBe(false);
    });
  });

  describe('linkEvidence — express-rate-limit', () => {
    it('should detect express-rate-limit import + rateLimit() call with high confidence', () => {
      const sourceCode = new Map([
        ['src/middleware/rateLimiter.ts', `
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
});

app.use(limiter);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('API is rate limited to 100 requests per 15 minutes via express-rate-limit'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThan(0);
      expect(evidence.explanation).toMatch(/express-rate-limit|rateLimit/i);
    });

    it('should detect require() form of express-rate-limit with high confidence', () => {
      const sourceCode = new Map([
        ['src/app.js', `
const rateLimit = require('express-rate-limit');

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 50,
  message: 'Too many requests',
});

router.use('/api/', apiLimiter);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('API endpoints enforce rate limits using express-rate-limit'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThan(0);
    });
  });

  describe('linkEvidence — bottleneck', () => {
    it('should detect Bottleneck import + instantiation with high confidence', () => {
      const sourceCode = new Map([
        ['src/services/api.ts', `
import Bottleneck from 'bottleneck';

const limiter = new Bottleneck({
  maxConcurrent: 5,
  minTime: 200,
});

export const throttledFetch = limiter.wrap(fetch);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Outbound API calls are throttled with Bottleneck'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThan(0);
      expect(evidence.explanation).toMatch(/bottleneck/i);
    });

    it('should detect Bottleneck require() form with high confidence', () => {
      const sourceCode = new Map([
        ['src/queue.js', `
const Bottleneck = require('bottleneck');

const limiter = new Bottleneck({ reservoir: 10, reservoirRefreshInterval: 1000 });

limiter.schedule(() => apiCall());
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Request queue uses Bottleneck to throttle calls'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThan(0);
    });
  });

  describe('linkEvidence — custom 429 middleware', () => {
    it('should detect res.status(429) response with medium confidence', () => {
      const sourceCode = new Map([
        ['src/middleware/rateLimiter.ts', `
export function rateLimiter(req: Request, res: Response, next: NextFunction) {
  const count = getRequestCount(req.ip);
  if (count > 100) {
    return res.status(429).json({ error: 'Too Many Requests' });
  }
  next();
}
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Custom rate limiter middleware returns 429 when limit exceeded'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('medium');
      expect(evidence.supporting.length).toBeGreaterThan(0);
      expect(evidence.explanation).toMatch(/429|custom/i);
    });

    it('should detect statusCode = 429 assignment with medium confidence', () => {
      const sourceCode = new Map([
        ['src/middleware/throttle.js', `
function throttleMiddleware(req, res, next) {
  if (isRateLimited(req)) {
    res.statusCode = 429;
    res.end('Rate limit exceeded');
    return;
  }
  next();
}
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Middleware enforces throttling with 429 status'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('medium');
      expect(evidence.supporting.length).toBeGreaterThan(0);
    });

    it('should detect rate/limit/throttle variable names in middleware with medium confidence', () => {
      const sourceCode = new Map([
        ['src/middleware/index.ts', `
const rateLimitMap = new Map<string, number>();

export function throttleMiddleware(req: Request, res: Response, next: NextFunction) {
  const limitCount = rateLimitMap.get(req.ip) ?? 0;
  if (limitCount >= MAX_REQUESTS) {
    res.status(429).send('Limit exceeded');
    return;
  }
  rateLimitMap.set(req.ip, limitCount + 1);
  next();
}
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Custom throttle middleware limits requests per IP'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('medium');
      expect(evidence.supporting.length).toBeGreaterThan(0);
    });
  });

  describe('linkEvidence — low confidence cases', () => {
    it('should return low confidence when no rate limiting patterns found', () => {
      const sourceCode = new Map([
        ['src/routes.ts', `
app.get('/data', (req, res) => {
  res.json({ data: [] });
});
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('API endpoints are protected by rate limiting'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('low');
      expect(evidence.supporting).toHaveLength(0);
      expect(evidence.explanation).toMatch(/no rate limit|not found|no.*pattern/i);
    });

    it('should return low confidence for vague "We use rate limiting" claim', () => {
      const evidence = verifier.linkEvidence(
        makeClaim('We use rate limiting'),
        emptyLocations, noFindings, new Map(),
      );

      expect(evidence.confidence).toBe('low');
    });

    it('should return low confidence with empty sourceCode map', () => {
      const evidence = verifier.linkEvidence(
        makeClaim('API is rate limited to 100 req/min'),
        emptyLocations, noFindings, new Map(),
      );

      expect(evidence.confidence).toBe('low');
    });
  });

  describe('linkEvidence — file filtering', () => {
    it('should only scan TS/JS files and ignore .py, .rb, .go files', () => {
      const sourceCode = new Map([
        ['app/middleware.py', `
# Python rate limiting
from ratelimit import limits

@limits(calls=100, period=60)
def api_endpoint():
    pass
`],
        ['src/server.go', `
// Go rate limiter
limiter := rate.NewLimiter(rate.Every(time.Second), 10)
`],
        ['src/app.ts', `
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({ windowMs: 60000, max: 100 });
app.use(limiter);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('API is rate limited using express-rate-limit'),
        emptyLocations, noFindings, sourceCode,
      );

      // Should find evidence only from .ts file
      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.every(f => f.file.endsWith('.ts') || f.file.endsWith('.js'))).toBe(true);
    });

    it('should handle multiple JS/TS files and aggregate evidence', () => {
      const sourceCode = new Map([
        ['src/middleware/rateLimiter.ts', `
import rateLimit from 'express-rate-limit';

export const globalLimiter = rateLimit({ windowMs: 900000, max: 100 });
`],
        ['src/routes/auth.ts', `
import rateLimit from 'express-rate-limit';

export const authLimiter = rateLimit({ windowMs: 60000, max: 5 });

router.post('/login', authLimiter, loginHandler);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Rate limiting is applied globally and per route with express-rate-limit'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.supporting.length).toBeGreaterThan(2);
    });
  });
});
