// A missing or unknown backend network keeps the HTTP fallback.
export function getHyperliquidStreamUrl(network?: string): string | undefined {
  return network === "mainnet" ? "wss://api.hyperliquid.xyz/ws"
    : network === "testnet" ? "wss://api.hyperliquid-testnet.xyz/ws" : undefined;
}

export type HyperliquidSubscription =
  | { type: "l2Book"; coin: string }
  | { type: "activeAssetCtx"; coin: string }
  | { type: "trades"; coin: string }
  | { type: "candle"; coin: string; interval: string };

export type HyperliquidLevel = { px: string; sz: string };
export type HyperliquidBook = {
  coin: string;
  time: number;
  levels: [HyperliquidLevel[], HyperliquidLevel[]];
};
export type HyperliquidCandle = {
  t: number;
  T: number;
  s: string;
  i: string;
  o: string | number;
  c: string | number;
  h: string | number;
  l: string | number;
  v: string | number;
};

export type HyperliquidAssetContext = {
  coin: string;
  ctx: {
    markPx: string;
    midPx?: string | null;
    oraclePx?: string;
    funding?: string;
    openInterest?: string;
    dayNtlVlm?: string;
    prevDayPx?: string;
  };
};

export type HyperliquidTrade = { coin: string; px: string; time: number };

type Listener = (data: unknown, observedAt: number) => void;
type Entry = { subscription: HyperliquidSubscription; listeners: Set<Listener> };

const PING_MS = 30_000;
const MIN_RECONNECT_MS = 1_000;
const MAX_RECONNECT_MS = 15_000;

function subscriptionKey(subscription: HyperliquidSubscription): string {
  return subscription.type === "candle"
    ? `candle:${subscription.coin}:${subscription.interval}`
    : `${subscription.type}:${subscription.coin}`;
}

function messageKey(channel: unknown, data: unknown): string | undefined {
  if (!data || typeof data !== "object") return undefined;
  if (channel === "trades" && Array.isArray(data)) {
    const coins = new Set(data.map((trade) => trade?.coin));
    if (coins.size === 1 && typeof data[0]?.coin === "string") return `trades:${data[0].coin}`;
    return undefined;
  }
  const value = data as Record<string, unknown>;
  if (channel === "l2Book" && typeof value.coin === "string") {
    return `l2Book:${value.coin}`;
  }
  if (channel === "activeAssetCtx" && typeof value.coin === "string") {
    return `activeAssetCtx:${value.coin}`;
  }
  if (channel === "candle" && typeof value.s === "string" && typeof value.i === "string") {
    return `candle:${value.s}:${value.i}`;
  }
  return undefined;
}

// One shared connection per stream URL. The venue allows only a handful of
// connections per IP, so every chart and order book on the page shares it.
class HyperliquidStream {
  private socket?: WebSocket;
  private entries = new Map<string, Entry>();
  private pingTimer?: ReturnType<typeof setInterval>;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private reconnectMs = MIN_RECONNECT_MS;
  private readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  subscribe(subscription: HyperliquidSubscription, listener: Listener): () => void {
    const key = subscriptionKey(subscription);
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { subscription, listeners: new Set() };
      this.entries.set(key, entry);
      this.send({ method: "subscribe", subscription });
    }
    entry.listeners.add(listener);
    this.connect();
    return () => {
      const current = this.entries.get(key);
      if (!current) return;
      current.listeners.delete(listener);
      if (current.listeners.size > 0) return;
      this.entries.delete(key);
      this.send({ method: "unsubscribe", subscription });
      if (this.entries.size === 0) this.close();
    };
  }

  private send(message: unknown) {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  private connect() {
    if (this.socket || this.reconnectTimer || typeof WebSocket === "undefined") return;
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.reconnectMs = MIN_RECONNECT_MS;
      for (const entry of this.entries.values()) {
        this.send({ method: "subscribe", subscription: entry.subscription });
      }
      this.pingTimer = setInterval(() => this.send({ method: "ping" }), PING_MS);
    };
    socket.onmessage = (event) => {
      if (this.socket !== socket || typeof event.data !== "string") return;
      let message: { channel?: unknown; data?: unknown };
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      const key = messageKey(message.channel, message.data);
      const entry = key ? this.entries.get(key) : undefined;
      if (!entry) return;
      const observedAt = Date.now();
      for (const listener of entry.listeners) listener(message.data, observedAt);
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.clearSocket();
      this.scheduleReconnect();
    };
    socket.onerror = () => socket.close();
  }

  private scheduleReconnect() {
    if (this.entries.size === 0 || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.connect();
    }, this.reconnectMs);
    this.reconnectMs = Math.min(MAX_RECONNECT_MS, this.reconnectMs * 2);
  }

  private clearSocket() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = undefined;
    this.socket = undefined;
  }

  private close() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const socket = this.socket;
    this.clearSocket();
    socket?.close();
  }
}

