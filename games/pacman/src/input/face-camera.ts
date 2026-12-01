import type {
  DrawingUtils,
  FaceLandmarker,
  FaceLandmarkerResult,
  NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import type * as TasksVision from "@mediapipe/tasks-vision";

import { HEAD_DEBOUNCE_MS, HEAD_TURN_THRESHOLD, MOUTH_OPEN_RATIO } from "../shared/constants.ts";
import { IS_TOUCH } from "./input-mode.ts";

type Vision = typeof TasksVision;

const WASM_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm";
const MODEL_PATH = "face_landmarker.task";

const UPPER_LIP = 13;
const LOWER_LIP = 14;
const FACE_TOP = 10;
const CHIN = 152;
const NOSE_TIP = 4;
const LEFT_CHEEK = 234;
const RIGHT_CHEEK = 454;

type HeadPosition = "center" | "left" | "right";

export type FaceCameraState =
  | { kind: "idle" | "unavailable" }
  | { kind: "starting"; stage: "camera" | "model" }
  | { kind: "live"; tracking: boolean };

export interface FaceCameraOptions {
  video: HTMLVideoElement;
  overlay: HTMLCanvasElement;
  status: HTMLElement;
  /** Raw mouth-open boolean, reported every detection frame (legacy contract). */
  onMouthChange?: (open: boolean) => void;
  onHeadTurnLeft?: () => void;
  onHeadTurnRight?: () => void;
  onState?: (state: FaceCameraState) => void;
}

const statusText = (state: FaceCameraState) => {
  if (state.kind === "starting") {
    return state.stage === "camera" ? "starting camera…" : "loading face model…";
  }

  if (state.kind === "unavailable") {
    return IS_TOUCH
      ? "camera unavailable — retry · swipe: ↑ step · ←/→ turn"
      : "camera unavailable — retry · ←/→ turn · SPACE step";
  }

  if (state.kind === "live" && !state.tracking) {
    return "camera ready — bring your face into view";
  }

  return null;
};

const detectMouthOpen = (landmarks: NormalizedLandmark[]) => {
  const upperLip = landmarks[UPPER_LIP];
  const lowerLip = landmarks[LOWER_LIP];
  const nose = landmarks[FACE_TOP];
  const chin = landmarks[CHIN];

  if (!upperLip || !lowerLip || !nose || !chin) {
    return false;
  }

  const mouthOpenDistance = Math.abs(upperLip.y - lowerLip.y);
  const faceHeight = Math.abs(nose.y - chin.y);

  return mouthOpenDistance / faceHeight > MOUTH_OPEN_RATIO;
};

const detectHeadTurn: (landmarks: NormalizedLandmark[]) => HeadPosition = (landmarks) => {
  const leftCheek = landmarks[LEFT_CHEEK];
  const rightCheek = landmarks[RIGHT_CHEEK];
  const noseTip = landmarks[NOSE_TIP];

  if (!leftCheek || !rightCheek || !noseTip) {
    return "center";
  }

  const leftDistance = Math.abs(noseTip.x - leftCheek.x);
  const rightDistance = Math.abs(noseTip.x - rightCheek.x);
  const asymmetryRatio = (leftDistance - rightDistance) / (leftDistance + rightDistance);

  if (asymmetryRatio > HEAD_TURN_THRESHOLD) {
    return "left";
  }

  if (asymmetryRatio < -HEAD_TURN_THRESHOLD) {
    return "right";
  }

  return "center";
};

export class FaceCamera {
  private readonly opts: FaceCameraOptions;
  private vision: Vision | null = null;
  private landmarker: FaceLandmarker | null = null;
  private drawingUtils: DrawingUtils | null = null;
  private overlayCtx: CanvasRenderingContext2D | null = null;
  private stream: MediaStream | null = null;
  private result: FaceLandmarkerResult | null = null;
  private lastVideoTime = -1;
  private lastHeadChange = 0;
  private state: FaceCameraState = { kind: "idle" };
  private attempt = 0;
  private raf: number | null = null;
  private releaseCaptureEvents: (() => void) | null = null;
  private actionsPaused = false;
  private mouthOpen = false;
  private headPosition: HeadPosition = "center";
  private mouthArmed = true;
  private headArmed = true;

  constructor(opts: FaceCameraOptions) {
    this.opts = opts;
  }

  /**
   * Request the webcam, then load the landmarker behind it; never throws —
   * failures show in the panel. Idempotent: repeat calls while starting or
   * live are ignored, so the porthole's collapse toggle can drive it.
   */
  async start() {
    if (this.state.kind !== "idle" && this.state.kind !== "unavailable") {
      return;
    }

    this.attempt += 1;
    const { attempt } = this;
    this.releaseCapture();
    this.publish({ kind: "starting", stage: "camera" });

    try {
      const ctx = this.opts.overlay.getContext("2d");

      if (!ctx) {
        throw new Error("no 2d context for overlay canvas");
      }

      this.overlayCtx = ctx;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user" },
      });

      if (this.attempt !== attempt) {
        for (const track of stream.getTracks()) {
          track.stop();
        }

        return;
      }

      this.stream = stream;
      const { video } = this.opts;
      const tracks = stream.getTracks();

      const onEnded = () => {
        this.fail(attempt);
      };

      const onVideoError = () => {
        if (video.srcObject === stream && video.error) {
          this.fail(attempt);
        }
      };

      for (const track of tracks) {
        track.addEventListener("ended", onEnded);
      }

      video.addEventListener("error", onVideoError);
      this.releaseCaptureEvents = () => {
        for (const track of tracks) {
          track.removeEventListener("ended", onEnded);
        }

        video.removeEventListener("error", onVideoError);
      };

      if (tracks.some((track) => track.readyState === "ended")) {
        throw new Error("camera ended");
      }

      this.publish({ kind: "starting", stage: "model" });
      const vision = await import("@mediapipe/tasks-vision");

      if (this.attempt !== attempt) {
        return;
      }

      this.vision = vision;
      this.drawingUtils = new vision.DrawingUtils(ctx);
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_CDN);

      if (this.attempt !== attempt) {
        return;
      }

      const landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          delegate: "GPU",
          modelAssetPath: MODEL_PATH,
        },
        numFaces: 1,
        // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- MediaPipe option name
        outputFaceBlendshapes: true,
        runningMode: "VIDEO",
      });

      if (this.attempt !== attempt) {
        landmarker.close();

        return;
      }

      this.landmarker = landmarker;

      let started = false;

      const loaded = () => {
        if (started || this.attempt !== attempt) {
          return;
        }

        started = true;
        this.opts.overlay.width = video.videoWidth;
        this.opts.overlay.height = video.videoHeight;
        this.publish({ kind: "live", tracking: false });
        this.predict(attempt);
      };

      video.addEventListener("loadeddata", loaded, { once: true });
      video.srcObject = stream;
      await video.play();

      if (this.attempt === attempt && video.readyState >= 2 && video.videoWidth > 0) {
        loaded();
      }
    } catch (error) {
      if (this.attempt === attempt) {
        console.warn("face camera unavailable:", error);
      }

      this.fail(attempt);
    }
  }

  private fail(attempt: number) {
    if (this.attempt !== attempt) {
      return;
    }

    this.attempt += 1;
    this.releaseCapture();
    this.publish({ kind: "unavailable" });
  }

  private releaseCapture() {
    if (this.raf !== null) {
      window.cancelAnimationFrame(this.raf);
    }

    this.raf = null;
    this.releaseCaptureEvents?.();
    this.releaseCaptureEvents = null;
    this.opts.video.pause();
    this.opts.video.srcObject = null;

    for (const track of this.stream?.getTracks() ?? []) {
      track.stop();
    }

    this.stream = null;
    this.landmarker?.close();
    this.landmarker = null;
    this.drawingUtils?.close();
    this.drawingUtils = null;
    this.vision = null;
    this.overlayCtx = null;
    this.result = null;
    this.lastVideoTime = -1;
    this.lastHeadChange = 0;
  }

  /** Keep recognition + preview live, but hold gestures until they pass through neutral. */
  setActionsPaused(paused: boolean) {
    if (paused === this.actionsPaused) {
      return;
    }

    this.actionsPaused = paused;
    this.mouthArmed = !this.mouthOpen;
    this.headArmed = this.headPosition === "center";
  }

  private publish(state: FaceCameraState) {
    if (
      state.kind === "live" &&
      this.state.kind === "live" &&
      state.tracking === this.state.tracking
    ) {
      return;
    }

    this.state = state;
    const text = statusText(state);
    this.opts.status.textContent = text ?? "";
    this.opts.status.style.display = text === null ? "none" : "";
    this.opts.onState?.(state);
  }

  private predict(attempt: number) {
    this.raf = null;
    const { video } = this.opts;
    const canvas = this.opts.overlay;
    const ctx = this.overlayCtx;

    if (!ctx || !this.landmarker || !this.drawingUtils) {
      return;
    }

    ctx.save();

    try {
      if (this.lastVideoTime !== video.currentTime) {
        this.lastVideoTime = video.currentTime;
        this.result = this.landmarker.detectForVideo(video, performance.now());
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (this.result) {
        this.publish({ kind: "live", tracking: this.result.faceLandmarks.length > 0 });

        for (const landmarks of this.result.faceLandmarks) {
          this.drawMesh(landmarks);
          this.trackMouth(landmarks);
          this.trackHead(landmarks);
        }
      }
    } catch (error) {
      console.warn("face camera unavailable:", error);
      this.fail(attempt);

      return;
    } finally {
      ctx.restore();
    }

    if (this.attempt === attempt) {
      this.raf = window.requestAnimationFrame(() => {
        this.predict(attempt);
      });
    }
  }

  private trackMouth(landmarks: NormalizedLandmark[]) {
    this.mouthOpen = detectMouthOpen(landmarks);

    if (!this.mouthOpen) {
      this.mouthArmed = true;
    }

    if (!this.actionsPaused && this.mouthArmed) {
      this.opts.onMouthChange?.(this.mouthOpen);
    }
  }

  private trackHead(landmarks: NormalizedLandmark[]) {
    const next = detectHeadTurn(landmarks);
    this.headPosition = next;

    if (next === "center") {
      this.headArmed = true;
    }

    const now = performance.now();

    if (next !== "center" && now - this.lastHeadChange > HEAD_DEBOUNCE_MS) {
      this.lastHeadChange = now;

      if (!this.actionsPaused && this.headArmed) {
        if (next === "left") {
          this.opts.onHeadTurnLeft?.();
        } else {
          this.opts.onHeadTurnRight?.();
        }
      }
    }
  }

  private drawMesh(landmarks: NormalizedLandmark[]) {
    const du = this.drawingUtils;
    const face = this.vision?.FaceLandmarker;

    if (!du || !face) {
      return;
    }

    du.drawConnectors(landmarks, face.FACE_LANDMARKS_TESSELATION, {
      color: "#f5c9d655",
      lineWidth: 1,
    });
    du.drawConnectors(landmarks, face.FACE_LANDMARKS_RIGHT_EYE, { color: "#f08aab" });
    du.drawConnectors(landmarks, face.FACE_LANDMARKS_RIGHT_EYEBROW, { color: "#f08aab" });
    du.drawConnectors(landmarks, face.FACE_LANDMARKS_LEFT_EYE, { color: "#f08aab" });
    du.drawConnectors(landmarks, face.FACE_LANDMARKS_LEFT_EYEBROW, { color: "#f08aab" });
    du.drawConnectors(landmarks, face.FACE_LANDMARKS_FACE_OVAL, { color: "#ecd9cf" });
    du.drawConnectors(landmarks, face.FACE_LANDMARKS_LIPS, { color: "#e8a8bd" });
    du.drawConnectors(landmarks, face.FACE_LANDMARKS_RIGHT_IRIS, { color: "#f08aab" });
    du.drawConnectors(landmarks, face.FACE_LANDMARKS_LEFT_IRIS, { color: "#f08aab" });
  }
}
