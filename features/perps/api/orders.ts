import apiClient from './client';
import type { OrderRequest, OrderRequestV2, OrderResponse, OrderResponseV2, CancelOrderRequest, CancelOrderRequestV2, ChangeLeverageRequestV2, OrderReplacementRequest, OrderType, TimeInForce } from '../types';

export interface CreateOrderParams {
  requestId: string;
  user: string;
  symbol: string;
  orderType: string;
  side: string;
  quantity: string;
  price?: string;
  stopPrice?: string;
  priceDecimal?: string;
  stopPriceDecimal?: string;
  reduceOnly: boolean;
  closePosition: boolean;
  timeInForce: string;
  timestamp: number;
  signature: string;
  skipRiskEngine?: boolean;
  bracket?: BracketOrderParams;
  replacement?: OrderReplacementRequest;
}

export interface BracketOrderLegParams {
  orderType: OrderType;
  stopPrice?: string;
  price?: string;
  stopPriceDecimal?: string;
  priceDecimal?: string;
  timeInForce?: TimeInForce;
}

export interface BracketOrderParams {
  takeProfit?: BracketOrderLegParams;
  stopLoss?: BracketOrderLegParams;
  bracketSignature: string;
}

export async function createOrder(
  params: CreateOrderParams,
  signal?: AbortSignal,
): Promise<OrderResponse> {
  const request: OrderRequest = {
    requestId: params.requestId,
    order: {
      user: params.user,
      symbol: params.symbol,
      orderType: params.orderType as OrderRequest['order']['orderType'],
      side: params.side as OrderRequest['order']['side'],
      quantity: params.quantity,
      price: params.price,
      stopPrice: params.stopPrice,
      priceDecimal: params.priceDecimal,
      stopPriceDecimal: params.stopPriceDecimal,
      reduceOnly: params.reduceOnly,
      closePosition: params.closePosition,
      timeInForce: params.timeInForce as OrderRequest['order']['timeInForce'],
      timestamp: params.timestamp,
      signature: params.signature,
      skipRiskEngine: params.skipRiskEngine,
      bracket: params.bracket,
      replacement: params.replacement,
    },
  };

  const response = await apiClient.post<OrderResponse>('/api/v1/order', request, { signal });
  return response.data;
}

// Cutover-only API. The caller must provide the exact venue-qualified object
// that was signed; this client deliberately performs no symbol fallback or
// request rewriting.
export async function createOrderV2(
  request: OrderRequestV2,
  signal?: AbortSignal,
): Promise<OrderResponseV2> {
  const response = await apiClient.post<OrderResponseV2>('/api/v2/order', request, { signal });
  return response.data;
}

// The full signed identity stays in the DELETE body. In particular, this does
// not look up or derive venue from an order id before sending the request.
export async function cancelOrderV2(
  request: CancelOrderRequestV2,
  signal?: AbortSignal,
): Promise<OrderResponseV2> {
  const response = await apiClient.delete<OrderResponseV2>('/api/v2/order', {
    data: request,
    signal,
  });
  return response.data;
}

export async function changeLeverageV2(
  request: ChangeLeverageRequestV2,
  signal?: AbortSignal,
): Promise<OrderResponseV2> {
  const response = await apiClient.post<OrderResponseV2>('/api/v2/leverage', request, { signal });
  return response.data;
}

export interface ChangeLeverageParams {
  user: string;
  symbol: string;
  leverage: number;
  timestamp: number;
  signature: string;
}

export interface ChangeLeverageResponse {
  symbol: string;
  leverage: number;
  stateRoot?: string;
  sequenceNumber?: number;
}

export async function changeLeverage(
  params: ChangeLeverageParams,
  signal?: AbortSignal,
): Promise<ChangeLeverageResponse> {
  const response = await apiClient.post<ChangeLeverageResponse>('/api/v1/leverage', params, { signal });
  return response.data;
}

export interface CancelOrderParams {
  requestId: string;
  orderId: string;
  timestamp: number;
  signature: string;
}

export async function cancelOrder(
  params: CancelOrderParams,
  signal?: AbortSignal,
): Promise<OrderResponse> {
  const request: CancelOrderRequest = {
    requestId: params.requestId,
    timestamp: params.timestamp,
    signature: params.signature,
  };

  const response = await apiClient.delete<OrderResponse>(`/api/v1/order/${params.orderId}`, {
    data: request,
    signal,
  });
  return response.data;
}

/** One row of GET /api/v1/user/{address}/request/{requestId}. */
export interface RequestStatusResponse {
  operationType: string;
  requestId?: string;
  symbol?: string;
  side?: string;
  quantity?: string;
  price?: string;
  status: string;
  rejectReason?: string;
}

/**
 * The recorded outcome of one submitted request, or null while the backend
 * has no record of it yet (404), which is the normal state of an order that
 * answered 202 RECONCILING and is still being settled.
 */
export async function getRequestStatus(
  address: string,
  requestId: string,
  signal?: AbortSignal,
): Promise<RequestStatusResponse | null> {
  const response = await apiClient.get<RequestStatusResponse>(
    `/api/v1/user/${address}/request/${encodeURIComponent(requestId)}`,
    { signal, validateStatus: (status) => status === 200 || status === 404 },
  );
  return response.status === 404 ? null : response.data;
}
