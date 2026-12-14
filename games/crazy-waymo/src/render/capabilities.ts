/** Queried once from the live renderer, before the city starts building. */
export interface RenderCapabilities {
  readonly shadowsDisabled?: boolean;
  readonly multiDraw: boolean;
}

let current: RenderCapabilities = { multiDraw: false };

export const setRenderCapabilities = (capabilities: RenderCapabilities) => {
  current = { ...capabilities };
};

export const renderCapabilities = () => current;
