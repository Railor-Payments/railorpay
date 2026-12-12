/**
 * Bridge Result Persistence
 * Stores bridge results in localStorage for recovery/retry
 */

export interface StoredBridgeResult {
  transferId: string;
  fromChain: number;
  toChain: number;
  amount: string;
  currency: 'USDC' | 'EURC' | 'USYC';
  burnTxHash?: string;
  mintTxHash?: string;
  attestation?: string;
  status: 'pending' | 'completed' | 'failed';
  mode: 'eoa' | 'circleWallets';
  timestamp: number;
  error?: {
    code: string;
    userMessage: string;
  };
}

const STORAGE_KEY_PREFIX = 'bridge_result_';
const MAX_STORED_RESULTS = 10;

/**
 * Save bridge result to localStorage
 */
export function saveBridgeResult(result: StoredBridgeResult): void {
  try {
    const key = `${STORAGE_KEY_PREFIX}${result.transferId}`;
    localStorage.setItem(key, JSON.stringify(result));
    
    // Keep only the most recent N results
    const allKeys = Object.keys(localStorage)
      .filter(k => k.startsWith(STORAGE_KEY_PREFIX))
      .sort((a, b) => {
        const resultA = JSON.parse(localStorage.getItem(a) || '{}') as StoredBridgeResult;
        const resultB = JSON.parse(localStorage.getItem(b) || '{}') as StoredBridgeResult;
        return resultB.timestamp - resultA.timestamp;
      });
    
    // Remove oldest results if we exceed the limit
    if (allKeys.length > MAX_STORED_RESULTS) {
      allKeys.slice(MAX_STORED_RESULTS).forEach(key => {
        localStorage.removeItem(key);
      });
    }
  } catch (error) {
    console.error('Failed to save bridge result to localStorage:', error);
  }
}

/**
 * Get bridge result from localStorage
 */
export function getBridgeResult(transferId: string): StoredBridgeResult | null {
  try {
    const key = `${STORAGE_KEY_PREFIX}${transferId}`;
    const stored = localStorage.getItem(key);
    if (!stored) return null;
    
    return JSON.parse(stored) as StoredBridgeResult;
  } catch (error) {
    console.error('Failed to get bridge result from localStorage:', error);
    return null;
  }
}

/**
 * Get all stored bridge results
 */
export function getAllBridgeResults(): StoredBridgeResult[] {
  try {
    const results: StoredBridgeResult[] = [];
    
    Object.keys(localStorage)
      .filter(k => k.startsWith(STORAGE_KEY_PREFIX))
      .forEach(key => {
        const stored = localStorage.getItem(key);
        if (stored) {
          try {
            results.push(JSON.parse(stored) as StoredBridgeResult);
          } catch (e) {
            // Skip invalid entries
          }
        }
      });
    
    // Sort by timestamp (newest first)
    return results.sort((a, b) => b.timestamp - a.timestamp);
  } catch (error) {
    console.error('Failed to get all bridge results from localStorage:', error);
    return [];
  }
}

/**
 * Remove bridge result from localStorage
 */
export function removeBridgeResult(transferId: string): void {
  try {
    const key = `${STORAGE_KEY_PREFIX}${transferId}`;
    localStorage.removeItem(key);
  } catch (error) {
    console.error('Failed to remove bridge result from localStorage:', error);
  }
}
