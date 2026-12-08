/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Netlify Serverless Cloud Function: auth (v18.0.0 Hardened 15-Layer Shield)
 * Endpoint: /.netlify/functions/auth (or /api/auth via redirect)
 * Enforces: Bot UA blocking, per-IP burst limiting, SHA-256 PoW + Nonce Anti-Replay,
 * Payload Firewall, Exponential Lockout, Timing Jitter, Upgraded 120k PBKDF2,
 * Single-Use OTP Verification, RS256 Google Verification & Authenticated Super Admin Controls.
 */

import {
  getClientIp,
  buildSecurityHeaders,
  verifyRequestPerimeter,
  isBlockedBotUserAgent,
  checkIpBurstLimit,
  verifyAntiBotShield,
  parseAndSanitizeBody,
  applyFailureJitter,
  checkRateLimit,
  recordFailedAttempt,
  clearRateLimit,
  hashPassword,
  verifyPassword,
  isBannedDefaultPassword,
  verifyGoogleIdToken,
  createSessionToken,
  verifySessionToken,
  verifySuperAdminCredentials,
  updateSuperAdminSecret,
  createOtpChallenge,
  verifyOtpChallenge,
  MASTER_SUPER_ADMIN_EMAILS
} from './core/authCore.js';

const ALLOWED_SUPER_ADMIN_AUTH_METHODS = new Set(['super_admin_master_key', 'google_oauth']);
const ALLOWED_SUPER_ADMIN_SCOPES = new Set(['super_admin_master', 'super_admin_google']);

function extractBearerHeader(event) {
  const headers = event?.headers || {};
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === 'authorization') {
      const val = String(v || '').trim();
      if (val.toLowerCase().startsWith('bearer ')) {
        return val.slice(7).trim();
      }
    }
  }
  return '';
}

function verifySuperAdminBearer(event) {
  // Strictly accept Authorization: Bearer header only (never trust body tokens)
  const bearerToken = extractBearerHeader(event);
  if (!bearerToken) {
    return { valid: false };
  }

  const tokenCheck = verifySessionToken(bearerToken);
  if (!tokenCheck.valid || !tokenCheck.claims) {
    return { valid: false };
  }

  const claims = tokenCheck.claims;
  const email = String(claims.email || '').toLowerCase().trim();
  if (
    claims.role !== 'super_admin' ||
    claims.isSuperAdmin !== true ||
    !ALLOWED_SUPER_ADMIN_AUTH_METHODS.has(String(claims.authMethod || '')) ||
    !ALLOWED_SUPER_ADMIN_SCOPES.has(String(claims.scope || '')) ||
    !MASTER_SUPER_ADMIN_EMAILS.includes(email)
  ) {
    return { valid: false };
  }
  return { valid: true, claims };
}

