import { useId } from "react";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { NativeSelect } from "@repo/ui/components/native-select";
import { Textarea } from "@repo/ui/components/textarea";

interface LabelledProps {
  /** A line under the field. */
  hint?: string;
  label: string;
}

const Labelled = ({
  children,
  hint,
  id,
  label,
}: LabelledProps & { children: React.ReactNode; id: string }) => (
  <Field className="gap-1.5">
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <FieldContent>
      {children}
      {hint !== undefined && <FieldDescription>{hint}</FieldDescription>}
    </FieldContent>
  </Field>
);

/** A labelled field of one line. */
export const FormField = ({
  hint,
  label,
  ...input
}: Omit<React.ComponentProps<typeof Input>, "id"> & LabelledProps) => {
  const id = useId();

  return (
    <Labelled id={id} label={label} hint={hint}>
      <Input id={id} {...input} />
    </Labelled>
  );
};

/** A labelled field of several lines. */
export const FormTextarea = ({
  hint,
  label,
  ...textarea
}: Omit<React.ComponentProps<typeof Textarea>, "id"> & LabelledProps) => {
  const id = useId();

  return (
    <Labelled id={id} label={label} hint={hint}>
      <Textarea id={id} {...textarea} />
    </Labelled>
  );
};

/** A labelled choice of one thing from a short list. */
export const FormSelect = ({
  hint,
  label,
  ...select
}: Omit<React.ComponentProps<typeof NativeSelect>, "id"> & LabelledProps) => {
  const id = useId();

  return (
    <Labelled id={id} label={label} hint={hint}>
      <NativeSelect id={id} {...select} />
    </Labelled>
  );
};
