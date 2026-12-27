import { SIGNATURE_FIELD_EXPLANATIONS } from "@/features/developer-tools/eip712-field-explanations";
import { ADVANCED_ORDERS_SDK_FLOW, formatAdvancedOrdersSdkStep } from "@/features/developer-tools/snippets/sdk-flow-examples";
import type {
  CodeSnippetOptions,
  JsonContainer,
  JsonPrimitive,
  JsonValue,
  JsonValuePath,
} from "@/features/developer-tools/json-inspector";
import { DEFAULT_SPOT_API_URL } from "@/lib/spot/api";

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

function serializeTypeScriptValue(
  value: JsonValue,
  getExpression: (path: JsonValuePath) => string | undefined,
  path: JsonValuePath = [],
  indent = 0,
  getComment: (path: JsonValuePath) => string | undefined = () =>
    undefined,
): string {
  const expression = getExpression(path);
  if (expression) return expression;

  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  const entries = Array.isArray(value)
    ? value.map((entry, index) => [index, entry] as const)
    : Object.entries(value);
  const opening = Array.isArray(value) ? "[" : "{";
  const closing = Array.isArray(value) ? "]" : "}";
  if (!entries.length) return `${opening}${closing}`;

  const childIndent = indent + 2;
  const lines = entries.map(([key, entry], index) => {
    const entryPath = [...path, key];
    const propertyName = String(key);
    const prefix = Array.isArray(value)
      ? ""
      : `${
          /^[A-Za-z_$][\w$]*$/.test(propertyName)
            ? propertyName
            : JSON.stringify(propertyName)
        }: `;

    const serializedEntry = serializeTypeScriptValue(
      entry,
      getExpression,
      entryPath,
      childIndent,
      getComment,
    );
    const trailingComma = index < entries.length - 1 ? "," : "";
    const comment = getComment(entryPath);

    return `${" ".repeat(childIndent)}${prefix}${serializedEntry}${trailingComma}${comment ? ` // ${comment}` : ""}`;
  });

  return `${opening}\n${lines.join("\n")}\n${" ".repeat(indent)}${closing}`;
}

const FETCH_ORDERS_RESPONSE_FIELD_EXPLANATIONS: Record<string, string> = {
  "orders.hash": "The unique hash used to identify this submitted order.",
  "orders.metadata.expectedChunks":
    "The number of order fills expected when the complete order executes.",
  "orders.metadata.lastPriceCheck":
    "The most recent time the service evaluated this order's execution price.",
  "orders.metadata.nextEligibleTime":
    "The earliest time the next order fill may be attempted.",
  "orders.metadata.status":
    "The order's current execution status reported by Orders Sink.",
  "orders.metadata.description":
    "A human-readable description of the order strategy.",
  "orders.metadata.displayOnlyInputTokenPriceUSD":
    "The input token's display-only USD price as an 18-decimal fixed-point integer. Format it before showing users.",
  "orders.metadata.repermitDigest":
    "The RePermit order digest used to identify and cancel this order.",
  "orders.signature":
    "The wallet signature authorizing the submitted RePermit order.",
  "orders.timestamp": "The time the order was accepted by Orders Sink.",
};

export function isSignatureValueEditable(
  path: JsonValuePath,
  value: JsonPrimitive,
) {
  if (path[0] === "message") return true;

  const fieldName = path.at(-1);
  if (
    fieldName === "chainId" ||
    fieldName === "chainid" ||
    fieldName === "data" ||
    fieldName === "share"
  ) {
    return false;
  }

  return typeof value !== "string" || !ADDRESS_PATTERN.test(value);
}

export function getSignatureFieldExplanation(path: JsonValuePath) {
  return SIGNATURE_FIELD_EXPLANATIONS[path.join(".")];
}

export function getSignatureMessageFieldExplanation(path: JsonValuePath, value: JsonValue) {
  if (path[0] !== "message" || (typeof value !== "string" && typeof value !== "number")) {
    return undefined;
  }
  return getSignatureFieldExplanation(path);
}

