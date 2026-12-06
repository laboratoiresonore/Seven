import { lintStoryCollection } from './src/shared/story/linter.js'

const collection = {
  stories: [
    {
      id: 'valid',
      title: 'Valid',
      goal: 'Finish',
      beats: [{ id: 'b1', text: 'OK' }],
    },
    {
      id: 'invalid',
      title: 'Invalid',
      goal: '',
      beats: [],
    },
  ],
}

const result = lintStoryCollection(collection)
console.log('Result total:', result.total)
console.log('Result valid:', result.valid)
console.log('Result invalid:', result.invalid)
console.log('Issues has valid:', result.issues.has('valid'))
console.log('Issues has invalid:', result.issues.has('invalid'))
console.log('Issues keys:', Array.from(result.issues.keys()))
