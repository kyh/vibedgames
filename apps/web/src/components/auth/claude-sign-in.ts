/**
 * Whether the auth page opens on Claude alone: Claude's connector dialog sent the person here with
 * `idp_hint=claude` and the deployment has a Claude client. The hint only picks the page; the
 * consent screen still names the client asking.
 */
export const opensOnClaude = (idpHint: string | undefined, claude: boolean) =>
  claude && idpHint === "claude";

/** The line to show when a provider sent the person back without signing them in, else null. */
export const signInFailureOf = (error: string | undefined) => {
  if (error === undefined) {
    return null;
  }

  return error === "access_denied"
    ? "That sign-in didn't go through. Try again, or use a different login."
    : "Signing in didn't finish. Try again, or use a different login.";
};
