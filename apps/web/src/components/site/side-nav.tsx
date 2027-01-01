import { cn } from "cn";
import { useEffect, useRef } from "react";

interface SideNavProps {
  children: React.ReactNode;
  /** Which link is lit, so the strip can bring it into view. The link itself carries `aria-current`. */
  current: string | null | undefined;
  label: string;
}

/** The list beside a page's content, or a strip that scrolls above it where there is no room. */
export const SideNav = ({ children, current, label }: SideNavProps) => {
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const strip = nav.current;
    const lit = strip?.querySelector("[aria-current]");

    if ((current ?? "") !== "" && strip && lit && strip.scrollWidth > strip.clientWidth) {
      const { left, width } = lit.getBoundingClientRect();
      strip.scrollLeft += left + width / 2 - window.innerWidth / 2;
    }
  }, [current]);

  return (
    <nav
      ref={nav}
      aria-label={label}
      className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5 max-lg:mb-10 lg:sticky lg:top-24 lg:mx-0 lg:max-h-[calc(100svh-8rem)] lg:flex-col lg:gap-6 lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:px-0"
    >
      {children}
    </nav>
  );
};

/** Links of a {@link SideNav} that belong together, each styled by {@link sideNavLink}. */
export const SideNavGroup = ({ children, title }: { children: React.ReactNode; title: string }) => (
  <div>
    <p className="text-foreground/40 mb-2 px-3 text-2xs max-lg:hidden">{title}</p>
    <ul className="flex gap-1.5 lg:flex-col lg:gap-0.5">{children}</ul>
  </div>
);

/** How a link in a {@link SideNav} looks. */
export const sideNavLink = (isCurrent: boolean) =>
  cn(
    "focus-visible:outline-ring block rounded-full px-3.5 py-2 text-(length:--text-ui)/4.5 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 lg:rounded-xl lg:px-3 lg:whitespace-normal",
    isCurrent
      ? "bg-secondary text-foreground shadow-rim"
      : "text-muted-foreground hover:text-foreground",
  );

/** A page with a {@link SideNav} on its left. */
export const SideNavLayout = ({
  children,
  nav,
}: {
  children: React.ReactNode;
  nav: React.ReactNode;
}) => (
  <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-14">
    {nav}
    {children}
  </div>
);
