import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * Fetches a public web page for recipe import, without letting the server be
 * used to reach private or internal addresses (SSRF): only http/https on the
 * standard ports, every hostname (and every redirect) must resolve to public
 * addresses, a 10 s timeout and a 3 MB size cap.
 */

export class PageFetchError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const MAX_BYTES = 3 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 4;
const USER_AGENT = 'Mozilla/5.0 (compatible; ForkcastRecipeImport/1.0; personal recipe import)';

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function inRange(ip: string, cidr: string): boolean {
  const [base, bitsStr] = cidr.split('/');
  const bits = Number(bitsStr);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const PRIVATE_V4 = [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12',
  '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15',
  '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
];

/** True for loopback, private, link-local, carrier-grade NAT, documentation, multicast and reserved addresses. */
export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return PRIVATE_V4.some((cidr) => inRange(address, cidr));
  if (version === 6) {
    const a = address.toLowerCase();
    if (a === '::' || a === '::1') return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a);
    if (mapped) return isPrivateAddress(mapped[1]);
    // Unique local fc00::/7, link-local fe80::/10, multicast ff00::/8, documentation 2001:db8::/32
    return /^f[cd]/.test(a) || /^fe[89ab]/.test(a) || a.startsWith('ff') || a.startsWith('2001:db8');
  }
  return true;
}

async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new PageFetchError('That does not look like a web address.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new PageFetchError('Only http and https links can be imported.');
  }
  if (url.port && url.port !== '80' && url.port !== '443') {
    throw new PageFetchError('This link uses an unusual port and cannot be imported.');
  }
  if (url.username || url.password) {
    throw new PageFetchError('Links with a login in them cannot be imported.');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || /\.(local|localhost|internal|lan|home|arpa)$/.test(host) || !host.includes('.') && !isIP(host)) {
    throw new PageFetchError('This address is not a public website.');
  }
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true, verbatim: true }).catch(() => []);
  if (addresses.length === 0) {
    throw new PageFetchError('This website could not be found.');
  }
  if (addresses.some((a) => isPrivateAddress(a.address))) {
    throw new PageFetchError('This address is not a public website.');
  }
  return url;
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      break; // Keep what we have: recipe data is usually near the top.
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(Math.min(total, MAX_BYTES));
  let offset = 0;
  for (const c of chunks) {
    buf.set(c.subarray(0, Math.min(c.byteLength, buf.byteLength - offset)), offset);
    offset += c.byteLength;
    if (offset >= buf.byteLength) break;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(buf);
}

/** Returns the page HTML and the final address after redirects. */
export async function fetchPublicPage(rawUrl: string, signal?: AbortSignal): Promise<{ html: string; finalUrl: string }> {
  let url = await assertPublicUrl(rawUrl.trim());
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res: Response;
    try {
      res = await fetch(url.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: combined,
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' },
      });
    } catch {
      throw new PageFetchError(timeout.aborted ? 'The website took too long to answer.' : 'The website could not be reached.', 502);
    }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) throw new PageFetchError('The website redirected without an address.', 502);
      url = await assertPublicUrl(new URL(location, url).toString());
      continue;
    }
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      throw new PageFetchError(
        'This website does not allow automatic reading. Copy the ingredient list from the page and paste it here instead.',
        502
      );
    }
    if (!res.ok) {
      throw new PageFetchError(`The website answered with an error (${res.status}).`, 502);
    }
    const type = res.headers.get('content-type') ?? '';
    if (type && !/html|xml|text\/plain|json/i.test(type)) {
      throw new PageFetchError('This link is not a web page.');
    }
    return { html: await readLimited(res), finalUrl: url.toString() };
  }
  throw new PageFetchError('The website redirected too many times.', 502);
}
