import type { Brawler } from "../entities/brawler.ts";
import { leapFlight } from "../entities/movement.ts";
import { directionVector, InputGate, quantizeDirection, quantizeLook } from "./input-intent.ts";
import { OwnPrediction } from "./prediction.ts";
import type { OwnBody } from "./prediction.ts";
import type { SequencedIntent } from "./protocol.ts";

/** Where intents leave from: the session, or a test's simulated wire. */
export interface IntentPort {
  readonly reachable: boolean;
  sendIntent: (intent: SequencedIntent) => void;
}

export interface Aim {
  dx: number;
  dz: number;
  x: number;
  z: number;
}

export class IntentLink {
  readonly prediction = new OwnPrediction();
  private readonly gate = new InputGate();
  private readonly port: () => IntentPort | null;

  constructor(port: () => IntentPort | null) {
    this.port = port;
  }

  /** Can intents reach a live host right now? */
  get reachable() {
    return this.port()?.reachable === true;
  }

  /**
   * This step's movement. The body runs what the host was sent, so a change
   * held back by the rate cap moves neither copy and they cannot disagree.
   */
  steer(
    body: Pick<Brawler, "moveX" | "moveZ"> | null,
    x: number,
    z: number,
    look: number | null,
    now = performance.now(),
  ) {
    const next = { dir: quantizeDirection(x, z), look: quantizeLook(look) };

    if (this.gate.due(next, now)) {
      const port = this.port();

      if (port?.reachable === true) {
        const seq = this.prediction.stamp("input");
        const { tick } = this.prediction;
        port.sendIntent({ dir: next.dir, kind: "input", look: next.look, seq, tick });
        this.gate.mark(next, now);
      } else {
        this.gate.hold(next);
      }
    }

    if (body) {
      const move = directionVector(this.gate.applied.dir);
      body.moveX = move.x;
      body.moveZ = move.z;
    }
  }

  /** A predicted attack or super already started on the body; the host plays it too. */
  sendAction(body: Pick<Brawler, "def" | "leap">, kind: "attack" | "super", aim: Aim) {
    const port = this.port();

    if (port?.reachable !== true) {
      return;
    }

    const seq = this.prediction.stamp(kind);
    const { tick } = this.prediction;
    port.sendIntent({ dx: aim.dx, dz: aim.dz, kind, seq, tick, x: aim.x, z: aim.z });

    if (kind === "super" && body.leap) {
      this.prediction.leapSent(seq, leapFlight(body.def));
    }
  }

  /** A predicted evade already started; the host's verdict comes back in the row. */
  sendEvade(body: OwnBody, dx: number, dz: number) {
    const port = this.port();

    if (port?.reachable !== true) {
      return;
    }

    const seq = this.prediction.stamp("evade");
    const { tick } = this.prediction;
    port.sendIntent({ dx, dz, kind: "evade", seq, tick });
    this.prediction.evadeSent(body, seq);
  }

  /** Send the current input at the next chance whether or not it changed (a new body, a new host). */
  resend() {
    this.gate.force();
  }
}
