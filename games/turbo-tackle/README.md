# Turbo Tackle

A 3D car soccer game with chunky pixels and full-color graphics for one or two people. Blue attacks the red goal, and red attacks the blue goal. Matches last 90 seconds of play, with sudden death if the scores are level.

Run `pnpm dev:turbo-tackle` from the workspace root and open http://localhost:5199. Choose **1 Player** and a CPU level or **2 Players** for a local match on one device. The game runs locally in a browser with WebGL 2.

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

The low perspective camera tracks the ball as you drive. Press **C** to follow the car instead or **V** for an elevated diagonal view. The camera button cycles through all three views. In local matches each player has a separate perspective and shares the camera setting. Both cameras cut to the net on a goal. Landscape players share that shot.

The game follows the device’s reduced-motion preference. Enabling it removes camera shake, speed zoom, trails, confetti and menu animations while keeping the scoring banner and boost indicators.

In solo play the arrows and right Shift also control blue. In local play a single controller drives red, leaving the keyboard to blue. With two pads, the first drives blue. Either player can pause or switch the shared view. On a phone in portrait, the red player sits opposite the blue player.

Use Escape or Start to pause, M to toggle sound and F for fullscreen when available. Navigate menus with the arrow keys and Enter or with the D-pad and A. The VibedGames player can also pause an embedded match.

## Trailer

Choose the trailer on the title screen, or open [the trailer](https://turbo-tackle.vibedgames.com/?trailer=1). Add `&loop=1` for continuous replay. Press Escape to return to the menu.

## Development

- `pnpm -F @repo/turbo-tackle test` runs the camera and fixed-step simulation tests.
- `pnpm -F @repo/turbo-tackle build` produces a static, self-contained Vite build in `dist/`.
- `?test=1` enables the VibedGames playtest hooks. Use `active-play` for kickoff-free practice, `shot` for a goal, `last-second` for the results screen, or `overtime` for sudden death. Use `aerial` and `breakaway` to repeat attacks on the red goal. While frozen with `setPausedForScreenshot(true)`, each `setState("tick")` advances held controls by 1/60 second.

Three.js renders the stadium, cars and rotating ball in perspective at 320 × 180 in widescreen solo play. The HUD renders on a separate 640 × 360 canvas. Both grids adapt to narrower displays and split-screen play. The simulation runs at 120 Hz independently of display refresh. Title art, lettering, soundtrack and effects are bundled with the game.
