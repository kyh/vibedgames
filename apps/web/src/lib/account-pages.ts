/** The pages of someone's own account, in the order its menu lists them. */
export const ACCOUNT_PAGES = [
  { label: "My games", to: "/home" },
  { label: "Credits", to: "/settings/credits" },
  { label: "API keys", to: "/settings/api-keys" },
  { label: "Connected apps", to: "/settings/apps" },
  { label: "Profile", to: "/settings" },
] as const;

/** The pages only an admin sees, after their own. */
export const ADMIN_PAGES = [
  { label: "Users", to: "/admin" },
  { label: "Credit codes", to: "/admin/codes" },
  { label: "References", to: "/admin/references" },
] as const;

/** The account page an address is on, or under. */
export const accountPageAt = (pathname: string) =>
  [...ACCOUNT_PAGES, ...ADMIN_PAGES]
    .filter(({ to }) => pathname === to || pathname.startsWith(`${to}/`))
    .toSorted((a, b) => b.to.length - a.to.length)
    .at(0);
