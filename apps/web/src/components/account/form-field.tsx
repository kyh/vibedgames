import { Field, FieldContent, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";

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
