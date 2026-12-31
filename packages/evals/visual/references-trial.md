# References library trial

Does the [references library](https://www.vibedgames.com/references) make a fresh agent's game better? Six fresh agents of the same model each built one game on 30 December 2026: a 3D warrior against a stone golem (three.js 0.187.0) and a 2D swordfighter against an armoured beast (Phaser 4.3.0). Each had about 15 minutes and two rounds of looking at its own frames. For each brief, one had the skills alone, one had the 16 effects as well, and one had the effects and 11 clips.

Three fresh reviewers saw shuffled labels, 16 frames per tap from a stepped clock, and no history. They ranked the attacks and the whole game.

| Brief | Ranked on  | Skills alone  | Effects only  | Effects and clips |
| ----- | ---------- | ------------- | ------------- | ----------------- |
| 3D    | Attacks    | 1st, 1st, 1st | 3rd, 3rd, 3rd | 2nd, 2nd, 2nd     |
| 3D    | Whole game | 2nd, 2nd, 1st | 3rd, 3rd, 3rd | 1st, 1st, 2nd     |
| 2D    | Attacks    | 2nd, 2nd, 2nd | 3rd, 3rd, 3rd | 1st, 1st, 1st     |
| 2D    | Whole game | 2nd, 2nd, 1st | 3rd, 3rd, 3rd | 1st, 1st, 2nd     |

**Effects alone came last on every count.** Effects with clips won the 2D attacks and four of six whole-game votes. The skills alone won the 3D attacks. The top two were close in most reviews.

This is one build per arm, so it shows a direction and proves nothing: a builder's luck with a character model moves a ranking as much as the library does. Nobody saw the games move, on a real GPU or with sound.

## What went wrong with the effects

- The 3D hit burst threw flat, hard-edged sticks at finisher size. Its sparks now taper at both ends.
- Bursts sat past the blade tip or hid the contact. `make-vfx` now says to fix the wind-up, the freeze and the target's body first, against a clip.
- Ground cracks faded when the skills ask for marks that last. `ground-crack` has `keep`.
- Searches mixed engines. The answer and the skill now name the `engine` filter.
- Three of the four builders with the library looked for an enemy that breaks apart and found nothing. It is the first effect to add, then a 2D trail that follows a moving blade.

These fixes came after the trial and have not been through a second one. Run that before growing the effects.
