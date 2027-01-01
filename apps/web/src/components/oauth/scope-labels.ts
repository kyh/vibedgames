import { OAUTH_SCOPES } from "@repo/contract/auth/oauth-scopes";

const SCOPE_LABELS = new Map<string, string>([
  ["games:write", OAUTH_SCOPES["games:write"]],
  ["generate", OAUTH_SCOPES.generate],
  ["credits:write", OAUTH_SCOPES["credits:write"]],
  ...Object.entries(OAUTH_SCOPES),
  ["offline_access", "Stay connected while you are away"],
]);

const identityLabel = (scopes: readonly string[]) => {
  const profile = scopes.includes("profile");
  const email = scopes.includes("email");

  if (profile && email) {
    return ["See your name, picture and email"];
  }

  if (profile) {
    return ["See your name and picture"];
  }

  if (email) {
    return ["See your email address"];
  }

  return scopes.includes("openid") ? ["Know who you are"] : [];
};

/**
 * What a person is told an app may do, one line per scope, with what changes their games or spends
 * their credits first. The OpenID scopes are one line, since each only tells the app who they are.
 */
export const scopeLabelsOf = (scopes: readonly string[]) => [
  ...[...SCOPE_LABELS].flatMap(([scope, label]) => (scopes.includes(scope) ? [label] : [])),
  ...identityLabel(scopes),
];
