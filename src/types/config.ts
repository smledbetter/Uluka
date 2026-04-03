import { z } from "zod";

// New expanded schema for Phase 5
export interface UlukaConfig {
  version?: string;
  exclude?: string[];
  include?: string[];
  disabledRules?: string[];
  disabledCategories?: string[];
  // New Phase 5 fields
  rules?: Record<string, "on" | "off" | "warn" | "error">;
  severity?: "warn" | "error";
  output?: {
    format?: "text" | "json" | "sarif";
    file?: string;
  };
  llm?: {
    enabled?: boolean;
    model?: string;
    timeout?: number;
  };
  integrations?: {
    trustedSources?: string[];
    imports?: Array<{ path: string; tool?: string }>;
  };
  discovery?: {
    enabled?: boolean;
    minConfidence?: "high" | "medium" | "low";
  };
  cache?: {
    directory?: string;
  };
}

// Zod schema with expanded fields
export const UlukaConfigSchema = z.object({
  version: z.string().optional(),
  exclude: z.array(z.string()).optional(),
  include: z.array(z.string()).optional(),
  disabledRules: z.array(z.string()).optional(),
  disabledCategories: z.array(z.string()).optional(),
  // New Phase 5 fields
  rules: z.record(z.enum(["on", "off", "warn", "error"])).optional(),
  severity: z.enum(["warn", "error"]).optional(),
  output: z
    .object({
      format: z.enum(["text", "json", "sarif"]).optional(),
      file: z.string().optional(),
    })
    .optional(),
  llm: z
    .object({
      enabled: z.boolean().optional(),
      model: z.string().optional(),
      timeout: z.number().optional(),
    })
    .optional(),
  integrations: z
    .object({
      trustedSources: z.array(z.string()).optional(),
      imports: z
        .array(
          z.object({
            path: z.string(),
            tool: z.string().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
  discovery: z
    .object({
      enabled: z.boolean().optional(),
      minConfidence: z.enum(["high", "medium", "low"]).optional(),
    })
    .optional(),
  cache: z
    .object({
      directory: z.string().optional(),
    })
    .optional(),
});

// Export for backward compatibility
export const ConfigSchema = UlukaConfigSchema;
export type ValidatedConfig = z.infer<typeof UlukaConfigSchema>;

// Valid config keys for typo checking
export const VALID_CONFIG_KEYS = [
  "version",
  "exclude",
  "include",
  "disabledRules",
  "disabledCategories",
  "rules",
  "severity",
  "output",
  "llm",
  "integrations",
  "discovery",
  "cache",
] as const;
