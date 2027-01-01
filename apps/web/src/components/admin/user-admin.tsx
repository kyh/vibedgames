import { useReducer, useState } from "react";
import { cn } from "cn";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Field, FieldContent, FieldLabel } from "@repo/ui/components/field";
import { inputClassName } from "@repo/ui/components/input";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";

import { AccountPage } from "#/components/account/account-page.tsx";
import { AccountCell, AccountRow, AccountTable } from "#/components/account/account-table.tsx";
import { FormDialog } from "#/components/account/form-dialog.tsx";
import { FormField } from "#/components/account/form-field.tsx";
import { formatUsd } from "#/lib/credits-format.ts";
import { formatDate } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";

type Role = "user" | "admin";

interface UserForm {
  email: string;
  name: string;
  role: Role;
}

const initialForm: UserForm = {
  email: "",
  name: "",
  role: "user",
};

interface GrantDraft {
  amount: string;
  key: string;
  note: string;
  target: { id: string; email: string };
}

type Grant = { open: false; draft: GrantDraft | null } | { open: true; draft: GrantDraft };

type GrantEvent =
  | { type: "open"; target: GrantDraft["target"] }
  | { type: "edit"; field: "amount" | "note"; value: string }
  | { type: "close" };

const grantReducer: (grant: Grant, event: GrantEvent) => Grant = (grant, event) => {
  if (event.type === "open") {
    return {
      draft: { amount: "", key: crypto.randomUUID(), note: "", target: event.target },
      open: true,
    };
  }

  if (event.type === "close" || !grant.open) {
    return { draft: grant.draft, open: false };
  }

  return { draft: { ...grant.draft, [event.field]: event.value }, open: true };
};

const grantRequest = (draft: GrantDraft) => {
  const amountUsd = Number(draft.amount);

  if (!Number.isFinite(amountUsd) || amountUsd === 0 || amountUsd < -1000 || amountUsd > 1000) {
    return null;
  }

  const note = draft.note.trim();

  return {
    amountUsd,
    key: draft.key,
    note: note === "" ? undefined : note,
    userId: draft.target.id,
  };
};

const parseRole: (value: string) => Role = (value) => (value === "admin" ? "admin" : "user");

const AddUser = () => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initialForm);

  const create = useMutation(
    orpc.admin.users.create.mutationOptions({
      onSuccess: async () => {
        setOpen(false);
        setForm(initialForm);
        toast.success("User added");

        await qc.invalidateQueries({ queryKey: orpc.admin.users.list.key() });
      },
    }),
  );

  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
        }}
      >
        Add user
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Add a user"
        description="They sign in with this email. No invite is sent."
        submit="Add user"
        isSending={create.isPending}
        onSubmit={() => {
          create.mutate(form);
        }}
      >
        <FormField
          id="user-name"
          label="Name"
          type="text"
          required
          value={form.name}
          onChange={(e) => {
            setForm((f) => ({ ...f, name: e.target.value }));
          }}
        />
        <FormField
          id="user-email"
          label="Email"
          type="email"
          required
          autoComplete="off"
          value={form.email}
          onChange={(e) => {
            setForm((f) => ({ ...f, email: e.target.value }));
          }}
        />
        <Field className="gap-1.5">
          <FieldLabel htmlFor="user-role">Role</FieldLabel>
          <FieldContent>
            <div className="relative">
              <select
                id="user-role"
                className={cn(inputClassName, "appearance-none pr-8")}
                value={form.role}
                onChange={(e) => {
                  setForm((f) => ({ ...f, role: parseRole(e.target.value) }));
                }}
              >
                <option value="user">User</option>
                <option value="admin">Admin</option>
              </select>
              <ChevronDownIcon className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 my-auto size-3.5" />
            </div>
          </FieldContent>
        </Field>
      </FormDialog>
    </>
  );
};

const COLUMNS = [
  { label: "User" },
  { label: "Joined", wide: true },
  { label: "Credit" },
  { label: "" },
];

/** Everyone with an account, what credit they have left, and a way to add either. */
export const UserAdmin = () => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const list = useQuery(orpc.admin.users.list.queryOptions());
  const balances = useQuery(orpc.admin.credits.balances.queryOptions());
  const [grant, dispatchGrant] = useReducer(grantReducer, { draft: null, open: false });

  const grantCredits = useMutation(
    orpc.admin.credits.grant.mutationOptions({
      onSuccess: async ({ balanceMicro }) => {
        dispatchGrant({ type: "close" });
        toast.success(`Credits updated — new balance ${formatUsd(balanceMicro)}`);

        await qc.invalidateQueries({ queryKey: orpc.admin.credits.balances.key() });
      },
    }),
  );

  const balanceByUser = new Map(balances.data?.balances.map((b) => [b.userId, b.balanceMicro]));

  return (
    <AccountPage
      title="Users"
      description="Everyone with an account, and the credit they have left."
      action={<AddUser />}
    >
      <AccountTable
        query={list}
        items={list.data?.users}
        columns={COLUMNS}
        empty="No users yet."
        failed="Couldn’t load the users"
      >
        {(user) => (
          <AccountRow
            key={user.id}
            name={user.email}
            badges={
              <>
                {user.role === "admin" && <Badge>Admin</Badge>}
                {user.banned === true && <Badge variant="destructive">Banned</Badge>}
              </>
            }
            details={<p className="truncate">{user.name === "" ? "No name" : user.name}</p>}
          >
            <AccountCell wide>{formatDate(user.createdAt)}</AccountCell>
            <AccountCell>
              {balances.data ? formatUsd(balanceByUser.get(user.id) ?? 0) : "—"}
            </AccountCell>
            <AccountCell>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Grant credits to ${user.email}`}
                onClick={() => {
                  dispatchGrant({ target: { email: user.email, id: user.id }, type: "open" });
                }}
              >
                Grant
              </Button>
            </AccountCell>
          </AccountRow>
        )}
      </AccountTable>

      <FormDialog
        open={grant.open}
        onOpenChange={(open) => {
          if (!open) {
            dispatchGrant({ type: "close" });
          }
        }}
        title="Grant credits"
        description={
          <>
            To <span className="text-foreground select-text">{grant.draft?.target.email}</span>. A
            negative amount takes credit back.
          </>
        }
        submit="Grant"
        isSending={grantCredits.isPending}
        onSubmit={() => {
          if (!grant.open) {
            return;
          }

          const request = grantRequest(grant.draft);

          if (!request) {
            toast.error("Amount must be non-zero, between -$1,000 and $1,000");

            return;
          }

          grantCredits.mutate(request);
        }}
      >
        <FormField
          id="grant-amount"
          label="Amount (USD)"
          type="number"
          required
          step="0.01"
          min={-1000}
          max={1000}
          placeholder="20"
          value={grant.draft?.amount ?? ""}
          onChange={(e) => {
            dispatchGrant({ field: "amount", type: "edit", value: e.target.value });
          }}
        />
        <FormField
          id="grant-note"
          label="Note (optional)"
          type="text"
          maxLength={500}
          placeholder="Goodwill for failed generations"
          value={grant.draft?.note ?? ""}
          onChange={(e) => {
            dispatchGrant({ field: "note", type: "edit", value: e.target.value });
          }}
        />
      </FormDialog>
    </AccountPage>
  );
};
