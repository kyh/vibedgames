/**
 * A node `index.html` already holds. A title screen written there is drawn
 * before the game's code has even arrived; the game then takes it over
 * instead of building its own.
 */
export const inPage = <T extends Element>(selector: string, kind: new () => T) => {
  const node = document.querySelector(selector);

  if (!(node instanceof kind)) {
    throw new TypeError(`index.html has no ${selector}`);
  }

  return node;
};
