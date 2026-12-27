"use client"

import * as React from "react"
import { useState, useEffect, useRef, useCallback } from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/cn"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export type SegmentedTabOption<TValue extends string | number> = {
  value: TValue
  label: React.ReactNode
  title?: string
  ariaLabel?: string
}

export type SegmentedTabsProps<TValue extends string | number> = {
  "aria-label": string
  value?: TValue
  options: readonly SegmentedTabOption<TValue>[]
  onValueChange: (value: TValue) => void
  className?: string
  indicatorClassName?: string
  tabClassName?: string
  selectedTabClassName?: string
  unselectedTabClassName?: string
}

const DEFAULT_SEGMENTED_TABS_CLASS_NAME =
  "hidden min-w-0 flex-1 rounded-[22px] border border-border/70 bg-secondary/50 p-1 sm:grid"
const DEFAULT_SEGMENTED_TABS_INDICATOR_CLASS_NAME =
  "rounded-[18px] [background:var(--selected-tab-background)]"
const DEFAULT_SEGMENTED_TABS_TAB_CLASS_NAME =
  "h-8 rounded-[18px] px-1 text-[12px] leading-none transition-colors duration-200"
const DEFAULT_SEGMENTED_TABS_SELECTED_CLASS_NAME = "font-bold text-[var(--selected-tab-foreground)] "
const DEFAULT_SEGMENTED_TABS_UNSELECTED_CLASS_NAME = "font-semibold text-muted-foreground hover:bg-accent/45 "

export function SegmentedTabs<TValue extends string | number>({
  "aria-label": ariaLabel,
  value,
  options,
  onValueChange,
  className,
  indicatorClassName,
  tabClassName,
  selectedTabClassName,
  unselectedTabClassName,
}: SegmentedTabsProps<TValue>) {
  const tabCount = Math.max(options.length, 1)
  const activeIndex = value === undefined ? -1 : options.findIndex((option) => option.value === value)

  return (
    <Tabs
      className="contents"
      value={String(activeIndex)}
      onValueChange={(index) => {
        const option = options[Number(index)]
        if (option) onValueChange(option.value)
      }}
    >
      <TabsListBase
        data-segmented-tabs
        aria-label={ariaLabel}
        className={cn("relative grid overflow-hidden", className ?? DEFAULT_SEGMENTED_TABS_CLASS_NAME)}
        style={
          {
            "--segmented-tab-count": String(tabCount),
            gridTemplateColumns: `repeat(${tabCount}, minmax(0, 1fr))`,
          } as React.CSSProperties & Record<`--${string}`, string>
        }
      >
        <div
          data-segmented-tabs-indicator
          aria-hidden="true"
          className={cn(
            "absolute inset-y-1 left-1 z-0 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            activeIndex < 0 && "opacity-0",
            indicatorClassName ?? DEFAULT_SEGMENTED_TABS_INDICATOR_CLASS_NAME,
          )}
          style={{
            width: `calc((100% - 0.5rem) / ${tabCount})`,
            transform: `translateX(${Math.max(activeIndex, 0) * 100}%)`,
          }}
        />
        {options.map((option, index) => {
          const selected = option.value === value

          return (
            <Tooltip action key={option.value}>
              <TooltipTrigger asChild>
                <TabsTriggerBase
                  value={String(index)}
                  data-segmented-tab
                  type="button"
                  aria-label={option.ariaLabel}
                  className={cn(
                    "relative z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40",
                    tabClassName ?? DEFAULT_SEGMENTED_TABS_TAB_CLASS_NAME,
                    selected
                      ? (selectedTabClassName ?? DEFAULT_SEGMENTED_TABS_SELECTED_CLASS_NAME)
                      : (unselectedTabClassName ?? DEFAULT_SEGMENTED_TABS_UNSELECTED_CLASS_NAME),
                  )}
                >
                  {option.label}
                </TabsTriggerBase>
              </TooltipTrigger>
              {option.title && <TooltipContent>{option.title}</TooltipContent>}
            </Tooltip>
          )
        })}
      </TabsListBase>
    </Tabs>
  )
}

const Tabs = TabsPrimitive.Root
export const TabsListBase = TabsPrimitive.List
export const TabsTriggerBase = TabsPrimitive.Trigger

interface TabsListProps extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> {
  indicatorClassName?: string
}

const TabsList = React.forwardRef<React.ComponentRef<typeof TabsPrimitive.List>, TabsListProps>(
  ({ className, indicatorClassName, children, ...props }, ref) => {
    const listRef = useRef<HTMLDivElement>(null)
    const [indicator, setIndicator] = useState({ left: 0, width: 0 })

    const updateIndicator = useCallback(() => {
      const list = listRef.current
      if (!list) return
      const active = list.querySelector<HTMLElement>('[data-state="active"]')
      if (!active) return
      setIndicator({
        left: active.offsetLeft,
        width: active.offsetWidth,
      })
    }, [])

    useEffect(() => {
      updateIndicator()
      const list = listRef.current
      if (!list) return

      const resizeObserver =
        typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateIndicator)
      const observeTabSizes = () => {
        if (!resizeObserver) return
        resizeObserver.disconnect()
        resizeObserver.observe(list)
        const triggers = list.querySelectorAll<HTMLElement>('[role="tab"]')
        triggers.forEach((trigger) => resizeObserver.observe(trigger))
      }
      observeTabSizes()

      const mutationObserver = new MutationObserver(() => {
        observeTabSizes()
        updateIndicator()
      })
      mutationObserver.observe(list, {
        attributes: true,
        childList: true,
        characterData: true,
        subtree: true,
        attributeFilter: ["data-state"],
      })

      // Prevent macOS swipe-back gesture on horizontal overscroll
      const preventOverscroll = (e: WheelEvent) => {
        // A non-scrolling list may sit inside a scrolling wrapper.
        // Let that wrapper handle the wheel event and contain its own overscroll.
        if (list.scrollWidth <= list.clientWidth) return
        const atLeft = list.scrollLeft <= 0
        const atRight = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1
        if ((atLeft && e.deltaX < 0) || (atRight && e.deltaX > 0)) {
          e.preventDefault()
        }
      }
      list.addEventListener("wheel", preventOverscroll, { passive: false })

      return () => {
        mutationObserver.disconnect()
        resizeObserver?.disconnect()
        list.removeEventListener("wheel", preventOverscroll)
      }
    }, [updateIndicator])

    return (
      <TabsListBase
        ref={(node) => {
          ;(listRef as React.MutableRefObject<HTMLDivElement | null>).current = node
          if (typeof ref === "function") ref(node)
          else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node
        }}
        className={cn(
          "relative flex items-center gap-0 border-b border-border bg-tab-inactive px-0 py-0 overscroll-x-contain",
          className,
        )}
        {...props}
      >
        {children}
        <div
          className={cn(
            "absolute bottom-[-1px] h-[1px] bg-content transition-all duration-200 ease-out",
            indicatorClassName,
          )}
          style={{ left: indicator.left, width: indicator.width }}
        />
      </TabsListBase>
    )
  },
)
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, children, ...props }, ref) => {
  return (
    <TabsTriggerBase
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-none px-3 py-2 text-[12px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground data-[state=active]:bg-tab-active data-[state=active]:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </TabsTriggerBase>
  )
})
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn("flex-1 overflow-auto focus-visible:outline-none", className)}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
