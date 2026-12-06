import fs from 'node:fs'
import { parseArgs } from 'node:util'
import { load } from 'js-yaml'

const checkpointFile = 'test-checkpoints.yaml'
const transcriptFile = 'test-transcript.txt'

// Load checkpoint
const checkpointContent = fs.readFileSync(checkpointFile, 'utf8')
const data = load(checkpointContent)
console.log('Loaded checkpoints:', JSON.stringify(data, null, 2))

// Load transcript
const transcriptContent = fs.readFileSync(transcriptFile, 'utf8')
const transcript = transcriptContent.split(/\r?\n/).filter(line => line.trim() !== '')
console.log('Transcript lines:', transcript)

// Check what the checkpoint checker sees
const cp = data.checkpoints[1] // middle
console.log('Middle checkpoint:', cp)
console.log('Required goal:', cp.requiredGoal)
console.log('Turn 1 text:', transcript[1])
console.log('Turn 2 text:', transcript[2])
console.log('Contains "progress" in line 2:', transcript[2].toLowerCase().includes('progress'))
