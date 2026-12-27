"use client";

import { forwardRef, useCallback, useMemo, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { useDateLocale } from "@/lib/use-translations";
import type { ActivityRow } from "./use-activity-rows";
import { GroupedVirtuoso, Virtuoso } from "react-virtuoso";
import { normalizeTimestamp } from "./format";
import styles from "./activity-list.module.css";

const List = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<"div">>(function List(props, ref) {
  return <div {...props} ref={ref} role="list" />;
});
const components = { List };

export function ActivityCardFeed({ items, label, renderItem }: {
  items: ActivityRow[];
  label: string;
  renderItem: (item: ActivityRow) => ReactNode;
}) {
  const locale = useDateLocale();
  const { counts, dates, keys } = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { dateStyle: "long" });
    const counts: number[] = [];
    const dates: string[] = [];
    // Virtuoso includes group headers in its key indices, but not in itemContent.
    const keys: string[] = [];
    let previousDay: string | undefined;
    for (const { original } of items) {
      const timestamp = normalizeTimestamp(original.createdAt);
      const date = timestamp ? new Date(timestamp) : undefined;
      const day = date?.toDateString() ?? "unknown";
      if (day !== previousDay) {
        previousDay = day;
        dates.push(date ? formatter.format(date) : "—");
        counts.push(0);
        keys.push("day:" + day);
      }
      counts[counts.length - 1]++;
      keys.push(original.historyKey);
    }
    return { counts, dates, keys };
  }, [items, locale]);

  return <div className={styles.feed} data-card-feed role="region" aria-label={label}>
    <GroupedVirtuoso
      style={{ height: "100%" }}
      components={components}
      groupCounts={counts}
      computeItemKey={index => keys[index]}
      groupContent={index => <h3 className="bg-card px-1 pt-1 pb-3 text-xs font-medium text-muted-foreground">
        {dates[index]}
      </h3>}
      increaseViewportBy={400}
      itemContent={index => renderItem(items[index])}
    />
  </div>;
}

/** The service returns complete network results; virtualize them as one continuous feed. */
export function ActivityFeed<T>({ items, itemKey, renderItem, label }: {
  items: T[];
  itemKey: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  label: string;
}) {
  const computeItemKey = useCallback((_: number, item: T) => itemKey(item), [itemKey]);
  const itemContent = useCallback((index: number, item: T) => renderItem(item, index), [renderItem]);
  return <div className={styles.feed} role="region" aria-label={label}>
    <Virtuoso
      useWindowScroll
      data={items}
      components={components}
      computeItemKey={computeItemKey}
      increaseViewportBy={400}
      itemContent={itemContent}
    />
  </div>;
}

export function ActivityTime({ timestamp }: { timestamp?: number }) {
  const milliseconds = normalizeTimestamp(timestamp);
  if (!milliseconds) return <span>—</span>;
  const date = new Date(milliseconds);
  const short = date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const day = date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return <time className={styles.time} dateTime={date.toISOString()} aria-label={`${day}, ${time}`}>
    <span className={styles.shortTime} aria-hidden="true">{short}</span>
    <span className={styles.fullTime} aria-hidden="true">{day}<br />{time}</span>
  </time>;
}
