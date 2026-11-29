/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client-Side Authentication & 15-Layer Security API Service (v18.0.0)
 * Dispatches auth, SuperAdmin, and OTP verification requests to Netlify Functions backend
 * with automatic SHA-256 Proof-of-Work, Nonce Anti-Replay, Payload Sanitization,
 * Upgraded 120,000-iteration PBKDF2-SHA256, and Fail-Closed token verification.
 */

import { trackNetlifyFunctionCall } from '../utils/usageTracker';
import {
  generateSecurityRequestHeaders,
  sanitizeDeepPayload
} from '../utils/securityShield';

export interface GoogleVerifyResult {
  success: boolean;
  verifiedEmail?: string;
  googleId?: string;
  name?: string;
  picture?: string;
  isSuperAdmin?: boolean;
  sessionToken?: string;
  error?: string;
}

export interface PasswordVerifyResult {
  success: boolean;
  mustChangePassword?: boolean;
  isLegacy?: boolean;
  error?: string;
}

export interface PasswordHashResult {
  success: boolean;
  hash?: string;
  salt?: string;
  error?: string;
}

export interface SuperAdminVerifyResult {
  success: boolean;
  masterEmail?: string;
  token?: string;
  error?: string;
}

const getApiBaseUrls = (): string[] => {
  return ['/.netlify/functions/auth', '/api/auth'];
};

function constantTimeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const BANNED_DEFAULT_PASSWORDS = new Set([
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '000000',
  '111111',
  '654321',
  'password',
  'admin123'
]);

export function isBannedDefaultPassword(password: string): boolean {
  return BANNED_DEFAULT_PASSWORDS.has(String(password || '').trim().toLowerCase());
}

/**
 * Standard Web Crypto PBKDF2 Password Verification (Supports v2 120k and v1 12k)
 * SECURITY: Strictly requires PBKDF2 hash + salt. Never accepts default '123456' or missing/plaintext hashes.
 */
async function clientVerifyPassword(
  password: string,
  storedHash?: string,
  salt?: string
): Promise<PasswordVerifyResult> {
  const cleanPass = password.trim();
  if (!cleanPass) {
    return { success: false, error: 'برائے مہربانی پاس ورڈ درج کریں۔' };
  }

  if (cleanPass === '123456') {
    return {
      success: false,
      mustChangePassword: true,
      error: 'عارضی پاس ورڈ (123456) اب سیکیورٹی کی وجہ سے بند کر دیا گیا ہے۔ برائے مہربانی گوگل (Continue with Google) سے لاگ ان کر کے نیا مضبوط پاس ورڈ سیٹ کریں۔ (Default password 123456 is disabled for security. Sign in with Google to set a new strong password.)'
    };
  }

  if (!salt || !storedHash || storedHash.trim() === '123456') {
    return {
      success: false,
      error: 'اس اکاؤنٹ کا محفوظ پاس ورڈ سیٹ نہیں ہے۔ برائے مہربانی گوگل (Continue with Google) سے لاگ ان کر کے اپنا پاس ورڈ بنائیں۔ (No password configured. Please sign in with Google to set a password.)'
    };
  }

  // PBKDF2 Web Crypto Hash Verification (v2$120000$<hex> or legacy 12,000 iterations)
  try {
    let iterations = 12000;
    let targetHex = storedHash.trim();
    if (targetHex.startsWith('v2$')) {
      const parts = targetHex.split('$');
      if (parts.length !== 3) {
        return {
          success: false,
          error: 'غلط پاس ورڈ! برائے مہربانی درست پاس ورڈ درج کریں۔ (Incorrect password)'
        };
      }
      const parsedIter = parseInt(parts[1], 10);
      if (!Number.isFinite(parsedIter) || parsedIter < 10000 || parsedIter > 600000) {
        return {
          success: false,
          error: 'غلط پاس ورڈ! برائے مہربانی درست پاس ورڈ درج کریں۔ (Incorrect password)'
        };
      }
      iterations = parsedIter;
      targetHex = parts[2];
    }

    if (!/^[a-fA-F0-9]{64}$/.test(targetHex)) {
      return {
        success: false,
        error: 'غلط پاس ورڈ! برائے مہربانی درست پاس ورڈ درج کریں۔ (Incorrect password)'
      };
    }

    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(cleanPass),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    const derivedBitsUtf8 = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: enc.encode(salt),
        iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );

    const derivedHexUtf8 = Array.from(new Uint8Array(derivedBitsUtf8))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    if (constantTimeEqualStr(derivedHexUtf8.toLowerCase(), targetHex.toLowerCase())) {
      return {
        success: true,
        mustChangePassword: false,
        isLegacy: false
      };
    }

    const saltMatches = salt.match(/.{1,2}/g);
    if (saltMatches && saltMatches.length > 0) {
      const saltBuffer = new Uint8Array(saltMatches.map(byte => parseInt(byte, 16)));
      const derivedBitsHex = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBuffer,
          iterations,
          hash: 'SHA-256'
        },
        keyMaterial,
        256
      );

      const derivedHexBytes = Array.from(new Uint8Array(derivedBitsHex))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');

      if (constantTimeEqualStr(derivedHexBytes.toLowerCase(), targetHex.toLowerCase())) {
        return {
          success: true,
          mustChangePassword: false,
          isLegacy: false
        };
      }
    }

    return {
      success: false,
      error: 'غلط پاس ورڈ! برائے مہربانی درست پاس ورڈ درج کریں۔ (Incorrect password)'
    };
  } catch {
    return { success: false, error: 'پاس ورڈ کی تصدیق میں مسئلہ پیش آیا۔' };
  }
}

