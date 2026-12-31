import { useState } from "react";
import { getRouteApi, Link, useHydrated, useRouter, useSearch } from "@tanstack/react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@repo/ui/components/button";
import { Field, FieldContent, FieldError, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { Input } from "@repo/ui/components/input";
import { OTPInput } from "@repo/ui/components/otp-input";
import { toast } from "@repo/ui/components/toast-queue";
import { useMutation } from "@tanstack/react-query";
import { useShake } from "@repo/ui/hooks/use-shake";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { authFailureOf } from "#/auth/auth-failure.ts";
import { authClient } from "#/auth/client.ts";
import { codeErrorMessage, SIGN_IN_CODE_LENGTH } from "#/auth/sign-in-code.ts";

import { GoogleIcon } from "#/components/ui/brand-icons.tsx";

import { ChatGPTButton } from "./chatgpt-button.tsx";
import { ClaudeButton } from "./claude-button.tsx";
import { opensOnClaude, signInFailureOf } from "./claude-sign-in.ts";

const DEFAULT_NEXT_PATH = "/home";

const PROTOCOL_RELATIVE = /^\/[/\\]/u;

const safeNextPath = (path?: string) =>
  path?.startsWith("/") === true && !PROTOCOL_RELATIVE.test(path) ? path : DEFAULT_NEXT_PATH;

const inOAuthFlow = () =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).has("sig");

const AuthHeader = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <header className="grid gap-2 text-center">
    <Link
      to="/discover"
      aria-label="Vibedgames"
      className="focus-visible:outline-ring mx-auto rounded-xl transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4"
    >
      <img src="/app-icon.webp" alt="" width={56} height={56} className="size-14" />
    </Link>
    <h1 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h1>
    <p className="text-muted-foreground text-sm">{children}</p>
  </header>
);

const LegalLinks = () => (
  <p className="text-muted-foreground text-center text-xs leading-relaxed">
    By continuing you agree to our
    <br />
    <Link to="/terms" className="hover:text-foreground underline underline-offset-2">
      Terms
    </Link>{" "}
    and{" "}
    <Link to="/privacy" className="hover:text-foreground underline underline-offset-2">
      Privacy Policy
    </Link>
    .
  </p>
);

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

const EmailStep = ({
  variant,
  onSent,
}: {
  variant: "brand" | "secondary";
  onSent: (email: string) => void;
}) => {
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
      className="group/email grid gap-2"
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
                  aria-describedby={fieldState.error ? "email-error" : undefined}
                  aria-invalid={!!fieldState.error || send.isError}
                  required
                  type="email"
                  placeholder="Email"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect="off"
                  variant="filled"
                  {...field}
                  onChange={(e) => {
                    if (send.isError) {
                      send.reset();
                    }

                    field.onChange(e);
                  }}
                />
              </FieldContent>
              {fieldState.error && (
                <FieldError id="email-error">
                  <span className="block text-center">{fieldState.error.message}</span>
                </FieldError>
              )}
            </Field>
          )}
        />
      </FieldGroup>
      <Button
        type="submit"
        variant={variant}
        size="form"
        aria-label="Continue with email"
        loading={send.isPending}
      >
        Continue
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
    <div className="grid gap-8">
      <AuthHeader title="Check your email">
        We sent a {SIGN_IN_CODE_LENGTH}-digit code to{" "}
        <span className="text-foreground select-text">{email}</span>.
      </AuthHeader>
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
        <Button variant="link" size="sm" type="button" onClick={onBack}>
          Use a different email
        </Button>
        <Button
          variant="link"
          size="sm"
          type="button"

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

const PROVIDER_LABELS = { google: "Google" } as const;

const BRAND_BUTTONS = { chatgpt: ChatGPTButton, claude: ClaudeButton } as const;

type BrandProvider = keyof typeof BRAND_BUTTONS;

type Provider = BrandProvider | keyof typeof PROVIDER_LABELS;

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

const BrandSignIn = ({
  provider,
  pending,
  start,
}: {
  provider: BrandProvider;
  pending: Provider | null | undefined;
  start: (provider: Provider) => void;
}) => {
  const BrandButton = BRAND_BUTTONS[provider];

  return (
    <BrandButton
      className="w-full"
      redirecting={pending === provider}
      onClick={() => {
        if (pending === null) {
          start(provider);
        }
      }}
    />
  );
};

const SocialSignIn = ({ callbackUrl }: { callbackUrl?: string }) => {
  const { socialProviders } = authRoute.useLoaderData();
  const { pending, start } = useSocialSignIn(callbackUrl);

  return (
    <div className="grid gap-2">
      {socialProviders.map((provider) =>
        provider === "claude" || provider === "chatgpt" ? (
          <BrandSignIn key={provider} provider={provider} pending={pending} start={start} />
        ) : (
          <Button
            key={provider}
            type="button"
            variant="brand"
            size="form"
            className="gap-2.5"
            loading={pending === provider}
            disabled={pending !== null}
            onClick={() => {
              start(provider);
            }}
          >
            <GoogleIcon className="size-3.5" />
            Continue with {PROVIDER_LABELS[provider]}
          </Button>
        ),
      )}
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
      <AuthHeader title="Welcome to Vibedgames">
        Log in or register with your Claude account.
      </AuthHeader>
      <SignInFailure message={failure} />
      <ClaudeButton
        className="mt-2 w-full"
        redirecting={pending !== null}
        onClick={() => {
          if (pending === null) {
            start("claude");
          }
        }}
      />
      <Button variant="link" size="sm" type="button" onClick={onElsewhere}>
        Use a different login
      </Button>
      <LegalLinks />
    </>
  );
};

const creditCodeCallback = (code?: string) =>
  code !== undefined && code !== ""
    ? `/settings?code=${encodeURIComponent(code)}#credits`
    : undefined;

const Welcome = ({ invite }: { invite?: string }) => (
  <AuthHeader title="Welcome to Vibedgames">
    {invite === undefined || invite === "" ? (
      "Log in or register with your email."
    ) : (
      <>
        Log in or register to redeem code{" "}
        <span className="text-foreground font-mono">{invite.toUpperCase()}</span>.
      </>
    )}
  </AuthHeader>
);

/** Signs in or up: a social provider, or an email address and the code sent to it. */
export const AuthForm = () => {
  const { socialProviders } = authRoute.useLoaderData();
  const search = authRoute.useSearch();
  const callbackUrl = creditCodeCallback(search.invite) ?? search.callbackUrl;
  const [email, setEmail] = useState<string>();

  const [claudeOnly, setClaudeOnly] = useState(() =>
    opensOnClaude(search.idp_hint, socialProviders.includes("claude")),
  );

  const failure = signInFailureOf(search.error);

  if (claudeOnly) {
    return (
      <div className="grid gap-6">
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

  if (email !== undefined) {
    return (
      <CodeStep
        email={email}
        callbackUrl={callbackUrl}
        onBack={() => {
          setEmail(undefined);
        }}
      />
    );
  }

  return (
    <div className="grid gap-6">
      <Welcome invite={search.invite} />
      <SignInFailure message={failure} />
      <div className="mt-2 grid gap-6">
        {socialProviders.length > 0 && (
          <>
            <SocialSignIn callbackUrl={callbackUrl} />
            <hr className="mx-4" />
          </>
        )}
        <EmailStep
          variant={socialProviders.length === 0 ? "brand" : "secondary"}
          onSent={setEmail}
        />
      </div>
      <LegalLinks />
    </div>
  );
};
