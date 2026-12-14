export type PrivateDnsPreset = 'custom' | 'nextdns' | 'adguard' | 'cloudflare' | 'intranet';

export interface PrivateDnsConfig {
  hostname: string;
  preset: PrivateDnsPreset;
  resolverEndpoint: string;
  mediaBaseUrl: string;
}

const STORAGE_KEY = 'animeverse_private_dns_v1';

export const DNS_PRESETS: Record<
  PrivateDnsPreset,
  { label: string; resolver: string; sampleHost: string }
> = {
  custom: {
    label: 'Custom Private DNS',
    resolver: 'dns.yourdomain.internal',
    sampleHost: 'animeverse.yourdomain.com',
  },
  nextdns: {
    label: 'NextDNS Private DNS',
    resolver: 'dns.nextdns.io',
    sampleHost: 'animeverse.nextdns.local',
  },
  adguard: {
    label: 'AdGuard Private DNS',
    resolver: 'dns.adguard-dns.com',
    sampleHost: 'animeverse.private.lan',
  },
  cloudflare: {
    label: 'Cloudflare Gateway / 1.1.1.1',
    resolver: 'one.one.one.one',
    sampleHost: 'animeverse.cf-private.net',
  },
  intranet: {
    label: 'Local Network / LAN DNS',
    resolver: '192.168.1.1',
    sampleHost: 'animeverse.home.arpa',
  },
};

export const DEFAULT_PRIVATE_DNS: PrivateDnsConfig = {
  hostname: 'animeverse.home.arpa',
  preset: 'intranet',
  resolverEndpoint: 'dns.adguard-dns.com',
  mediaBaseUrl: '',
};

export function getPrivateDnsConfig(): PrivateDnsConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PRIVATE_DNS;
    const parsed = JSON.parse(raw) as Partial<PrivateDnsConfig>;
    return {
      hostname: typeof parsed.hostname === 'string' && parsed.hostname.trim()
        ? parsed.hostname.trim()
        : DEFAULT_PRIVATE_DNS.hostname,
      preset:
        parsed.preset && parsed.preset in DNS_PRESETS
          ? parsed.preset
          : DEFAULT_PRIVATE_DNS.preset,
      resolverEndpoint:
        typeof parsed.resolverEndpoint === 'string'
          ? parsed.resolverEndpoint.trim()
          : DEFAULT_PRIVATE_DNS.resolverEndpoint,
      mediaBaseUrl:
        typeof parsed.mediaBaseUrl === 'string' ? parsed.mediaBaseUrl.trim() : '',
    };
  } catch {
    return DEFAULT_PRIVATE_DNS;
  }
}

export function savePrivateDnsConfig(config: PrivateDnsConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors in private mode
  }
}

export function resetPrivateDnsConfig(): PrivateDnsConfig {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return DEFAULT_PRIVATE_DNS;
}

export function isValidDnsHostname(host: string): boolean {
  const cleaned = host.trim().toLowerCase();
  if (!cleaned || cleaned.length > 253) return false;
  return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
    cleaned,
  );
}

export function isValidOptionalHttpUrl(raw: string): boolean {
  if (!raw.trim()) return true;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function downloadCnameFile(hostname: string): void {
  const clean = hostname.trim().toLowerCase();
  const blob = new Blob([`${clean}\n`], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'CNAME';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
