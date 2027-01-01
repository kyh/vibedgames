import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation } from "@tanstack/react-query";

import { AccountForm, AccountSection, FormField } from "#/components/account/account-section.tsx";
import type { ShellUser } from "#/components/site/account-menu.tsx";
import { authFailureOf } from "#/auth/auth-failure.ts";
import { authClient } from "#/auth/client.ts";

/** Name is editable via better-auth; email is identity, shown read-only. */
export const ProfileSettings = ({ user }: { user: ShellUser }) => {
  const router = useRouter();
  const [name, setName] = useState(user.name);

  const trimmed = name.trim();
  const dirty = trimmed !== "" && trimmed !== user.name;

  const save = useMutation({
    mutationFn: async () => await authClient.updateUser({ name: trimmed }),
    networkMode: "always",
    onError: (error) => {
      toast.error(authFailureOf(error).message);
    },
    onSuccess: async () => {
      toast.success("Name updated");
      await router.invalidate();
    },
  });

  return (
    <AccountSection id="profile" title="Profile" description="Who you are on Vibedgames.">
      <AccountForm
        onSubmit={() => {
          if (dirty) {
            save.mutate();
          }
        }}
        note="You sign in with your email, so it can’t be changed."
        action={
          <Button type="submit" size="sm" loading={save.isPending} disabled={!dirty}>
            Save
          </Button>
        }
      >
        <FormField
          id="profile-name"
          label="Name"
          type="text"
          required
          maxLength={100}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <FormField
          id="profile-email"
          label="Email"
          type="email"
          readOnly
          aria-readonly
          value={user.email}
        />
      </AccountForm>
    </AccountSection>
  );
};