export async function handler(event) {
  const HEADERS = buildSecurityHeaders(event, 'GET, POST, OPTIONS');
  const method = (event.httpMethod || 'POST').toUpperCase();

  // 0. Perimeter Origin / Referer / Cross-Site / Content-Type Firewall
  const perimeter = verifyRequestPerimeter(event);
  if (!perimeter.allowed) {
    return {
      statusCode: perimeter.statusCode || 403,
      headers: HEADERS,
      body: JSON.stringify({ success: false, error: perimeter.error })
    };
  }

  // 1. CORS Preflight (only reached if Origin is trusted)
  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: HEADERS, body: '' };
  }

  // 2. Health check (GET) — still enforces bot UA & IP burst check
  if (method === 'GET') {
    if (isBlockedBotUserAgent(event)) {
      return {
        statusCode: 403,
        headers: HEADERS,
        body: JSON.stringify({ success: false, error: 'Automated client blocked by NH Security Shield.' })
      };
    }
    const burst = checkIpBurstLimit(getClientIp(event), 30, 60 * 1000);
    if (!burst.allowed) {
      return {
        statusCode: 429,
        headers: HEADERS,
        body: JSON.stringify({ success: false, error: burst.error })
      };
    }
    return {
      statusCode: 200,
      headers: HEADERS,
      body: JSON.stringify({
        status: 'ok',
        service: 'NH POS 15-Layer Security Shield & Auth Service',
        version: 'v18.6.2',
        time: new Date().toISOString()
      })
    };
  }

  if (method !== 'POST') {
    return {
      statusCode: 405,
      headers: HEADERS,
      body: JSON.stringify({ success: false, error: `Method ${method} not allowed. Use POST.` })
    };
  }

  const clientIp = getClientIp(event);

  // Layer 12A: Block automated vulnerability scanners & raw CLI attack bots
  if (isBlockedBotUserAgent(event)) {
    return {
      statusCode: 403,
      headers: HEADERS,
      body: JSON.stringify({ success: false, error: 'Automated client blocked by NH Security Shield.' })
    };
  }

  // Layer 11A: Global Per-IP Flood & Burst Protection
  const burstCheck = checkIpBurstLimit(clientIp, 30, 60 * 1000);
  if (!burstCheck.allowed) {
    return {
      statusCode: 429,
      headers: HEADERS,
      body: JSON.stringify({ success: false, error: burstCheck.error })
    };
  }

  // Layer 13: Payload Size, JSON, Prototype Pollution & NoSQL Operator Firewall
  const parsedBody = parseAndSanitizeBody(event, 16384);
  if (!parsedBody.ok) {
    return {
      statusCode: parsedBody.statusCode,
      headers: HEADERS,
      body: JSON.stringify({ success: false, error: parsedBody.error })
    };
  }

  try {
    const payload = parsedBody.payload;
    const action = typeof payload.action === 'string' ? payload.action.trim() : '';

    if (!action) {
      return {
        statusCode: 400,
        headers: HEADERS,
        body: JSON.stringify({ success: false, error: 'Action parameter is required.' })
      };
    }

    // Layer 12B: Anti-AI Proof-of-Work, Nonce Replay & CSRF Header Gate
    const shieldCheck = verifyAntiBotShield(event, action);
    if (!shieldCheck.valid) {
      recordFailedAttempt(`shield:${clientIp}`, 10);
      await applyFailureJitter();
      return {
        statusCode: 403,
        headers: HEADERS,
        body: JSON.stringify({ success: false, error: shieldCheck.error })
      };
    }

    switch (action) {
      // ACTION: Verify Google ID Token securely on backend
      case 'verify-google-token': {
        const rateKey = `google:${clientIp}`;
        const rateCheck = checkRateLimit(rateKey, 12, 15 * 60 * 1000);
        if (!rateCheck.allowed) {
          return {
            statusCode: 429,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: rateCheck.error })
          };
        }

        const { idToken } = payload;
        if (!idToken || typeof idToken !== 'string') {
          return {
            statusCode: 400,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: 'idToken is required' })
          };
        }

        const verifyResult = await verifyGoogleIdToken(idToken);
        if (!verifyResult.valid) {
          recordFailedAttempt(rateKey, 12);
          await applyFailureJitter();
          return {
            statusCode: 401,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: verifyResult.error })
          };
        }

        clearRateLimit(rateKey);
        const isSuperAdmin = MASTER_SUPER_ADMIN_EMAILS.includes(verifyResult.email);
        const sessionToken = createSessionToken(
          {
            email: verifyResult.email,
            googleId: verifyResult.googleId,
            role: isSuperAdmin ? 'super_admin' : 'admin',
            isSuperAdmin,
            scope: isSuperAdmin ? 'super_admin_google' : 'shop_admin',
            authMethod: 'google_oauth'
          },
          isSuperAdmin ? 12 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000
        );

        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({
            success: true,
            verifiedEmail: verifyResult.email,
            googleId: verifyResult.googleId,
            name: verifyResult.name,
            picture: verifyResult.picture,
            isSuperAdmin,
            sessionToken
          })
        };
      }

      // ACTION: Verify Owner or Staff Password
      case 'verify-password': {
        const { email, password, storedHash, salt } = payload;
        const cleanEmail = String(email || '').toLowerCase().trim();
        const accountRateKey = `pwd:${clientIp}:${cleanEmail}`;
        const ipRateKey = `pwd_ip:${clientIp}`;

        const ipCheck = checkRateLimit(ipRateKey, 15, 15 * 60 * 1000);
        if (!ipCheck.allowed) {
          return {
            statusCode: 429,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: ipCheck.error })
          };
        }

        const rateCheck = checkRateLimit(accountRateKey, 5, 15 * 60 * 1000);
        if (!rateCheck.allowed) {
          return {
            statusCode: 429,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: rateCheck.error })
          };
        }

        if (!password || typeof password !== 'string') {
          return {
            statusCode: 400,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: 'Password is required' })
          };
        }

        if (password.trim() === '123456') {
          return {
            statusCode: 401,
            headers: HEADERS,
            body: JSON.stringify({
              success: false,
              mustChangePassword: true,
              error: 'عارضی پاس ورڈ (123456) اب سیکیورٹی کی وجہ سے بند کر دیا گیا ہے۔ برائے مہربانی گوگل سے لاگ ان کر کے نیا مضبوط پاس ورڈ سیٹ کریں۔ (Default password 123456 is disabled for security. Sign in with Google to set a strong password.)'
            })
          };
        }

        if (!storedHash || typeof storedHash !== 'string' || !salt || typeof salt !== 'string') {
          return {
            statusCode: 401,
            headers: HEADERS,
            body: JSON.stringify({
              success: false,
              error: 'اس اکاؤنٹ کا محفوظ پاس ورڈ سیٹ نہیں ہے۔ برائے مہربانی گوگل (Continue with Google) سے لاگ ان کر کے نیا پاس ورڈ بنائیں۔ (No password configured. Sign in with Google to set one.)'
            })
          };
        }

        const verification = verifyPassword(password, storedHash, salt);
        if (!verification.valid) {
          recordFailedAttempt(accountRateKey, 5);
          recordFailedAttempt(ipRateKey, 15);
          await applyFailureJitter();
          return {
            statusCode: 401,
            headers: HEADERS,
            body: JSON.stringify({
              success: false,
              error: 'غلط پاس ورڈ! برائے مہربانی درست پاس ورڈ درج کریں۔ (Incorrect password)'
            })
          };
        }

        clearRateLimit(accountRateKey);

        // SECURITY GUARANTEE: verify-password receives client-supplied hash/salt and acts strictly
        // as a stateless PBKDF2 verification utility. It MUST NEVER mint session tokens or grant roles.
        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({
            success: true,
            mustChangePassword: Boolean(verification.mustChangePassword),
            isLegacy: Boolean(verification.isLegacy)
          })
        };
      }

      // ACTION: Hash a new password with 120,000-iteration PBKDF2-SHA256
      case 'hash-password': {
        const rateKey = `hash:${clientIp}`;
        const rateCheck = checkRateLimit(rateKey, 20, 15 * 60 * 1000);
        if (!rateCheck.allowed) {
          return {
            statusCode: 429,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: rateCheck.error })
          };
        }

        const { password } = payload;
        if (!password || typeof password !== 'string' || password.trim().length < 6 || password.trim().length > 128) {
          return {
            statusCode: 400,
            headers: HEADERS,
            body: JSON.stringify({
              success: false,
              error: 'Password must be between 6 and 128 characters long'
            })
          };
        }

        if (isBannedDefaultPassword(password)) {
          return {
            statusCode: 400,
            headers: HEADERS,
            body: JSON.stringify({
              success: false,
              error: 'عام یا عارضی پاس ورڈ (جیسے 123456) ممنوع ہے۔ برائے مہربانی ایک مضبوط پاس ورڈ منتخب کریں۔ (Weak/default password like 123456 is not allowed.)'
            })
          };
        }

        const { hash, salt } = hashPassword(password.trim());
        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({ success: true, hash, salt })
        };
      }

      // ACTION: Verify Super Admin Master Credentials on Server
      case 'verify-super-admin': {
        const { email, secretKey } = payload;
        const rateKey = `superadmin:${clientIp}:${String(email || '').toLowerCase().trim()}`;
        const ipRateKey = `superadmin_ip:${clientIp}`;

        const ipCheck = checkRateLimit(ipRateKey, 8, 30 * 60 * 1000);
        if (!ipCheck.allowed) {
          return {
            statusCode: 429,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: ipCheck.error })
          };
        }

        const rateCheck = checkRateLimit(rateKey, 5, 15 * 60 * 1000);
        if (!rateCheck.allowed) {
          return {
            statusCode: 429,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: rateCheck.error })
          };
        }

        const verifyRes = verifySuperAdminCredentials(email, secretKey);
        if (!verifyRes.valid) {
          recordFailedAttempt(rateKey, 5);
          recordFailedAttempt(ipRateKey, 8);
          await applyFailureJitter();
          return {
            statusCode: 401,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: verifyRes.error })
          };
        }

        clearRateLimit(rateKey);
        clearRateLimit(ipRateKey);
        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({
            success: true,
            masterEmail: verifyRes.masterEmail,
            token: verifyRes.token
          })
        };
      }

      // ACTION: Update Super Admin Secret Key on Server (Requires verified Super Admin Bearer token)
      case 'update-super-admin-secret': {
        const updateRateKey = `sa_secret_update:${clientIp}`;
        const rateCheck = checkRateLimit(updateRateKey, 5, 30 * 60 * 1000);
        if (!rateCheck.allowed) {
          return {
            statusCode: 429,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: rateCheck.error })
          };
        }

        const authCheck = verifySuperAdminBearer(event);
        if (!authCheck.valid) {
          recordFailedAttempt(updateRateKey, 5);
          await applyFailureJitter();
          return {
            statusCode: 403,
            headers: HEADERS,
            body: JSON.stringify({
              success: false,
              error: 'Unauthorized: Valid Super Admin Bearer token required.'
            })
          };
        }

        const { newSecretKey } = payload;
        const res = updateSuperAdminSecret(newSecretKey);
        if (res.valid) {
          clearRateLimit(updateRateKey);
        }
        return {
          statusCode: res.valid ? 200 : 400,
          headers: HEADERS,
          body: JSON.stringify({ success: res.valid, error: res.error })
        };
      }

      // ACTION: Create Server-Signed OTP Challenge (Strictly restricted to Super Admin diagnostic sandbox email;
      // real user OTP challenges are generated & emailed exclusively inside send-otp.js)
      case 'create-otp-challenge': {
        const mintRateKey = `otp_mint:${clientIp}`;
        const rateCheck = checkRateLimit(mintRateKey, 10, 15 * 60 * 1000);
        if (!rateCheck.allowed) {
          return {
            statusCode: 429,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: rateCheck.error })
          };
        }

        const authCheck = verifySuperAdminBearer(event);
        if (!authCheck.valid) {
          recordFailedAttempt(mintRateKey, 10);
          await applyFailureJitter();
          return {
            statusCode: 403,
            headers: HEADERS,
            body: JSON.stringify({
              success: false,
              error: 'Unauthorized: Direct OTP challenge minting is restricted to server dispatch.'
            })
          };
        }

        const cleanDiagnosticEmail = String(payload.email || '').trim().toLowerCase();
        const cleanOtp = String(payload.otp || '').trim();
        if (cleanDiagnosticEmail !== 'verify@nhpos.com' || !/^\d{6}$/.test(cleanOtp)) {
          return {
            statusCode: 400,
            headers: HEADERS,
            body: JSON.stringify({
              success: false,
              error: 'Diagnostic OTP minting is restricted strictly to the sandbox verification address with a 6-digit code.'
            })
          };
        }

        const challengeToken = createOtpChallenge(cleanDiagnosticEmail, cleanOtp, 2 * 60 * 1000);
        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({ success: true, challengeToken })
        };
      }

      // ACTION: Verify Server-Signed Single-Use OTP Challenge (Brute-Force Protected)
      case 'verify-otp-challenge': {
        const { email, enteredOtp, challengeToken } = payload;
        const otpRateKey = `otp_verify:${clientIp}:${String(email || '').toLowerCase().trim()}`;
        const rateCheck = checkRateLimit(otpRateKey, 5, 15 * 60 * 1000);
        if (!rateCheck.allowed) {
          return {
            statusCode: 429,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: rateCheck.error })
          };
        }

        const res = verifyOtpChallenge(email, enteredOtp, challengeToken);
        if (!res.valid) {
          recordFailedAttempt(otpRateKey, 5);
          await applyFailureJitter();
          return {
            statusCode: 401,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: res.error })
          };
        }

        clearRateLimit(otpRateKey);
        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({ success: true })
        };
      }

      // ACTION: Verify an existing device session token (Rate-limited & jittered on invalid token)
      case 'verify-device-token': {
        const tokenRateKey = `token_verify:${clientIp}`;
        const rateCheck = checkRateLimit(tokenRateKey, 30, 15 * 60 * 1000);
        if (!rateCheck.allowed) {
          return {
            statusCode: 429,
            headers: HEADERS,
            body: JSON.stringify({ success: false, valid: false, error: rateCheck.error })
          };
        }

        const { sessionToken } = payload;
        if (!sessionToken || typeof sessionToken !== 'string') {
          return {
            statusCode: 400,
            headers: HEADERS,
            body: JSON.stringify({ success: false, valid: false, error: 'sessionToken is required' })
          };
        }

        const result = verifySessionToken(sessionToken);
        if (!result.valid) {
          recordFailedAttempt(tokenRateKey, 30);
          await applyFailureJitter();
        }
        return {
          statusCode: result.valid ? 200 : 401,
          headers: HEADERS,
          body: JSON.stringify(result)
        };
      }

      default:
        return {
          statusCode: 400,
          headers: HEADERS,
          body: JSON.stringify({ success: false, error: 'Unknown authentication action.' })
        };
    }
  } catch (err) {
    console.error('Serverless auth function error:', err?.message || err);
    return {
      statusCode: 500,
      headers: HEADERS,
      body: JSON.stringify({ success: false, error: 'Internal authentication error' })
    };
  }
}
