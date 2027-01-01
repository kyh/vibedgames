import { Link } from "@tanstack/react-router";

/** The flat, centred page every sign-in and connect step sits on. */
export const AuthScreen = ({ children }: { children: React.ReactNode }) => (
  <main className="bg-card flex min-h-dvh items-center justify-center px-5 py-10">
    <div className="w-full max-w-75">{children}</div>
  </main>
);

/** The app icon, the step's title and a line under it. */
export const AuthHeader = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <header className="grid gap-2 text-center wrap-anywhere">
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
