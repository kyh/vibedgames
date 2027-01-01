import { Button } from "@repo/ui/components/button";
import type { LucideProps } from "lucide-react";
import { CheckIcon, CopyIcon } from "lucide-react";

import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

/** The copy icon, or a tick once it has copied. */
export const CopyGlyph = ({ copied, ...props }: { copied: boolean } & LucideProps) =>
  copied ? <CheckIcon {...props} /> : <CopyIcon {...props} />;

interface CopyButtonProps {
  children: string;
  /** What it says for two seconds once it has copied, where the tick alone isn't enough. */
  copiedLabel?: string;
  text: string;
  toast?: string;
}

/** A button that copies `text`, and says so for two seconds. */
export const CopyButton = ({ children, copiedLabel = children, text, toast }: CopyButtonProps) => {
  const { copied, copy } = useCopyToClipboard({ successToast: toast });

  return (
    <Button
      onClick={() => {
        copy(text);
      }}
    >
      {copied ? copiedLabel : children}
      <CopyGlyph copied={copied} data-icon="inline-end" />
    </Button>
  );
};

/** Copies the prompt that sets an agent up with Vibedgames. */
export const InstallPromptButton = () => (
  <CopyButton
    text={INSTALL_PROMPT}
    copiedLabel="Paste it in your agent"
    toast={PASTE_IN_AGENT_TOAST}
  >
    Copy install prompt
  </CopyButton>
);
