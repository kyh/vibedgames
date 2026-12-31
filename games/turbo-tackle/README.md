# Turbo Tackle

Drive, boost and jump in three 800 × 480 pixel-art arenas in 3D. Matches last 90 seconds of play with sudden death on a tie.

Run `pnpm dev:turbo-tackle` from the workspace root and open http://localhost:5200 in a WebGL 2 browser. Choose **1 Player** or **2 Players**, pick an arena and select a CPU level for solo play. The match fills the window and enters fullscreen when the browser allows it.

- **Soccer** — Drive the ball into the opposing goal. Blue attacks the red end, and red attacks the blue end.
- **Basketball** — Hit the ball toward the opposing hoop with speed to loft a shot. The ball must drop through the rim from above. Each basket earns a point.
- **Volleyball** — Serve from the marked side, then follow the landing marker and get under the ball to return it. Score by landing the ball on the other side of the net. Service alternates after every point. The match clock waits for the serve. After six seconds the ball serves automatically. Reaching seven points ends the match early.

| Action                  | Blue                      | Red                       | Controller     | Touch              |
| ----------------------- | ------------------------- | ------------------------- | -------------- | ------------------ |
| Drive / brake / reverse | W / S                     | Up / Down                 | RT / LT        | Drag up / down     |
| Steer                   | A / D                     | Left / Right              | Stick or D-pad | Drag left / right  |
| Powerslide              | E                         | /                         | X              | Drag hard sideways |
| Boost                   | Left Shift or left click  | Right Shift               | B              | Hold Boost         |
| Jump                    | Space or right click      | Enter                     | A              | Jump               |
| Air dash                | Jump again while steering | Jump again while steering | Tap A again    | Tap Jump again     |
| Toggle ball cam         | C                         | C                         | Y              | Camera button      |
| Toggle wide view        | V                         | V                         | LB             | Camera button      |

Steer relative to the nose of your car. Release the gas to coast or hold the brake to slow down and reverse. Hold powerslide through a tight corner to swing the rear out. On a controller the left stick also handles gas and brake when the triggers are released.

Boost recharges after you release it. Drive over a gold pad for 40 more units. Jump and hold boost to fly toward high shots, then jump again to dash.

The default view looks diagonally down across the court. It follows your car and the ball, keeping the same heading while you turn. On narrow displays it looks farther along the court. Press **V** to switch between this view and a low perspective. **C** enters ball cam and toggles between ball tracking and free chase. The camera button cycles through all three views. In local matches each player has a separate perspective and shares the camera setting. After each point the ball explodes and throws nearby cars across the court, harder the closer they are. A slow-motion replay follows the scoring play and ends on the same blast. Press **Space**, **Enter**, controller **A** or **Skip replay** to move on. Landscape players share the replay.

The game follows the device’s reduced-motion preference. Enabling it removes camera shake, speed zoom, trails, confetti, explosions, thrown cars, replays and menu animations while keeping the scoring banner and boost indicators.

In solo play the arrows and right Shift also control blue. In local play a single controller drives red, leaving the keyboard to blue. With two pads, the first drives blue. Either player can pause or switch the shared view. On a phone in portrait, the red player sits opposite the blue player.

Use Escape or Start to pause and F for fullscreen when available. The game starts silent; the speaker on the title and pause screens turns sound on. Navigate menus with the arrow keys and Enter or with the D-pad and A. The Vibedgames player can also pause an embedded match.

## Trailer

Choose the trailer on the title screen, or open [the trailer](https://turbo-tackle.vibedgames.com/?trailer=1). Add `&loop=1` for continuous replay. Press Escape to return to the menu.

## Development

- `pnpm -F @repo/turbo-tackle test` runs the camera, replay and fixed-step simulation tests.
- `pnpm -F @repo/turbo-tackle build` produces a static, self-contained Vite build in `dist/`.
- `?test=1` enables the Vibedgames playtest hooks. Use `soccer`, `basketball` or `volleyball` to start a seeded solo match in that arena. Use `active-play` for kickoff-free practice, `shot` for a goal, `last-second` for the results screen, or `overtime` for sudden death. Use `aerial` and `breakaway` to repeat attacks on the red goal. While frozen with `setPausedForScreenshot(true)`, each `setState("tick")` advances held controls by 1/60 second.

Three.js renders the stadium, cars and rotating ball in perspective at 480 × 270 in widescreen solo play. The HUD renders on a separate 640 × 360 canvas. Both grids adapt to narrower displays and split-screen play. The simulation runs at 120 Hz independently of display refresh. Title art, lettering, soundtrack and effects are bundled with the game.
