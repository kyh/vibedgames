import type { ReactNode } from "react";
import { Toast } from "@base-ui/react/toast";

export type ToastType = "default" | "success" | "error" | "warning" | "info" | "loading";

interface ToastOptions {
  /** Reusing an id updates that toast in place — e.g. loading → success. */
  id?: string;
  description?: ReactNode;
  /** Milliseconds before auto-dismiss. `0` keeps the toast until closed. */
  duration?: number;
}

/** The one queue every `toast()` call writes to and `<Toaster />` renders. */
export const toastManager = Toast.createToastManager();

const add = (type: ToastType, title: ReactNode, options?: ToastOptions) =>
  toastManager.add({
    description: options?.description,
    id: options?.id,
    timeout: options?.duration,
    title,
    type,
  });

export const toast = Object.assign(
  (title: ReactNode, options?: ToastOptions) => add("default", title, options),
  {
    dismiss: (id?: string) => {
      toastManager.close(id);
    },
    error: (title: ReactNode, options?: ToastOptions) => add("error", title, options),
    info: (title: ReactNode, options?: ToastOptions) => add("info", title, options),
    loading: (title: ReactNode, options?: ToastOptions) =>
      add("loading", title, { duration: 0, ...options }),
    success: (title: ReactNode, options?: ToastOptions) => add("success", title, options),
    warning: (title: ReactNode, options?: ToastOptions) => add("warning", title, options),
  },
);
