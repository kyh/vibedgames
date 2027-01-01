import { OAUTH_SCOPES } from "@repo/contract/auth/oauth-scopes";

const SCOPE_LABELS = new Map<string, string>([
  ["openid", "Know who you are"],
  ["profile", "See your name and picture"],
  ["email", "See your email address"],
  ...Object.entries(OAUTH_SCOPES),
  ["offline_access", "Stay connected while you are away"],
]);

const CLAUDE_LABELS = new Map([
  ...SCOPE_LABELS,
  ["generate", "Run Blender and asset jobs with your credits"],
]);

interface ScopeListProps {
  /** The address the app connects to, when it named one. */
  resource?: string | undefined;
  scopes: readonly string[];
}

/** The scopes an app asks for, as the list the consent and device pages show. */
export const ScopeList = ({ resource, scopes }: ScopeListProps) => (
  <ul className="text-muted-foreground list-disc space-y-1 pl-5">
    {[...(resource?.endsWith("/mcp/claude") === true ? CLAUDE_LABELS : SCOPE_LABELS)].flatMap(
      ([scope, label]) => (scopes.includes(scope) ? [<li key={scope}>{label}</li>] : []),
    )}
  </ul>
);