export function getFetchOrdersResponseFieldExplanation(path: JsonValuePath) {
  const orderIndex = path.findIndex((segment) => segment === "order");
  if (orderIndex >= 0) {
    return getSignatureFieldExplanation([
      "message",
      ...path.slice(orderIndex + 1),
    ]);
  }

  const normalizedPath = path
    .filter((segment) => typeof segment !== "number")
    .join(".");

  return FETCH_ORDERS_RESPONSE_FIELD_EXPLANATIONS[normalizedPath];
}

function getCreatedOrderFieldExplanation(path: JsonValuePath) {
  return getFetchOrdersResponseFieldExplanation(["orders", ...path]);
}

export function isApprovalValueEditable(
  _path: JsonValuePath,
  value: JsonPrimitive,
) {
  return typeof value !== "string" || !ADDRESS_PATTERN.test(value);
}

function formatCreatedOrderCode(data: JsonContainer) {
  const serializedOrder = serializeTypeScriptValue(
    data,
    () => undefined,
  );

  return `// This is the actual order record returned by Orders Sink after POST /orders/new.
// Keep its service-managed ID, metadata, digest, and timestamps for display,
// status refreshes, and cancellation.
export const createdOrder = ${serializedOrder} as const;`;
}

export function formatFetchOrdersCode(data: JsonContainer) {
  if (Array.isArray(data)) return JSON.stringify(data, null, 2);

  const query =
    data.query &&
    typeof data.query === "object" &&
    !Array.isArray(data.query)
      ? data.query
      : {};
  const swapper =
    typeof query.swapper === "string"
      ? query.swapper
      : "<connected-wallet-address>";
  const exchange = query.exchange ?? data.partner;
  const partner = typeof exchange === "string" && exchange.trim() ? exchange : "external";
  const apiUrl = typeof data.apiUrl === "string" ? data.apiUrl : DEFAULT_SPOT_API_URL;

  return `import { getOrders, Partners, type Order } from "@orbs-network/spot-ui";

const exchange = Object.values(Partners).find((value) => value === ${JSON.stringify(partner)});
const apiUrl = ${JSON.stringify(apiUrl)};

export async function fetchOrders(
  account = ${JSON.stringify(swapper)},
  signal?: AbortSignal,
): Promise<Order[]> {
  if (!exchange) throw new Error("Unknown Spot exchange");
  // Fetch orders across every network from the selected service, without a client/config.
  const orders = await getOrders({ swapper: account, exchange, apiUrl,${typeof query.platform === "string" ? ` platform: ${JSON.stringify(query.platform)},` : ""} signal, getv1orders: false });
  // Key rendered rows and cached records by order.historyKey, not order.id.
  return orders;
}`;
}

export const SIGNATURE_EXAMPLE_CODE_SNIPPET: CodeSnippetOptions = {
  copyLabel: "Copy code",
  fileName: "sign-order.ts",
  format: () => formatAdvancedOrdersSdkStep("sign"),
  formatEdit: (data) => formatAdvancedOrdersSdkStep("sign", data),
  getFieldExplanation: getSignatureMessageFieldExplanation,
  inlineEditable: true,
  language: "TypeScript",
  syntaxLanguage: "typescript",
};

export const LIVE_APPROVE_TOKEN_CODE_SNIPPET: CodeSnippetOptions = {
  copyLabel: "Copy code",
  fileName: "approve-token.ts",
  format: () => formatAdvancedOrdersSdkStep("approve"),
  language: "TypeScript",
  syntaxLanguage: "typescript",
};

export const LIVE_CHECK_APPROVAL_CODE_SNIPPET: CodeSnippetOptions = {
  copyLabel: "Copy code",
  fileName: "check-approval.ts",
  format: () => formatAdvancedOrdersSdkStep("check"),
  language: "TypeScript",
  syntaxLanguage: "typescript",
};

export const LIVE_WRAP_NATIVE_TOKEN_CODE_SNIPPET: CodeSnippetOptions = {
  copyLabel: "Copy code",
  fileName: "wrap-native-token.ts",
  format: () => formatAdvancedOrdersSdkStep("wrap"),
  language: "TypeScript",
  syntaxLanguage: "typescript",
};

