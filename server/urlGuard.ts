const CONTROL_CHARS_RE = /[\x00-\x1F\x7F]/g;
const CONTROL_CHARS_TEST_RE = /[\x00-\x1F\x7F]/;

const PRIVATE_OR_LOCAL_HOST_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /\.localdomain$/i,
  /\.home\.arpa$/i,
  /^127\./,
  /^10\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
  /^::1$/,
  /^::$/,
  /^0:0:0:0:0:0:0:1$/,
  /^fc/i,
  /^fd/i,
  /^fe[89ab]/i,
  /^::ffff:/i,
  /(^|\.)localtest\.me$/i,
  /(^|\.)lvh\.me$/i,
  /(^|\.)nip\.io$/i,
  /(^|\.)sslip\.io$/i,
  /(^|\.)xip\.io$/i,
];

const MAX_COMPETITOR_URL_LENGTH = 299;

export function stripControlChars(value: string): string {
  return value.replace(CONTROL_CHARS_RE, '');
}

export function sanitizePlainText(value: string, maxLength: number): string {
  return stripControlChars(value).replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function isDisallowedIpOrHost(rawHostname: string): boolean {
  const hostname = rawHostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname || hostname.endsWith('.')) return true;

  // Reject single-label hostnames and numeric/hex/octal obfuscated IP hosts
  if (!hostname.includes('.') && !hostname.includes(':')) return true;
  if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) return true;

  const ipv4Parts = hostname.split('.');
  if (ipv4Parts.length === 4 && ipv4Parts.every((part) => /^(0|[1-9]\d*|0[0-7]+|0x[0-9a-f]+)$/i.test(part))) {
    const octets = ipv4Parts.map((part) => Number(part));
    if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = octets;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  return PRIVATE_OR_LOCAL_HOST_PATTERNS.some((pattern) => pattern.test(hostname));
}

export function validatePublicHttpsUrl(
  rawUrl: string,
  options?: { maxLength?: number }
): { valid: true; url: string } | { valid: false; error: string } {
  const maxLength = options?.maxLength ?? MAX_COMPETITOR_URL_LENGTH;

  if (CONTROL_CHARS_TEST_RE.test(rawUrl)) {
    return { valid: false, error: 'URL contains invalid control characters.' };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'URL cannot be empty.' };
  }

  if (trimmed.length > maxLength) {
    return { valid: false, error: `URL must be under ${maxLength + 1} characters.` };
  }

  if (!trimmed.toLowerCase().startsWith('https://')) {
    return { valid: false, error: 'Only https:// URLs are allowed.' };
  }

  const authorityPart = trimmed.slice('https://'.length).split('/')[0] ?? '';
  if (authorityPart.includes('@')) {
    return { valid: false, error: 'URLs with embedded credentials are not allowed.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Please enter a valid https:// web URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only https:// URLs are allowed.' };
  }

  if (parsed.username !== '' || parsed.password !== '') {
    return { valid: false, error: 'URLs with embedded credentials are not allowed.' };
  }

  if (parsed.toString().length > maxLength) {
    return { valid: false, error: `URL must be under ${maxLength + 1} characters.` };
  }

  if (isDisallowedIpOrHost(parsed.hostname)) {
    return {
      valid: false,
      error: 'Private, loopback, or internal network URLs are not permitted.',
    };
  }

  return { valid: true, url: parsed.toString() };
}

// Backwards-compatible export name kept for internal callers
export const validatePublicHttpUrl = validatePublicHttpsUrl;
