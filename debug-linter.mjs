import { StoryLinter } from "./src/shared/story/linter.js";

const validStory = {
  id: "valid-story",
  title: "Valid Story",
  goal: "Defeat the dragon",
  forbiddenOutcomes: ["let the dragon escape"],
  beats: [
    { id: "enter-castle", text: "You enter the dragon's castle." },
    { id: "fight-dragon", text: "You fight the dragon and defeat it." },
    { id: "win", text: "The kingdom is safe. You have won!" },
  ],
};

const linter = new StoryLinter();
const result = linter.analyze(validStory);
console.log("Valid story result:");
console.log(JSON.stringify(result, null, 2));

const noGoalStory = {
  id: "no-goal",
  title: "No Goal Story",
  goal: "Complete",
  beats: [{ id: "start", text: "Start" }],
};
const result2 = linter.analyze(noGoalStory);
console.log("No goal story result:");
console.log(JSON.stringify(result2, null, 2));
