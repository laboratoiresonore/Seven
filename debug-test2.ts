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
console.log('Result:', JSON.stringify(result, null, 2))
console.log('Expected: total=2, valid=1, invalid=1')
