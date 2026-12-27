/** A spring that never overshoots: it starts and stops without a jerk, where an ease leaps off the mark. */
export class Spring {
  at = 0;
  private speed = 0;

  set(at: number) {
    this.at = at;
    this.speed = 0;
  }

  chase(want: number, stiffness: number, dt: number) {
    const gap = this.at - want;
    const push = (this.speed + stiffness * gap) * dt;
    const decay = Math.exp(-stiffness * dt);
    this.at = want + (gap + push) * decay;
    this.speed = (this.speed - stiffness * push) * decay;
  }
}
