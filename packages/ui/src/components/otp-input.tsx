"use client";

import { useEffect, useEffectEvent, useReducer, useRef, useState } from "react";
import { motion, MotionConfig, useReducedMotion } from "motion/react";

import { cn } from "cn";
import { EASE_OUT, SHAKE_KEYFRAMES, SHAKE_TRANSITION } from "#/lib/motion.ts";

const DROP_S = 0.24;
const STAGGER_S = 0.045;
const FILL_S = 0.055;
const VERIFY_DELAY_MS = 320;
const CHAR_IN_S = 0.14;
const CHAR_IN_Y = 16;
const BOUNCE_S = 0.65;

const OTP_VARS: React.CSSProperties & Record<`--${string}`, string> = {
  "--otp-cell-h": "3rem",
  "--otp-cell-w": "2.5rem",
  "--otp-gap": "0.5rem",
};

const SANITIZE = {
  alphanumeric: /[^a-zA-Z0-9]/gu,
  numeric: /[^0-9]/gu,
} satisfies Record<"numeric" | "alphanumeric", RegExp>;

type OtpState =
  | { phase: "editing"; value: string }
  | { phase: "verifying"; value: string }
  | { phase: "success"; value: string; verified: string }
  | { phase: "error"; value: string };

type Phase = OtpState["phase"];

type OtpAction =
  | { type: "input"; value: string }
  | { type: "verify" }
  | { type: "verified"; result: boolean | string }
  | { type: "cleared" };

const otpReducer: (state: OtpState, action: OtpAction) => OtpState = (state, action) => {
  switch (action.type) {
    case "input": {
      return state.phase === "editing" ? { phase: "editing", value: action.value } : state;
    }

    case "verify": {
      return state.phase === "editing" ? { phase: "verifying", value: state.value } : state;
    }

    case "verified": {
      if (state.phase !== "verifying") {
        return state;
      }

      if (action.result === false) {
        return { phase: "error", value: state.value };
      }

      return {
        phase: "success",
        value: state.value,
        verified: action.result === true ? state.value : action.result,
      };
    }

    default: {
      return state.phase === "error" ? { phase: "editing", value: "" } : state;
    }
  }
};

const LIVE_MESSAGE: Record<Phase, string> = {
  editing: "",
  error: "Wrong code, the field will clear. Try again.",
  success: "Code verified.",
  verifying: "Checking the code.",
};

const idleTone = (selected: boolean, active: boolean) => {
  if (selected) {
    return "selected";
  }

  return active ? "active" : "idle";
};

const CELL_TONE = {
  active: "border-ring bg-input/40 text-foreground ring-3 ring-ring/50",
  error: "border-destructive/50 bg-input/40 text-destructive",
  idle: "border-input bg-input/40 text-foreground",
  selected: "border-input bg-primary/25 text-foreground",
  success: "border-success/60 bg-success/10 text-success",
  verifying: "border-input bg-input/40 text-foreground motion-safe:animate-pulse",
} satisfies Record<"idle" | "active" | "selected" | Exclude<Phase, "editing">, string>;

const glyphMotion = (state: Phase, index: number) =>
  state === "error"
    ? {
        animate: { filter: "blur(2px)", opacity: 0, y: "0.5rem" },
        transition: {
          delay: SHAKE_TRANSITION.duration + index * STAGGER_S,
          duration: DROP_S,
          ease: "easeOut" as const,
        },
      }
    : {
        animate: { filter: "blur(0px)", opacity: 1, y: 0 },
        initial: { opacity: 0.2, y: CHAR_IN_Y },
        transition: { duration: CHAR_IN_S, ease: EASE_OUT },
      };

const rowMotion = (state: Phase) => {
  if (state === "error") {
    return { animate: { ...SHAKE_KEYFRAMES, y: 0 }, transition: SHAKE_TRANSITION };
  }

  if (state === "success") {
    return {
      animate: { x: 0, y: [0, -10, 3, -4, 0] },
      transition: { duration: BOUNCE_S, ease: EASE_OUT, times: [0, 0.25, 0.5, 0.72, 1] },
    };
  }

  return { animate: { x: 0, y: 0 }, transition: SHAKE_TRANSITION };
};

