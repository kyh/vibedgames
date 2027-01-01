import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Button } from "@repo/ui/components/button";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation } from "@tanstack/react-query";

import { AccountPage } from "#/components/account/account-page.tsx";
import { FormField } from "#/components/account/form-field.tsx";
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
    <AccountPage title="Profile" description="Who you are on Vibedgames.">
      <form
        className="max-w-sm space-y-5"
        onSubmit={(event) => {
          event.preventDefault();

          if (dirty) {
            save.mutate();
          }
        }}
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
        <div>
          <FormField
            id="profile-email"
            label="Email"
            type="email"
            readOnly
            aria-readonly
            value={user.email}
          />
          <p className="text-muted-foreground mt-2 text-xs">
            You sign in with your email, so it can’t be changed.
          </p>
        </div>
        <Button type="submit" loading={save.isPending} disabled={!dirty}>
          Save
        </Button>
      </form>
    </AccountPage>
  );
};
