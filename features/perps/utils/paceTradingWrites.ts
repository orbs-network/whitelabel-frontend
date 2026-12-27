// The gateway allows one write per second. Measure from the response so
// variable network latency cannot bunch two writes together at the gateway.
export function createTradingWriteQueue() {
  let previous = Promise.resolve();
  let nextWriteAt = 0;

  return function enqueue<T>(write: () => Promise<T>): Promise<T> {
    const result = previous.then(async () => {
      const remaining = nextWriteAt - performance.now();
      if (remaining > 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, Math.ceil(remaining)));
      }
      try {
        return await write();
      } finally {
        nextWriteAt = performance.now() + 1_000;
      }
    });
    // A failure belongs to its caller. Other queued closes still get a turn.
    previous = result.then(() => {}, () => {});
    return result;
  };
}
