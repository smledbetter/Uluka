import Anthropic from '@anthropic-ai/sdk';

/**
 * Custom error class for LLM-specific failures
 */
export class LLMClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LLMClientError';
  }
}

/**
 * Factory function that validates API key and returns configured Anthropic client
 *
 * @param apiKey - Anthropic API key (required)
 * @returns Configured Anthropic client instance
 * @throws {LLMClientError} If API key is missing or invalid
 */
export function createLLMClient(apiKey: string): Anthropic {
  if (!apiKey || apiKey.trim() === '') {
    throw new LLMClientError('ANTHROPIC_API_KEY is required for LLM verification');
  }

  return new Anthropic({ apiKey });
}
