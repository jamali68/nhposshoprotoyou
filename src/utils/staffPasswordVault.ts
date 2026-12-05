/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shop-Admin-Only AES-256-GCM Staff Password Vault
 * - Allows the authenticated Store Admin to view/reveal a staff member's password in
 *   Staff Management (so forgotten staff passwords don't require resetting every time).
 * - Never stored in `staff_directory` (which remains strictly 120k PBKDF2-SHA256 one-way hashed).
 * - Stored only as AES-256-GCM ciphertext (`passwordCipher`) inside shop-scoped `staff_accounts`.
 */

const VAULT_DOMAIN_PEPPER = 'NH_POS_ADMIN_STAFF_VAULT_V18_AES256_GCM';

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

const hexToBytes = (hex: string): Uint8Array => {
  const clean = hex.trim();
  if (clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
};

const vaultKeyPromiseCache = new Map<string, Promise<CryptoKey>>();

function deriveShopAdminVaultKey(shopId: string): Promise<CryptoKey> {
  const normalizedShop = (shopId || 'default_shop').trim();
  const cached = vaultKeyPromiseCache.get(normalizedShop);
  if (cached) return cached;

  const keyPromise = (async () => {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(`${VAULT_DOMAIN_PEPPER}::${normalizedShop}`),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: enc.encode(`nh-pos-shop-vault-salt::${normalizedShop}`),
        iterations: 25000,
        hash: 'SHA-256'
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  })().catch((err) => {
    vaultKeyPromiseCache.delete(normalizedShop);
    throw err;
  });

  vaultKeyPromiseCache.set(normalizedShop, keyPromise);
  return keyPromise;
}

/**
 * Encrypts a staff password with AES-256-GCM bound to the shop's `shopId`.
 * Output format: `v1:<24-char-iv-hex>:<cipher-hex>`
 */
export async function encryptStaffPasswordForAdmin(
  plainPassword: string,
  shopId?: string | null
): Promise<string> {
  const clean = (plainPassword || '').trim();
  if (!clean) return '';
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return '';
    const key = await deriveShopAdminVaultKey(shopId || 'default');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(clean);
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      encoded as unknown as BufferSource
    );
    return `v1:${bytesToHex(iv)}:${bytesToHex(new Uint8Array(cipherBuf))}`;
  } catch {
    return '';
  }
}

/**
 * Decrypts a `passwordCipher` string back to the staff password for the authenticated Store Admin.
 */
export async function decryptStaffPasswordForAdmin(
  cipherPayload: string | undefined | null,
  shopId?: string | null
): Promise<string> {
  if (!cipherPayload || typeof cipherPayload !== 'string') return '';
  const trimmed = cipherPayload.trim();
  if (!trimmed.startsWith('v1:')) return '';

  const parts = trimmed.split(':');
  if (parts.length !== 3) return '';
  const [, ivHex, cipherHex] = parts;

  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return '';
    const iv = hexToBytes(ivHex);
    const cipherBytes = hexToBytes(cipherHex);
    if (iv.length !== 12 || cipherBytes.length === 0) return '';

    for (const candidateShopId of [shopId || 'default', 'default']) {
      try {
        const key = await deriveShopAdminVaultKey(candidateShopId);
        const plainBuf = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: iv as unknown as BufferSource },
          key,
          cipherBytes as unknown as BufferSource
        );
        const decoded = new TextDecoder().decode(plainBuf);
        if (decoded) return decoded;
      } catch {
        // Try fallback shopId candidate
      }
    }
    return '';
  } catch {
    return '';
  }
}
