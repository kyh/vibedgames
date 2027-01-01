/** Reads one of a form's fields by its name, without the space around it. Empty if there is no such field. */
export type FormText = (name: string) => string;

/** What someone typed into a form's text fields. */
export const formText = (form: HTMLFormElement) => {
  const data = new FormData(form);

  const text: FormText = (name) => {
    const value = data.get(name);

    return value === null || value instanceof File ? "" : value.trim();
  };

  return text;
};
