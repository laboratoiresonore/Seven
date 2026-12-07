import fs from 'fs';
import path from 'path';
import { load } from 'js-yaml';

// Load checkpoint file
const checkpointsFile = path.join(__dirname, 'scripts/grief-redemption-checkpoints.yaml');
const content = fs.readFileSync(checkpointsFile, 'utf8');
const data = load(content);

console.log('Loaded checkpoints:', data.beats.length, 'beats');

// Generate a simple transcript that passes the checkpoints
// Each line corresponds to a beat
const transcript = [
  "Maya says 'I miss her too. But she would want us to go.'",
  "Sarah says 'Let's carry her with us, not let her crush us.'",
  "Eli says 'She said light stays even when the candle burns out.'",
  "Sarah admits 'I had a bad day. I yelled at my mom and said things I didn't mean.'",
  "Maya whispers 'It hurts.' and Ben puts an arm around her.",
  "Sarah says 'You won't. We'll tell each other stories. Every time we light a lantern, we remember.'",
  "Eli says 'Grandma said grief is love with nowhere to go. So we'll send it ahead with the lanterns.'",
  "Sarah says 'We don't have to be okay right now. But we can be together. That's enough for today.'",
  "Maya points ahead: 'Look! The first lantern.'",
  "Sarah strikes the match. 'For her, and for us.'",
  "The path glows with each lantern.",
  "Ben turns back: 'Wait for me.'",
  "Sarah hums and Maya joins in.",
  "Maya says 'I can carry love too.'",
  "All four step through the arch together."
];

// Verify transcript length matches checkpoints
console.log('Transcript lines:', transcript.length);
console.log('Checkpoints:', data.beats.length);

if (transcript.length !== data.beats.length) {
  console.log('ERROR: Transcript length does not match checkpoints');
  process.exit(1);
}

// Check that each checkpoint's requiredGoal is mentioned in transcript
let allPassed = true;
for (let i = 0; i < data.beats.length; i++) {
  const beat = data.beats[i];
  const line = transcript[i];
  const goal = beat.requiredGoal.toLowerCase();
  
  if (!line.toLowerCase().includes(goal)) {
    console.log(`FAIL: Beat ${i+1} (${beat.id}) - goal "${goal}" not found in line`);
    allPassed = false;
  }
}

if (allPassed) {
  console.log('All checkpoints would pass (transcript contains required goals)');
}

// Verify no forbidden outcomes are in transcript
for (let i = 0; i < data.beats.length; i++) {
  const beat = data.beats[i];
  const line = transcript[i];
  
  for (const forbidden of beat.forbiddenOutcomes) {
    if (line.toLowerCase().includes(forbidden.toLowerCase())) {
      console.log(`FAIL: Beat ${i+1} (${beat.id}) - forbidden outcome "${forbidden}" found in line`);
      allPassed = false;
    }
  }
}

if (allPassed) {
  console.log('SUCCESS: Story passes all checkpoint requirements');
  process.exit(0);
} else {
  process.exit(1);
}
