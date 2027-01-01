import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { createDialogHandle } from "@repo/ui/components/dialog";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { AccountPage } from "#/components/account/account-page.tsx";
import { AccountCell, AccountRow, AccountTable } from "#/components/account/account-table.tsx";
import { DialogForm, FormDialog, RowDialog } from "#/components/account/form-dialog.tsx";
import { FormField, FormSelect } from "#/components/account/form-field.tsx";
import { formatUsd } from "#/lib/credits-format.ts";
import { formatDate } from "#/lib/format.ts";
import { useORPC } from "#/lib/orpc.tsx";

const addUser = createDialogHandle();

const AddUser = () => {
  const orpc = useORPC();
  const qc = useQueryClient();

  const create = useMutation(
    orpc.admin.users.create.mutationOptions({
      onSuccess: async () => {
        addUser.close();
        toast.success("User added");

        await qc.invalidateQueries({ queryKey: orpc.admin.users.list.key() });
      },
    }),
  );

  return (
    <FormDialog handle={addUser} mutation={create} trigger={<Button>Add user</Button>}>
      <DialogForm
        title="Add a user"
        description="They sign in with this email. No invite is sent."
        submit="Add user"
        onSubmit={(text) => {
          create.mutate({
            email: text("email"),
            name: text("name"),
            role: text("role") === "admin" ? "admin" : "user",
          });
        }}
      >
        <FormField name="name" label="Name" type="text" required />
        <FormField name="email" label="Email" type="email" required autoComplete="off" />
        <FormSelect name="role" label="Role" defaultValue="user">
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </FormSelect>
      </DialogForm>
    </FormDialog>
  );
};

interface Opened {
  email: string;
  id: string;
  idempotencyKey: string;
}

const grantCredits = createDialogHandle<Opened>();

const MAX_GRANT_USD = 1000;

interface Grant {
  amountUsd: number;
  key: string;
  note: string | undefined;
  userId: string;
}

const GrantForm = ({ onGrant, to }: { onGrant: (grant: Grant) => void; to: Opened }) => (
  <DialogForm
    title="Grant credits"
    description={
      <>
        To <span className="text-foreground select-text">{to.email}</span>. A negative amount takes
        credit back.
      </>
    }
    submit="Grant"
    onSubmit={(text) => {
      const amountUsd = Number(text("amount"));

      if (amountUsd === 0) {
        toast.error("Give an amount other than zero");
      } else {
        onGrant({
          amountUsd,
          key: to.idempotencyKey,
          note: text("note") || undefined,
          userId: to.id,
        });
      }
    }}
  >
    <FormField
      name="amount"
      label="Amount (USD)"
      type="number"
      required
      step="0.01"
      min={-MAX_GRANT_USD}
      max={MAX_GRANT_USD}
      placeholder="20"
    />
    <FormField
      name="note"
      label="Note (optional)"
      type="text"
      maxLength={500}
      placeholder="Goodwill for failed generations"
    />
  </DialogForm>
);

const GrantCredits = () => {
  const orpc = useORPC();
  const qc = useQueryClient();

  const grant = useMutation(
    orpc.admin.credits.grant.mutationOptions({
      onSuccess: async ({ balanceMicro }) => {
        grantCredits.close();
        toast.success(`Credits updated — new balance ${formatUsd(balanceMicro)}`);

        await qc.invalidateQueries({ queryKey: orpc.admin.credits.balances.key() });
      },
    }),
  );

  return (
    <RowDialog handle={grantCredits} mutation={grant}>
      {(opened) => (
        <GrantForm
          to={opened}
          onGrant={(given) => {
            grant.mutate(given);
          }}
        />
      )}
    </RowDialog>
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
  const list = useQuery(orpc.admin.users.list.queryOptions());
  const balances = useQuery(orpc.admin.credits.balances.queryOptions());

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
                aria-haspopup="dialog"
                aria-label={`Grant credits to ${user.email}`}
                onClick={() => {
                  grantCredits.openWithPayload({ ...user, idempotencyKey: crypto.randomUUID() });
                }}
              >
                Grant
              </Button>
            </AccountCell>
          </AccountRow>
        )}
      </AccountTable>

      <GrantCredits />
    </AccountPage>
  );
};
