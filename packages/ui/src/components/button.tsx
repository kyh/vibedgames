import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { useWebHaptics } from "web-haptics/react";

import { Spinner } from "#/components/spinner.tsx";
import { cn } from "cn";

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center rounded-full text-(length:--text-ui)/5 font-medium whitespace-nowrap transition-[background-color,color,opacity,scale] duration-150 ease-smooth-out select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:not-aria-[haspopup]:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: {
        default:
          "h-9 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        form: "h-10 gap-1.5 rounded-md px-4 text-sm",
        icon: "size-9",
        "icon-lg": "size-10",
        "icon-sm": "size-8",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        inline: "h-auto text-[length:inherit]/[inherit]",
        lg: "h-10 gap-2 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        sm: "h-8 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        title: "h-11 gap-1 px-2 text-sm font-normal",
        xs: "h-6 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
      },
      variant: {
        brand: "bg-brand text-white hover:bg-brand/90 active:bg-brand/85",
        default:
          "bg-primary text-primary-foreground shadow-pressable hover:bg-primary/90 active:bg-primary/85 disabled:bg-popover disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none",
        destructive:
          "bg-destructive/14 text-destructive hover:bg-destructive/22 active:bg-destructive/26",
        ghost:
          "hover:bg-foreground/8 hover:text-foreground active:bg-foreground/12 aria-expanded:bg-foreground/8 aria-expanded:text-foreground",
        link: "px-0 text-primary underline-offset-4 hover:underline",
        "link-muted":
          "px-0 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline",
        plain: "",
        outline:
          "bg-popover text-foreground shadow-rim hover:bg-secondary active:bg-secondary-hover aria-expanded:bg-secondary",
        quiet:
          "text-muted-foreground hover:bg-foreground/8 hover:text-foreground active:bg-foreground/12 aria-expanded:text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground shadow-rim hover:bg-secondary-hover active:bg-secondary-active aria-expanded:bg-secondary-active",
      },
    },
  },
);

const LOADING_LABEL = "text-transparent disabled:text-transparent disabled:opacity-100";

const SPINNER_COLOR = {
  brand: "text-white",
  default: "text-primary-foreground",
  destructive: "text-destructive",
  ghost: "text-foreground",
  link: "text-primary",
  "link-muted": "text-muted-foreground",
  outline: "text-foreground",
  plain: "text-foreground",
  quiet: "text-foreground",
  secondary: "text-secondary-foreground",
} satisfies Record<NonNullable<VariantProps<typeof buttonVariants>["variant"]>, string>;

type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    loading?: boolean;
  };

const Button = ({
  className,
  variant = "default",
  size = "default",
  loading,
  disabled,
  children,
  onClick,
  ...props
}: ButtonProps) => {
  const { trigger } = useWebHaptics();

  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(
        buttonVariants({ className, size, variant }),
        loading === true && LOADING_LABEL,
        loading === true && variant === "default" && "disabled:bg-primary",
      )}
      disabled={loading === true || disabled}
      onClick={(event) => {
        void trigger(variant === "destructive" ? "warning" : "selection");
        onClick?.(event);
      }}
      {...props}
    >
      {loading === true && (
        <span
          className={cn(
            "pointer-events-none absolute inset-0 grid place-items-center",
            SPINNER_COLOR[variant ?? "default"],
          )}
        >
          <Spinner className="size-4" />
        </span>
      )}
      {children}
    </ButtonPrimitive>
  );
};

export { Button, buttonVariants };
