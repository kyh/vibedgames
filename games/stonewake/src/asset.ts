declare global {
  interface Window {
    riftFiles?: Record<string, string>;
  }
}

export const asset = (name: string) =>
  window.riftFiles?.[name] ?? `${import.meta.env.BASE_URL}${name}`;
