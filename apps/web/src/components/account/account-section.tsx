import { cn } from "cn";

import { Field, FieldContent, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";

import { CARD } from "#/components/site/prose.tsx";

/** One subject on a page people work in: what it is on the left, its cards on the right. */
export const AccountSection = ({
  action,
  children,
  description,
  id,
  ref,
  title,
}: {
  /** What to do about the whole section, under its description. */
  action?: React.ReactNode;
  children: React.ReactNode;
  description: React.ReactNode;
  id: string;
  ref?: React.Ref<HTMLElement>;
  title: string;
}) => (
  <section
    ref={ref}
    id={id}
    className="grid scroll-mt-28 grid-cols-1 gap-x-10 gap-y-5 py-12 first:pt-0 last:pb-0 md:grid-cols-3"
  >
    <header>
      <h2 className="text-base font-medium">{title}</h2>
      <p className="text-muted-foreground mt-1 text-sm/5.5 text-pretty">{description}</p>
      {action !== undefined && <div className="mt-4">{action}</div>}
    </header>
    <div className="min-w-0 space-y-3 md:col-span-2">{children}</div>
  </section>
);

/** A card of fields, with a note and the one button that sends them along its foot. */
export const AccountForm = ({
  action,
  children,
  note,
  onSubmit,
}: {
  action: React.ReactNode;
  children: React.ReactNode;
  note?: React.ReactNode;
  onSubmit?: () => void;
}) => (
  <form
    onSubmit={(event) => {
      event.preventDefault();
      onSubmit?.();
    }}
    className={cn(CARD, "p-5")}
  >
    <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">{children}</div>
    <div className="mt-5 flex items-center justify-between gap-4">
      <p className="text-muted-foreground text-xs text-pretty">{note}</p>
      <div className="shrink-0">{action}</div>
    </div>
  </form>
);

/** A labelled one-line field. */
export const FormField = ({
  id,
  label,
  ...input
}: React.ComponentProps<typeof Input> & { id: string; label: string }) => (
  <Field className="gap-1.5">
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <FieldContent>
      <Input id={id} {...input} />
    </FieldContent>
  </Field>
);
