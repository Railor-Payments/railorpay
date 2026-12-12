/**
 * Premium Usage Tracking Service
 * Tracks premium feature usage for analytics
 */

import { db, requireDb } from "../db.js";
import { premiumUsageLogs } from "../../shared/schema.js";
import { eq, and, gte } from "drizzle-orm";

export type PremiumFeatureType = "qr_branding" | "upi_access" | "analytics" | "fee_savings";

/**
 * Log premium feature usage
 */
export async function logPremiumUsage(
  merchantId: string,
  featureType: PremiumFeatureType,
  metadata?: Record<string, any>
): Promise<void> {
  const dbInstance = requireDb();

  await dbInstance.insert(premiumUsageLogs).values({
    merchantId,
    featureType,
    usageCount: 1,
    metadata: metadata ? JSON.stringify(metadata) : null,
  });
}

/**
 * Get premium usage statistics for a merchant
 */
export async function getPremiumUsageStats(
  merchantId: string,
  days: number = 30
): Promise<{
  totalUsage: number;
  byFeature: Record<string, number>;
  recentUsage: Array<{
    date: string;
    featureType: string;
    count: number;
  }>;
}> {
  const dbInstance = requireDb();
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(startDate.getDate() - days);

  const logs = await dbInstance
    .select()
    .from(premiumUsageLogs)
    .where(
      and(
        eq(premiumUsageLogs.merchantId, merchantId),
        gte(premiumUsageLogs.createdAt, startDate)
      )
    );

  const totalUsage = logs.reduce((sum, log) => sum + log.usageCount, 0);
  
  const byFeature: Record<string, number> = {};
  logs.forEach((log) => {
    byFeature[log.featureType] = (byFeature[log.featureType] || 0) + log.usageCount;
  });

  // Group by date
  const usageByDate: Record<string, Record<string, number>> = {};
  logs.forEach((log) => {
    const date = new Date(log.createdAt).toISOString().split("T")[0];
    if (!usageByDate[date]) {
      usageByDate[date] = {};
    }
    usageByDate[date][log.featureType] = (usageByDate[date][log.featureType] || 0) + log.usageCount;
  });

  const recentUsage = Object.entries(usageByDate)
    .map(([date, features]) => ({
      date,
      features,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((entry) =>
      Object.entries(entry.features).map(([featureType, count]) => ({
        date: entry.date,
        featureType,
        count,
      }))
    );

  return {
    totalUsage,
    byFeature,
    recentUsage,
  };
}
