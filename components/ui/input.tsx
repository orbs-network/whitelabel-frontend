import * as React from "react"

import { cn } from "@/lib/cn"

export type InputSize = "default" | "sm"
export type InputFocusColor = "blue" | "buy" | "sell"
export type InputProps = React.ComponentProps<"input"> & {
  inputSize?: InputSize
  focusColor?: InputFocusColor
  startContent?: React.ReactNode
  endContent?: React.ReactNode
  wrapperClassName?: string
  variant?: "default" | "bare"
}

function Input({
  className,
  id,
  type,
  variant = "default",
  inputSize,
  startContent,
  endContent,
  wrapperClassName,
  focusColor,
  ...props
}: InputProps) {
  const generatedId = React.useId()
  const inputId = id ?? (startContent ? generatedId : undefined)
  const adorned = Boolean(startContent || endContent)
  const input = (
    <input
      id={inputId}
      type={type}
      data-slot="input"
      data-input-variant={adorned ? "bare" : variant}
      className={cn(
        "text-foreground file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground w-full min-w-0 text-base transition-colors outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed",
        adorned || variant === "bare"
          ? "h-full rounded-none border-0 bg-transparent p-0"
          : "bg-input-bg border-input h-9 rounded-md border px-3 py-1 focus-visible:border-primary aria-invalid:border-destructive disabled:opacity-50 md:text-sm",
        inputSize && "h-8 px-2 text-base md:text-[13px]",
        !adorned && focusColor === "buy" && "focus-visible:border-up",
        !adorned && focusColor === "sell" && "focus-visible:border-down",
        className,
      )}
      {...props}
    />
  )
  if (!adorned) return input
  return (
    <div
      className={cn(
        "flex w-full items-center rounded-md border border-input bg-input-bg transition-colors focus-within:border-primary",
        focusColor === "buy" && "focus-within:border-up",
        focusColor === "sell" && "focus-within:border-down",
        wrapperClassName,
      )}
    >
      {startContent && (
        <label
          htmlFor={inputId}
          className={cn(
            "flex shrink-0 select-none items-center self-stretch pl-2.5 text-xs text-muted-foreground",
            props.disabled ? "cursor-not-allowed" : "cursor-text",
          )}
        >
          {startContent}
        </label>
      )}
      {input}
      {endContent && <span className="shrink-0 pr-2">{endContent}</span>}
    </div>
  )
}

export { Input }

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "w-full rounded-lg border border-border bg-input-bg p-3 text-foreground outline-none placeholder:text-muted-foreground/65 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25",
        className
      )}
      {...props}
    />
  )
}
