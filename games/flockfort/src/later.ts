const PATIENCE = 100;
const ROOM = 8;

/** Run `jobs` a few at a time while the page has time to spare, and at least one every 100 ms. */
export const whenIdle = (jobs: readonly (() => void)[]) => {
  const left = jobs.values();

  const work = (spare: () => number) => {
    do {
      const { done, value } = left.next();

      if (done === true) {
        return;
      }

      value();
    } while (spare() > ROOM);

    wait();
  };

  const wait = () => {
    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(
        (deadline) => {
          work(() => deadline.timeRemaining());
        },
        { timeout: PATIENCE },
      );
    } else {
      setTimeout(() => {
        work(() => 0);
      }, 16);
    }
  };

  wait();
};
