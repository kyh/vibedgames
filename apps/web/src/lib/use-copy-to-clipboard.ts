import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@repo/ui/components/toast-queue";

/** The toast for a prompt copied to paste into a coding agent. */
export const PASTE_IN_AGENT_TOAST = "Copied. Paste it into Claude, Cursor, or Codex.";

const RESET_MS = 2000;

/**
 * Copies text. `copied` is true for two seconds after a copy lands. A failed copy
 * toasts an error; a successful one toasts `successToast` when given.
 */
export const useCopyToClipboard = ({ successToast }: { successToast?: string } = {}) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timerRef.current);
    },
    [],
  );

  const copy = useCallback(
    (text: string) => {
      const write = async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);

        if (successToast !== undefined) {
          toast.success(successToast);
        }

        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          setCopied(false);
        }, RESET_MS);
      };

      write().catch(() => {
        toast.error("Copy failed");
      });
    },
    [successToast],
  );

  return { copied, copy };
};
