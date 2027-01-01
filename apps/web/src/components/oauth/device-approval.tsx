import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";

import { authClient } from "#/auth/client.ts";
import { AuthHeader } from "#/components/auth/auth-screen.tsx";
import { ScopeList } from "#/components/oauth/scope-list.tsx";
import { useAnswer } from "#/lib/use-answer.ts";

type DeviceRequest =
  | { state: "enter" }
  | { state: "expired" | "unknown" | "used"; userCode: string }
  | {
      account: string;
      clientName: string | null;
      scopes: string[];
      state: "pending";
      userCode: string;
    };

const NOTICES = {
  expired: "That code has expired. Run vg login again for a new one.",
  unknown: "No device is waiting for that code. Check it, or run vg login again for a new one.",
  used: "That code has already been used. Run vg login again for a new one.",
} as const;

const EnterCode = ({ initialCode = "", notice }: { initialCode?: string; notice?: string }) => {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);

  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void router.navigate({ search: { user_code: code.trim() }, to: "/device" });
      }}
    >
      <AuthHeader title="Connect a device">Enter the code your terminal shows.</AuthHeader>
      <div className="mt-2 grid gap-2">
        <Input
          aria-label="Device code"
          autoCapitalize="characters"
          autoComplete="off"
          variant="code"
          required
          pattern=".*[A-Za-z0-9].*"
          title="The code your terminal shows"
          aria-invalid={notice !== undefined}
          aria-describedby={notice === undefined ? undefined : "code-notice"}
          placeholder="ABCD2345"
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
          }}
        />
        {notice !== undefined && (
          <p id="code-notice" role="alert" className="text-destructive py-1 text-center text-sm">
            {notice}
          </p>
        )}
        <Button type="submit" variant="brand" size="form">
          Continue
        </Button>
      </div>
    </form>
  );
};

/**
 * Approve or deny a device code the signed-in person claimed by opening it.
 * The code is shown large so it can be matched against the terminal: anyone
 * can start `vg login` and send a link, so only the person who did should
 * approve (RFC 8628 §5.4).
 */
export const DeviceApproval = ({ request }: { request: DeviceRequest }) => {
  const userCode = request.state === "pending" ? request.userCode : "";

  const { answer, answered, sending } = useAnswer(async (choice: "approve" | "deny") =>
    choice === "approve"
      ? await authClient.device.approve({ userCode })
      : await authClient.device.deny({ userCode }),
  );

  if (request.state === "enter") {
    return <EnterCode />;
  }

  if (request.state !== "pending") {
    return (
      <EnterCode
        key={request.userCode}
        initialCode={request.userCode}
        notice={NOTICES[request.state]}
      />
    );
  }

  if (answered !== null) {
    return (
      <AuthHeader title={answered === "approve" ? "Device connected" : "Request denied"}>
        {answered === "approve"
          ? "Return to your terminal; you can close this window."
          : "Nothing was connected. You can close this window."}
      </AuthHeader>
    );
  }

  const name = request.clientName ?? "A device";

  return (
    <div className="grid gap-6">
      <AuthHeader title={`Connect ${name}`}>
        Signed in as <span className="text-foreground select-text">{request.account}</span>
      </AuthHeader>
      <div className="grid gap-3">
        <code className="bg-secondary rounded-md py-3 pl-[0.3em] text-center font-mono text-2xl tracking-[0.3em] select-text">
          {request.userCode}
        </code>
        <p className="text-center text-sm">
          Approve only if you started this from your own terminal and it shows this code.
        </p>
      </div>
      <ScopeList name={name} scopes={request.scopes} />
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="secondary"
          size="form"
          loading={sending === "deny"}
          disabled={sending !== null}
          onClick={() => {
            answer("deny");
          }}
        >
          Deny
        </Button>
        <Button
          type="button"
          variant="brand"
          size="form"
          loading={sending === "approve"}
          disabled={sending !== null}
          onClick={() => {
            answer("approve");
          }}
        >
          Approve
        </Button>
      </div>
    </div>
  );
};
