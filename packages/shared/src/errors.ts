/** Error codes shared by the API envelope (BLUEPRINT §10.1) and job failures (§10.4). */
export const ERROR_CODES = [
  "WALLET_INVALID",
  "WALLET_IS_MINT",
  "WALLET_LIMIT",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "NOT_ENTITLED",
  "HELIUS_UNAVAILABLE",
  "PRICE_GAP",
  "RECONCILE_FAILED",
  "INVARIANT_VIOLATION",
  "INTERNAL",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export interface ErrorEnvelope {
  error: { code: ErrorCode; message: string; details?: Record<string, unknown>; requestId?: string };
}
