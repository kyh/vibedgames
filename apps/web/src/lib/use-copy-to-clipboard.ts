import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@repo/ui/components/toast-queue";

/** The toast for a prompt copied to paste into a coding agent. */
export const PASTE_IN_AGENT_TOAST = "Copied. Paste it into Claude, Cursor, or Codex.";

const RESET_MS = 2000;

/**
 * Copies text and flashes which copy just landed. `copied` is the key of the
 * last successful copy (the text itself unless `copy` names one) for two
 * seconds, else null, so one hook serves a single button or a list of rows.
 * A failed copy toasts an error; a successful one toasts `successToast` when given.
 */
export const useCopyToClipboard = ({ successToast }: { successToast?: string } = {}) => {
  const [copied, setCopied] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timerRef.current);
    },
    [],
  );

  const copy = useCallback(
    (text: string, key = text) => {
      const write = async () => {
        await navigator.clipboard.writeText(text);
        setCopied(key);

        if (successToast !== undefined) {
          toast.success(successToast);
        }

        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          setCopied(null);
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
