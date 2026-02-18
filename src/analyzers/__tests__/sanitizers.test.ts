import { describe, it, expect } from 'vitest';
import { isSanitizerCall, isSanitizerImport, KNOWN_SANITIZER_CALLS } from '../sanitizers.js';

describe('isSanitizerCall', () => {
  describe('Zod patterns', () => {
    it('recognizes .parse(', () => {
      expect(isSanitizerCall('.parse(')).toBe(true);
    });

    it('recognizes .safeParse(', () => {
      expect(isSanitizerCall('.safeParse(')).toBe(true);
    });

    it('recognizes z.string()', () => {
      expect(isSanitizerCall('z.string()')).toBe(true);
    });

    it('recognizes z.object(', () => {
      expect(isSanitizerCall('z.object(')).toBe(true);
    });
  });

  describe('Joi patterns', () => {
    it('recognizes .validate(', () => {
      expect(isSanitizerCall('.validate(')).toBe(true);
    });

    it('recognizes Joi.object(', () => {
      expect(isSanitizerCall('Joi.object(')).toBe(true);
    });
  });

  describe('express-validator patterns', () => {
    it('recognizes body(', () => {
      expect(isSanitizerCall('body(')).toBe(true);
    });

    it('recognizes param(', () => {
      expect(isSanitizerCall('param(')).toBe(true);
    });

    it('recognizes query(', () => {
      expect(isSanitizerCall('query(')).toBe(true);
    });

    it('recognizes validationResult(', () => {
      expect(isSanitizerCall('validationResult(')).toBe(true);
    });
  });

  describe('DOMPurify patterns', () => {
    it('recognizes DOMPurify.sanitize(', () => {
      expect(isSanitizerCall('DOMPurify.sanitize(')).toBe(true);
    });
  });

  describe('conservative: unknown functions NOT recognized', () => {
    it('does not recognize myCustomSanitize(', () => {
      expect(isSanitizerCall('myCustomSanitize(')).toBe(false);
    });

    it('does not recognize sanitizeInput(', () => {
      expect(isSanitizerCall('sanitizeInput(')).toBe(false);
    });

    it('does not recognize cleanData(', () => {
      expect(isSanitizerCall('cleanData(')).toBe(false);
    });
  });

  describe('conservative: type casts NOT recognized', () => {
    it('does not recognize Number(', () => {
      expect(isSanitizerCall('Number(')).toBe(false);
    });

    it('does not recognize String(', () => {
      expect(isSanitizerCall('String(')).toBe(false);
    });

    it('does not recognize parseInt(', () => {
      expect(isSanitizerCall('parseInt(')).toBe(false);
    });

    it('does not recognize Boolean(', () => {
      expect(isSanitizerCall('Boolean(')).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('returns false for empty string', () => {
      expect(isSanitizerCall('')).toBe(false);
    });

    it('partial match "unauthorized" does not match "auth" sanitizer', () => {
      // "auth" is not even a sanitizer pattern — but if something like "validate" were
      // a short word, "unauthorized" must not accidentally match
      expect(isSanitizerCall('unauthorized')).toBe(false);
    });

    it('does not match partial prefix — "body" does not match "embody("', () => {
      expect(isSanitizerCall('embody(')).toBe(false);
    });

    it('does not match partial suffix — "parse" without leading dot is not recognized', () => {
      // .parse( is known but bare "parse(" is not
      expect(isSanitizerCall('parse(')).toBe(false);
    });
  });
});

describe('isSanitizerImport', () => {
  it('recognizes zod', () => {
    expect(isSanitizerImport('zod')).toBe(true);
  });

  it('recognizes joi', () => {
    expect(isSanitizerImport('joi')).toBe(true);
  });

  it('recognizes express-validator', () => {
    expect(isSanitizerImport('express-validator')).toBe(true);
  });

  it('recognizes dompurify', () => {
    expect(isSanitizerImport('dompurify')).toBe(true);
  });

  it('recognizes class-validator', () => {
    expect(isSanitizerImport('class-validator')).toBe(true);
  });

  it('recognizes yup', () => {
    expect(isSanitizerImport('yup')).toBe(true);
  });

  it('recognizes superstruct', () => {
    expect(isSanitizerImport('superstruct')).toBe(true);
  });

  it('recognizes io-ts', () => {
    expect(isSanitizerImport('io-ts')).toBe(true);
  });

  it('does not recognize an unknown library', () => {
    expect(isSanitizerImport('my-custom-validator')).toBe(false);
  });

  it('does not recognize express (not a validation library)', () => {
    expect(isSanitizerImport('express')).toBe(false);
  });

  it('does not recognize lodash', () => {
    expect(isSanitizerImport('lodash')).toBe(false);
  });

  it('is case-sensitive — Zod (capital) is not recognized', () => {
    expect(isSanitizerImport('Zod')).toBe(false);
  });
});

describe('KNOWN_SANITIZER_CALLS', () => {
  it('is exported as an array of strings', () => {
    expect(Array.isArray(KNOWN_SANITIZER_CALLS)).toBe(true);
    expect(KNOWN_SANITIZER_CALLS.length).toBeGreaterThan(0);
    for (const entry of KNOWN_SANITIZER_CALLS) {
      expect(typeof entry).toBe('string');
    }
  });

  it('contains .parse(', () => {
    expect(KNOWN_SANITIZER_CALLS).toContain('.parse(');
  });

  it('contains DOMPurify.sanitize(', () => {
    expect(KNOWN_SANITIZER_CALLS).toContain('DOMPurify.sanitize(');
  });
});