const streams = new Map<string, HyperliquidStream>();

export function subscribeHyperliquid(
  url: string,
  subscription: { type: "trades"; coin: string },
  listener: (trades: HyperliquidTrade[], observedAt: number) => void,
): () => void;
export function subscribeHyperliquid(
  url: string,
  subscription: { type: "activeAssetCtx"; coin: string },
  listener: (context: HyperliquidAssetContext, observedAt: number) => void,
): () => void;
export function subscribeHyperliquid(
  url: string,
  subscription: { type: "l2Book"; coin: string },
  listener: (book: HyperliquidBook) => void,
): () => void;
export function subscribeHyperliquid(
  url: string,
  subscription: { type: "candle"; coin: string; interval: string },
  listener: (candle: HyperliquidCandle) => void,
): () => void;
export function subscribeHyperliquid(
  url: string,
  subscription: HyperliquidSubscription,
  listener: (data: never, observedAt: number) => void,
): () => void {
  let stream = streams.get(url);
  if (!stream) {
    stream = new HyperliquidStream(url);
    streams.set(url, stream);
  }
  return stream.subscribe(subscription, listener as unknown as Listener);
}

// A stream counts as live only while messages keep arriving; callers poll the
// backend again as soon as it goes quiet.
export const HYPERLIQUID_STREAM_QUIET_MS = 6_000;

export function hyperliquidBookLevels(
  book: HyperliquidBook,
  coin: string,
): { bids: [string, string][]; asks: [string, string][] } | undefined {
  if (!book || book.coin !== coin || !Array.isArray(book.levels) || book.levels.length !== 2) {
    return undefined;
  }
  const side = (levels: HyperliquidLevel[]): [string, string][] | undefined => {
    if (!Array.isArray(levels)) return undefined;
    const out: [string, string][] = [];
    for (const level of levels) {
      const price = Number(level?.px);
      const size = Number(level?.sz);
      if (!Number.isFinite(price) || !Number.isFinite(size) || price <= 0 || size <= 0) {
        return undefined;
      }
      out.push([level.px, level.sz]);
    }
    return out;
  };
  const bids = side(book.levels[0]);
  const asks = side(book.levels[1]);
  if (!bids || !asks) return undefined;
  if (bids.length > 0 && asks.length > 0 && Number(bids[0][0]) >= Number(asks[0][0])) {
    return undefined;
  }
  return { bids, asks };
}

export function hyperliquidCandleBar(
  candle: HyperliquidCandle,
  coin: string,
  interval: string,
): { time: number; open: number; high: number; low: number; close: number; volume: number } | undefined {
  if (!candle || candle.s !== coin || candle.i !== interval) return undefined;
  const bar = {
    time: Number(candle.t),
    open: Number(candle.o),
    high: Number(candle.h),
    low: Number(candle.l),
    close: Number(candle.c),
    volume: Number(candle.v),
  };
  const prices = [bar.open, bar.high, bar.low, bar.close];
  if (!Number.isFinite(bar.time) || bar.time <= 0 || !Number.isFinite(bar.volume) || bar.volume < 0 ||
    prices.some((price) => !Number.isFinite(price) || price <= 0)) {
    return undefined;
  }
  return bar;
}
