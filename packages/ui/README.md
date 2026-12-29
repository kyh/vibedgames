# @repo/ui

Shared UI components, hooks, and global styles for the web app.

## Stack

- [Base UI](https://base-ui.com) primitives, shadcn-style component wrappers
- [Tailwind CSS 4](https://tailwindcss.com) + `class-variance-authority` + `cn`
- [motion](https://motion.dev) for animation; toasts on Base UI Toast (`toast` from `components/toast-queue.ts`, `<Toaster />` from `components/toast.tsx`)

## Usage

Components are imported per-file (no barrel export):

```ts
import { Button } from "@repo/ui/components/button";
import { useIsMobile } from "@repo/ui/hooks/use-mobile";
import { cn } from "cn";
```

Global styles + Tailwind theme:

```css
@import "@repo/ui/globals.css";
```

## Contents

- `src/components/` — badge, button, dialog, sheet, sidebar, field, input, OTP input, tooltip, avatar, skeleton, spinner, logo, …
- `src/hooks/` — `use-mobile` (breakpoint detection), `use-shake` (error shake animation, reduced-motion aware), `use-delayed-flag` (show a pending indicator only once a request is slow)
- `src/styles/globals.css` — Tailwind theme tokens
