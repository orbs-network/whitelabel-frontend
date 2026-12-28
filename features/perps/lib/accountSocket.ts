import { resolveDefaultWsUrl } from "../config/apiEndpoints.ts";

function accountSocketUrl() {
  const url = resolveDefaultWsUrl(import.meta.env?.DEV ?? false);
  if (!url.startsWith("/")) return url;
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${url}`;
}

const channels = ["orders", "positions", "fills"];
type AccountEvent = "SUBSCRIBED" | "ORDER_UPDATE" | "POSITION_UPDATE" | "FILL";

interface Subscription {
  user: string;
  partnerChainKey: string;
  partnerId: string;
  chainId: number;
  sign: (timestamp: number) => Promise<string>;
  onEvent: (type: AccountEvent) => void;
}

/** One subscription per visible session. Never send a private key over the wire. */
export function subscribeAccount({ user, partnerChainKey, partnerId, chainId, sign, onEvent }: Subscription) {
  let current: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let delay = 3000;
  let stopped = false;

  function reconnect() {
    if (stopped) return;
    retry = setTimeout(connect, delay);
    delay = Math.min(delay * 2, 30000);
  }

  function connect() {
    if (stopped) return;
    let socket: WebSocket;
    try {
      socket = new WebSocket(accountSocketUrl());
    } catch {
      reconnect();
      return;
    }
    current = socket;
    timeout = setTimeout(() => socket.close(), 15000);
    socket.onopen = async () => {
      if (current !== socket) return;
      try {
        const timestamp = Date.now();
        const signature = await sign(timestamp);
        if (current !== socket || socket.readyState !== WebSocket.OPEN) return;
        socket.send(JSON.stringify({
          type: "SUBSCRIBE", channels, partnerChainKey, partnerId, chainId: String(chainId),
          user, timestamp, signature,
        }));
      } catch {
        socket.close();
      }
    };
    socket.onmessage = event => {
      if (current !== socket) return;
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!message || message.type === "ERROR" || message.type === "UNSUBSCRIBED") {
        socket.close();
        return;
      }
      if (message.partnerChainKey && message.partnerChainKey !== partnerChainKey) return;
      const owner = message.user ?? message.data?.user;
      if (owner && (typeof owner !== "string" || owner.toLowerCase() !== user.toLowerCase())) return;
      switch (message.type) {
        case "SUBSCRIBED":
          clearTimeout(timeout);
          delay = 3000;
          onEvent("SUBSCRIBED");
          break;
        case "FILL":
        case "POSITION_UPDATE":
        case "ORDER_UPDATE":
          onEvent(message.type);
      }
    };
    socket.onclose = () => {
      if (current !== socket) return;
      current = undefined;
      clearTimeout(timeout);
      reconnect();
    };
  }

  connect();
  return () => {
    stopped = true;
    clearTimeout(timeout);
    clearTimeout(retry);
    const socket = current;
    current = undefined;
    socket?.close();
  };
}
