import { NextFunction, Request, Response } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { getOrCreateUser } from '../db/users.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: string;
  institution: string;
  university: string;
  degree: string;
  department: string;
  academicYear: string;
  semester: string;
  examType: string;
  dailyGoalMinutes: number;
  streakDays: number;
  lastActiveDate: string | null;
  onboardingCompleted: boolean;
  themePreference: string;
  gamificationEnabled: boolean;
  xpPoints: number;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.split('Bearer ')[1];
  let decodedToken: DecodedIdToken;
  try {
    decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }

  try {
    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email || '',
      decodedToken.name || ''
    );
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Database user sync error in requireAuth:', error);
    return res.status(503).json({
      error: 'Database temporarily unavailable. Please try again in a moment.',
    });
  }
};
