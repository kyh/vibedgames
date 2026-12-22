import { useState } from "react";
import { getRouteApi, Link, useHydrated, useRouter, useSearch } from "@tanstack/react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@repo/ui/components/button";
import { Field, FieldContent, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { OTPInput } from "@repo/ui/components/otp-input";
import { toast } from "@repo/ui/lib/toast";
import { useMutation } from "@tanstack/react-query";
import { cn } from "cn";
import { useShake } from "@repo/ui/hooks/use-shake";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { authFailureOf } from "#/auth/auth-failure.ts";
import { authClient } from "#/auth/client.ts";
import { codeErrorMessage, SIGN_IN_CODE_LENGTH } from "#/auth/sign-in-code.ts";

import { ClaudeButton } from "./claude-button.tsx";
import { opensOnClaude, signInFailureOf } from "./claude-sign-in.ts";

const DEFAULT_NEXT_PATH = "/home";

const PROTOCOL_RELATIVE = /^\/[/\\]/u;

const safeNextPath = (path?: string) =>
  path?.startsWith("/") === true && !PROTOCOL_RELATIVE.test(path) ? path : DEFAULT_NEXT_PATH;

const inOAuthFlow = () =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).has("sig");

type AuthFormProps = { callbackUrl?: string } & React.HTMLAttributes<HTMLDivElement>;

const HydratedForm = ({ children, ...props }: Omit<React.ComponentProps<"form">, "method">) => {
  const hydrated = useHydrated();

  return (
    <form method="post" {...props}>
      <fieldset disabled={!hydrated} className="contents">
        {children}
      </fieldset>
    </form>
  );
};

const useSendSignInCode = () =>
  useMutation({
    mutationFn: async (email: string) =>
      await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" }),
    networkMode: "always",
    onError: (error) => {
      toast.error(codeErrorMessage(error));
    },
  });

const EmailStep = ({ onSent }: { onSent: (email: string) => void }) => {
  const send = useSendSignInCode();
  const [shakeScope, shake] = useShake();

  const form = useForm({
    defaultValues: { email: "" },
    resolver: zodResolver(z.object({ email: z.email("Invalid email address") })),
  });

  const handleSendCode = form.handleSubmit(({ email }) => {
    send.mutate(email, {
      onError: () => {
        shake();
      },
      onSuccess: () => {
        onSent(email);
      },
    });
  });

  return (
    <HydratedForm
      ref={shakeScope}
      className="grid gap-2"
      onSubmit={(event) => {
        void handleSendCode(event);
      }}
    >
      <FieldGroup className="gap-2">
        <Controller
          control={form.control}
          name="email"
          render={({ field, fieldState }) => (
            <Field data-invalid={!!fieldState.error || send.isError} className="gap-1">
              <FieldLabel className="sr-only" htmlFor="email">
                Email
              </FieldLabel>
              <FieldContent>
                <Input
                  id="email"
                  data-test="email-input"
                  aria-invalid={!!fieldState.error || send.isError}
                  required
                  type="email"
                  placeholder="name@example.com"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect="off"
                  variant="frosted"
                  {...field}
                  onChange={(e) => {
                    if (send.isError) {
                      send.reset();
                    }

                    field.onChange(e);
                  }}
                />
              </FieldContent>
              <FieldError>{fieldState.error?.message}</FieldError>
            </Field>
          )}
        />
      </FieldGroup>
      <Button type="submit" loading={send.isPending}>
        Continue with email
      </Button>
    </HydratedForm>
  );
};

const CodeStep = ({
  email,
  callbackUrl,
  onBack,
}: {
  email: string;
  callbackUrl?: string;
  onBack: () => void;
}) => {
  const router = useRouter();
  const search = useSearch({ from: "/auth" });
  const resend = useSendSignInCode();

  const signIn = useMutation({
    mutationFn: async (otp: string) => {
      const [emailPrefix] = email.split("@");

      return await authClient.signIn.emailOtp({ email, name: emailPrefix ?? "User", otp });
    },
    networkMode: "always",
    onError: (error) => {
      toast.error(codeErrorMessage(error));
    },
  });

  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground text-center text-sm">
        We sent a {SIGN_IN_CODE_LENGTH}-digit code to{" "}
        <span className="text-foreground">{email}</span>.
      </p>
      <Field className="items-center">
        <FieldLabel className="sr-only" htmlFor="code">
          Sign-in code
        </FieldLabel>
        <OTPInput
          id="code"
          data-test="code-input"
          length={SIGN_IN_CODE_LENGTH}
          group
          autoFocus
          verify={async (otp) => {
            await signIn.mutateAsync(otp);

            return true;
          }}
          onSuccess={() => {
            if (inOAuthFlow()) {
              return;
            }

            void router.navigate({
              href: safeNextPath(callbackUrl ?? search.nextPath),
              replace: true,
            });
          }}
        />
      </Field>
      <div className="flex justify-between">
        <Button variant="link" size="sm" type="button" className="px-0" onClick={onBack}>
          Use a different email
        </Button>
        <Button
          variant="link"
          size="sm"
          type="button"
          className="px-0"
          loading={resend.isPending}
          onClick={() => {
            resend.mutate(email, {
              onSuccess: () => {
                toast.success(`Sent a new code to ${email}`);
              },
            });
          }}
        >
          Resend code
        </Button>
      </div>
    </div>
  );
};

