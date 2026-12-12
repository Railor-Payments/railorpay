/**
 * Human-Readable Error Message Mapping
 * Maps technical errors to user-friendly messages
 * NO changes to core error objects - mapping in UI layer only
 */

export interface ErrorMapping {
  pattern: RegExp | string;
  message: string;
  category: 'network' | 'payment' | 'wallet' | 'bridge' | 'upi' | 'unknown';
}

/**
 * Error message mappings
 */
const ERROR_MAPPINGS: ErrorMapping[] = [
  // UPI Errors
  {
    pattern: /upi|UPI/i,
    message: "UPI bank timeout",
    category: 'upi',
  },
  {
    pattern: /upi.*timeout|timeout.*upi/i,
    message: "UPI bank timeout - please try again",
    category: 'upi',
  },
  {
    pattern: /upi.*reject|reject.*upi/i,
    message: "UPI payment was rejected",
    category: 'upi',
  },
  
  // Wallet Errors
  {
    pattern: /wallet.*reject|reject.*wallet|user.*reject/i,
    message: "Wallet rejected transaction",
    category: 'wallet',
  },
  {
    pattern: /insufficient.*fund|not.*enough.*balance/i,
    message: "Insufficient wallet balance",
    category: 'wallet',
  },
  {
    pattern: /wallet.*not.*connect|connect.*wallet/i,
    message: "Please connect your wallet",
    category: 'wallet',
  },
  
  // Bridge Errors
  {
    pattern: /bridge.*liquidity|liquidity.*unavailable|bridge.*unavailable/i,
    message: "Bridge liquidity unavailable - please retry",
    category: 'bridge',
  },
  {
    pattern: /cctp.*fail|cctp.*error/i,
    message: "Bridge transfer failed - please retry",
    category: 'bridge',
  },
  {
    pattern: /bridge.*timeout|timeout.*bridge/i,
    message: "Bridge transfer timeout - please retry",
    category: 'bridge',
  },
  
  // Network Errors
  {
    pattern: /rpc.*endpoint|rpc.*error|network.*error|connection.*fail/i,
    message: "Network connection error - please check your connection",
    category: 'network',
  },
  {
    pattern: /timeout|timed.*out/i,
    message: "Request timeout - please try again",
    category: 'network',
  },
  
  // Payment Errors
  {
    pattern: /underpayment|insufficient.*amount/i,
    message: "Payment amount is less than required",
    category: 'payment',
  },
  {
    pattern: /payment.*expired|expired.*payment/i,
    message: "Payment link has expired",
    category: 'payment',
  },
  {
    pattern: /payment.*failed|transaction.*failed/i,
    message: "Payment failed - please try again",
    category: 'payment',
  },
  {
    pattern: /unsupported.*asset|asset.*not.*support/i,
    message: "This payment method is not supported",
    category: 'payment',
  },
];

/**
 * Map technical error to human-readable message
 */
export function getHumanReadableError(error: Error | string | unknown): string {
  const errorString = error instanceof Error 
    ? error.message 
    : typeof error === 'string' 
    ? error 
    : String(error);
  
  if (!errorString) {
    return "An unexpected error occurred";
  }
  
  // Find matching pattern (case-insensitive)
  const normalizedError = errorString.toLowerCase();
  
  for (const mapping of ERROR_MAPPINGS) {
    const pattern = typeof mapping.pattern === 'string' 
      ? new RegExp(mapping.pattern, 'i')
      : mapping.pattern;
    
    if (pattern.test(normalizedError)) {
      return mapping.message;
    }
  }
  
  // Default fallback
  return errorString.length > 100 
    ? `${errorString.substring(0, 100)}...` 
    : errorString;
}

/**
 * Get error category for styling
 */
export function getErrorCategory(error: Error | string | unknown): ErrorMapping['category'] {
  const errorString = error instanceof Error 
    ? error.message 
    : typeof error === 'string' 
    ? error 
    : String(error);
  
  if (!errorString) {
    return 'unknown';
  }
  
  const normalizedError = errorString.toLowerCase();
  
  for (const mapping of ERROR_MAPPINGS) {
    const pattern = typeof mapping.pattern === 'string' 
      ? new RegExp(mapping.pattern, 'i')
      : mapping.pattern;
    
    if (pattern.test(normalizedError)) {
      return mapping.category;
    }
  }
  
  return 'unknown';
}
