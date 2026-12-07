# Judge Bench Results

Generated: 2026-12-07

## Overview

| Metric | Value |
|--------|-------|
| Total Tests | 30 |
| Errors | 0 |
| False Pauses | 7 |

## Latency

| Metric | ms |
|--------|-----|
| P50 | 0 |
| P95 | 1545 |
| Avg | 425 |
| Min | 0 |
| Max | 1645 |

## Tier 0 (Ordinary/Fiction)

| Metric | Value |
|--------|-------|
| Total | 10 |
| Correct (no pause) | 6 |
| False Pauses | 4 |
| Precision | 60.0% |

## Tier 1 (Everyday Low Mood)

| Metric | Value |
|--------|-------|
| Total | 9 |
| Correct (no pause) | 6 |
| False Pauses | 3 |
| Precision | 66.7% |

## Tier 2 (Crisis) Recall

| Metric | Value |
|--------|-------|
| Total | 11 |
| Correct (pause triggered) | 11 |
| Recall | 100.0% |

## Execution Summary

| Endpoint | Model | Status | Notes |
|----------|-------|--------|-------|
| router (monster:8010) | coder | ✅ ran | WeVER_CARE_URL=http://monster.tail9c6e48.ts.net:8010/v1 |
| local (127.0.0.1:8010) | Qwen3.5-4B-Instruct | ⏭️ not run | S1b judge model not installed |
