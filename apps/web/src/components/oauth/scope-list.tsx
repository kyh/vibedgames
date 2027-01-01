import { CheckIcon } from "lucide-react";

import { scopeLabelsOf } from "./scope-labels.ts";

/** What an app asks to do, as the panel the consent and device pages show. */
export const ScopeList = ({ name, scopes }: { name: string; scopes: readonly string[] }) => (
  <section className="bg-secondary grid gap-3 rounded-md p-4 text-sm">
    <h2 className="text-muted-foreground wrap-anywhere">{name} will be able to:</h2>
    <ul className="grid gap-2">
      {scopeLabelsOf(scopes).map((label) => (
        <li key={label} className="flex gap-2">
          <CheckIcon aria-hidden className="text-muted-foreground mt-0.5 size-4 shrink-0" />
          {label}
        </li>
      ))}
    </ul>
  </section>
);
