"use client";

import { Tabs, TabsListBase, TabsTriggerBase } from "@/components/ui/tabs";

import { OrderFilter } from "@orbs-network/spot-ui";
import { getOrderFilterLabel, type HistoryFilter } from "./format";

const views: readonly HistoryFilter[] = [OrderFilter.Open, "history"];

export function HistoryViewTabs({ value, onChange }: {
  value: HistoryFilter;
  onChange: (value: HistoryFilter) => void;
}) {
  return (
    <Tabs className="contents" value={value} onValueChange={next => {
      const view = views.find(item => item === next);
      if (view !== undefined) onChange(view);
    }}>
      <TabsListBase data-history-view-tabs aria-label="Activity views" className="grid grid-cols-2 gap-1 rounded-2xl bg-secondary p-1">
        {views.map(view => (
          <TabsTriggerBase
            key={view}
            value={view}
            id={`history-view-${view.toLowerCase()}`}
            data-view={view}
            aria-controls="history-order-results"
            className="min-h-9 rounded-xl border-0 bg-transparent px-3 text-sm text-muted-foreground aria-selected:bg-primary aria-selected:font-semibold aria-selected:text-primary-foreground focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2"
          >
            {view === "history" ? "History" : getOrderFilterLabel(view)}
          </TabsTriggerBase>
        ))}
      </TabsListBase>
    </Tabs>
  );
}
