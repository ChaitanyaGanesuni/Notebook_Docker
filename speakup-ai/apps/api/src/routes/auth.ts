import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { AuthDto, StatusDto } from '@speakup/shared';
import { hashPassword, sameSecret, verifyPassword } from '../auth/passwords';
import { signToken, type Learner } from '../auth/tokens';
import type { Deps } from '../deps';
import { AppError } from '../errors';
import { Prisma } from '../generated/prisma/client';
import { toMe } from '../services/mappers';

const email = z.email().max(254).transform((e) => e.toLowerCase());
const Register = z.object({ email, password: z.string().min(10, 'Use at least 10 characters').max(200), displayName: z.string().trim().min(1).max(60) });
const Login = z.object({ email, password: z.string().max(200) });
const Personal = z.object({ accessCode: z.string().max(200).optional() });

/** Compared against when the account does not exist, so both cases take the same time. */
const DUMMY = hashPassword('not a real password');

export function authRoutes({ config, db }: Deps, limit: RequestHandler): Router {
  const r = Router();
  const session = async (user: Learner): Promise<AuthDto> => ({ token: await signToken(user.id, config.jwtSecret), me: toMe(user) });
  const only = (mode: 'personal' | 'accounts') => {
    if (config.AUTH_MODE !== mode) throw new AppError(403, 'FORBIDDEN', mode === 'personal' ? 'This server uses accounts. Sign in with your email.' : 'This server is in personal mode.');
  };

  r.get('/status', (_req, res) => {
    res.json({ version: '1.0.0', authMode: config.AUTH_MODE, needsAccessCode: config.AUTH_MODE === 'personal' && !!config.PERSONAL_ACCESS_CODE } satisfies StatusDto);
  });

  r.post('/auth/personal', limit, async (req, res) => {
    only('personal');
    const { accessCode } = Personal.parse(req.body ?? {});
    if (config.PERSONAL_ACCESS_CODE && !sameSecret(accessCode ?? '', config.PERSONAL_ACCESS_CODE)) throw new AppError(401, 'UNAUTHORIZED', 'That access code is not right.');
    const existing = await db.user.findFirst({ where: { isPersonal: true }, include: { profile: true } });
    const user = existing ?? (await db.user.create({ data: { isPersonal: true, displayName: config.PERSONAL_NAME, profile: { create: {} } }, include: { profile: true } }));
    res.json(await session(user as Learner));
  });

  r.post('/auth/register', limit, async (req, res) => {
    only('accounts');
    const body = Register.parse(req.body);
    try {
      const user = await db.user.create({ data: { email: body.email, passwordHash: await hashPassword(body.password), displayName: body.displayName, profile: { create: {} } }, include: { profile: true } });
      res.status(201).json(await session(user as Learner));
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw new AppError(409, 'CONFLICT', 'An account with that email already exists.');
      throw err;
    }
  });

  r.post('/auth/login', limit, async (req, res) => {
    only('accounts');
    const body = Login.parse(req.body);
    const user = await db.user.findUnique({ where: { email: body.email }, include: { profile: true } });
    const ok = await verifyPassword(body.password, user?.passwordHash ?? (await DUMMY));
    if (!ok || !user?.profile) throw new AppError(401, 'UNAUTHORIZED', 'That email and password do not match.');
    res.json(await session(user as Learner));
  });
  return r;
}
