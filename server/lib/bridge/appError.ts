/**
 * Application Error Types for Bridge Operations (Server-side)
 * Provides typed errors with user-friendly messages and debug details
 */

export type AppErrorCode =
  | 'UNSUPPORTED_ROUTE'
  | 'INSUFFICIENT_USDC'
  | 'INSUFFICIENT_GAS'
  | 'USER_REJECTED'
  | 'RPC_ERROR'
  | 'RPC_RATE_LIMIT'
  | 'ATTESTATION_TIMEOUT'
  | 'MINT_FAILED'
  | 'BURN_FAILED'
  | 'APPROVAL_FAILED'
  | 'NETWORK_ERROR'
  | 'UNKNOWN_ERROR';

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly userMessage: string;
  public readonly debugDetails?: any;
  public readonly cause?: Error;

  constructor(
    code: AppErrorCode,
    userMessage: string,
    options?: {
      debugDetails?: any;
      cause?: Error;
    }
  ) {
    super(userMessage);
    this.name = 'AppError';
    this.code = code;
    this.userMessage = userMessage;
    this.debugDetails = options?.debugDetails;
    this.cause = options?.cause;

    // Maintain proper stack trace
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, AppError);
    }
  }
}
