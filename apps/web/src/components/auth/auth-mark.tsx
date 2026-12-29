import { useId } from "react";

import { Logo } from "@repo/ui/components/logo";

/** The logo on a disc of the build cards' colours, run together. */
export const AuthMark = () => {
  const id = useId();

  return (
    <div aria-hidden className="relative mx-auto size-19">
      <svg viewBox="0 0 76 76" className="size-full">
        <defs>
          <clipPath id={`${id}-disc`}>
            <circle cx="38" cy="38" r="38" />
          </clipPath>
          <filter id={`${id}-blur`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3.5" />
          </filter>
        </defs>
        <g clipPath={`url(#${id}-disc)`}>
          <rect width="76" height="76" fill="#73B7E5" />
          <g fill="none" filter={`url(#${id}-blur)`} strokeWidth="16">
            <path d="M-6 60C16 66 22 30 38 -8" stroke="#80D487" />
            <path d="M-8 44C6 46 14 22 22 -8" stroke="#F5D84A" />
            <path d="M-10 28C0 28 4 12 8 -8" stroke="#F9B060" strokeWidth="20" />
            <path d="M80 -10C54 22 76 48 62 88" stroke="#F59279" strokeWidth="42" />
          </g>
        </g>
      </svg>
      <Logo className="absolute inset-0 m-auto mt-6.5 h-6 w-auto text-black" />
    </div>
  );
};
