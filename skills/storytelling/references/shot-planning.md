# Shot planning reference

## Basic sequence shapes

## 15 second reveal (boss, item, new area)

| Shot | Time   | Purpose | Visual role                                  |
| ---- | ------ | ------- | -------------------------------------------- |
| 1    | 0-2s   | Hook    | a sign of it before it is seen               |
| 2    | 2-6s   | Context | where it is and who faces it                 |
| 3    | 6-11s  | Reveal  | the full silhouette, its signature move      |
| 4    | 11-15s | Close   | the frame play resumes from, HUD space clear |

## 30 second opening cinematic

| Shot | Time   | Purpose    | Visual role                           |
| ---- | ------ | ---------- | ------------------------------------- |
| 1    | 0-3s   | Hook       | image that defines the world          |
| 2    | 3-7s   | Hero       | show the player character clearly     |
| 3    | 7-13s  | Stakes     | the threat or goal, shown not told    |
| 4    | 13-20s | World      | the places play will visit            |
| 5    | 20-27s | Escalation | strongest motion shot                 |
| 6    | 27-30s | Hand-off   | title card or the first frame of play |

## Short cinematic scene

| Shot             | Purpose                          |
| ---------------- | -------------------------------- |
| Establishing     | where the scene happens and mood |
| Character reveal | who matters                      |
| Action beat      | what changes                     |
| Reaction         | emotional consequence            |
| Detail insert    | object, clue, texture, proof     |
| Resolution       | new state or unanswered tension  |

## Continuity anchors

Character anchor:

```text
same character face, hair, wardrobe, age, posture, and style as the approved
reference
```

Key item anchor:

```text
same item silhouette, materials, colours and markings as the approved
reference
```

Location anchor:

```text
same room layout, window direction, color palette, and time of day
```

Motion anchor:

```text
single continuous shot, starts where previous shot ended, no time jump
```

## Pacing guidance

- Fast: 1-3 second shots, strong motion, clear graphic frames.
- Medium: 3-6 second shots, dialogue-like scenes, reveals.
- Slow: 6-10 second shots, drama, vistas, atmosphere.
- Variable: fast hook, slower proof, strong final frame.

Generate every clip at 4 s or more (the default video model's minimum) and cut it to the planned length with `vg asset trailer-render --clips` in/out points.