export const FULL_ORDER_FLOW_CODE_SNIPPET = ADVANCED_ORDERS_SDK_FLOW;

export const CREATE_ORDER_CODE_SNIPPET: CodeSnippetOptions = {
  copyLabel: "Copy code",
  fileName: "submit-order.ts",
  format: (data) => formatAdvancedOrdersSdkStep("submit", data),
  language: "TypeScript",
  syntaxLanguage: "typescript",
};

export const CREATED_ORDER_CODE_SNIPPET: CodeSnippetOptions = {
  copyLabel: "Copy order",
  fileName: "created-order.ts",
  format: formatCreatedOrderCode,
  getFieldExplanation: getCreatedOrderFieldExplanation,
  language: "TypeScript",
  syntaxLanguage: "typescript",
};

export const FETCH_ORDERS_CODE_SNIPPET: CodeSnippetOptions = {
  copyLabel: "Copy code",
  fileName: "fetch-orders.ts",
  format: formatFetchOrdersCode,
  language: "TypeScript",
  syntaxLanguage: "typescript",
};

export const PERMIT_DATA_RESPONSE = {
  domain: {
    chainId: 137,
    name: "RePermit",
    verifyingContract: "0x7777777777777777777777777777777777777777",
    version: "1",
  },
  order: {
    permitted: {
      token: "0x0000000000000000000000000000000000000000",
      amount: "0",
    },
    spender: "0x2222222222222222222222222222222222222222",
    nonce: "0",
    deadline: "0",
    witness: {
      reactor: "0x3333333333333333333333333333333333333333",
      executor: "0x4444444444444444444444444444444444444444",
      exchange: {
        adapter: "0x8888888888888888888888888888888888888888",
        ref: "0x9999999999999999999999999999999999999999",
        share: 0,
        data: "0x",
      },
      swapper: "0x0000000000000000000000000000000000000000",
      nonce: "0",
      start: "0",
      deadline: "0",
      chainid: 137,
      exclusivity: 0,
      epoch: 0,
      slippage: 0,
      freshness: 0,
      input: {
        token: "0x0000000000000000000000000000000000000000",
        amount: "0",
        maxAmount: "0",
      },
      output: {
        token: "0x0000000000000000000000000000000000000000",
        limit: "0",
        triggerLower: "0",
        triggerUpper: "0",
        recipient: "0x0000000000000000000000000000000000000000",
      },
    },
  },
  partner: "external",
  primaryType: "RePermitWitnessTransferFrom",
  types: {
    Exchange: [
      { name: "adapter", type: "address" },
      { name: "ref", type: "address" },
      { name: "share", type: "uint32" },
      { name: "data", type: "bytes" },
    ],
    Input: [
      { name: "token", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "maxAmount", type: "uint256" },
    ],
    Order: [
      { name: "reactor", type: "address" },
      { name: "executor", type: "address" },
      { name: "exchange", type: "Exchange" },
      { name: "swapper", type: "address" },
      { name: "nonce", type: "uint256" },
      { name: "start", type: "uint256" },
      { name: "deadline", type: "uint256" },
      { name: "chainid", type: "uint256" },
      { name: "exclusivity", type: "uint32" },
      { name: "epoch", type: "uint32" },
      { name: "slippage", type: "uint32" },
      { name: "freshness", type: "uint32" },
      { name: "input", type: "Input" },
      { name: "output", type: "Output" },
    ],
    Output: [
      { name: "token", type: "address" },
      { name: "limit", type: "uint256" },
      { name: "triggerLower", type: "uint256" },
      { name: "triggerUpper", type: "uint256" },
      { name: "recipient", type: "address" },
    ],
    RePermitWitnessTransferFrom: [
      { name: "permitted", type: "TokenPermissions" },
      { name: "spender", type: "address" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" },
      { name: "witness", type: "Order" },
    ],
    TokenPermissions: [
      { name: "token", type: "address" },
      { name: "amount", type: "uint256" },
    ],
  },
} satisfies JsonContainer;
