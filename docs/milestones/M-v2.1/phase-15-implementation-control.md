# Phase 15: Cross-File Data Flow Analysis — Implementation Plan (Architect Only)

## Architecture

Three modules: import resolver, taint analyzer, data flow finder. ts-morph for AST.

## Tasks

### T1: Import Resolver
- Resolves ES imports/exports and CommonJS require to file paths
- Creates: `src/analyzers/import-resolver.ts`, test file
- Model: sonnet

### T2: Taint Analyzer  
- Tracks tainted sources (req.*) to sinks (db.query, eval, exec, fs.*)
- Creates: `src/analyzers/taint-analyzer.ts`, test file
- Model: sonnet

### T3: Data Flow Finder
- Composes import resolver + taint analyzer
- Produces Finding objects with DF-* rule IDs
- Creates: `src/analyzers/data-flow-finder.ts`, test file  
- Model: sonnet

### T4: Pipeline Integration
- Wires data flow finder into pipeline.ts
- Modifies: `src/core/pipeline.ts`
- Model: sonnet

## Waves

Wave 1: T1, T2 (parallel — independent files)
Wave 2: T3 (depends on T1, T2)
Wave 3: T4 (depends on T3)

## Fallback Order

T1 → T2 → T3 → T4
