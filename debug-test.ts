import { lintStory } from './src/shared/story/linter.js'

const story = {
  id: 'invalid',
  title: 'Invalid',
  goal: '',
  beats: [],
}

console.log('Story:', JSON.stringify(story, null, 2))
const issues = lintStory(story as any)
console.log('Issues:', JSON.stringify(issues, null, 2))
console.log('Issue count:', issues.length)
