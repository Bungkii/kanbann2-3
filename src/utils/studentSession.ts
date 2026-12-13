/**
 * studentSession.ts
 *
 * Pure session token utilities — NO Node.js fs, NO next/headers.
 * Safe to import from both Server Components and Client-side bundles.
 *
 * For cookie-setting functions (setStudentSessionCookies, clearStudentSessionCookies,
 * getCurrentStudentSession), import from @/utils/studentAuth instead.
 */

import crypto from 'crypto';
import { StudentRole } from './studentTypes';

// The old hard-coded fallback secret is public in the repository, so anyone could
// forge a SuperAdmin cookie with it. Resolution order:
//   1. STUDENT_SESSION_SECRET (recommended)
//   2. A key derived from SUPABASE_SERVICE_ROLE_KEY (server-only, never public)
//   3. The old fallback, in development only
const LEGACY_PUBLIC_SECRET = 'primja_super_secret_session_key_2026_m23';
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (matches cookie maxAge)

function resolveSessionSecret(): string | null {
  const explicit = process.env.STUDENT_SESSION_SECRET;
  if (explicit && explicit !== LEGACY_PUBLIC_SECRET) return explicit;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (serviceKey) {
    return crypto.createHmac('sha256', serviceKey).update('primja_student_session_v2').digest('hex');
  }
  if (process.env.NODE_ENV !== 'production') return LEGACY_PUBLIC_SECRET;
  return null;
}

let cachedSecret: string | null | undefined;
function getSessionSecret(): string {
  if (cachedSecret === undefined) cachedSecret = resolveSessionSecret();
  if (!cachedSecret) {
    throw new Error(
      'STUDENT_SESSION_SECRET (or SUPABASE_SERVICE_ROLE_KEY) must be set in production to sign student sessions.'
    );
  }
  return cachedSecret;
}

export interface StudentSessionPayload {
  student_id: string;
  student_no: number;
  prefix: string;
  first_name: string;
  last_name: string;
  nickname: string;
  full_name: string;
  role: StudentRole;
  is_first_login: boolean;
  logged_in_at: number;
}

function signPayload(data: string): string {
  return crypto.createHmac('sha256', getSessionSecret()).update(data).digest('hex');
}

/**
 * Serializes and signs a session payload into a compact token string.
 */
export function createSessionToken(payload: StudentSessionPayload): string {
  const jsonStr = JSON.stringify(payload);
  const base64Data = Buffer.from(jsonStr, 'utf-8').toString('base64');
  const signature = signPayload(base64Data);
  return `${base64Data}.${signature}`;
}

/**
 * Verifies and decodes a session token.
 * Returns null if the token is invalid or tampered.
 */
export function verifySessionToken(token: string): StudentSessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [base64Data, signature] = parts;
    const expectedSignature = signPayload(base64Data);
    const a = Buffer.from(signature, 'utf-8');
    const b = Buffer.from(expectedSignature, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const jsonStr = Buffer.from(base64Data, 'base64').toString('utf-8');
    const payload = JSON.parse(jsonStr) as StudentSessionPayload;
    if (!payload || typeof payload.student_id !== 'string' || !payload.student_id) return null;
    // Reject expired tokens: the cookie maxAge alone does not stop a replayed token.
    if (typeof payload.logged_in_at !== 'number' || Date.now() - payload.logged_in_at > SESSION_MAX_AGE_MS) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * Reads the student session from any cookie-store-like object.
 * Works inside middleware, supabase/server.ts, and other server contexts.
 * Does NOT call next/headers itself.
 */
export function getStudentSessionFromCookies(
  cookieStore: { get?: (name: string) => { value: string } | undefined }
): StudentSessionPayload | null {
  try {
    const token =
      typeof cookieStore?.get === 'function'
        ? cookieStore.get('primja_session')?.value
        : null;
    if (!token) return null;
    return verifySessionToken(token);
  } catch {
    return null;
  }
}
