"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { useTranslations } from "@/lib/use-translations"
import { XIcon } from "lucide-react"

import { useIsMobile } from "@/lib/hooks/use-is-mobile"
import { cn } from "@/lib/cn"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"

const ResponsiveDialogContext = React.createContext({ isDrawer: false })

function Dialog({
  children,
  dismissible = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root> & { dismissible?: boolean }) {
  const isDrawer = useIsMobile("(max-width: 767px)")

  return (
    <ResponsiveDialogContext.Provider value={{ isDrawer }}>
      {isDrawer ? (
        <Drawer dismissible={dismissible} {...props}>
          {children}
        </Drawer>
      ) : (
        <DialogPrimitive.Root data-slot="dialog" {...props}>
          {children}
        </DialogPrimitive.Root>
      )}
    </ResponsiveDialogContext.Provider>
  )
}

function DialogTrigger({ ...props }: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  const { isDrawer } = React.use(ResponsiveDialogContext)
  const Trigger = isDrawer ? DrawerTrigger : DialogPrimitive.Trigger

  return <Trigger data-slot="dialog-trigger" {...props} />
}

function DialogClose({ ...props }: React.ComponentProps<typeof DialogPrimitive.Close>) {
  const { isDrawer } = React.use(ResponsiveDialogContext)
  const Close = isDrawer ? DrawerClose : DialogPrimitive.Close

  return <Close data-slot="dialog-close" {...props} />
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  presentation = "center",
  backdrop,
  onClick,
  onKeyDown,
  forceMount,
  onOpenAutoFocus,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  presentation?: "center" | "anchored"
  backdrop?: React.ReactNode
}) {
  const { isDrawer } = React.use(ResponsiveDialogContext)
  const t = useTranslations()
  const Content = isDrawer ? DrawerContent : DialogPrimitive.Content
  const content = (
    <Content
      forceMount={forceMount}
      data-slot="dialog-content"
      aria-describedby={undefined}
      className={cn(
        "grid gap-3 overscroll-contain border border-border/80 bg-card text-card-foreground outline-none",
        isDrawer
          ? "p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          : "fixed z-50 max-h-[88dvh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto rounded-[var(--modal-radius)] p-5",
        !isDrawer &&
          presentation === "center" &&
          "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 dialog-center-motion",
        className,
        isDrawer && "!w-screen !max-w-none !max-h-[90dvh] overflow-y-auto! rounded-t-[var(--modal-radius)]! rounded-b-none",
      )}
      onOpenAutoFocus={(event) => {
        event.preventDefault()
        onOpenAutoFocus?.(event)
      }}
      onClick={(event) => {
        event.stopPropagation()
        onClick?.(event)
      }}
      onKeyDown={(event) => {
        event.stopPropagation()
        onKeyDown?.(event)
      }}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogClose
          data-icon-button
          className="absolute top-3 right-3 grid size-8 place-items-center rounded-full opacity-70 transition-opacity hover:opacity-100 focus-visible:bg-secondary focus-visible:opacity-100 disabled:pointer-events-none"
        >
          <XIcon aria-hidden="true" className="size-4" />
          <span className="sr-only">{t("Close")}</span>
        </DialogClose>
      )}
    </Content>
  )
  if (isDrawer) return content
  return (
    <DialogPrimitive.Portal forceMount={forceMount}>
      <DialogPrimitive.Overlay
        forceMount={forceMount}
        data-slot="dialog-overlay"
        className={cn(
          "fixed inset-0 z-50 bg-black/50 dialog-overlay-motion",
          backdrop && "z-[79] bg-transparent! backdrop-blur-none!",
        )}
        onClick={(event) => event.stopPropagation()}
      />
      {backdrop}
      {content}
    </DialogPrimitive.Portal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  const { isDrawer } = React.use(ResponsiveDialogContext)
  const Title = isDrawer ? DrawerTitle : DialogPrimitive.Title

  return (
    <Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  const { isDrawer } = React.use(ResponsiveDialogContext)
  const Description = isDrawer ? DrawerDescription : DialogPrimitive.Description
  return (
    <Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  )
}

export {
  DialogDescription,
  DialogFooter,
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
}
