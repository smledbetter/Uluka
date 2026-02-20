export { extractClaimsFromComments } from "./comment-extractor.js";
export { extractClaimsFromReadme } from "./readme-extractor.js";
export { extractImplicitClaims } from "./implicit-extractor.js";
export { extractClaimsFromOpenAPI } from "./openapi-extractor.js";
export {
  extractClaimsFromDocument,
  extractClaimsFromPackageJson,
  extractClaimsFromAllDocuments,
} from "./document-extractor.js";
export type {
  SentenceEvaluation,
  DocumentExtractorOptions,
  DocumentExtractionResult,
} from "./document-extractor.js";
