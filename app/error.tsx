"use client";

import { Button } from "@/components/ui/button";

export default function TradingError() {
  return (
    <main data-trading-error className="grid min-h-dvh place-items-center p-4">
      <section role="alert" className="flex w-full max-w-md flex-col items-center gap-4 border border-border bg-card p-8 text-center">
        <h1 className="text-xl">Trading view could not load</h1>
        <p className="text-sm text-muted-foreground">Try loading the view again. If you submitted a transaction, check your wallet activity before retrying it.</p>
        <Button type="button" onClick={() => window.location.reload()}>Reload trading view</Button>
      </section>
    </main>
  );
}
