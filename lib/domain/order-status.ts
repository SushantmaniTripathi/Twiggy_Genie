import { DEFAULT_ORDER_STAGE_SECONDS, ORDER_STATUS_SEQUENCE } from './constants';

export type OrderStatus = (typeof ORDER_STATUS_SEQUENCE)[number] | 'CANCELLED';
export type StoredOrderStatus = 'PLACED' | 'CANCELLED';

export function getOrderStageSeconds(): number {
  const raw = Number(process.env.ORDER_STAGE_SECONDS);
  return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : DEFAULT_ORDER_STAGE_SECONDS;
}

export function deriveOrderStatus(
  placedAtIso: string,
  storedStatus: StoredOrderStatus,
  nowMs = Date.now(),
  stageSeconds = getOrderStageSeconds(),
): OrderStatus {
  if (storedStatus === 'CANCELLED') {
    return 'CANCELLED';
  }
  const placedMs = Date.parse(placedAtIso);
  if (!Number.isFinite(placedMs)) {
    return 'PLACED';
  }
  const step = Math.max(1, stageSeconds);
  const elapsedSeconds = Math.max(0, (nowMs - placedMs) / 1000);
  const index = Math.min(
    ORDER_STATUS_SEQUENCE.length - 1,
    Math.floor(elapsedSeconds / step),
  );
  return ORDER_STATUS_SEQUENCE[index] ?? 'PLACED';
}

export function canCancelStatus(status: OrderStatus): boolean {
  return status === 'PLACED' || status === 'ACCEPTED';
}

export interface TimelineStep {
  status: (typeof ORDER_STATUS_SEQUENCE)[number];
  reached: boolean;
  reached_at: string;
}

export function buildOrderTimeline(
  placedAtIso: string,
  storedStatus: StoredOrderStatus,
  nowMs = Date.now(),
  stageSeconds = getOrderStageSeconds(),
): TimelineStep[] {
  const placedMs = Date.parse(placedAtIso);
  const stepMs = Math.max(1, stageSeconds) * 1000;
  return ORDER_STATUS_SEQUENCE.map((status, idx) => {
    const reachedAtMs = placedMs + idx * stepMs;
    return {
      status,
      reached: storedStatus !== 'CANCELLED' && nowMs >= reachedAtMs,
      reached_at: new Date(reachedAtMs).toISOString(),
    };
  });
}