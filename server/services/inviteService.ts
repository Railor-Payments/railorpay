/**
 * Invite Code Service
 * Handles invite code cleanup and maintenance
 */

import { db } from "../db.js";
import { inviteCodes } from "../../shared/schema.js";
import { and, eq, lt, isNull } from "drizzle-orm";

/**
 * Cleanup old unused invite codes
 * Expires invite codes older than 90 days that haven't been used
 */
export async function cleanupOldInviteCodes(): Promise<void> {
  if (!db) {
    console.warn("Database not configured, skipping invite code cleanup");
    return;
  }

  try {
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    // Find unused invite codes older than 90 days
    const oldInvites = await db
      .select()
      .from(inviteCodes)
      .where(
        and(
          isNull(inviteCodes.usedAt),
          isNull(inviteCodes.usedByUserId),
          lt(inviteCodes.createdAt, ninetyDaysAgo)
        )
      );

    // Expire them
    for (const invite of oldInvites) {
      await db
        .update(inviteCodes)
        .set({ expiresAt: new Date() })
        .where(eq(inviteCodes.id, invite.id));
    }

    if (oldInvites.length > 0) {
      console.log(`Cleaned up ${oldInvites.length} old unused invite codes`);
    }
  } catch (error) {
    console.error("Error cleaning up old invite codes:", error);
  }
}

/**
 * Start weekly cleanup job
 * Runs every 7 days to clean up old unused invite codes
 */
export function startInviteCleanupJob(): void {
  // Run immediately on startup
  cleanupOldInviteCodes().catch(console.error);

  // Then run every 7 days (604800000 ms)
  setInterval(() => {
    cleanupOldInviteCodes().catch(console.error);
  }, 7 * 24 * 60 * 60 * 1000);

  console.log("Invite code cleanup job started (runs every 7 days)");
}
