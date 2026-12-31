export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = "") => {
  const e = document.createElement(tag);
  e.className = cls;

  if (text) {
    e.textContent = text;
  }

  return e;
};

export const button = (cls: string, text: string, press: () => void) => {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", press);

  return b;
};

export const picture = (src: string) => {
  const img = el("img", "shot");
  img.src = src;
  img.alt = "";
  img.draggable = false;

  return img;
};

/** Set a node's text only when it changes. */
export const set = (node: HTMLElement, text: string) => {
  if (node.textContent !== text) {
    node.textContent = text;
  }
};
