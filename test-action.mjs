const beatText = 'You have successfully escaped the dungeon. Victory!'.toLowerCase()
console.log('beatText:', beatText)

const actionWords = [
  'defeat',
  'beat',
  'win',
  'winning',
  'won',
  'achieve',
  'complete',
  'finish',
  'end',
  'succeed',
  'pass',
  'solved',
  'completed',
  'victory',
  'escape',
  'found',
  'discover'
]
const hasActionWords = actionWords.some((w) => beatText.includes(w))
console.log('Has action words:', hasActionWords)

// Check for each action word
actionWords.forEach((w) => {
  if (beatText.includes(w)) {
    console.log(`Found action word: ${w}`)
  }
})
