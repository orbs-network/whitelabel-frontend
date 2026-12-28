import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/cn"
import { Loader2 } from "lucide-react"

const buttonVariants = cva(
  "app-button inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--control-radius)] text-[13px] font-medium transition-[color,background-color,border-color,box-shadow,opacity] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        themed:
          "border border-[var(--perps-button-primary-border)] bg-[var(--perps-button-primary-bg)] text-content-inverse hover:bg-[var(--perps-button-primary-bg-hover)] disabled:border-[var(--perps-button-primary-disabled-border)] disabled:bg-[var(--perps-button-primary-disabled-bg)] disabled:opacity-100",
        tradeLong: "bg-button-primary text-trade-long-text hover:bg-button-primary-hover disabled:opacity-40",
        themedTradeLong:
          "border border-[var(--perps-button-primary-border)] bg-[var(--perps-button-primary-bg)] text-trade-long-text hover:bg-[var(--perps-button-primary-bg-hover)] disabled:border-[var(--perps-button-primary-disabled-border)] disabled:bg-[var(--perps-button-primary-disabled-bg)] disabled:opacity-100",
        positive:
          "bg-up text-content-on-up hover:bg-up/80 disabled:bg-up/40 disabled:text-content-muted disabled:opacity-100",
        tradeShort:
          "bg-short text-trade-short-text hover:bg-short-hover disabled:bg-short/40 disabled:text-content-muted disabled:opacity-100",
        themedSecondary:
          "border border-button-secondary-border bg-button-secondary text-content hover:bg-button-secondary-hover disabled:opacity-40",
        warning: "border border-warning/40 text-warning hover:bg-warning/15 disabled:opacity-40",
        amber: "bg-warning/20 border border-warning/50 text-warning font-bold hover:bg-warning/30",
        yellow: "bg-warning text-content-on-warning hover:bg-warning/80 disabled:bg-warning/50",
        muted: "bg-hover text-content-muted hover:bg-edge disabled:opacity-40",
        default: "bg-primary text-primary-foreground enabled:hover:bg-primary/74",
        destructive:
          "bg-destructive text-white enabled:hover:bg-destructive/60 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60",
        outline:
          "border border-border bg-background/40 enabled:hover:bg-secondary/40 dark:bg-input/20 dark:border-input dark:enabled:hover:bg-input/25",
        secondary: "bg-secondary text-secondary-foreground enabled:hover:bg-secondary/55",
        demo: "border-2 border-primary/50 bg-primary/10 text-primary shadow-[0_0_0_2px_color-mix(in_srgb,var(--primary)_12%,transparent),0_0_20px_color-mix(in_srgb,var(--primary)_16%,transparent)] enabled:hover:bg-primary/15",
        ghost: "enabled:hover:bg-accent/45 dark:enabled:hover:bg-accent/30",
        link: "text-primary underline-offset-4 ",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        xs: "h-6 px-2 text-xs",
        sm: "h-8 rounded-[var(--control-radius)] gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-[var(--control-radius)] px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    compoundVariants: [
      {
        variant: ["default", "themed", "tradeLong", "themedTradeLong", "tradeShort", "destructive", "positive", "warning", "amber", "yellow", "demo"],
        size: ["default", "lg"],
        className: "text-sm font-semibold",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    unstyled?: boolean
    isLoading?: boolean
  }

function Button({
  className,
  variant,
  size,
  asChild = false,
  unstyled = false,
  isLoading = false,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      type={asChild ? undefined : (props.type ?? "button")}
      data-slot={unstyled ? undefined : "button"}
      data-icon-button={size?.startsWith("icon") || undefined}
      data-variant={unstyled ? undefined : (variant ?? "default")}
      {...props}
      className={unstyled ? className : cn(buttonVariants({ variant, size, className }), "cursor-pointer")}
      disabled={isLoading || props.disabled}
    >
      {isLoading && !asChild ? (
        <>
          <Loader2 aria-hidden="true" className="size-4 animate-spin text-current" />
          {children}
        </>
      ) : (
        children
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
