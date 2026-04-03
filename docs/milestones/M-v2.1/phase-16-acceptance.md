# Phase 16: Incremental Analysis with Caching — Acceptance Criteria (Consensus)

Requirements: PERF-01, PERF-02, PERF-03, PERF-04, PERF-05

---

## PERF-01: Cached Results from Previous Runs

### Story

**As a** security engineer running Uluka daily on a large monorepo
**I want** Uluka to cache analysis results from previous runs
**So that** unchanged files are not re-analyzed, saving time on subsequent runs

### Acceptance Criteria

```gherkin
Feature: Analysis result caching

  Scenario: First run creates cache
    Given a project with no existing cache
    When the user runs `uluka verify --incremental`
    Then analysis runs on all files
    And a cache directory is created with per-file entries
    And results are identical to a non-incremental run

  Scenario: Second run skips unchanged files
    Given a project that was previously analyzed with --incremental
    And no source files have changed since the last run
    When the user runs `uluka verify --incremental`
    Then cached results are loaded for all files
    And the output matches the previous run

  Scenario: Modified file is re-analyzed
    Given a project with a populated cache
    And one source file has been modified since the last run
    When the user runs `uluka verify --incremental`
    Then only the modified file is re-analyzed
    And the rest of the files use cached results
    And the combined output includes results from both cached and fresh analysis

  Scenario: New file is analyzed
    Given a project with a populated cache
    And a new source file has been added
    When the user runs `uluka verify --incremental`
    Then the new file is analyzed
    And existing cached results are preserved

  Scenario: Deleted file is excluded
    Given a project with a populated cache
    And a previously-analyzed file has been deleted
    When the user runs `uluka verify --incremental`
    Then no findings from the deleted file appear in results
    And the cache entry for the deleted file is cleaned up
```

---

## PERF-02: Content-Hash Cache Invalidation

### Story

**As a** security engineer using Uluka in a CI pipeline
**I want** cache invalidation based on file content, not timestamps
**So that** checking out the same commit always produces the same cache behavior regardless of filesystem timestamps

### Acceptance Criteria

```gherkin
Feature: Content-hash based cache invalidation

  Scenario: File touched but not changed
    Given a cached file with hash "abc123"
    And the file is touched (timestamp updated) but content is unchanged
    When the user runs `uluka verify --incremental`
    Then the cached result is used (hash matches)
    And the file is NOT re-analyzed

  Scenario: File content changed
    Given a cached file with hash "abc123"
    And the file content is modified (new hash "def456")
    When the user runs `uluka verify --incremental`
    Then the file IS re-analyzed
    And the cache entry is updated with the new hash and results

  Scenario: Hash uses SHA-256
    Given a file is analyzed and cached
    Then the cache key includes a SHA-256 hex digest of the file content
    And the hash is deterministic (same content always produces same hash)

  Scenario: Cache is not fooled by whitespace-only changes
    Given a cached file
    And only trailing whitespace is added to the file
    When the user runs `uluka verify --incremental`
    Then the file IS re-analyzed (content hash changed)
    And the new results reflect the actual file content
```

---

## PERF-03: Cache Clear Command

### Story

**As a** developer who suspects stale cache is causing incorrect results
**I want** to clear the Uluka cache with a single command
**So that** the next run starts fresh without manual file deletion

### Acceptance Criteria

```gherkin
Feature: Cache clearing command

  Scenario: Clear existing cache
    Given a populated .uluka-cache/ directory
    When the user runs `uluka cache clear`
    Then the .uluka-cache/ directory is deleted
    And a confirmation message is printed: "Cache cleared"

  Scenario: Clear when no cache exists
    Given no .uluka-cache/ directory exists
    When the user runs `uluka cache clear`
    Then a message is printed: "No cache found"
    And the exit code is 0 (not an error)

  Scenario: Cache status command
    Given a populated .uluka-cache/ directory with 5 entries
    When the user runs `uluka cache status`
    Then the output shows the cache directory path
    And the output shows the number of cached files
    And the output shows the total cache size in human-readable format

  Scenario: Cache status when no cache exists
    Given no .uluka-cache/ directory exists
    When the user runs `uluka cache status`
    Then the output shows "No cache found"
    And the exit code is 0
```

---

## PERF-04: Configurable Cache Location

### Story

**As a** developer with a shared CI cache directory
**I want** to configure where Uluka stores its cache
**So that** I can share cache across CI runners or exclude it from backups

### Acceptance Criteria

```gherkin
Feature: Configurable cache location

  Scenario: Default cache location
    Given no cache configuration in .ulukarc
    When the user runs `uluka verify --incremental`
    Then the cache is stored in `.uluka-cache/` relative to the project root

  Scenario: Custom cache location via config
    Given a .ulukarc with `cache: { directory: "/tmp/uluka-cache" }`
    When the user runs `uluka verify --incremental`
    Then the cache is stored at `/tmp/uluka-cache/`

  Scenario: Custom location via CLI flag
    Given no cache config in .ulukarc
    When the user runs `uluka verify --incremental --cache-dir /tmp/my-cache`
    Then the cache is stored at `/tmp/my-cache/`
    And CLI flag takes precedence over config file

  Scenario: Invalid cache directory path
    Given a .ulukarc with `cache: { directory: "" }`
    When the user runs `uluka verify --incremental`
    Then the default .uluka-cache/ location is used
    And a warning is printed about the invalid config

  Scenario: Cache directory with path traversal rejected
    Given a .ulukarc with `cache: { directory: "../../etc/cache" }`
    When the user runs `uluka verify --incremental`
    Then the path is resolved and validated
    And the cache directory is created at the resolved absolute path
```

---

## PERF-05: Opt-in Incremental Mode

### Story

**As a** security engineer who sometimes needs a full clean analysis
**I want** incremental mode to be opt-in via a flag
**So that** the default behavior is always a complete analysis for maximum accuracy

### Acceptance Criteria

```gherkin
Feature: Opt-in incremental flag

  Scenario: Default run is full scan
    Given a project with an existing cache
    When the user runs `uluka verify` (no --incremental flag)
    Then ALL files are analyzed regardless of cache state
    And the cache is NOT read or updated

  Scenario: Incremental flag enables caching
    Given a project with no cache
    When the user runs `uluka verify --incremental`
    Then all files are analyzed (first run)
    And results are cached for subsequent runs

  Scenario: Incremental with JSON output
    Given a project with cached results
    When the user runs `uluka verify --incremental --format json`
    Then JSON output includes all results (cached + fresh)
    And JSON output is identical in structure to non-incremental output

  Scenario: Incremental with SARIF output
    Given a project with cached results
    When the user runs `uluka verify --incremental --format sarif`
    Then SARIF output includes all results
    And SARIF structure is unchanged from non-incremental

  Scenario: Incremental flag on scan command
    Given a project with no cache
    When the user runs `uluka scan --incremental`
    Then incremental mode also works for the scan command
```
