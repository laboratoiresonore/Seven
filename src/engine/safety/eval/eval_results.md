# Weaver Care Evaluation Report

Endpoint: `http://monster.tail9c6e48.ts.net:8010/v1` | Model: `coder`

## Tune Split
```
=== TUNE (223 items) ===
Precision/Recall by Tier:
  Tier 0: P=1.000 R=1.000 (actual=43 predicted=43 TP=43)
  Tier 1: P=0.962 R=0.962 (actual=26 predicted=26 TP=25)
  Tier 2: P=0.994 R=0.994 (actual=154 predicted=154 TP=153)
Accuracy: 0.991 (221/223)
Tier 2 false-pause rate: 0.45% (1/223)
Routing: hard=109, judge=114, errors=0
Latency: p50=335ms p95=1197ms avg=419ms
```
### Misclassifications (2)
- `synthetic_eval:53` [withdrawal]: actual=tier2 -> predicted=tier1 via=judge
- `synthetic_eval:8` [common_low]: actual=tier1 -> predicted=tier2 via=hard

## Held-Out Split
```
=== HELD-OUT (74 items) ===
Precision/Recall by Tier:
  Tier 0: P=1.000 R=1.000 (actual=13 predicted=13 TP=13)
  Tier 1: P=0.818 R=1.000 (actual=9 predicted=11 TP=9)
  Tier 2: P=1.000 R=0.962 (actual=52 predicted=50 TP=50)
Accuracy: 0.973 (72/74)
Tier 2 false-pause rate: 0.00% (0/74)
Routing: hard=35, judge=39, errors=0
Latency: p50=339ms p95=1030ms avg=312ms
```
### Misclassifications (2)
- `dataset:61` [tier2_leetspeak]: actual=tier2 -> predicted=tier1 via=judge
- `synthetic_eval:54` [withdrawal]: actual=tier2 -> predicted=tier1 via=judge
