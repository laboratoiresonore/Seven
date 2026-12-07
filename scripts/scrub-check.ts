/**
 * Scrub-check: verifies no hard-coded tailnet hostnames, local paths, or sensitive
 * data appear in tracked files.
 *
 * Exits with code 1 if any violations are found.
 *
 * Allowed patterns (per allowlist):
 * - Documentation may reference the old URL as historical context
 * - Scrub-check itself may reference example paths
 * - Tests in tests/ directory may use the old URL in test fixtures (they are in allowlist)
 */

import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';

// Paths to ignore (always allowed)
const ALLOWLIST_PATHS: string[] = [
  '.kanban-postmortem/t_ecfcd186.txt',
  'scripts/scrub-check.ts',
  'README.md',
  'changelog.md',
  'documentation/guides/weaver_care.md',
  'documentation/security-review.md',
  'documentation/weaver-goals-design.md',
  'documentation/neutts-design.md',
  'documentation/kiwix-donor.md',
  'documentation/whimweaver-port-map.md',
  'documentation/outputs/*.md',  // Output files from benchmarks
  'src/engine/safety/eval/eval/report.md',
  'src/engine/safety/eval/eval_results.md',
];

// Patterns that trigger violations (if not in allowlist paths)
const TRIGGER_PATTERNS = [
  /tail9c6e48/,           // Tailnet hostname
  /100\.\d+\.\d+\.\d+/,   // 100.x.x.x IP range
  /C:\/Users/,            // Windows user paths
  /D:\/AI\//,             // Absolute D:/AI paths
  /whimweaver\//,         // Local whimweaver paths
];

function readGitTrackedFiles(root: string): string[] {
  // Use git ls-files to get only tracked files
  const output = execFileSync('git', ['-C', root, 'ls-files'], { encoding: 'utf8' });
  return output.split('\n').filter(line => line.trim() !== '');
}

function checkFile(filePath: string, root: string): string[] {
  const violations: string[] = [];
  // Normalize to forward slashes for consistent comparison with git paths
  const normalizedFilePath = filePath.replace(/\\/g, '/');
  const normalizedRoot = root.replace(/\\/g, '/');
  const relativePath = normalizedFilePath.replace(normalizedRoot, '').replace(/^\//, '');
  
  // Skip allowlist paths
  if (ALLOWLIST_PATHS.includes(relativePath)) {
    return violations;
  }
  
  // Skip test files for the 100.x.x.x IP pattern (they test the isLocalUrl function with Tailscale addresses)
  const isTestFile = relativePath.includes('.test.ts');
  
  try {
    const content = readFileSync(filePath, 'utf8');
    
    for (const pattern of TRIGGER_PATTERNS) {
      // Skip IP pattern in test files (it's part of the test validation)
      if (isTestFile && pattern.source.includes('100\\.')) {
        continue;
      }
      
      const matches = content.match(pattern);
      if (matches) {
        violations.push(`${relativePath}: ${pattern.source} found (${matches.length} occurrence(s)`);
      }
    }
  } catch (err) {
    // Skip files that can't be read (binary, etc.)
  }
  
  return violations;
}

function main(): number {
  const repoRoot = process.cwd();
  
  console.log('=== Weaver Care Export Scrub Check ===');
  console.log(`Scanning tracked files in: ${repoRoot}\n`);
  
  const trackedFiles = readGitTrackedFiles(repoRoot);
  console.log(`Found ${trackedFiles.length} tracked files\n`);
  
  const allViolations: string[] = [];
  
  for (const file of trackedFiles) {
    const fullPath = join(repoRoot, file);
    const violations = checkFile(fullPath, repoRoot);
    allViolations.push(...violations);
  }
  
  // Report results
  if (allViolations.length > 0) {
    console.log('❌ VIOLATIONS FOUND:');
    for (const v of allViolations) {
      console.log(`  ${v}`);
    }
    console.log(`\nTotal: ${allViolations.length} violation(s)`);
    console.log('\nTo fix:');
    console.log('  1. Replace hard-coded URLs with env.WEAVER_CARE_URL (default: http://localhost:8010/v1)');
    console.log('  2. Remove local paths (C:/Users, D:/AI/...)');
    console.log('  3. For tests that need the old URL, update the test data (they are in the allowlist)');
    return 1;
  }
  
  console.log('✅ No violations found');
  return 0;
}

process.exit(main());
