import { useEffect, useEffectEvent, useReducer } from "react";

const VERIFY_DELAY_MS = 320;

type OtpState =
  | { phase: "editing"; value: string }
  | { phase: "verifying"; value: string }
  | { phase: "success"; value: string; verified: string }
  | { phase: "error"; value: string };

/** Where a code field is: taking input, checking a full code, or showing the answer. */
export type OtpPhase = OtpState["phase"];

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

/**
 * The lifecycle of a one-time-code field, with its timing.
 *
 * `editing` takes `input`. A value `length` long, left alone briefly, moves
 * to `verifying`, which ignores input until `verify` answers (a throw counts
 * as `false`). `false` moves to `error`, held `hold.error` ms, then the field
 * clears back to `editing` and `onCleared` fires. Anything else moves to
 * `success`, held `hold.success` ms, then `onSuccess` gets the verified value:
 * the string `verify` returned, else the typed one. Without `verify` every
 * full code succeeds.
 */
export const useOtpField = ({
  hold,
  initialValue,
  length,
  onCleared,
  onSuccess,
  verify,
}: {
  /** How long `error` and `success` show before the field moves on, in ms. */
  hold: { error: number; success: number };
  initialValue: string;
  length: number;
  onCleared?: () => void;
  onSuccess?: (value: string) => void;
  verify?: (value: string) => boolean | string | Promise<boolean | string>;
}) => {
  const [otp, dispatch] = useReducer(otpReducer, { phase: "editing", value: initialValue });

  const check = useEffectEvent(async (candidate: string) => {
    const result = await Promise.resolve(verify ? verify(candidate) : true).catch(() => false);

    dispatch({ result, type: "verified" });
  });

  const clear = useEffectEvent(() => {
    dispatch({ type: "cleared" });
    onCleared?.();
  });

  const succeed = useEffectEvent((verified: string) => {
    onSuccess?.(verified);
  });

  const full = otp.phase === "editing" && otp.value.length === length;

  useEffect(() => {
    const candidate = otp.value;

    const timer = full
      ? window.setTimeout(() => {
          dispatch({ type: "verify" });
          void check(candidate);
        }, VERIFY_DELAY_MS)
      : undefined;

    return () => {
      clearTimeout(timer);
    };
  }, [full, otp.value]);

  useEffect(() => {
    let timer: number | undefined;

    if (otp.phase === "error") {
      timer = window.setTimeout(clear, hold.error);
    }

    if (otp.phase === "success") {
      const { verified } = otp;

      timer = window.setTimeout(() => {
        succeed(verified);
      }, hold.success);
    }

    return () => {
      clearTimeout(timer);
    };
  }, [otp, hold.error, hold.success]);

  return {
    input: (value: string) => {
      dispatch({ type: "input", value });
    },
    phase: otp.phase,
    value: otp.value,
  };
};
