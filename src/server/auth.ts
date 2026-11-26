import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  getStoredAdminHash,
  isSupabaseConfigured,
  setStoredAdminHashIfEmpty,
} from './store.ts';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_SESSION_SECRET;
}

export function getEnvPasscode(): string | null {
  const code = process.env.ADMIN_PASSCODE?.trim();
  return code && code.length > 0 ? code : null;
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscodeHash(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = crypto.scryptSync(passcode, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

export function signAdminToken(): string {
  const payload = {
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + 12 * 60 * 60 * 1000,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return false;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  if (!timingSafeStringEqual(signature, expectedSig)) return false;
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as { role?: string; exp?: number };
    return payload.role === 'admin' && typeof payload.exp === 'number' && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice('Bearer '.length).trim() || null;
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token || !verifyAdminToken(token)) {
    res.status(401).json({
      error: 'Permiso requerido: inicia sesión como administrador para modificar el catálogo.',
    });
    return;
  }
  next();
}

export async function getAuthStatus(req: Request) {
  const token = extractBearerToken(req);
  const authenticated = Boolean(token && verifyAdminToken(token));
  const envPasscode = getEnvPasscode();
  const storedHash = envPasscode ? null : await getStoredAdminHash();
  return {
    authenticated,
    hasEnvPasscode: Boolean(envPasscode),
    requiresFirstRunSetup: !envPasscode && !storedHash,
    storageMode: isSupabaseConfigured() ? ('supabase' as const) : ('local' as const),
  };
}

export async function verifyAdminPasscode(passcode: string): Promise<boolean> {
  const envPasscode = getEnvPasscode();
  if (envPasscode) {
    return timingSafeStringEqual(passcode, envPasscode);
  }
  const storedHash = await getStoredAdminHash();
  if (!storedHash) return false;
  return verifyPasscodeHash(passcode, storedHash);
}

export async function claimInitialAdminPasscode(passcode: string): Promise<boolean> {
  if (getEnvPasscode()) return false;
  const hash = hashPasscode(passcode);
  return setStoredAdminHashIfEmpty(hash);
}
