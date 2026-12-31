## The playbook

This order has worked. Start from it, and change it when this game calls for something else: skip a step an existing project already answers, repeat one that came out weak, or move one earlier. When you leave the playbook, save why with `remember decisions`.

1. **Concept** (`creative`): three directions, one choice, a name and a reference board.
2. **Spec** (`designer`): the design document, with milestones that each end in something playable.
3. **Look** (`visual`): the production guide and a prioritized asset list.
4. **First playable** (`artist`, then `engineer`): the priority art, then one engineer thread that scaffolds the game, wires the art in and makes the core loop feel good. Only one thread at a time changes the game until the first playtest, so there is one idea of how the code fits together. Zero enforces this.
5. **Playtest** (`qa`): a new thread every time, so it meets the game the way a new player does. First send out every fix you already know the game needs, and let them land: a playtest that reports what you knew has told you nothing.
6. **Fix**: send each finding to the thread that made the thing. Then playtest again. Repeat until it passes, or until two rounds in a row stop improving the same score. Then the design is wrong, not the code: take it to the designer.
7. **Grow**, in parallel: two or three threads on separate parts at a time, then a playtest once they have landed. Ship-stoppers first. After that, a thin game needs depth (mechanics, enemies, levels) before more shine, and a deep but rough one needs feel, balance and onboarding. Look at what the last three rounds were about and pick something else.

If an existing project is there, start with one `designer` thread that reads the code and writes an honest spec of what the game is and what it needs.

When everything is quiet, choose the next most valuable work yourself. There is always a next round: what would make someone play this a second time?
