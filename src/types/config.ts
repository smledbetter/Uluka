import { z } from 'zod';

export interface UlukaConfig {
  version?: string;
  exclude?: string[];
  disabledRules?: string[];
  disabledCategories?: string[];
}

export const ConfigSchema = z.object({
  version: z.string().optional(),
  exclude: z.array(z.string()).optional(),
  disabledRules: z.array(z.string()).optional(),
  disabledCategories: z.array(z.string()).optional(),
});

export type ValidatedConfig = z.infer<typeof ConfigSchema>;
