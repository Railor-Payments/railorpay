/**
 * Referral Tier System
 * 
 * Defines tier levels and provides utility functions for tier calculation
 */

export interface ReferralTier {
    name: string;
    minReferrals: number;
    badge: string;
    color: string;
    gradient: string;
}

export const REFERRAL_TIERS: ReferralTier[] = [
    {
        name: "Leader",
        minReferrals: 5,
        badge: "🥉",
        color: "#CD7F32",
        gradient: "from-amber-600 to-amber-800"
    },
    {
        name: "Master",
        minReferrals: 10,
        badge: "🥈",
        color: "#C0C0C0",
        gradient: "from-gray-400 to-gray-600"
    },
    {
        name: "Professor",
        minReferrals: 20,
        badge: "🥇",
        color: "#FFD700",
        gradient: "from-yellow-400 to-yellow-600"
    },
    {
        name: "Titan",
        minReferrals: 50,
        badge: "👑",
        color: "#9333EA",
        gradient: "from-purple-600 to-purple-800"
    },
];

/**
 * Get the current tier based on referral count
 */
export function getTierFromCount(count: number): ReferralTier | null {
    for (let i = REFERRAL_TIERS.length - 1; i >= 0; i--) {
        if (count >= REFERRAL_TIERS[i].minReferrals) {
            return REFERRAL_TIERS[i];
        }
    }
    return null; // No tier yet
}

/**
 * Get the next tier to achieve
 */
export function getNextTier(currentCount: number): ReferralTier | null {
    for (const tier of REFERRAL_TIERS) {
        if (currentCount < tier.minReferrals) {
            return tier;
        }
    }
    return null; // Already at max tier
}

/**
 * Calculate progress percentage to next tier
 */
export function getProgressToNextTier(currentCount: number): number {
    const currentTier = getTierFromCount(currentCount);
    const nextTier = getNextTier(currentCount);

    if (!nextTier) return 100; // Max tier reached

    const previousMin = currentTier?.minReferrals || 0;
    const range = nextTier.minReferrals - previousMin;
    const progress = currentCount - previousMin;

    return Math.min(100, Math.round((progress / range) * 100));
}

/**
 * Get referrals needed for next tier
 */
export function getReferralsToNextTier(currentCount: number): number {
    const nextTier = getNextTier(currentCount);
    if (!nextTier) return 0;
    return nextTier.minReferrals - currentCount;
}
