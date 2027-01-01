import { createContext, use, useState } from "react";
import { Button } from "@repo/ui/components/button";
import type { createDialogHandle } from "@repo/ui/components/dialog";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/dialog";
import type { UseMutationResult } from "@tanstack/react-query";

import { CopyButton } from "#/components/ui/copy-button.tsx";
import type { FormText } from "#/lib/form-text.ts";
import { formText } from "#/lib/form-text.ts";

const SendingContext = createContext(false);

type Work = Pick<UseMutationResult, "isPending" | "reset">;

const useOpenings = (mutation: Work) => {
  const [opening, setOpening] = useState(0);

  const onOpenChange: NonNullable<React.ComponentProps<typeof Dialog>["onOpenChange"]> = (
    open,
    details,
  ) => {
    if (open) {
      mutation.reset();
      setOpening((count) => count + 1);
    } else if (mutation.isPending && details.reason !== "imperative-action") {
      details.cancel();
    }
  };

  return { onOpenChange, opening };
};

interface FormDialogProps {
  children: React.ReactNode;
  /** Closes it once its work is done. */
  handle?: ReturnType<typeof createDialogHandle>;
  mutation: Work;
  /** The button that opens it. */
  trigger: React.ReactElement;
}

/**
 * A dialog that asks for one thing: a {@link DialogForm}, and a {@link DialogCopy} after it
 * where there is something to hand over. Everything in it starts afresh each time it opens,
 * so what it holds never needs clearing.
 */
export const FormDialog = ({ children, handle, mutation, trigger }: FormDialogProps) => {
  const { onOpenChange, opening } = useOpenings(mutation);

  return (
    <Dialog handle={handle} onOpenChange={onOpenChange}>
      <SendingContext value={mutation.isPending}>
        <DialogTrigger render={trigger} />
        <DialogContent key={opening}>{children}</DialogContent>
      </SendingContext>
    </Dialog>
  );
};

interface RowDialogProps<Row> {
  children: (row: Row) => React.ReactNode;
  /** Opens it from a row of a table, with that row, and closes it once its work is done. */
  handle: ReturnType<typeof createDialogHandle<Row>>;
  mutation: Work;
}

/** A {@link FormDialog} about one row of a table. */
export const RowDialog = <Row,>({ children, handle, mutation }: RowDialogProps<Row>) => {
  const { onOpenChange, opening } = useOpenings(mutation);

  return (
    <Dialog handle={handle} onOpenChange={onOpenChange}>
      {({ payload }) => (
        <SendingContext value={mutation.isPending}>
          <DialogContent key={opening}>{payload !== undefined && children(payload)}</DialogContent>
        </SendingContext>
      )}
    </Dialog>
  );
};

interface StepProps {
  children: React.ReactNode;
  description: React.ReactNode;
  title: string;
}

const Step = ({ children, description, title }: StepProps) => (
  <>
    <DialogHeader>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
    </DialogHeader>
    {children}
  </>
);

/** A short form in a {@link FormDialog}: its fields, a way out and the button that sends it. */
export const DialogForm = ({
  children,
  onSubmit,
  submit,
  ...step
}: StepProps & {
  /** Given what was typed, by the name of each field. */
  onSubmit: (text: FormText) => void;
  /** What the button that sends it says. */
  submit: string;
}) => {
  const isSending = use(SendingContext);

  return (
    <Step {...step}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(formText(event.currentTarget));
        }}
      >
        {children}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
          <Button type="submit" loading={isSending}>
            {submit}
          </Button>
        </DialogFooter>
      </form>
    </Step>
  );
};

/** What a {@link FormDialog} has just made, such as a key or a link, ready to copy. */
export const DialogCopy = ({
  copyLabel,
  value,
  ...step
}: Omit<StepProps, "children"> & { copyLabel: string; value: string }) => (
  <Step {...step}>
    <code className="bg-secondary font-code max-h-60 overflow-y-auto rounded-xl px-3.5 py-3 text-(length:--text-ui)/5 break-all whitespace-pre-wrap select-all">
      {value}
    </code>
    <CopyButton text={value} copiedLabel="Copied">
      {copyLabel}
    </CopyButton>
  </Step>
);
