import type { ReactNode } from "react";

interface AlertButton {
  hidden?: boolean;
  label?: ReactNode;
  onClick?: () => void | Promise<void>;
}

export interface AlertOptions {
  description?: ReactNode;
  action?: AlertButton;
  cancel?: AlertButton;
}

export type AlertChoice = "action" | "cancel";

export interface AlertState extends AlertOptions {
  /** Which dialog this is, so work that outlives its dialog can't touch the next one. */
  id: number;
  open: boolean;
  pending: AlertChoice | null;
  title: ReactNode;
}

type Listener = () => void;

let state: AlertState = { id: 0, open: false, pending: null, title: "" };
const listeners = new Set<Listener>();

const setState = (next: AlertState) => {
  state = next;

  for (const listener of listeners) {
    listener();
  }
};

export const alertDialogStore = {
  /** Runs a button's work, then closes the dialog it belongs to, unless another has replaced it. */
  choose: async (choice: AlertChoice) => {
    const { id, open, pending } = state;

    if (!open || pending !== null) {
      return;
    }

    const onClick = state[choice]?.onClick;
    setState({ ...state, pending: choice });

    try {
      await onClick?.();
    } finally {
      if (state.id === id) {
        setState({ ...state, open: false, pending: null });
      }
    }
  },
  getSnapshot: () => state,
  subscribe: (listener: Listener) => {
    listeners.add(listener);

    return () => listeners.delete(listener);
  },
};

/**
 * Imperative global alert dialog. Call `alertDialog.open(title, options)` from
 * anywhere; render `<GlobalAlertDialog />` once at the root.
 */
export const alertDialog = {
  close: () => {
    setState({ ...state, open: false });
  },
  open: (title: ReactNode, options: AlertOptions) => {
    setState({ ...options, id: state.id + 1, open: true, pending: null, title });
  },
};
