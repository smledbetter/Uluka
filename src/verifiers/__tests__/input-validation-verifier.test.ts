import { describe, it, expect } from 'vitest';
import { InputValidationVerifier } from '../type-verifiers/input-validation-verifier.js';
import type { Claim, CodeLocation } from '../../types/claim.js';

function makeClaim(text: string): Claim {
  return {
    id: 'test-1',
    text,
    source: 'comment',
    file: 'src/test.ts',
    line: 1,
    confidence: 'high',
  };
}

describe('InputValidationVerifier', () => {
  const verifier = new InputValidationVerifier();

  describe('canVerify', () => {
    it('should handle validation claims', () => {
      expect(verifier.canVerify(makeClaim('User input is validated'))).toBe(true);
      expect(verifier.canVerify(makeClaim('Inputs are sanitized'))).toBe(true);
      expect(verifier.canVerify(makeClaim('We use Zod for validation'))).toBe(true);
    });

    it('should not handle unrelated claims', () => {
      expect(verifier.canVerify(makeClaim('Passwords are hashed with bcrypt'))).toBe(false);
      expect(verifier.canVerify(makeClaim('Routes require authentication'))).toBe(false);
    });
  });

  describe('linkEvidence', () => {
    const emptyLocations: CodeLocation[] = [];
    const noFindings: any[] = [];

    it('should detect Zod validation with high confidence', () => {
      const sourceCode = new Map([
        ['src/api.ts', `
import { z } from 'zod';
const userSchema = z.object({
  name: z.string(),
  email: z.string().email(),
});
const data = userSchema.parse(req.body);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('All user input is validated with Zod schemas'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.explanation).toContain('zod');
    });

    it('should detect Joi validation with high confidence', () => {
      const sourceCode = new Map([
        ['src/api.ts', `
const schema = Joi.object({
  name: Joi.string().required(),
});
const { error } = schema.validate(req.body);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Request bodies are validated using Joi'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.confidence).toBe('high');
      expect(evidence.explanation).toContain('joi');
    });

    it('should detect express-validator with medium confidence', () => {
      const sourceCode = new Map([
        ['src/routes.ts', `
app.post('/users',
  body('email').isEmail(),
  body('name').isString(),
  (req, res) => {
    const errors = validationResult(req);
  }
);
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Input validation is applied to all endpoints'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.explanation).toContain('express-validator');
    });

    it('should report no validation detected', () => {
      const sourceCode = new Map([
        ['src/api.ts', `
app.post('/users', (req, res) => {
  db.create(req.body);
  res.json({ ok: true });
});
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('All inputs are validated before processing'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.explanation).toContain('No validation framework');
    });

    it('should detect class-validator decorators', () => {
      const sourceCode = new Map([
        ['src/dto.ts', `
class CreateUserDto {
  @IsString()
  name: string;

  @IsEmail()
  email: string;
}
`],
      ]);

      const evidence = verifier.linkEvidence(
        makeClaim('Input validation is enforced via decorators'),
        emptyLocations, noFindings, sourceCode,
      );

      expect(evidence.explanation).toContain('class-validator');
    });
  });
});
