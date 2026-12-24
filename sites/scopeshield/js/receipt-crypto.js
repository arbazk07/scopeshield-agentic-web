// Web Crypto SHA-256 canonical digest & hash-chained receipt verifier (Browser + Node 22+).

/**
 * Produce deterministic canonical JSON (recursively sorted object keys).
 *
 * @param {unknown} value
 * @returns {string}
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  const pairs = keys
    .filter((k) => value[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`);
  return `{${pairs.join(",")}}`;
}

/**
 * Compute lowercase hex SHA-256 digest of a UTF-8 string using Web Crypto API.
 *
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Seal a structured payload into a hash-chained receipt.
 *
 * @param {object} payload
 * @param {string | null} [prevHash]
 * @returns {Promise<{ version: number, sealedAt: string, prevHash: string | null, payload: object, sha256: string }>}
 */
export async function createSealedReceipt(payload, prevHash = null) {
  const sealedAt = new Date().toISOString();
  const body = {
    version: 1,
    sealedAt,
    prevHash: prevHash || null,
    payload,
  };
  const hash = await sha256Hex(canonicalJson(body));
  return {
    ...body,
    sha256: hash,
  };
}

/**
 * Verify a sealed receipt against its SHA-256 digest (detects 1-byte tampering).
 *
 * @param {object} receipt
 * @returns {Promise<{ valid: boolean, expected: string, actual: string | null }>}
 */
export async function verifySealedReceipt(receipt) {
  if (!receipt || typeof receipt !== "object" || typeof receipt.sha256 !== "string") {
    return { valid: false, expected: "", actual: null };
  }
  const body = {
    version: receipt.version,
    sealedAt: receipt.sealedAt,
    prevHash: receipt.prevHash ?? null,
    payload: receipt.payload,
  };
  const expected = await sha256Hex(canonicalJson(body));
  return {
    valid: expected === receipt.sha256,
    expected,
    actual: receipt.sha256,
  };
}
