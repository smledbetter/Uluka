/**
 * SARIF 2.1.0 Zod validation schemas
 * Validates imported SARIF files against the OASIS standard
 */

import { z } from 'zod';

export const SarifMessageSchema = z.object({
  text: z.string(),
});

export const SarifArtifactLocationSchema = z.object({
  uri: z.string(),
  uriBaseId: z.string().optional(),
  index: z.number().optional(),
});

export const SarifRegionSchema = z.object({
  startLine: z.number().int().positive(),
  startColumn: z.number().int().nonnegative().optional(),
  endLine: z.number().int().positive().optional(),
  endColumn: z.number().int().nonnegative().optional(),
});

export const SarifPhysicalLocationSchema = z.object({
  artifactLocation: SarifArtifactLocationSchema,
  region: SarifRegionSchema.optional(),
});

export const SarifLocationSchema = z.object({
  physicalLocation: SarifPhysicalLocationSchema,
});

export const SarifResultSchema = z.object({
  ruleId: z.string(),
  level: z.enum(['error', 'warning', 'note']).optional().default('warning'),
  message: SarifMessageSchema,
  locations: z.array(SarifLocationSchema).optional().default([]),
  fingerprints: z.record(z.string()).optional(),
  partialFingerprints: z.record(z.string()).optional(),
});

export const SarifRuleSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  shortDescription: SarifMessageSchema.optional(),
  fullDescription: SarifMessageSchema.optional(),
  help: SarifMessageSchema.optional(),
  properties: z.object({
    category: z.string().optional(),
    tags: z.array(z.string()).optional(),
  }).passthrough().optional(),
});

export const SarifDriverSchema = z.object({
  name: z.string(),
  version: z.string().optional(),
  informationUri: z.string().optional(),
  rules: z.array(SarifRuleSchema).optional(),
});

export const SarifToolSchema = z.object({
  driver: SarifDriverSchema,
});

export const SarifRunSchema = z.object({
  tool: SarifToolSchema,
  results: z.array(SarifResultSchema).optional().default([]),
});

export const SarifLogSchema = z.object({
  version: z.literal('2.1.0'),
  $schema: z.string().optional(),
  runs: z.array(SarifRunSchema).min(1),
});

// Inferred types
export type SarifLog = z.infer<typeof SarifLogSchema>;
export type SarifRun = z.infer<typeof SarifRunSchema>;
export type SarifResult = z.infer<typeof SarifResultSchema>;
export type SarifLocation = z.infer<typeof SarifLocationSchema>;
export type SarifRule = z.infer<typeof SarifRuleSchema>;
