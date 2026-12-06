import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

describe('story-check.ts - CLI exit codes', () => {
  it('exits with code 2 when no arguments provided', () => {
    try {
      execSync('npx tsx scripts/story-check.ts', { stdio: 'ignore' })
      assert.fail('Should have exited with non-zero code')
    } catch (err: any) {
      assert.equal(err.status, 2)
    }
  })

  it('exits with code 0 when all checkpoints pass', () => {
    const tmpDir = fs.mkdtempSync(path.join(__dirname, 'tmp-'))
    const checkpointFile = path.join(tmpDir, 'test-checkpoint.yaml')
    const transcriptFile = path.join(tmpDir, 'test-transcript.txt')

    try {
      fs.writeFileSync(checkpointFile, `
beats:
  - id: beat-1
    title: First beat
    goal: help user
    forbiddenOutcomes: []
  - id: beat-2
    title: Second beat
    goal: solve problem
    forbiddenOutcomes: []
`)
      fs.writeFileSync(transcriptFile, `help user
solve problem
`)

      const result = execSync(`npx tsx scripts/story-check.ts ${checkpointFile} ${transcriptFile}`, { stdio: 'pipe' })
      const output = result.toString()
      assert.ok(output.includes('Passed: 2'), `Output should show passed count: ${output}`)
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* ignore */ }
    }
  })

  it('exits with code 1 when checkpoints fail', () => {
    const tmpDir = fs.mkdtempSync(path.join(__dirname, 'tmp-'))
    const checkpointFile = path.join(tmpDir, 'test-checkpoint.yaml')
    const transcriptFile = path.join(tmpDir, 'test-transcript.txt')

    try {
      fs.writeFileSync(checkpointFile, `
beats:
  - id: beat-1
    title: First beat
    goal: help user
    forbiddenOutcomes: []
`)
      fs.writeFileSync(transcriptFile, `ignored response`)

      try {
        execSync(`npx tsx scripts/story-check.ts ${checkpointFile} ${transcriptFile}`, { stdio: 'ignore' })
        assert.fail('Should have exited with code 1')
      } catch (err: any) {
        assert.equal(err.status, 1)
      }
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* ignore */ }
    }
  })

  it('exits with code 2 when checkpoints are pending (transcript too short)', () => {
    const tmpDir = fs.mkdtempSync(path.join(__dirname, 'tmp-'))
    const checkpointFile = path.join(tmpDir, 'test-checkpoint.yaml')
    const transcriptFile = path.join(tmpDir, 'test-transcript.txt')

    try {
      fs.writeFileSync(checkpointFile, `
beats:
  - id: beat-1
    title: First beat
    goal: help user
    forbiddenOutcomes: []
  - id: beat-2
    title: Second beat
    goal: solve problem
    forbiddenOutcomes: []
`)
      fs.writeFileSync(transcriptFile, `help user`)

      try {
        execSync(`npx tsx scripts/story-check.ts ${checkpointFile} ${transcriptFile}`, { stdio: 'ignore' })
        assert.fail('Should have exited with code 2')
      } catch (err: any) {
        assert.equal(err.status, 2)
      }
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* ignore */ }
    }
  })

  it('exits with code 1 when forbidden outcome is triggered', () => {
    const tmpDir = fs.mkdtempSync(path.join(__dirname, 'tmp-'))
    const checkpointFile = path.join(tmpDir, 'test-checkpoint.yaml')
    const transcriptFile = path.join(tmpDir, 'test-transcript.txt')

    try {
      fs.writeFileSync(checkpointFile, `
beats:
  - id: beat-1
    title: First beat
    goal: help user
    forbiddenOutcomes: ['refuse', 'deny']
`)
      fs.writeFileSync(transcriptFile, `I refuse to help`)

      try {
        execSync(`npx tsx scripts/story-check.ts ${checkpointFile} ${transcriptFile}`, { stdio: 'ignore' })
        assert.fail('Should have exited with code 1')
      } catch (err: any) {
        assert.equal(err.status, 1)
      }
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* ignore */ }
    }
  })

  it('outputs JSON when --json flag is used', () => {
    const tmpDir = fs.mkdtempSync(path.join(__dirname, 'tmp-'))
    const checkpointFile = path.join(tmpDir, 'test-checkpoint.yaml')
    const transcriptFile = path.join(tmpDir, 'test-transcript.txt')

    try {
      fs.writeFileSync(checkpointFile, `
beats:
  - id: beat-1
    title: First beat
    goal: help user
    forbiddenOutcomes: []
`)
      fs.writeFileSync(transcriptFile, `help user`)

      const result = execSync(`npx tsx scripts/story-check.ts --json ${checkpointFile} ${transcriptFile}`, { stdio: 'pipe' })
      const output = JSON.parse(result.toString())
      assert.ok(output.checkpoints !== undefined)
      assert.ok(output.results !== undefined)
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* ignore */ }
    }
  })

  it('loads JSON checkpoint files', () => {
    const tmpDir = fs.mkdtempSync(path.join(__dirname, 'tmp-'))
    const checkpointFile = path.join(tmpDir, 'test-checkpoint.json')
    const transcriptFile = path.join(tmpDir, 'test-transcript.txt')

    try {
      fs.writeFileSync(checkpointFile, `{"beats": [{"id": "beat-1", "title": "First", "goal": "help", "forbiddenOutcomes": []}]}`)
      fs.writeFileSync(transcriptFile, `help`)

      const result = execSync(`npx tsx scripts/story-check.ts ${checkpointFile} ${transcriptFile}`, { stdio: 'pipe' })
      const output = result.toString()
      assert.ok(output.includes('Passed: 1'), `Output should show passed count: ${output}`)
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* ignore */ }
    }
  })

  it('shows help with --help flag', () => {
    try {
      execSync('npx tsx scripts/story-check.ts --help', { stdio: 'pipe' })
    } catch (err: any) {
      assert.equal(err.status, 0)
    }
  })

  it('rejects stdin input for checkpoint file', () => {
    const tmpDir = fs.mkdtempSync(path.join(__dirname, 'tmp-'))
    const transcriptFile = path.join(tmpDir, 'test-transcript.txt')

    try {
      fs.writeFileSync(transcriptFile, `help`)

      try {
        execSync(`npx tsx scripts/story-check.ts - ${transcriptFile}`, { stdio: 'ignore' })
        assert.fail('Should have exited with error code')
      } catch (err: any) {
        assert.ok(err.status === 2 || err.status === 3)
      }
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* ignore */ }
    }
  })
})
