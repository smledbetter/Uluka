/**
 * Detection engine module - exports all detection functionality
 */

// Core types
export type { Rule, Finding, RuleSeverity, RuleCategory } from './types.js';

// Rule engine
export { RuleEngine } from './rule-engine.js';
export type { SuppressionConfig } from './rule-engine.js';

// Individual rule sets
export { secretRules } from './rules/secrets.js';
export { authRules } from './rules/auth.js';
export { injectionRules } from './rules/injection.js';
export { cryptoRules } from './rules/crypto.js';
