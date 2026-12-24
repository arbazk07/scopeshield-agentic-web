// Zero-dependency browser + Node PII redactor for Open Agentic Web sly_data isolation.

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const IBAN_RE = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g;
const PHONE_RE = /(?<!\w)(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]\d{3,4}[\s.-]\d{3,4}(?!\w)/g;
const SECRET_QUERY_RE = /([?&](?:api_?key|token|secret|key|auth)=)([^&\s]+)/gi;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Redact PII and user-specified confidential terms before text reaches an LLM or peer network.
 *
 * @param {string} text
 * @param {object} [options]
 * @param {string[]} [options.privateTerms] - Exact client names, contractor names, or project codenames to keep local.
 * @returns {{ redactedText: string, redactions: Array<{ kind: string, token: string, count: number }>, stats: { total: number, byKind: Record<string, number> } }}
 */
export function redactSensitiveText(text, options = {}) {
  const source = String(text ?? "");
  const privateTerms = Array.isArray(options.privateTerms)
    ? options.privateTerms
        .map((t) => String(t ?? "").trim())
        .filter((t) => t.length >= 2)
        .sort((a, b) => b.length - a.length)
    : [];

  let result = source;
  const redactions = [];
  const byKind = {};
  const tokenMap = new Map();

  function allocateToken(kind, rawValue) {
    const mapKey = `${kind}:${rawValue.toLowerCase()}`;
    if (tokenMap.has(mapKey)) {
      return tokenMap.get(mapKey);
    }
    const nextIndex = (byKind[kind] || 0) + 1;
    byKind[kind] = nextIndex;
    const token = `[REDACTED_${kind}_${nextIndex}]`;
    tokenMap.set(mapKey, token);
    redactions.push({ kind, token, count: 0 });
    return token;
  }

  function recordHit(token) {
    const entry = redactions.find((r) => r.token === token);
    if (entry) {
      entry.count += 1;
    }
  }

  // 1. User-supplied confidential names/terms first (longest first to avoid partial splits)
  for (const term of privateTerms) {
    const re = new RegExp(`(?<!\\w)${escapeRegex(term)}(?!\\w)`, "gi");
    result = result.replace(re, (match) => {
      const token = allocateToken("PRIVATE_TERM", term);
      recordHit(token);
      return token;
    });
  }

  // 2. Emails
  result = result.replace(EMAIL_RE, (match) => {
    const token = allocateToken("EMAIL", match);
    recordHit(token);
    return token;
  });

  // 3. IBANs
  result = result.replace(IBAN_RE, (match) => {
    const token = allocateToken("IBAN", match);
    recordHit(token);
    return token;
  });

  // 4. Phone numbers
  result = result.replace(PHONE_RE, (match) => {
    const token = allocateToken("PHONE", match);
    recordHit(token);
    return token;
  });

  // 5. Query-string credentials
  result = result.replace(SECRET_QUERY_RE, (_full, prefix, secret) => {
    const token = allocateToken("SECRET", secret);
    recordHit(token);
    return `${prefix}${token}`;
  });

  const total = redactions.reduce((sum, item) => sum + item.count, 0);
  return {
    redactedText: result,
    redactions,
    stats: { total, byKind },
  };
}

/**
 * Deterministic outbound egress guard: checks if a peer request accidentally leaks any
 * browser-local sly_data term, email, phone number, or IBAN.
 *
 * @param {string} outboundText
 * @param {string[]} [privateTerms]
 * @returns {{ safe: boolean, violations: string[] }}
 */
export function checkOutboundEgress(outboundText, privateTerms = []) {
  const text = String(outboundText ?? "");
  const violations = [];

  if (EMAIL_RE.test(text)) {
    violations.push("Contains an email address");
  }
  EMAIL_RE.lastIndex = 0;

  if (IBAN_RE.test(text)) {
    violations.push("Contains an IBAN or bank account identifier");
  }
  IBAN_RE.lastIndex = 0;

  if (PHONE_RE.test(text)) {
    violations.push("Contains a phone number");
  }
  PHONE_RE.lastIndex = 0;

  for (const term of privateTerms) {
    const trimmed = String(term ?? "").trim();
    if (trimmed.length < 2) continue;
    const re = new RegExp(`(?<!\\w)${escapeRegex(trimmed)}(?!\\w)`, "i");
    if (re.test(text)) {
      violations.push("Contains a protected local private term");
      break;
    }
  }

  return {
    safe: violations.length === 0,
    violations,
  };
}
