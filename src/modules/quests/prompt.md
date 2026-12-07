# Quests Module

## Overview

The quests module provides a structured way to track story objectives and character goals. It supports multiple quest types, objective tracking, and persistent storage.

## Data Model

### Quest Types
- `main`: Primary story objectives (crown icon)
- `side`: Optional adventures (scroll icon)
- `character`: Character-focused objectives (user-friends icon)
- `exploration`: Discovery objectives (compass icon)
- `challenge`: Difficult optional tasks (trophy icon)
- `secret`: Hidden objectives (mask icon)

### Quest Status
- `active`: In progress
- `tracking`: Pinned/primary quest
- `completed`: Successfully finished
- `failed`: Abandoned due to failure
- `abandoned`: Voluntarily given up

### Quest Fields
- `id`: Unique quest identifier
- `title`: Quest name
- `giver`: NPC or character who gave the quest
- `description`: Detailed quest context
- `type`: Quest type (see above)
- `objectives`: Array of objective objects with id, text, completed status
- `status`: Current quest status
- `rewards`: Description of rewards
- `createdAt`: ISO timestamp when created
- `completedAt`: ISO timestamp when completed
- `abandonedAt`: ISO timestamp when abandoned
- `failedAt`: ISO timestamp when failed
- `progress`: Percentage (0-100)
- `deadline`: Story-time deadline (optional)
- `tracking`: Boolean for pinned status

## Tools

### quest_list
List all quests with optional status filter.

**Parameters:**
- `status`: "all", "active", "completed", "failed", or "abandoned"

### quest_start
Create a new quest.

**Parameters:**
- `title` (required): Quest title
- `giver`: Quest giver NPC name
- `description`: Quest description
- `type`: Quest type (default: "side")
- `objectives`: Array of {text} objects
- `rewards`: Reward description
- `deadline`: Story-time deadline

### quest_update_objective
Mark an objective as completed or incomplete.

**Parameters:**
- `quest_id`: Quest ID
- `objective_id`: Objective ID
- `completed`: Boolean

### quest_complete
Complete a quest (all objectives done).

**Parameters:**
- `quest_id`: Quest ID

### quest_fail
Mark a quest as failed.

**Parameters:**
- `quest_id`: Quest ID

### quest_abandon
Abandon a quest.

**Parameters:**
- `quest_id`: Quest ID

### quest_get_tracked
Get the currently tracked quest.

### quest_set_tracking
Set a quest as tracked, clearing any previous tracking.

**Parameters:**
- `quest_id`: Quest ID

### quest_get_injection
Get the current quest prompt injection text for the AI.

### quest_get_stats
Get quest statistics summary.

## Prompt Injection

When there's an active quest, the AI receives a prompt injection in this format:

```
[ACTIVE QUEST: Quest Title - Current objective: Objective text. Progress: 45%]
```

This helps the AI stay aware of ongoing objectives.

## State Transitions

Quests follow these state transitions:

1. `active` -> `tracking` (via quest_set_tracking)
2. `active` -> `completed` (via quest_complete or auto when all objectives done)
3. `active` -> `failed` (via quest_fail)
4. `active` -> `abandoned` (via quest_abandon)
5. `tracking` -> `active` (via quest_set_tracking on different quest)

## Persistence

Quests are stored in `data/quests/storage.json` within the module's data directory. The storage includes:
- activeQuests: All current quests
- completedQuests: Completed quests
- failedQuests: Failed quests
- stats: Quest statistics

## Safety Considerations

- No raw user text is persisted
- Quest data only stores labels, IDs, and scores
- Tools are blocked while Weaver Care session is Tier 2 paused
- No network calls - local persistence only
- Local models only (no external API calls)
