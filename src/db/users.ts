import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, fullName?: string) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      if (current.lastActiveDate !== today) {
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        const nextStreak =
          current.lastActiveDate === yesterday ? Math.max(1, current.streakDays) + 1 : 1;
        const [updated] = await db
          .update(users)
          .set({
            email: email || current.email,
            lastActiveDate: today,
            streakDays: nextStreak,
            updatedAt: new Date(),
          })
          .where(eq(users.uid, uid))
          .returning();
        return updated;
      }
      return current;
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        fullName: fullName || '',
        streakDays: 1,
        lastActiveDate: today,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database error in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}