const PROVIDER_LABELS = { github: "GitHub", google: "Google" } as const;

type Provider = "claude" | keyof typeof PROVIDER_LABELS;

const authRoute = getRouteApi("/auth");

const useSocialSignIn = (callbackUrl?: string) => {
  const search = authRoute.useSearch();

  const { isPending, isSuccess, mutate, variables } = useMutation({
    mutationFn: async (provider: Provider) =>
      await authClient.signIn.social({
        callbackURL: safeNextPath(callbackUrl ?? search.nextPath),
        errorCallbackURL: `${window.location.pathname}${window.location.search}`,
        provider,
      }),
    networkMode: "always",
    onError: (error) => {
      toast.error(authFailureOf(error).message);
    },
  });

  return { pending: isPending || isSuccess ? variables : null, start: mutate };
};

const SignInFailure = ({ message }: { message: string | null }) =>
  message === null ? null : (
    <p role="alert" className="text-destructive text-center text-sm select-text">
      {message}
    </p>
  );

const SocialSignIn = ({ callbackUrl }: { callbackUrl?: string }) => {
  const { socialProviders } = authRoute.useLoaderData();
  const { pending, start } = useSocialSignIn(callbackUrl);

  if (socialProviders.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-2">
      {socialProviders.map((provider) =>
        provider === "claude" ? (
          <ClaudeButton
            key={provider}
            className="w-full"
            redirecting={pending === provider}
            onClick={() => {
              if (pending === null) {
                start(provider);
              }
            }}
          />
        ) : (
          <Button
            key={provider}
            type="button"
            variant="outline"
            loading={pending === provider}
            disabled={pending !== null}
            onClick={() => {
              start(provider);
            }}
          >
            Continue with {PROVIDER_LABELS[provider]}
          </Button>
        ),
      )}
      <p className="text-muted-foreground text-center text-xs">or</p>
    </div>
  );
};

const ClaudeOnly = ({
  callbackUrl,
  failure,
  onElsewhere,
}: {
  callbackUrl?: string;
  failure: string | null;
  onElsewhere: () => void;
}) => {
  const { pending, start } = useSocialSignIn(callbackUrl);

  return (
    <>
      <p className="text-muted-foreground text-center text-sm">
        Sign in to Vibedgames, or create your account, with your Claude account.
      </p>
      <ClaudeButton
        className="w-full"
        redirecting={pending !== null}
        onClick={() => {
          if (pending === null) {
            start("claude");
          }
        }}
      />
      <SignInFailure message={failure} />
      <p className="text-muted-foreground text-center text-xs">
        By continuing you agree to our{" "}
        <Link to="/terms" className="underline">
          Terms
        </Link>{" "}
        and{" "}
        <Link to="/privacy" className="underline">
          Privacy Policy
        </Link>
        .
      </p>
      <Button variant="link" size="sm" type="button" className="px-0" onClick={onElsewhere}>
        Use a different login
      </Button>
    </>
  );
};

/**
 * Where a person lands after signing in or up with a credit code in the link
 * (`?invite=`, the name links minted before launch carry): the settings page,
 * whose redeem field picks the code up. A sign-in with no code keeps its own
 * destination.
 */
export const creditCodeCallback = (code?: string) =>
  code !== undefined && code !== ""
    ? `/settings?code=${encodeURIComponent(code)}#credits`
    : undefined;

/** Signs in or up: a social provider, or an email address and the code sent to it. */
export const AuthForm = ({ className, callbackUrl, ...props }: AuthFormProps) => {
  const { socialProviders } = authRoute.useLoaderData();
  const search = authRoute.useSearch();
  const [email, setEmail] = useState<string>();

  const [claudeOnly, setClaudeOnly] = useState(() =>
    opensOnClaude(search.idp_hint, socialProviders.includes("claude")),
  );

  const failure = signInFailureOf(search.error);

  if (claudeOnly) {
    return (
      <div className={cn("grid gap-6", className)} {...props}>
        <ClaudeOnly
          callbackUrl={callbackUrl}
          failure={failure}
          onElsewhere={() => {
            setClaudeOnly(false);
          }}
        />
      </div>
    );
  }

  return (
    <div className={cn("grid gap-6", className)} {...props}>
      {email === undefined ? (
        <>
          <SignInFailure message={failure} />
          <SocialSignIn callbackUrl={callbackUrl} />
          <EmailStep onSent={setEmail} />
        </>
      ) : (
        <CodeStep
          email={email}
          callbackUrl={callbackUrl}
          onBack={() => {
            setEmail(undefined);
          }}
        />
      )}
    </div>
  );
};