const OTPInput = ({
  length,
  defaultValue = "",
  validationType = "numeric",
  normalizeValue,
  verify,
  onSuccess,
  group = false,
  className,
  ...props
}: Omit<
  React.ComponentProps<"input">,
  | "value"
  | "defaultValue"
  | "onChange"
  | "type"
  | "onFocus"
  | "onBlur"
  | "onSelect"
  | "onMouseDown"
  | "className"
  | "style"
  | "children"
> & {
  length: number;
  defaultValue?: string;
  validationType?: "numeric" | "alphanumeric";
  /** Post-sanitize pass, e.g. uppercasing. Applied to typed, pasted and default values alike. */
  normalizeValue?: (value: string) => string;
  /**
   * Your check — sync or async (hit your API). Return `true` for success,
   * `false` for failure, or a string to pass a canonicalized value to
   * `onSuccess` in place of the typed one.
   */
  verify?: (value: string) => boolean | string | Promise<boolean | string>;
  /** Fires after the success cascade has played. */
  onSuccess?: (value: string) => void;
  /** Split the row in half, like codes read aloud. */
  group?: boolean;
  className?: string;
}) => {
  const sanitize = (raw: string) => {
    const stripped = raw.replace(SANITIZE[validationType], "").slice(0, length);

    return normalizeValue ? normalizeValue(stripped) : stripped;
  };

  const [otp, dispatch] = useReducer(otpReducer, defaultValue, (initial) => ({
    phase: "editing" as const,
    value: sanitize(initial),
  }));

  const { phase, value } = otp;
  const [sel, setSel] = useState({ end: 0, start: 0 });
  const [focused, setFocused] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const reducedMotion = useReducedMotion();

  const collapsed = sel.start === sel.end;
  const caretCell = Math.min(sel.start, length - 1);
  const groupAt = Math.ceil(length / 2);

  const syncSel = () => {
    const el = inputRef.current;

    if (!el) {
      return;
    }

    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    setSel((prev) => (prev.start === start && prev.end === end ? prev : { end, start }));
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    dispatch({ type: "input", value: sanitize(event.target.value) });
  };

  const handleMouseDown = (event: React.MouseEvent) => {
    event.preventDefault();
    const el = inputRef.current;
    el?.focus({ preventScroll: true });
    el?.setSelectionRange(value.length, value.length);
    syncSel();
  };

  const runVerify = useEffectEvent(async (candidate: string) => {
    const result = await Promise.resolve(verify ? verify(candidate) : true).catch(() => false);

    dispatch({ result, type: "verified" });
  });

  const clearField = useEffectEvent(() => {
    dispatch({ type: "cleared" });
    const el = inputRef.current;

    if (el && document.activeElement === el) {
      el.setSelectionRange(0, 0);
      syncSel();
    } else {
      setSel({ end: 0, start: 0 });
    }
  });

  const succeed = useEffectEvent((verified: string) => {
    onSuccess?.(verified);
  });

  const full = phase === "editing" && value.length === length;

  useEffect(() => {
    const timer = full
      ? window.setTimeout(() => {
          dispatch({ type: "verify" });
          void runVerify(value);
        }, VERIFY_DELAY_MS)
      : undefined;

    return () => {
      clearTimeout(timer);
    };
  }, [full, value]);

  useEffect(() => {
    let timer: number | undefined;

    if (otp.phase === "error") {
      const clearDelay =
        reducedMotion === true
          ? 400
          : SHAKE_TRANSITION.duration * 1000 + length * STAGGER_S * 1000 + 260;

      timer = window.setTimeout(clearField, clearDelay);
    }

    if (otp.phase === "success") {
      const { verified } = otp;
      const successDelay = reducedMotion === true ? 0 : length * FILL_S * 1000 + 500;
      timer = window.setTimeout(() => {
        succeed(verified);
      }, successDelay);
    }

    return () => {
      clearTimeout(timer);
    };
  }, [otp, length, reducedMotion]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-slot="otp-input"
        data-state={phase}
        translate="no"
        className={cn("relative flex flex-col items-center", className)}
        style={OTP_VARS}
      >
        <motion.div className="relative flex gap-[var(--otp-gap)]" {...rowMotion(phase)}>
          {Array.from({ length }, (_, index) => {
            const char = value[index];
            const active = focused && phase === "editing" && collapsed && caretCell === index;

            const selected =
              focused && phase === "editing" && !collapsed && index >= sel.start && index < sel.end;

            const tone = phase === "editing" ? idleTone(selected, active) : phase;

            return (
              <div
                key={index}
                className={cn(
                  "flex h-[var(--otp-cell-h)] w-[var(--otp-cell-w)] items-center justify-center overflow-hidden rounded-lg border font-mono text-lg font-medium tabular-nums backdrop-blur-sm",
                  "transition-[border-color,background-color,color,box-shadow] duration-150",
                  group && index === groupAt && "ml-3",
                  CELL_TONE[tone],
                )}
                style={
                  phase === "success"
                    ? { transitionDelay: `${index * FILL_S * 1000}ms` }
                    : undefined
                }
                aria-hidden="true"
              >
                {char !== undefined && char !== "" && (
                  <motion.span key={char} className="inline-block" {...glyphMotion(phase, index)}>
                    {char}
                  </motion.span>
                )}
                {active && (char === undefined || char === "") && (
                  <span className="h-5 w-[1.5px] animate-[otp-caret-blink_1.1s_linear_infinite] rounded-[1px] bg-foreground motion-reduce:animate-none" />
                )}
              </div>
            );
          })}

          <input
            ref={inputRef}
            data-slot="otp-input-control"
            className={cn(
              "absolute inset-0 h-full w-full cursor-text border-0 bg-transparent font-mono text-lg text-transparent outline-none",
              "pl-[calc(var(--otp-cell-w)/2-0.5ch)] [letter-spacing:calc(var(--otp-cell-w)+var(--otp-gap)-1ch)]",
              "selection:bg-transparent [caret-color:transparent]",
            )}
            type="text"
            value={value}
            inputMode={validationType === "numeric" ? "numeric" : "text"}
            autoComplete="one-time-code"
            autoCapitalize={validationType === "alphanumeric" ? "characters" : "off"}
            aria-invalid={phase === "error" || undefined}
            spellCheck={false}
            autoCorrect="off"
            aria-busy={phase === "verifying" || undefined}
            readOnly={phase !== "editing"}
            onChange={handleChange}
            onSelect={syncSel}
            onMouseDown={handleMouseDown}
            onFocus={() => {
              setFocused(true);
              const el = inputRef.current;
              el?.setSelectionRange(value.length, value.length);
              syncSel();
            }}
            onBlur={() => {
              setFocused(false);
            }}
            {...props}
          />
        </motion.div>

        <span className="sr-only" aria-live="polite">
          {LIVE_MESSAGE[phase]}
        </span>
      </div>
    </MotionConfig>
  );
};

export { OTPInput };