/**
 * Upgraded Web Crypto PBKDF2-SHA256 Password Hashing (120,000 OWASP iterations)
 */
async function clientHashPassword(password: string, minLength = 6): Promise<PasswordHashResult> {
  const cleanPass = password.trim();
  const safeMin = Math.max(4, Math.min(16, Math.floor(minLength)));
  if (cleanPass.length < safeMin) {
    return { success: false, error: `پاس ورڈ کم از کم ${safeMin} ہندسوں کا ہونا ضروری ہے۔` };
  }
  if (safeMin >= 6 && isBannedDefaultPassword(cleanPass)) {
    return {
      success: false,
      error: 'عام یا عارضی پاس ورڈ (جیسے 123456) ممنوع ہے۔ برائے مہربانی ایک نیا مضبوط پاس ورڈ بنائیں۔ (Weak/default password like 123456 is not allowed.)'
    };
  }

  try {
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const salt = Array.from(saltBytes).map(b => b.toString(16).padStart(2, '0')).join('');
    const iterations = 120000;

    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(cleanPass),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: enc.encode(salt),
        iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );

    const hashHex = Array.from(new Uint8Array(derivedBits))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    return { success: true, hash: `v2$${iterations}$${hashHex}`, salt };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to hash password' };
  }
}

/**
 * Dispatches an action to Netlify Functions with Anti-AI PoW, Nonce & Payload Sanitization.
 */
async function postToAuthFunction(payload: any, authToken?: string): Promise<any> {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host.endsWith('github.io') || window.location.protocol === 'file:') {
      return { isStaticFallback: true };
    }
  }

  const sanitizedPayload = sanitizeDeepPayload(payload);
  const actionName = typeof sanitizedPayload?.action === 'string' ? sanitizedPayload.action : 'unknown';
  const urls = getApiBaseUrls();

  for (const url of urls) {
    try {
      const powHeaders = await generateSecurityRequestHeaders(actionName);
      const bodyStr = JSON.stringify(sanitizedPayload);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...powHeaders
      };
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }
      const controller = new AbortController();
      const fetchTimer = setTimeout(() => controller.abort(), 3500);
      let res: Response;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers,
          body: bodyStr,
          signal: controller.signal
        });
      } finally {
        clearTimeout(fetchTimer);
      }

      if (res.status === 405 || res.status === 404 || res.status >= 500) {
        continue;
      }

      // Count actual Netlify Function / API execution + estimated request/response bytes
      trackNetlifyFunctionCall((bodyStr?.length || 200) + 950);

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('application/json')) {
        continue;
      }

      const data = await res.json().catch(() => null);
      if (!data || typeof data !== 'object') {
        continue;
      }

      if (res.ok && (typeof data.success === 'boolean' || typeof data.valid === 'boolean')) {
        return data;
      } else if (!res.ok && data.error) {
        return { success: false, valid: false, error: data.error };
      }
    } catch {
      // Network failure or offline; try next URL
    }
  }

  return { isStaticFallback: true };
}

