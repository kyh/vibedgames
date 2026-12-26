export function asset(name) {
  return window.riftFiles?.[name] ?? "/" + name;
}
