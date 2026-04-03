/**
 * Sanitizer Registry (FLOW-05)
 *
 * Identifies known validation/sanitization function calls and library imports.
 * Used by the taint analyzer to determine when tainted data becomes safe.
 *
 * Security posture: CONSERVATIVE — only KNOWN libraries and exact call patterns
 * clear taint. Unknown functions and type casts (Number(), String(), etc.) do NOT
 * clear taint. Fail closed.
 */

/**
 * Exact call-site patterns that indicate data has been validated or sanitized.
 *
 * Rules for entries:
 * - Must be exact prefix strings that uniquely identify a known sanitizer call
 * - Must NOT include generic type casts (Number, String, parseInt, Boolean, etc.)
 * - Must NOT be so short that they match unrelated identifiers (e.g., avoid bare "parse(")
 */
export const KNOWN_SANITIZER_CALLS: string[] = [
  // Zod
  '.parse(',
  '.safeParse(',
  'z.string()',
  'z.object(',
  'z.array(',
  'z.number(',
  'z.boolean(',
  'z.enum(',
  'z.union(',
  'z.literal(',
  'z.record(',
  'z.tuple(',
  'z.optional(',
  'z.nullable(',
  'z.coerce.',

  // Joi
  '.validate(',
  'Joi.object(',
  'Joi.string(',
  'Joi.number(',
  'Joi.boolean(',
  'Joi.array(',
  'Joi.alternatives(',

  // express-validator
  'body(',
  'param(',
  'query(',
  'validationResult(',
  'checkSchema(',
  'matchedData(',

  // DOMPurify
  'DOMPurify.sanitize(',

  // yup
  'yup.object(',
  'yup.string(',
  'yup.number(',
  'yup.boolean(',
  'yup.array(',

  // class-validator (decorator calls in class context)
  'validate(',         // class-validator's validate() function
  'validateSync(',

  // superstruct
  'assert(',
  'is(',
  'create(',
  'mask(',
  'validate(',

  // io-ts
  '.decode(',
  '.is(',
];

/**
 * Known validation/sanitization library module specifiers.
 * Only exact lowercase matches are recognized (conservative, case-sensitive).
 */
const KNOWN_SANITIZER_MODULES = new Set<string>([
  'zod',
  'joi',
  'express-validator',
  'dompurify',
  'class-validator',
  'yup',
  'superstruct',
  'io-ts',
]);

/**
 * Returns true if `expression` exactly matches one of the known sanitizer
 * call patterns.
 *
 * Matching is exact string equality against KNOWN_SANITIZER_CALLS — no
 * substring or regex matching — so partial names like "embody(" or bare
 * "parse(" will not incorrectly match "body(" or ".parse(". Unknown functions
 * and type casts always return false.
 */
export function isSanitizerCall(expression: string): boolean {
  if (!expression) return false;
  return KNOWN_SANITIZER_CALLS.includes(expression);
}

/**
 * Returns true if `moduleSpecifier` is a known validation/sanitization library.
 *
 * Comparison is exact and case-sensitive. 'Zod' !== 'zod'.
 */
export function isSanitizerImport(moduleSpecifier: string): boolean {
  return KNOWN_SANITIZER_MODULES.has(moduleSpecifier);
}
