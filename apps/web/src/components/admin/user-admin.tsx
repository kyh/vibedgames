import { useReducer, useState } from "react";
import { cn } from "cn";
import { Badge } from "@repo/ui/components/badge";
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
import { Field, FieldContent, FieldLabel } from "@repo/ui/components/field";
import { Input, inputClassName } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";

import { SkeletonReveal } from "#/components/ui/skeleton-reveal.tsx";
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

const UsersSkeleton = () => (
  <ul className="divide-y divide-white/10 border-t border-white/10">
    {Array.from({ length: 3 }, (_, i) => (
      <li key={i} className="flex h-12 items-center gap-3">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-3 w-20" />
        <Skeleton className="ml-auto h-4 w-12" />
        <Skeleton className="h-3 w-14" />
        <Skeleton className="h-4 w-20" />
      </li>
    ))}
  </ul>
);

export const UserAdmin = () => {
  const orpc = useORPC();
  const qc = useQueryClient();

  const list = useQuery(orpc.admin.users.list.queryOptions());
  const balances = useQuery(orpc.admin.credits.balances.queryOptions());
  const [form, setForm] = useState(initialForm);
  const [grant, dispatchGrant] = useReducer(grantReducer, { draft: null, open: false });

  const create = useMutation(
    orpc.admin.users.create.mutationOptions({
      onSuccess: async () => {
        setForm(initialForm);
        toast.success("User created");

        await qc.invalidateQueries({ queryKey: orpc.admin.users.list.key() });
      },
    }),
  );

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

  const balanceLabel = (userId: string) => {
    if (!balances.data) {
      return "—";
    }

    return formatUsd(balanceByUser.get(userId) ?? 0);
  };

  return (
    <section
      id="users"
      className="grid scroll-mt-28 grid-cols-1 gap-x-8 gap-y-6 py-12 first:pt-0 last:pb-0 md:grid-cols-3"
    >
      <header>
        <h2 className="text-base font-semibold">Users</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Create accounts directly and grant them credit.
        </p>
      </header>

      <div className="space-y-6 md:col-span-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(form);
          }}
          className="bg-card shadow-surface space-y-4 rounded-2xl p-5"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field className="gap-1">
              <FieldLabel htmlFor="user-name">Name</FieldLabel>
              <FieldContent>
                <Input
                  id="user-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, name: e.target.value }));
                  }}
                />
              </FieldContent>
            </Field>
            <Field className="gap-1">
              <FieldLabel htmlFor="user-email">Email</FieldLabel>
              <FieldContent>
                <Input
                  id="user-email"
                  type="email"
                  required
                  autoComplete="off"
                  value={form.email}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, email: e.target.value }));
                  }}
                />
              </FieldContent>
            </Field>
            <Field className="gap-1">
              <FieldLabel htmlFor="user-role">Role</FieldLabel>
              <FieldContent>
                <div className="relative w-fit">
                  <select
                    id="user-role"
                    className={cn(inputClassName, "appearance-none pr-8")}
                    value={form.role}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, role: parseRole(e.target.value) }));
                    }}
                  >
                    <option value="user">user</option>
                    <option value="admin">admin</option>
                  </select>
                  <ChevronDownIcon className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 my-auto size-3.5" />
                </div>
              </FieldContent>
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={create.isPending}>
              Create user
            </Button>
          </div>
        </form>

        <SkeletonReveal
          ready={list.data !== undefined || list.isError}
          skeleton={<UsersSkeleton />}
        >
          {list.isError && (
            <p className="text-muted-foreground text-sm">
              Couldn&apos;t load users. Try reloading.
            </p>
          )}
          {list.data?.users.length === 0 && (
            <p className="text-muted-foreground text-sm">No users yet.</p>
          )}
          {list.data && list.data.users.length > 0 && (
            <ul className="divide-y divide-white/10 border-t border-white/10">
              {list.data.users.map((u) => (
                <li key={u.id} className="flex items-center gap-3 py-3 text-sm">
                  <span className="min-w-0 truncate font-mono select-text">{u.email}</span>
                  <span className="text-muted-foreground min-w-16 flex-1 truncate">{u.name}</span>
                  {u.role === "admin" && <Badge variant="info">admin</Badge>}
                  {u.banned === true && <Badge variant="destructive">banned</Badge>}
                  <span className="ml-auto shrink-0 tabular-nums">{balanceLabel(u.id)}</span>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {formatDate(u.createdAt)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    onClick={() => {
                      dispatchGrant({ target: { email: u.email, id: u.id }, type: "open" });
                    }}
                  >
                    Grant credits
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </SkeletonReveal>
      </div>

      <Dialog
        open={grant.open}
        onOpenChange={(open) => {
          if (!open) {
            dispatchGrant({ type: "close" });
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Grant credits</DialogTitle>
            <DialogDescription>
              Adjust generation credits for{" "}
              <span className="font-mono select-text">{grant.draft?.target.email}</span>. Use a
              negative amount to claw back.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();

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
            className="space-y-3"
          >
            <Field className="gap-1">
              <FieldLabel htmlFor="grant-amount">Amount (USD)</FieldLabel>
              <FieldContent>
                <Input
                  id="grant-amount"
                  type="number"
                  required
                  step="0.01"
                  min={-1000}
                  max={1000}
                  placeholder="e.g. 20 or -5"
                  value={grant.draft?.amount ?? ""}
                  onChange={(e) => {
                    dispatchGrant({ field: "amount", type: "edit", value: e.target.value });
                  }}
                />
              </FieldContent>
            </Field>
            <Field className="gap-1">
              <FieldLabel htmlFor="grant-note">Note (optional)</FieldLabel>
              <FieldContent>
                <Input
                  id="grant-note"
                  type="text"
                  maxLength={500}
                  placeholder="e.g. goodwill for failed generations"
                  value={grant.draft?.note ?? ""}
                  onChange={(e) => {
                    dispatchGrant({ field: "note", type: "edit", value: e.target.value });
                  }}
                />
              </FieldContent>
            </Field>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
              <Button type="submit" loading={grantCredits.isPending}>
                Grant
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
};
