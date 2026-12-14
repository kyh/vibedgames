export class AngularSpring {
  angle = 0;
  private velocity = 0;

  private readonly damping: number;
  private readonly frequency: number;

  constructor(damping: number, frequency: number) {
    this.damping = damping;
    this.frequency = frequency;
  }

  reset() {
    this.angle = 0;
    this.velocity = 0;
  }

  protected approach(dt: number, target: number) {
    const { damping, frequency } = this;
    const offset = this.angle - target;
    const phase = frequency * dt;
    const decay = Math.exp(-damping * dt);
    const c = Math.cos(phase);
    const s = Math.sin(phase) / frequency;
    const sineWeight = this.velocity + damping * offset;
    const next = decay * (offset * c + sineWeight * s);
    this.velocity = decay * (sineWeight * c - offset * frequency ** 2 * s) - damping * next;
    this.angle = target + next;
  }
}
