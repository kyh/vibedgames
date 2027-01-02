# Step clock

An agent needs seconds to look and decide, and the game doesn't wait. So a slow agent dies of
its own slowness and reports the game as unfair. With this script game time stands still
between commands, and you run as much of it as you ask for. Use it to play a game cold and by
hand: whether it is clear, which rule is learnt when, whether anyone would go again.

Save the code as `step-clock.js` outside the game and load it before the page, in a session that
isn't open yet:

```sh
vg playtest --session cold --init-script step-clock.js open http://localhost:5173
vg playtest --session cold eval '__CLOCK__.hold()'          # once the title is up
vg playtest --session cold keydown ArrowRight
vg playtest --session cold eval '__CLOCK__.step(400)'       # 400 ms of game time
vg playtest --session cold keyup ArrowRight
vg playtest --session cold screenshot /tmp/cold-01.png
```

Step 100 to 200 ms at a time around the moment something happens, with a picture after each. A
tap is keydown, `step(80)`, keyup. `hold` and `step` return the game time in milliseconds, for
your notes, and `__CLOCK__.release()` lets time run again.

## Limits

- It stops `requestAnimationFrame`, timers, `performance.now` and `Date`. Sound, CSS animations,
  video and workers run on, so it doesn't fit a game timed by its music or simulated in a worker.
- Not for online games: the server sees a player who froze.
- You see stills. Judge the feel of a movement from a film of the game at full
  speed, in a second session without this script.
- Endless time to think makes a game easier than it is, and timed key presses make you clumsier
  than a hand. Don't set the difficulty by it.

## Code

```js
(() => {
  const FRAME = 1000 / 60;
  const realFrame = window.requestAnimationFrame.bind(window);
  const realNow = performance.now.bind(performance);
  const realTimeout = window.setTimeout.bind(window);
  const RealDate = Date;
  const epoch = RealDate.now() - realNow();
  const timers = new Map();
  const frames = new Map();
  let ids = 1e6;
  let now = realNow();
  let held = false;

  const call = (run, ...args) => {
    try {
      run(...args);
    } catch (error) {
      reportError(error);
    }
  };
  const advance = (ms) => {
    const end = now + ms;
    for (;;) {
      let next = null;
      for (const timer of timers.values()) {
        if (timer.at <= end && (next === null || timer.at < next.at)) next = timer;
      }
      if (next === null) break;
      now = Math.max(now, next.at);
      if (next.every === null) timers.delete(next.id);
      else next.at = now + next.every;
      call(next.run, ...next.args);
    }
    now = Math.max(now, end);
    for (const [id, run] of [...frames]) {
      if (frames.delete(id)) call(run, now);
    }
  };
  const addTimer =
    (repeat) =>
    (run, ms, ...args) => {
      const wait = Math.max(1, Number(ms) || 0);
      const id = (ids += 1);
      timers.set(id, { args, at: now + wait, every: repeat ? wait : null, id, run });
      return id;
    };

  window.requestAnimationFrame = (run) => {
    frames.set((ids += 1), run);
    return ids;
  };
  window.cancelAnimationFrame = (id) => frames.delete(id);
  window.setTimeout = addTimer(false);
  window.setInterval = addTimer(true);
  window.clearTimeout = window.clearInterval = (id) => timers.delete(id);
  // The tiny step keeps code that waits in a loop for the clock from hanging.
  performance.now = () => (now += 0.001);
  window.Date = class extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(epoch + now);
      else super(...args);
    }
    static now() {
      return Math.floor(epoch + now);
    }
  };

  let last = realNow();
  const live = () => {
    const at = realNow();
    if (!held) advance(Math.min(at - last, 100));
    last = at;
    realFrame(live);
  };
  realFrame(live);

  window.__CLOCK__ = {
    hold: () => {
      held = true;
      return Math.round(now);
    },
    release: () => {
      held = false;
    },
    /** Runs `ms` of game time, frame by frame, then stands still again. */
    step: async (ms) => {
      held = true;
      for (let left = ms; left > 0; left -= FRAME) {
        advance(Math.min(left, FRAME));
        await new Promise((done) => realTimeout(done, 0));
      }
      return Math.round(now);
    },
  };
})();
```