export const authApi = {
  /**
   * Validates a Google ID Token on the server, or via Google's official OAuth2 TokenInfo endpoint on static hosts.
   * SECURITY: Never trusts an unverified base64-decoded JWT payload without cryptographic verification.
   */
  async verifyGoogleIdToken(idToken: string): Promise<GoogleVerifyResult> {
    if (!idToken || typeof idToken !== 'string' || idToken.trim().split('.').length !== 3) {
      return { success: false, error: 'Invalid Google ID token format.' };
    }

    try {
      const backendRes = await postToAuthFunction({
        action: 'verify-google-token',
        idToken
      });

      if (!backendRes.isStaticFallback) {
        return backendRes;
      }

      // Static host fallback: verify cryptographically against Google's official OAuth2 TokenInfo endpoint
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      let googleRes: Response;
      try {
        googleRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken.trim())}`,
          { signal: controller.signal }
        );
      } finally {
        clearTimeout(timer);
      }

      if (!googleRes.ok) {
        return { success: false, error: 'Google ID token cryptographic validation failed.' };
      }

      const data = await googleRes.json();
      const nowInSeconds = Math.floor(Date.now() / 1000);
      if (data.exp && Number(data.exp) <= nowInSeconds) {
        return { success: false, error: 'Google ID token has expired. Please sign in again.' };
      }

      const iss = String(data.iss || '');
      if (
        iss !== 'https://accounts.google.com' &&
        iss !== 'accounts.google.com' &&
        iss !== 'https://securetoken.google.com/taj-pos-sadiqabad'
      ) {
        return { success: false, error: 'Untrusted token issuer.' };
      }

      const email = String(data.email || '').toLowerCase().trim();
      const emailVerified = data.email_verified === 'true' || data.email_verified === true;
      if (!email || !emailVerified) {
        return { success: false, error: 'Google email is not verified by Google.' };
      }

      return {
        success: true,
        verifiedEmail: email,
        googleId: data.sub || data.user_id || '',
        name: data.name || '',
        picture: data.picture || ''
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to verify Google token'
      };
    }
  },

  /**
   * Validates an owner or staff password against stored hash/salt.
   * Uses native Web Crypto PBKDF2-SHA256 locally first (instant ~5ms, 0 network latency, matches clientHashPassword 100%)
   * and falls back to Netlify Function only if Web Crypto is unavailable.
   */
  async verifyOwnerPassword(
    email: string,
    password: string,
    storedHash?: string,
    salt?: string
  ): Promise<PasswordVerifyResult> {
    try {
      const localRes = await clientVerifyPassword(password, storedHash, salt);
      if (localRes.success) {
        return localRes;
      }

      // If Web Crypto is unavailable in the current browser context, try serverless verification
      if (typeof crypto === 'undefined' || !crypto.subtle) {
        const backendRes = await postToAuthFunction({
          action: 'verify-password',
          email,
          password,
          storedHash,
          salt
        });

        if (!backendRes.isStaticFallback) {
          return backendRes;
        }
      }

      return localRes;
    } catch {
      return await clientVerifyPassword(password, storedHash, salt);
    }
  },

  /**
   * Hashes a new password securely via native Web Crypto PBKDF2-SHA256 (120k OWASP iterations — 0 Netlify Function calls!)
   * Falls back to Netlify Function only on environments without Web Crypto API.
   */
  async hashPassword(password: string, options?: { minLength?: number }): Promise<PasswordHashResult> {
    const minLen = options?.minLength ?? 6;
    try {
      const localRes = await clientHashPassword(password, minLen);
      if (localRes.success && localRes.hash && localRes.salt) {
        return localRes;
      }

      if (minLen >= 6) {
        const backendRes = await postToAuthFunction({
          action: 'hash-password',
          password
        });

        if (!backendRes.isStaticFallback && backendRes.success) {
          return backendRes;
        }
      }

      return localRes;
    } catch {
      return await clientHashPassword(password, minLen);
    }
  },

  /**
   * Verifies Super Admin Master Credentials strictly via Server Core (Never hardcoded in browser)
   */
  async verifySuperAdmin(
    email: string,
    secretKey: string
  ): Promise<SuperAdminVerifyResult> {
    try {
      const backendRes = await postToAuthFunction({
        action: 'verify-super-admin',
        email,
        secretKey
      });

      if (!backendRes.isStaticFallback) {
        return backendRes;
      }

      return {
        success: false,
        error: 'Server authentication service unavailable. Super Admin login requires live Netlify Function verification.'
      };
    } catch {
      return { success: false, error: 'Super Admin verification failed' };
    }
  },

  /**
   * Updates Super Admin Master Secret Key on Server Core (Requires verified Super Admin Bearer token)
   */
  async updateSuperAdminSecret(
    newSecretKey: string,
    sessionToken: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!sessionToken) {
      return { success: false, error: 'Valid Super Admin session token required.' };
    }
    try {
      const backendRes = await postToAuthFunction(
        {
          action: 'update-super-admin-secret',
          newSecretKey
        },
        sessionToken
      );
      if (!backendRes.isStaticFallback) {
        return backendRes;
      }
      return { success: false, error: 'Server authentication service unavailable.' };
    } catch {
      return { success: false, error: 'Failed to update Super Admin secret key.' };
    }
  },

  /**
   * Verifies a 6-digit single-use OTP Challenge Token strictly on the server (Fail-Closed!)
   */
  async verifyOtpChallenge(
    email: string,
    enteredOtp: string,
    challengeToken: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!email || !enteredOtp || !challengeToken) {
      return { success: false, error: 'OTP verification requires valid email, code, and challenge token.' };
    }
    try {
      const backendRes = await postToAuthFunction({
        action: 'verify-otp-challenge',
        email,
        enteredOtp,
        challengeToken
      });
      if (!backendRes.isStaticFallback) {
        return backendRes;
      }
      return {
        success: false,
        error: 'Server OTP verification unavailable. Please connect to the internet and retry.'
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'OTP verification failed.' };
    }
  },

  /**
   * Verifies an issued session / device token strictly (Fail-Closed on invalid/expired tokens!)
   */
  async verifyDeviceToken(sessionToken: string): Promise<{ valid: boolean; claims?: any; error?: string }> {
    if (!sessionToken || typeof sessionToken !== 'string') {
      return { valid: false, error: 'Session token is required.' };
    }
    try {
      const backendRes = await postToAuthFunction({
        action: 'verify-device-token',
        sessionToken
      });

      if (!backendRes.isStaticFallback) {
        return backendRes;
      }

      return { valid: false, error: 'Unable to verify session token with server.' };
    } catch (err: any) {
      return { valid: false, error: err?.message || 'Session token verification failed.' };
    }
  }
};
