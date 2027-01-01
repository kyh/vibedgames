import { cn } from "cn";
import { useEffect, useState } from "react";
import { INVITE_CODE_LENGTH } from "@repo/contract/auth/auth-limits";
import { PURCHASE_PRESETS_USD } from "@repo/contract/credits/credits-limits";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/dialog";
import { Field, FieldLabel } from "@repo/ui/components/field";
import { OTPInput } from "@repo/ui/components/otp-input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { AccountPage } from "#/components/account/account-page.tsx";
import { AccountCell, AccountRow, AccountTable } from "#/components/account/account-table.tsx";
import { SkeletonReveal } from "#/components/ui/skeleton-reveal.tsx";
import { formatUsd, kindLabel } from "#/lib/credits-format.ts";
import { formatDate } from "#/lib/format.ts";
import { authClient } from "#/auth/client.ts";
import { codeErrorMessage, SIGN_IN_CODE_LENGTH } from "#/auth/sign-in-code.ts";
import { useORPC } from "#/lib/orpc.tsx";

const REDEEMED_CLOSE_MS = 1200;

const PURCHASE_WATCH_MS = 60_000;
const PURCHASE_POLL_MS = 2000;

const landedSince = (entries: { kind: string; createdAt: Date }[] | undefined, since: number) =>
  entries?.some(
    (e) => e.kind === "purchase" && e.createdAt.getTime() > since - PURCHASE_WATCH_MS,
  ) ?? false;

const RedeemCode = ({
  defaultValue,
  onRedeemed,
}: {
  defaultValue: string;
  onRedeemed: () => void;
}) => {
  const orpc = useORPC();
  const qc = useQueryClient();
  const [open, setOpen] = useState(defaultValue !== "");

  const redeem = useMutation(
    orpc.credits.redeem.mutationOptions({
      onSuccess: async (data) => {
        toast.success(`Added ${formatUsd(data.creditedMicro)} of credit`);
        onRedeemed();
        setTimeout(() => {
          setOpen(false);
        }, REDEEMED_CLOSE_MS);

        await qc.invalidateQueries({ queryKey: orpc.credits.me.key() });
      },
    }),
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="secondary" />}>Redeem a code</DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Redeem a code</DialogTitle>
          <DialogDescription>Each code adds credit once per account.</DialogDescription>
        </DialogHeader>
        <Field className="items-center">
          <FieldLabel className="sr-only" htmlFor="credit-code">
            Code
          </FieldLabel>
          <OTPInput
            id="credit-code"
            data-test="credit-code-input"
            length={INVITE_CODE_LENGTH}
            validationType="alphanumeric"
            normalizeValue={(value) => value.toUpperCase()}
            defaultValue={defaultValue}
            group
            verify={async (code) => {
              try {
                await redeem.mutateAsync({ code });

                return true;
              } catch {
                return false;
              }
            }}
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
};

const VerifyEmailToRedeem = ({ email }: { email: string }) => {
  const orpc = useORPC();
  const qc = useQueryClient();

  const send = useMutation({
    mutationFn: async () =>
      await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" }),
    networkMode: "always",
    onError: (error) => {
      toast.error(codeErrorMessage(error));
    },
  });

  const confirm = useMutation({
    mutationFn: async (otp: string) => await authClient.emailOtp.verifyEmail({ email, otp }),
    networkMode: "always",
    onError: (error) => {
      toast.error(codeErrorMessage(error));
    },
  });

  if (send.isSuccess) {
    return (
      <div className="space-y-2">
        <p className="text-muted-foreground text-xs">
          Enter the code we sent to {email}, then redeem your code here.
        </p>
        <Field>
          <FieldLabel className="sr-only" htmlFor="confirm-email-code">
            Confirmation code
          </FieldLabel>
          <OTPInput
            id="confirm-email-code"
            data-test="confirm-email-code-input"
            length={SIGN_IN_CODE_LENGTH}
            group
            verify={async (otp) => {
              await confirm.mutateAsync(otp);

              return true;
            }}
            onSuccess={() => {
              void qc.invalidateQueries({ queryKey: orpc.credits.me.key() });
            }}
          />
        </Field>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <p className="text-muted-foreground text-xs">Confirm {email} to redeem a code.</p>
      <Button
        type="button"
        variant="link"
        size="xs"
        loading={send.isPending}
        onClick={() => {
          send.mutate();
        }}
      >
        Send a confirmation code
      </Button>
    </div>
  );
};

const BuyCredits = () => {
  const orpc = useORPC();

  const checkout = useMutation(
    orpc.credits.checkout.mutationOptions({
      onSuccess: ({ url }) => {
        window.location.assign(url);
      },
    }),
  );

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PURCHASE_PRESETS_USD.map((amountUsd) => (
          <Button
            key={amountUsd}
            type="button"
            variant="secondary"
            aria-label={`Buy $${amountUsd} of credit`}
            disabled={checkout.isPending && checkout.variables?.amountUsd !== amountUsd}
            loading={checkout.isPending && checkout.variables?.amountUsd === amountUsd}
            onClick={() => {
              checkout.mutate({ amountUsd });
            }}
          >
            ${amountUsd}
          </Button>
        ))}
      </div>
      <p className="text-muted-foreground mt-3 text-xs">
        Paid by card through Stripe. One dollar buys one dollar of generation.
      </p>
    </div>
  );
};

