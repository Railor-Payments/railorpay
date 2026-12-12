/**
 * Email Configuration Service
 * Manages platform-level email settings
 */

import { db, requireDb } from "../db.js";
import { emailConfig } from "../../shared/schema.js";
import { eq } from "drizzle-orm";

/**
 * Get global email config (singleton)
 */
export async function getEmailConfig() {
  const dbInstance = requireDb();
  const configs = await dbInstance.select().from(emailConfig).limit(1);
  
  if (configs.length === 0) {
    // Create default config
    const [newConfig] = await dbInstance
      .insert(emailConfig)
      .values({
        emailGloballyEnabled: true,
        emailTotalSentCount: 0,
        emailDailySentCount: 0,
        emailMonthlySentCount: 0,
        emailHardLimitMonthly: 3000,
      })
      .returning();
    return newConfig;
  }
  
  return configs[0];
}

/**
 * Update global email enabled status
 */
export async function setEmailGloballyEnabled(enabled: boolean) {
  const dbInstance = requireDb();
  const config = await getEmailConfig();
  
  await dbInstance
    .update(emailConfig)
    .set({
      emailGloballyEnabled: enabled,
      updatedAt: new Date(),
    })
    .where(eq(emailConfig.id, config.id));
  
  return { success: true };
}

/**
 * Get email usage statistics
 */
export async function getEmailUsageStats() {
  const config = await getEmailConfig();
  return {
    totalSent: config.emailTotalSentCount,
    dailySent: config.emailDailySentCount,
    monthlySent: config.emailMonthlySentCount,
    monthlyLimit: config.emailHardLimitMonthly,
    globallyEnabled: config.emailGloballyEnabled,
    lastDailyReset: config.lastDailyReset,
    lastMonthlyReset: config.lastMonthlyReset,
  };
}

/**
 * Update monthly hard limit
 */
export async function setEmailHardLimitMonthly(limit: number) {
  const dbInstance = requireDb();
  const config = await getEmailConfig();
  
  await dbInstance
    .update(emailConfig)
    .set({
      emailHardLimitMonthly: limit,
      updatedAt: new Date(),
    })
    .where(eq(emailConfig.id, config.id));
  
  return { success: true };
}
