import type { ReactNode } from "react";

/** A signed-in page: its name, a line about it and the one thing to do there, then what it holds. */
export const AccountPage = ({
  action,
  badges,
  children,
  description,
  title,
}: {
  action?: ReactNode;
  badges?: ReactNode;
  children: ReactNode;
  description?: ReactNode;
  title: string;
}) => (
  <>
    <header className="mb-8 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <h1 className="type-display truncate text-3xl/9">{title}</h1>
          {badges}
        </div>
        {description !== undefined && (
          <p className="text-muted-foreground mt-2 max-w-md text-sm/5.5 text-pretty">
            {description}
          </p>
        )}
      </div>
      {action !== undefined && <div className="flex shrink-0 gap-2">{action}</div>}
    </header>
    {children}
  </>
);
