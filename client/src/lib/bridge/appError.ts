/**
 * Application Error Types for Bridge Operations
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

/**
 * Normalize various error types into AppError
 */
export function normalizeBridgeError(error: unknown, context?: { fromChain?: string; toChain?: string }): AppError {
  // If already an AppError, return as-is
  if (error instanceof AppError) {
    return error;
  }

  // Handle Error objects
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    const errorString = String(error);

    // User rejection
    if (
      message.includes('user rejected') ||
      message.includes('user denied') ||
      message.includes('user cancelled') ||
      message.includes('rejected') ||
      message.includes('denied transaction') ||
      errorString.includes('4001') ||
      error.name === 'UserRejectedRequestError'
    ) {
      return new AppError('USER_REJECTED', 'Transaction cancelled in wallet.', {
        cause: error,
        debugDetails: { originalMessage: error.message },
      });
    }

    // Insufficient balance
    if (
      message.includes('insufficient funds') ||
      message.includes('insufficient balance') ||
      message.includes('balance too low') ||
      message.includes('execution reverted')
    ) {
      // Try to determine if it's gas or USDC
      if (
        message.includes('gas') ||
        message.includes('fee') ||
        message.includes('0x' + '0'.repeat(39) + '1') // Common gas error code
      ) {
        const chainName = context?.fromChain || 'source chain';
        return new AppError(
          'INSUFFICIENT_GAS',
          `Not enough USDC to pay gas on ${chainName}. Add a small amount of USDC for fees.`,
          {
            cause: error,
            debugDetails: { originalMessage: error.message, chain: context?.fromChain },
          }
        );
      }

      const chainName = context?.fromChain || 'source chain';
      return new AppError('INSUFFICIENT_USDC', `Insufficient USDC balance on ${chainName}.`, {
        cause: error,
        debugDetails: { originalMessage: error.message, chain: context?.fromChain },
      });
    }

    // RPC errors
    if (message.includes('rate limit') || message.includes('429') || errorString.includes('429')) {
      return new AppError(
        'RPC_RATE_LIMIT',
        'RPC is rate-limiting. Switch to Alchemy/QuickNode or retry.',
        {
          cause: error,
          debugDetails: { originalMessage: error.message },
        }
      );
    }

    if (
      message.includes('network') ||
      message.includes('connection') ||
      message.includes('timeout') ||
      message.includes('fetch failed')
    ) {
      return new AppError('NETWORK_ERROR', 'Network error. Please check your connection and retry.', {
        cause: error,
        debugDetails: { originalMessage: error.message },
      });
    }

    // Contract revert errors
    if (message.includes('execution reverted') || message.includes('revert')) {
      // Check for specific revert reasons
      if (message.includes('unsupported') || message.includes('not supported')) {
        const fromChain = context?.fromChain || 'source';
        const toChain = context?.toChain || 'destination';
        return new AppError(
          'UNSUPPORTED_ROUTE',
          `Arc outbound CCTP burn isn't supported via EOA. Configure Circle Wallets bridging (server-side) to enable ${fromChain} → ${toChain} on testnet.`,
          {
            cause: error,
            debugDetails: { originalMessage: error.message, fromChain, toChain },
          }
        );
      }

      // Generic revert
      return new AppError('BURN_FAILED', `Transaction failed: ${error.message}`, {
        cause: error,
        debugDetails: { originalMessage: error.message },
      });
    }

    // Attestation timeout
    if (message.includes('attestation') && (message.includes('timeout') || message.includes('time out'))) {
      return new AppError(
        'ATTESTATION_TIMEOUT',
        'Circle attestation is taking longer than expected. You can retry without reburning.',
        {
          cause: error,
          debugDetails: { originalMessage: error.message },
        }
      );
    }

    // Mint failure
    if (message.includes('mint') && (message.includes('failed') || message.includes('revert'))) {
      return new AppError(
        'MINT_FAILED',
        'Mint failed on destination. You can retry mint using saved attestation.',
        {
          cause: error,
          debugDetails: { originalMessage: error.message },
        }
      );
    }

    // Generic error
    return new AppError('UNKNOWN_ERROR', error.message || 'An unexpected error occurred.', {
      cause: error,
      debugDetails: { originalMessage: error.message },
    });
  }

  // Handle string errors
  if (typeof error === 'string') {
    return new AppError('UNKNOWN_ERROR', error, {
      debugDetails: { originalError: error },
    });
  }

  // Unknown error type
  return new AppError('UNKNOWN_ERROR', 'An unexpected error occurred.', {
    debugDetails: { originalError: error },
  });
}

/**
 * Check if error is a retryable error (user can retry the operation)
 */
export function isRetryableError(error: AppError): boolean {
  return ['RPC_ERROR', 'RPC_RATE_LIMIT', 'NETWORK_ERROR', 'ATTESTATION_TIMEOUT', 'MINT_FAILED'].includes(
    error.code
  );
}

/**
 * Check if error indicates unsupported route
 */
export function isUnsupportedRouteError(error: AppError): boolean {
  return error.code === 'UNSUPPORTED_ROUTE';
}
