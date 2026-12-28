export const add = <K extends keyof HTMLElementTagNameMap>(
  parent: ParentNode,
  tag: K,
  text = "",
) => {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);

  return element;
};

export const button = (parent: ParentNode, text: string, click: () => void) => {
  const b = add(parent, "button", text);
  b.type = "button";
  b.addEventListener("click", click);

  return b;
};

export const group = (parent: ParentNode, label: string, open = true) => {
  const folder = add(parent, "details");
  folder.open = open;
  add(folder, "summary", label);
  const rows = add(folder, "div");
  rows.className = "rows";

  return rows;
};

export const icon = (parent: HTMLElement, path: string) => {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const glyph = document.createElementNS(ns, "path");
  glyph.setAttribute("d", path);
  svg.append(glyph);
  parent.append(svg);
};

export const iconButton = (parent: ParentNode, label: string, path: string, act: () => void) => {
  const b = button(parent, "", act);
  b.title = label;
  b.ariaLabel = label;
  icon(b, path);

  return b;
};

export const toggle = (
  parent: ParentNode,
  label: string,
  get: () => boolean,
  set: (v: boolean) => void,
) => {
  const row = add(parent, "div");
  row.className = "row";
  add(row, "span", label);
  const segments = add(row, "div");
  segments.className = "segments";
  segments.role = "group";
  segments.ariaLabel = label;

  const off = button(segments, "Off", () => {
    set(false);
  });

  const on = button(segments, "On", () => {
    set(true);
  });

  return (disabled = false) => {
    const active = get();
    off.ariaPressed = String(!active);
    on.ariaPressed = String(active);
    off.disabled = disabled;
    on.disabled = disabled;
    segments.classList.toggle("on", active);
  };
};

interface Choice {
  id: string;
  label?: string;
  key?: string;
  group?: string;
  detail?: string;
}

export const choiceList = (parent: ParentNode, label: string, choose: (id: string) => void) => {
  const rows = group(parent, label);
  rows.classList.add("filter");
  const count = add(rows, "span");
  count.className = "count";
  const search = add(rows, "input");
  search.type = "search";
  search.placeholder = `Filter ${label.toLowerCase()}`;
  search.ariaLabel = search.placeholder;
  const list = add(rows, "div");
  list.className = "choices";
  const empty = add(rows, "small", "No matches");

  const filter = () => {
    const query = search.value.trim().toLowerCase();

    for (const item of list.querySelectorAll("button")) {
      item.hidden = !item.textContent.toLowerCase().includes(query);
    }

    empty.hidden = Boolean(list.querySelector("button:not([hidden])"));
  };

  search.addEventListener("input", filter);
  search.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      search.value = "";
      filter();
    } else if (event.key === "Enter") {
      list.querySelector<HTMLButtonElement>("button:not([hidden])")?.click();
    }
  });

  return (items: Choice[], selected: Choice) => {
    count.textContent = String(items.length);
    list.replaceChildren();
    let section = "";
    let container = list;

    for (const item of items) {
      if (item.group !== undefined && item.group !== section) {
        section = item.group;
        container = add(list, "div");
        add(container, "small", section);
      }

      const option = button(container, item.label ?? item.id, () => {
        choose(item.id);
      });

      option.ariaPressed = String(item.id === selected.id);
      option.title = item.detail ?? item.id;

      if (item.key !== undefined) {
        add(option, "kbd", item.key);
      }
    }

    filter();
    const active = list.querySelector<HTMLButtonElement>("button[aria-pressed=true]");

    if (active) {
      list.scrollTop = active.offsetTop - (list.clientHeight - active.offsetHeight) / 2;
    }
  };
};

export const picker = (parent: ParentNode, name: string, choose: (id: string) => void) => {
  const trigger = button(parent, "", () => {
    menu.togglePopover();
  });

  trigger.className = "row picker";
  trigger.ariaLabel = name;
  add(trigger, "span", name);
  const chosen = add(trigger, "span");
  const menu = add(parent, "div");
  menu.popover = "auto";
  menu.className = "menu";
  const search = add(menu, "input");
  search.type = "search";
  search.placeholder = `Filter ${name.toLowerCase()}`;
  search.ariaLabel = search.placeholder;
  const list = add(menu, "div");
  let choices: Choice[] = [];
  let active = "";

  const render = () => {
    list.replaceChildren();
    let section = "";

    for (const item of choices) {
      const text = [item.key, item.label ?? item.id].filter(Boolean).join(" · ");

      if (
        !`${text} ${item.id} ${item.group ?? ""}`
          .toLowerCase()
          .includes(search.value.trim().toLowerCase())
      ) {
        continue;
      }

      if (item.group !== undefined && section !== item.group) {
        section = item.group;
        add(list, "small", section);
      }

      const option = button(list, text, () => {
        menu.hidePopover();
        choose(item.id);
        trigger.focus();
      });

      option.title = item.detail ?? item.id;
      option.ariaPressed = String(item.id === active);
    }

    if (!list.childElementCount) {
      add(list, "small", "No matches");
    }
  };

  search.addEventListener("input", render);
  menu.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") {
      const rect = trigger.getBoundingClientRect();
      menu.style.width = `${rect.width}px`;
      menu.style.left = `${rect.left}px`;
      menu.style.top = `${Math.max(6, Math.min(rect.bottom + 4, innerHeight - 320))}px`;
      search.value = "";
      render();
    }
  });
  menu.addEventListener("toggle", () => {
    const open = menu.matches(":popover-open");
    trigger.ariaExpanded = String(open);

    if (open) {
      search.focus();
      list.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest" });
    }
  });
  menu.addEventListener("keydown", (event) => {
    const [current] = event.composedPath();
    const options: HTMLElement[] = [search, ...list.querySelectorAll("button")];
    const index = current instanceof HTMLElement ? options.indexOf(current) : -1;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      options.at((index + (event.key === "ArrowDown" ? 1 : -1)) % options.length)?.focus();
    }

    if (event.key === "Enter" && current === search) {
      event.preventDefault();
      options[1]?.click();
    }
  });

  return (items: Choice[], value: Choice) => {
    choices = items;
    active = value.id;
    chosen.textContent = value.label ?? value.id;
    chosen.title = chosen.textContent;

    if (menu.matches(":popover-open")) {
      render();
    }
  };
};

export const scrub = (
  parent: ParentNode,
  label: string,
  min: number,
  step: number,
  change: (n: number) => void,
) => {
  const row = add(parent, "div");
  row.className = "row scrub";
  const range = add(row, "input");
  range.type = "range";
  range.min = String(min);
  range.step = String(step);
  range.ariaLabel = label;
  const caption = add(row, "span", label);
  caption.title = label;
  const field = add(row, "input");
  field.type = "number";
  field.min = range.min;
  field.step = range.step;
  field.ariaLabel = `${label} value`;
  range.addEventListener("input", () => {
    change(range.valueAsNumber);
  });
  field.addEventListener("focus", () => {
    field.select();
  });
  field.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      field.value = range.value;
    }

    if (e.key === "Enter" || e.key === "Escape") {
      field.blur();
    }
  });
  field.addEventListener("change", () => {
    if (Number.isFinite(field.valueAsNumber)) {
      range.value = field.value;
      change(range.valueAsNumber);
    }
  });

  return (value: number, max: number) => {
    range.max = String(max);
    field.max = range.max;
    range.value = String(value);

    if (!field.matches(":focus")) {
      field.value = String(Number(value.toFixed(4)));
    }

    row.style.setProperty("--fill", `${(100 * (value - min)) / (max - min || 1)}%`);
  };
};
