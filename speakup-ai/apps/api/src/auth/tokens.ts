import type { NextFunction, Request, Response } from 'express';
import { jwtVerify, SignJWT } from 'jose';
import type { Deps } from '../deps';
import { AppError } from '../errors';
import type { User, UserProfile } from '../generated/prisma/client';

export type Learner = User & { profile: UserProfile };

const learners = new WeakMap<Request, Learner>();

export function signToken(userId: string, secret: Uint8Array): Promise<string> {
  return new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuer('speakup').setIssuedAt().setExpirationTime('60d').sign(secret);
}

/** Every route behind this can call learnerOf(req). */
export function requireLearner({ config, db }: Pick<Deps, 'config' | 'db'>) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    const expired = new AppError(401, 'UNAUTHORIZED', 'Please sign in again.');
    if (scheme !== 'Bearer' || !token) throw expired;
    const claims = await jwtVerify(token, config.jwtSecret, { issuer: 'speakup', algorithms: ['HS256'] }).catch(() => null);
    const user = claims?.payload.sub ? await db.user.findUnique({ where: { id: claims.payload.sub }, include: { profile: true } }) : null;
    if (!user?.profile) throw expired;
    learners.set(req, user as Learner);
    next();
  };
}

export function learnerOf(req: Request): Learner {
  const learner = learners.get(req);
  if (!learner) throw new AppError(401, 'UNAUTHORIZED', 'Please sign in again.');
  return learner;
}

/** Nothing is recorded, transcribed or sent to an AI provider before the learner has agreed to it. */
export function requireConsent(req: Request, _res: Response, next: NextFunction): void {
  if (!learnerOf(req).profile.consentAt) throw new AppError(403, 'CONSENT_REQUIRED', 'Agree to recording and speech processing before you start.');
  next();
}
