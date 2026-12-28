declare global {
  interface Window {
    riftFiles?: Record<string, string>;
  }
}

export const asset = (name: string) => window.riftFiles?.[name] ?? `/${name}`;
