import { lintStory } from './src/shared/story/linter.js'

const validStory = {
  id: 'valid',
  title: 'Valid',
  goal: 'Finish',
  beats: [{ id: 'b1', text: 'OK' }],
}

const issues = lintStory(validStory as any)
console.log('Valid story issues:', JSON.stringify(issues, null, 2))
console.log('Issue count:', issues.length)