const BalanceSkeleton = () => (
  <div>
    <Skeleton className="h-4 w-16" />
    <Skeleton className="mt-2 h-12 w-36" />
  </div>
);

const COLUMNS = [{ label: "Activity" }, { label: "Date", wide: true }, { label: "Amount" }];

/** What someone has to spend on generating, how to add to it, and where it went. */
export const CreditsSettings = ({
  code,
  email,
  purchase,
  onCodeRedeemed,
}: {
  /** A credit code from the link (`?code=`), prefilled into the redeem field. */
  code?: string;
  email: string;
  /** True when Stripe has just sent the person back from a paid checkout. */
  purchase: boolean;
  /** Drops `?code=` once used, so a reload doesn't redeem it again. */
  onCodeRedeemed: () => void;
}) => {
  const orpc = useORPC();
  const [watchingSince, setWatchingSince] = useState(() => (purchase ? Date.now() : null));

  const credits = useQuery({
    ...orpc.credits.me.queryOptions(),
    refetchInterval: (query) =>
      watchingSince !== null && !landedSince(query.state.data?.entries, watchingSince)
        ? PURCHASE_POLL_MS
        : false,
  });

  const purchaseLanded =
    watchingSince !== null && landedSince(credits.data?.entries, watchingSince);

  const watching = watchingSince !== null && !purchaseLanded;

  useEffect(() => {
    if (purchaseLanded) {
      toast.success("Payment received — credits added");
    }
  }, [purchaseLanded]);

  useEffect(() => {
    const timer =
      watchingSince === null
        ? undefined
        : setTimeout(() => {
            setWatchingSince(null);
          }, PURCHASE_WATCH_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [watchingSince]);

  const redeem =
    credits.data?.mustVerifyEmail === true ? (
      <VerifyEmailToRedeem email={email} />
    ) : (
      <RedeemCode defaultValue={code ?? ""} onRedeemed={onCodeRedeemed} />
    );

  return (
    <AccountPage
      title="Credits"
      description="Credits pay for generating art, audio and 3D. Deploys, hosting and multiplayer are free."
      action={credits.data?.mustVerifyEmail === false && redeem}
    >
      {!credits.isError && (
        <div className="mb-12">
          <SkeletonReveal ready={credits.data !== undefined} skeleton={<BalanceSkeleton />}>
            {credits.data && (
              <div className="space-y-6">
                <div>
                  <p className="text-muted-foreground text-xs">Balance</p>
                  <p className="type-display mt-1 text-5xl/13 tabular-nums">
                    {formatUsd(credits.data.balanceMicro)}
                  </p>
                  {watching && (
                    <p className="text-muted-foreground mt-2 text-xs">
                      Waiting for your payment to clear…
                    </p>
                  )}
                  {!credits.data.purchasesEnabled && (
                    <p className="text-muted-foreground mt-2 text-xs">
                      Card payments aren’t open yet.
                    </p>
                  )}
                </div>
                {credits.data.purchasesEnabled && <BuyCredits />}
                {credits.data.mustVerifyEmail && redeem}
              </div>
            )}
          </SkeletonReveal>
        </div>
      )}

      <AccountTable
        query={credits}
        items={credits.data?.entries}
        columns={COLUMNS}
        empty="No activity yet."
        failed="Couldn’t load your credits"
      >
        {(entry) => (
          <AccountRow
            key={entry.id}
            name={kindLabel(entry.kind, entry.deltaMicro)}
            details={
              <p className="truncate">
                {entry.endpointId}
                <span className="block sm:hidden">{formatDate(entry.createdAt)}</span>
              </p>
            }
          >
            <AccountCell wide>{formatDate(entry.createdAt)}</AccountCell>
            <AccountCell>
              <span className={cn(entry.deltaMicro > 0 && "text-success")}>
                {entry.deltaMicro > 0 ? "+" : ""}
                {formatUsd(entry.deltaMicro)}
              </span>
            </AccountCell>
          </AccountRow>
        )}
      </AccountTable>
    </AccountPage>
  );
};
