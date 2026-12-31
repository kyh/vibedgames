/** One thing worth telling: when it applies, and whether it is already known. */
export interface Tip {
  id: string;
  text: string;
  wants: boolean;
  done?: boolean;
  /** Cuts in on whatever is being said. */
  urgent?: boolean;
}

const LEAST = 4.2;
const MOST = 7.5;

/** Says one tip at a time. Each stays long enough to read, once, and never comes back. */
export class Coach {
  private readonly spent = new Set<string>();
  private now: { id: string; text: string; held: number; urgent: boolean } | null = null;

  /** The line to show. Time only counts while `heard`, when nothing covers it. */
  say(tips: readonly Tip[], dt: number, heard: boolean) {
    if (!heard) {
      return this.now?.text ?? "";
    }

    if (this.now) {
      this.now.held += dt;
      this.settle(tips, this.next(tips));
    }

    const next = this.now ? undefined : this.next(tips);

    if (next) {
      this.now = { held: 0, id: next.id, text: next.text, urgent: next.urgent ?? false };
    }

    return this.now?.text ?? "";
  }

  private next(tips: readonly Tip[]) {
    const waiting = tips.filter((t) => t.wants && t.done !== true && !this.spent.has(t.id));

    return waiting.find((t) => t.urgent === true) ?? waiting[0];
  }

  private settle(tips: readonly Tip[], next: Tip | undefined) {
    const { now } = this;

    if (!now) {
      return;
    }

    const own = tips.find((t) => t.id === now.id);
    const over = own?.wants !== true || own.done === true;
    const cut = next?.urgent === true && !now.urgent;
    const other = next !== undefined && next.id !== now.id;

    const stale = now.urgent && own?.wants !== true;

    if ((cut || stale) && now.held < LEAST) {
      this.now = null;
    } else if (now.held >= LEAST && (over || other || now.held >= MOST)) {
      this.spent.add(now.id);
      this.now = null;
    }
  }
}
