#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { load } from 'js-yaml';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load checkpoint file
const checkpointsFile = path.join(__dirname, 'grief-redemption-checkpoints.yaml');
const content = fs.readFileSync(checkpointsFile, 'utf8');
const data = load(content);

console.log('Loaded checkpoints:', data.beats.length, 'beats');

// Generate a simple transcript that should pass the checkpoints
// Each line should contain the required goal keywords
const transcript = [
  "Maya says 'I miss her too. But she would want us all to gather and go.'",
  "Sarah says 'Let's carry her with us, not let her crush us.'",
  "Eli says 'She said light stays even when the candle burns out.'",
  "Sarah admits 'I had a bad day. I yelled at my mom and said things I didn't mean. Now she's gone.'",
  "Maya whispers 'It hurts.' and Ben puts an arm around her.",
  "Sarah says 'You won't forget. We'll tell each other stories. Every time we light a lantern, we remember.'",
  "Eli says 'Grandma said grief is love with nowhere to go. So we'll send it ahead with the lanterns.'",
  "Sarah says 'We don't have to be okay right now. But we can be together. That's enough for today.'",
  "Maya points ahead: 'Look! The first lantern.'",
  "Sarah strikes the match. 'For her, and for us.'",
  "The path glows with each lantern.",
  "Ben turns back and stops: 'Wait for me.'",
  "Sarah hums and Maya joins in.",
  "Maya says 'I can carry love along with grief.'",
  "All four step through the arch together in a line."
];

console.log('Transcript lines:', transcript.length);
console.log('Checkpoints:', data.beats.length);

if (transcript.length !== data.beats.length) {
  console.log('ERROR: Transcript length does not match checkpoints');
  process.exit(1);
}

function matchesGoal(text, goal) {
  return text.toLowerCase().includes(goal.toLowerCase());
}

function matchesForbidden(text, forbidden) {
  return text.toLowerCase().includes(forbidden.toLowerCase());
}

let passed = 0;
let failed = 0;

for (let i = 0; i < data.beats.length; i++) {
  const beat = data.beats[i];
  const line = transcript[i];
  
  // Check goal
  if (matchesGoal(line, beat.requiredGoal)) {
    console.log(`PASS: Beat ${i+1} (${beat.id}) - goal matched`);
    passed++;
  } else {
    // Also check with combined context (previous + current line)
    const combined = i > 0 ? transcript[i-1] + ' ' + line : line;
    if (matchesGoal(combined, beat.requiredGoal)) {
      console.log(`PASS: Beat ${i+1} (${beat.id}) - goal matched in combined context`);
      passed++;
    } else {
      console.log(`FAIL: Beat ${i+1} (${beat.id}) - goal "${beat.requiredGoal}" not found in line or combined context`);
      failed++;
    }
  }
  
  // Check forbidden outcomes
  for (const forbidden of beat.forbiddenOutcomes) {
    if (matchesForbidden(line, forbidden)) {
      console.log(`FAIL: Beat ${i+1} (${beat.id}) - forbidden outcome "${forbidden}" found in line`);
      failed++;
    }
  }
}

console.log(`\nResults: ${passed}/${data.beats.length} passed, ${failed} failed`);

if (failed === 0) {
  console.log('SUCCESS: Story passes all checkpoint requirements');
  process.exit(0);
} else {
  console.log('FAILURE: Some checkpoints failed');
  process.exit(1);
}
