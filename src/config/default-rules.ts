import type { Rule, RuleCategory, RuleSeverity } from '../detectors/types.js';
import { secretRules } from '../detectors/rules/secrets.js';
import { authRules } from '../detectors/rules/auth.js';
import { injectionRules } from '../detectors/rules/injection.js';
import { cryptoRules } from '../detectors/rules/crypto.js';
import { pythonSecretRules } from '../detectors/rules/python-secrets.js';
import { pythonInjectionRules } from '../detectors/rules/python-injection.js';

/**
 * Default rule registry combining all built-in detection rules
 */
export const DEFAULT_RULES: Rule[] = [
  ...secretRules,
  ...authRules,
  ...injectionRules,
  ...cryptoRules,
  ...pythonSecretRules,
  ...pythonInjectionRules,
];

/**
 * Rule counts by category for documentation
 */
export const RULE_COUNT = {
  secrets: secretRules.length + pythonSecretRules.length,
  auth: authRules.length,
  injection: injectionRules.length + pythonInjectionRules.length,
  crypto: cryptoRules.length,
  python: pythonSecretRules.length + pythonInjectionRules.length,
  total: DEFAULT_RULES.length,
};

/**
 * Get all rules for a specific category
 */
export function getRulesByCategory(category: RuleCategory): Rule[] {
  return DEFAULT_RULES.filter(rule => rule.category === category);
}

/**
 * Get all rules for a specific severity level
 */
export function getRulesBySeverity(severity: RuleSeverity): Rule[] {
  return DEFAULT_RULES.filter(rule => rule.severity === severity);
}

/**
 * Get a specific rule by ID
 */
export function getRuleById(id: string): Rule | undefined {
  return DEFAULT_RULES.find(rule => rule.id === id);
}
