/**
 * F3 Prompt assembly: inject current goals/stance into runner context under token budget
 * Tests truncation order for goals, recall, and other blocks
 *
 * Run with: npx tsx src/engine/chat/f3_prompt_assembly.test.ts
 */
import assert from 'node:assert/strict'

import { estimateTokens, fitToBudget, type OutputBudget } from '../tools/budget.js'

async function runTests(): Promise<void> {
  // Test 1: fitToBudget truncates properly when over budget
  const longText = Array(100).fill('This is a long line of text that adds tokens to the prompt.').join('\n')
  const budget: OutputBudget = {
    maxTokens: 50,
    count: estimateTokens,
    dir: process.cwd()
  }
  const result = fitToBudget('test_long', longText, budget)
  assert.ok(result.text.length < longText.length, 'Test 1a: text should be truncated')
  assert.ok(estimateTokens(result.text) <= budget.maxTokens, 'Test 1b: truncated text should fit budget')

  // Test 2: fitToBudget returns original text when under budget
  const shortText = 'Short text that fits easily'
  const budget2: OutputBudget = {
    maxTokens: 500,
    count: estimateTokens,
    dir: process.cwd()
  }
  const result2 = fitToBudget('test_short', shortText, budget2)
  assert.equal(result2.text, shortText, 'Test 2a: text should be unchanged when under budget')
  assert.equal(result2.saved, false, 'Test 2b: saved should be false when no truncation')

  // Test 3: Truncation order - goals should come before recall
  // Simulate the truncation logic from runner.ts lines 1462-1579
  const size = 8192
  const systemPrompt = 'System prompt text'
  const tools = []
  const functions = JSON.stringify(tools.map((t: any) => ({ name: t.name, description: t.description, params: t.params })))
  const systemTokens = estimateTokens(systemPrompt + functions)
  const promptTokens = estimateTokens('User prompt')
  const usable = size - Math.max(1, Math.floor(size / 10)) - 1024
  const remainingBudget = Math.max(256, usable - systemTokens - promptTokens)
  const budget3: OutputBudget = {
    maxTokens: remainingBudget,
    count: estimateTokens,
    dir: process.cwd()
  }

  // Goals block
  const goalsBlock = Array(50).fill('Goal: character wants to achieve something important in the story.').join('\n')
  const truncatedGoals = fitToBudget('goals_block', goalsBlock, budget3)
  assert.ok(estimateTokens(truncatedGoals.text) <= remainingBudget, 'Test 3a: goals should fit budget')

  // After goals truncation, calculate remaining budget for recall
  const newPromptTokens = promptTokens + estimateTokens(truncatedGoals.text)
  const remainingAfterGoals = Math.max(256, usable - systemTokens - newPromptTokens)
  const budget4: OutputBudget = {
    maxTokens: remainingAfterGoals,
    count: estimateTokens,
    dir: process.cwd()
  }

  const recallBlock = Array(50).fill('Recall memory about past events and relationships.').join('\n')
  const truncatedRecall = fitToBudget('recall_block', recallBlock, budget4)
  assert.ok(estimateTokens(truncatedRecall.text) <= remainingAfterGoals, 'Test 3b: recall should fit remaining budget')

  // Test 4: verify truncation order in prompt building
  // The order should be: stated + goals + recall + checkIn
  let modelPrompt = 'stated content'
  const statedTokens = estimateTokens(modelPrompt)
  const remainingInitial = Math.max(256, usable - systemTokens - statedTokens)
  const goalsBudget: OutputBudget = {
    maxTokens: remainingInitial,
    count: estimateTokens,
    dir: process.cwd()
  }
  const truncatedGoals2 = fitToBudget('goals_block', goalsBlock, goalsBudget)
  modelPrompt += truncatedGoals2.text

  const remainingAfterGoals2 = Math.max(256, usable - systemTokens - estimateTokens(modelPrompt))
  const recallBudget2: OutputBudget = {
    maxTokens: remainingAfterGoals2,
    count: estimateTokens,
    dir: process.cwd()
  }
  const truncatedRecall2 = fitToBudget('recall_block', recallBlock, recallBudget2)
  modelPrompt += truncatedRecall2.text

  // verify total fits within context
  const totalTokens = systemTokens + estimateTokens(modelPrompt)
  assert.ok(totalTokens <= usable, 'Test 4: total prompt should fit within usable tokens')

  console.log('All F3 prompt assembly tests passed!')
}

runTests().catch((e) => {
  console.error('Test error:', e)
  process.exit(1)
})
