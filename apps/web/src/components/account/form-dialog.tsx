import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";

/** A short form in a dialog: its fields, a way out and the button that sends it. */
export const FormDialog = ({
  children,
  description,
  isSending,
  onOpenChange,
  onSubmit,
  open,
  submit,
  title,
}: {
  children: React.ReactNode;
  description: React.ReactNode;
  isSending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: () => void;
  open: boolean;
  /** What the button that sends it says. */
  submit: string;
  title: string;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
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
    </DialogContent>
  </Dialog>
);
