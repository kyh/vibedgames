"use client";

/* oxlint-disable jsx-a11y/prefer-tag-over-role, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- a fieldset's default box model breaks the flex row; the addon click only refocuses the input, which keyboard users reach by Tab */

import * as React from "react";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

import { cn } from "cn";
import { Button } from "#/components/button.tsx";
import { Input } from "#/components/input.tsx";
import { Textarea } from "#/components/textarea.tsx";

const InputGroup = ({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & {
  /** `bare` drops the box, for a group on a surface that draws its own. */
  variant?: "bare" | "default";
}) => (
  <div
    data-slot="input-group"
    role="group"
    className={cn(
      "group/input-group relative flex h-9 w-full min-w-0 items-center rounded-2xl border border-input bg-field outline-none in-data-[slot=combobox-content]:focus-within:border-inherit has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot][aria-invalid=true]]:border-destructive has-[>[data-align=block-end]]:h-auto has-[>[data-align=block-end]]:flex-col has-[>[data-align=block-start]]:h-auto has-[>[data-align=block-start]]:flex-col has-[>textarea]:h-auto has-[>[data-align=block-end]]:[&>input]:pt-3 has-[>[data-align=block-start]]:[&>input]:pb-3 has-[>[data-align=inline-end]]:[&>input]:pr-1.5 has-[>[data-align=inline-start]]:[&>input]:pl-1.5",
      variant === "bare" && "rounded-full border-none bg-transparent px-1 text-foreground",
      className,
    )}
    {...props}
  />
);

const inputGroupAddonVariants = cva(
  "flex h-auto cursor-text items-center justify-center gap-2 py-1.5 text-sm font-medium text-muted-foreground select-none group-data-[disabled=true]/input-group:opacity-50 [&>kbd]:rounded-[calc(var(--radius)-5px)] [&>svg:not([class*='size-'])]:size-4",
  {
    defaultVariants: {
      align: "inline-start",
    },
    variants: {
      align: {
        "block-end":
          "order-last w-full justify-start px-2.5 pb-2 group-has-[>input]/input-group:pb-2 [.border-t]:pt-2",
        "block-start":
          "order-first w-full justify-start px-2.5 pt-2 group-has-[>input]/input-group:pt-2 [.border-b]:pb-2",
        "inline-end": "order-last pr-3 has-[>button]:-mr-2 has-[>kbd]:-mr-0.5",
        "inline-start": "order-first pl-3 has-[>button]:-ml-2 has-[>kbd]:-ml-0.5",
      },
    },
  },
);

const InputGroupAddon = ({
  className,
  align = "inline-start",
  flush = false,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof inputGroupAddonVariants> & {
    /** Drops the padding and offset, for an addon that holds only a button. */
    flush?: boolean;
  }) => (
  <div
    role="group"
    data-slot="input-group-addon"
    data-align={align}
    className={cn(inputGroupAddonVariants({ align }), flush && "p-0 has-[>button]:mx-0", className)}
    onClick={(e) => {
      if (e.target instanceof HTMLElement && e.target.closest("button")) {
        return;
      }

      e.currentTarget.parentElement
        ?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea")
        ?.focus();
    }}
    {...props}
  />
);

const inputGroupButtonVariants = cva("flex items-center gap-2 text-(length:--text-ui)/5", {
  defaultVariants: {
    size: "xs",
  },
  variants: {
    size: {
      "icon-sm": "size-8 p-0 has-[>svg]:p-0",
      "icon-xs": "size-6 p-0 has-[>svg]:p-0",
      sm: "",
      xs: "h-6 gap-1 px-2 [&>svg:not([class*='size-'])]:size-3.5",
    },
  },
});

const InputGroupButton = ({
  className,
  type = "button",
  variant = "ghost",
  size = "xs",
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size" | "type"> &
  VariantProps<typeof inputGroupButtonVariants> & {
    type?: "button" | "submit" | "reset";
  }) => (
  <Button
    type={type}
    data-size={size}
    variant={variant}
    className={cn(inputGroupButtonVariants({ size }), className)}
    {...props}
  />
);

const InputGroupText = ({ className, ...props }: React.ComponentProps<"span">) => (
  <span
    className={cn(
      "flex items-center gap-2 text-sm text-muted-foreground [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
      className,
    )}
    {...props}
  />
);

const InputGroupInput = ({
  className,
  divided = false,
  variant = "default",
  ...props
}: React.ComponentProps<"input"> & {
  /** A line before it, for a second input in the same group. */
  divided?: boolean;
  /** `title` reads as a label: one truncated line of medium text. */
  variant?: "default" | "title";
}) => (
  <Input
    data-slot="input-group-control"
    className={cn(
      "flex-1 rounded-none border-0 bg-transparent",
      divided && "border-l border-input",
      variant === "title" && "truncate px-1 py-2.5 text-sm font-medium md:text-sm",
      className,
    )}
    {...props}
  />
);

const InputGroupTextarea = ({ className, ...props }: React.ComponentProps<"textarea">) => (
  <Textarea
    data-slot="input-group-control"
    className={cn("flex-1 resize-none rounded-none border-0 bg-transparent py-2", className)}
    {...props}
  />
);

export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupInput,
  InputGroupTextarea,
};
