export function formatClientOrderId(bytes: Uint8Array): `0x${string}` {
  if (bytes.length !== 16) {
    throw new Error("client order ID requires exactly 16 bytes");
  }
  return `0x${Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("")}`;
}
