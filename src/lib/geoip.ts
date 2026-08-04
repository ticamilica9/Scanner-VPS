import geoip from 'geoip-lite';

export interface GeoInfo {
  country: string;
  region: string;
  city: string;
  ll: [number, number];
  timezone: string;
}

export function lookupIP(ip: string): GeoInfo | null {
  const result = geoip.lookup(ip);
  if (!result) return null;
  return {
    country: result.country,
    region: result.region,
    city: result.city,
    ll: result.ll as [number, number],
    timezone: result.timezone,
  };
}

export function getProviderFromIP(ip: string): string | null {
  const geo = lookupIP(ip);
  if (!geo) return null;

  // Simple org-based guess — not perfect but useful
  // For production, use MaxMind ISP database
  return null; // Placeholder — geoip-lite doesn't include org data
}
