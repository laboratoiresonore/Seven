import { describe, it } from "node:test"
import { strictEqual, ok } from "node:assert"
import { StoryLinter, analyzeStories, lintStoryOrThrow } from "./linter.js"
import type { Story } from "./schema.js"

// Test stories - proper Story type with all required fields
const validStory: Story = {
  id: "valid-story",
  title: "Valid Story",
  goal: "Defeat the dragon",
  forbiddenOutcomes: ["let the dragon escape"],
  beats: [
    { id: "enter-castle", text: "You enter the dragon's castle." },
    { id: "fight-dragon", text: "You fight the dragon and defeat it." },
    { id: "win", text: "The kingdom is safe. You have won!" },
  ],
}

const invalidStory: Story = {
  id: "invalid-story",
  title: "Invalid Story",
  goal: "Defeat the dragon",
  forbiddenOutcomes: ["defeat the dragon", "defeat the dragon"],
  beats: [
    { id: "enter", text: "Enter" },
    { id: "enter", text: "Duplicate ID beat" },
    { id: "fight", text: "Fight" },
    { id: "win", text: "Win" },
  ],
}

const goalConflictStory: Story = {
  id: "conflict-story",
  title: "Conflict Story",
  goal: "Escape from the dungeon",
  forbiddenOutcomes: ["leave the dungeon"],
  beats: [
    { id: "start", text: "You are in a dungeon." },
    { id: "end", text: "You have escaped from the dungeon." },
  ],
}

const unreachableBeatStory: Story = {
  id: "unreachable-story",
  title: "Unreachable Story",
  goal: "Complete the quest",
  forbiddenOutcomes: ["fail the quest"],
  beats: [
    { id: "start", text: "Start quest" },
    { id: "fail", text: "You fail the quest. Game over." },
    { id: "end", text: "This beat is unreachable because of the forbidden outcome" },
  ],
}

const broadForbiddenStory: Story = {
  id: "broad-story",
  title: "Broad Forbidden Story",
  goal: "Complete the quest",
  forbiddenOutcomes: ["fail", "lose", "never win"],
  beats: [{ id: "start", text: "Start quest" }],
}

describe("Story Linter Tests", () => {
  it("should validate a valid story", () => {
    const linter = new StoryLinter()
    const result = linter.analyze(validStory)
    ok(result.isValid, "Valid story should pass linting")
  })

  it("should detect duplicate forbidden outcomes", () => {
    const linter = new StoryLinter()
    const result = linter.analyze(invalidStory)
    ok(!result.isValid, "Invalid story should fail linting")
    const duplicateIssue = result.issues.find(i => i.code === "FORBIDDEN_DUPLICATE")
    ok(duplicateIssue !== undefined, "Should detect duplicate forbidden outcome")
  })

  it("should detect duplicate beat IDs", () => {
    const linter = new StoryLinter()
    const result = linter.analyze(invalidStory)
    const duplicateBeatIssue = result.issues.find(i => i.code === "DUPLICATE_BEAT_ID")
    ok(duplicateBeatIssue !== undefined, "Should detect duplicate beat ID")
  })

  it("should detect goal/forbidden conflict", () => {
    const linter = new StoryLinter()
    const result = linter.analyze(goalConflictStory)
    ok(!result.isValid, "Goal conflict story should fail linting")
    const conflictIssue = result.issues.find(i => i.code === "GOAL_FORBIDDEN_CONFLICT")
    ok(conflictIssue !== undefined, "Should detect goal/forbidden conflict")
  })

  it("should detect unreachable beats after forbidden outcomes", () => {
    const linter = new StoryLinter()
    const result = linter.analyze(unreachableBeatStory)
    ok(!result.isValid, "Unreachable beat story should fail linting")
    const unreachableIssue = result.issues.find(i => i.code === "UNREACHABLE_BEAT")
    ok(unreachableIssue !== undefined, "Should detect unreachable beat")
  })

  it("should detect overbroad forbidden outcomes", () => {
    const linter = new StoryLinter()
    const result = linter.analyze(broadForbiddenStory)
    ok(!result.isValid, "Broad forbidden story should fail linting")
    const broadIssue = result.issues.find(i => i.code === "FORBIDDEN_TOO_BROAD")
    ok(broadIssue !== undefined, "Should detect overbroad forbidden outcome")
  })

  it("should detect missing goal", () => {
    const noGoalStory = {
      id: "no-goal",
      title: "No Goal Story",
      goal: "Complete",
      beats: [{ id: "start", text: "Start" }],
    }
    const linter = new StoryLinter()
    const result = linter.analyze(noGoalStory)
    ok(!result.isValid, "Story without goal should fail linting")
    const missingGoalIssue = result.issues.find(i => i.code === "MISSING_GOAL")
    ok(missingGoalIssue !== undefined, "Should detect missing goal")
  })

  it("should detect empty beat text", () => {
    const emptyTextStory = {
      id: "empty-text",
      title: "Empty Text",
      goal: "Complete",
      beats: [{ id: "empty", text: "" }],
    }
    const linter = new StoryLinter()
    const result = linter.analyze(emptyTextStory)
    const emptyIssue = result.issues.find(i => i.code === "EMPTY_BEAT_TEXT")
    ok(emptyIssue !== undefined, "Should detect empty beat text")
  })

  it("should detect very short beats", () => {
    const shortBeatStory = {
      id: "short-beat",
      title: "Short Beat",
      goal: "Complete",
      beats: [{ id: "short", text: "X" }],
    }
    const linter = new StoryLinter()
    const result = linter.analyze(shortBeatStory)
    const shortIssue = result.issues.find(i => i.code === "BEAT_TOO_SHORT")
    ok(shortIssue !== undefined, "Should detect short beat")
  })

  it("should lint multiple stories", () => {
    const stories = [validStory, invalidStory]
    const results = analyzeStories(stories)
    strictEqual(results.length, 2, "Should return results for each story")
    ok(results[0].isValid, "First story should be valid")
    ok(!results[1].isValid, "Second story should be invalid")
  })

  it("should throw on invalid stories when using lintStoryOrThrow", () => {
    try {
      lintStoryOrThrow(invalidStory)
      ok(false, "Should have thrown an error")
    } catch (e) {
      ok(e instanceof Error, "Should throw an Error")
      ok((e as any).result !== undefined, "Error should contain result")
    }
  })
})
