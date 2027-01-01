import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { CheckIcon, CopyIcon } from "lucide-react";

import { useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

/** What was just made, such as a key or a link, ready to copy. Open while there is a value. */
export const CopyDialog = ({
  copyLabel,
  description,
  onClose,
  title,
  value,
}: {
  copyLabel: string;
  description: string;
  onClose: () => void;
  title: string;
  value: string | null;
}) => {
  const { copied, copy } = useCopyToClipboard();

  return (
    <Dialog
      open={value !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      {value !== null && (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <code className="bg-secondary font-code max-h-60 overflow-y-auto rounded-xl px-3.5 py-3 text-(length:--text-ui)/5 break-all whitespace-pre-wrap select-all">
            {value}
          </code>
          <Button
            onClick={() => {
              copy(value);
            }}
          >
            {copied === value ? "Copied" : copyLabel}
            {copied === value ? (
              <CheckIcon data-icon="inline-end" />
            ) : (
              <CopyIcon data-icon="inline-end" />
            )}
          </Button>
        </DialogContent>
      )}
    </Dialog>
  );
};
