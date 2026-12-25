import {
  CardConfig,
  DEFAULT_CARD_CONFIG,
  DEFAULT_WISH_ORNAMENTS,
  EnvelopeStyleId,
  Locale,
  OrnamentKind,
  ThemeId,
  WishOrnament,
} from '../types';

const VALID_THEMES: ThemeId[] = ['aurora', 'sakura', 'velvet', 'ice'];
const VALID_ENVELOPES: EnvelopeStyleId[] = ['cotton', 'crimson', 'emerald'];
const VALID_KINDS: OrnamentKind[] = ['bauble', 'star', 'heart', 'bell'];

interface CompactPayload {
  t?: string;
  f?: string;
  h?: string;
  m?: string;
  p?: string;
  d?: string;
  th?: ThemeId;
  ev?: EnvelopeStyleId;
  g?: 0 | 1;
  l?: Locale;
  o?: Array<[string, string, OrnamentKind, string, number, number]>;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const bin = atob(normalized + '='.repeat(padLen));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/** Encodes ONLY customized fields so share URLs and QR codes stay crisp, sparse & ultra-scannable! */
export function encodeConfigToHash(config: CardConfig): string {
  const payload: CompactPayload = {};
  if (config.to !== DEFAULT_CARD_CONFIG.to) payload.t = config.to.slice(0, 32);
  if (config.from !== DEFAULT_CARD_CONFIG.from) payload.f = config.from.slice(0, 32);
  if (config.headline !== DEFAULT_CARD_CONFIG.headline) payload.h = config.headline.slice(0, 64);
  if (config.message !== DEFAULT_CARD_CONFIG.message) payload.m = config.message.slice(0, 500);
  if (config.ps !== DEFAULT_CARD_CONFIG.ps) payload.p = config.ps.slice(0, 140);
  if (config.date !== DEFAULT_CARD_CONFIG.date) payload.d = config.date.slice(0, 24);
  if (config.theme !== DEFAULT_CARD_CONFIG.theme) payload.th = config.theme;
  if (config.envelope !== DEFAULT_CARD_CONFIG.envelope) payload.ev = config.envelope;
  if (config.enableGame !== DEFAULT_CARD_CONFIG.enableGame) payload.g = config.enableGame ? 1 : 0;
  if (config.locale !== DEFAULT_CARD_CONFIG.locale) payload.l = config.locale;

  const isDefaultOrnaments =
    config.ornaments.length === DEFAULT_WISH_ORNAMENTS.length &&
    config.ornaments.every((o, i) => o.id === DEFAULT_WISH_ORNAMENTS[i]?.id);

  if (!isDefaultOrnaments) {
    payload.o = config.ornaments.slice(0, 16).map((item) => [
      item.author.slice(0, 16),
      item.wish.slice(0, 80),
      item.kind,
      item.color,
      Math.round(item.yNorm * 100) / 100,
      Math.round(item.angle * 100) / 100,
    ]);
  }

  if (Object.keys(payload).length === 0) {
    return '';
  }
  return `#c=${toBase64Url(JSON.stringify(payload))}`;
}

export function decodeConfigFromHash(): { config: CardConfig; hasSharedHash: boolean } {
  try {
    const hash = window.location.hash;
    if (!hash || !hash.includes('c=')) {
      return { config: DEFAULT_CARD_CONFIG, hasSharedHash: false };
    }
    const match = hash.match(/c=([A-Za-z0-9\-_]+)/);
    if (!match) {
      return { config: DEFAULT_CARD_CONFIG, hasSharedHash: false };
    }
    const raw = JSON.parse(fromBase64Url(match[1])) as CompactPayload;
    const ornaments: WishOrnament[] = Array.isArray(raw.o)
      ? raw.o
          .filter((entry) => Array.isArray(entry) && entry.length >= 6)
          .slice(0, 24)
          .map((entry, idx) => ({
            id: `shared-${idx}`,
            author: String(entry[0] || 'Friend').slice(0, 20),
            wish: String(entry[1] || '').slice(0, 120),
            kind: VALID_KINDS.includes(entry[2]) ? entry[2] : 'bauble',
            color: /^#[0-9a-fA-F]{6}$/.test(entry[3]) ? entry[3] : '#f4c563',
            yNorm: Math.min(0.88, Math.max(0.16, Number(entry[4]) || 0.5)),
            angle: Number(entry[5]) || idx * 1.3,
            createdAt: Date.now() - idx * 1000,
          }))
      : DEFAULT_CARD_CONFIG.ornaments;

    return {
      hasSharedHash: true,
      config: {
        to: typeof raw.t === 'string' && raw.t.trim() ? raw.t : DEFAULT_CARD_CONFIG.to,
        from: typeof raw.f === 'string' && raw.f.trim() ? raw.f : DEFAULT_CARD_CONFIG.from,
        headline: typeof raw.h === 'string' && raw.h.trim() ? raw.h : DEFAULT_CARD_CONFIG.headline,
        message: typeof raw.m === 'string' && raw.m.trim() ? raw.m : DEFAULT_CARD_CONFIG.message,
        ps: typeof raw.p === 'string' ? raw.p : DEFAULT_CARD_CONFIG.ps,
        date: typeof raw.d === 'string' && raw.d.trim() ? raw.d : DEFAULT_CARD_CONFIG.date,
        theme: raw.th && VALID_THEMES.includes(raw.th) ? raw.th : DEFAULT_CARD_CONFIG.theme,
        envelope:
          raw.ev && VALID_ENVELOPES.includes(raw.ev) ? raw.ev : DEFAULT_CARD_CONFIG.envelope,
        enableGame: raw.g !== undefined ? raw.g !== 0 : DEFAULT_CARD_CONFIG.enableGame,
        locale: raw.l === 'en' || raw.l === 'zh' ? raw.l : DEFAULT_CARD_CONFIG.locale,
        ornaments,
      },
    };
  } catch {
    return { config: DEFAULT_CARD_CONFIG, hasSharedHash: false };
  }
}

export function buildShareUrl(config: CardConfig): string {
  const base = window.location.href.split('#')[0];
  const hash = encodeConfigToHash(config);
  return `${base}${hash}`;
}
