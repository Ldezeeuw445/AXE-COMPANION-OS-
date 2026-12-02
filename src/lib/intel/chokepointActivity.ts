/**
 * Live activity around a shipping chokepoint, from feeds we already store.
 *
 * The chokepoint table itself (ships/day, share of trade, risk level) is a
 * reference table in intelClient.ts. This adds what is measured right now:
 * military aircraft seen by adsb.lol in the last 24 hours and natural-hazard
 * events (USGS, NASA EONET) in the last 7 days, inside a box around the strait.
 *
 * It does not change the reference risk level: a count of aircraft is not a
 * risk score, and inventing one would be the thing this app does not do.
 * Dependency-free so it can be unit-tested.
 */

export type ChokepointLiveActivity = {
  militaryAircraft24h: number;
  naturalEvents7d: number;
  checkedAt: string;
};

export type GeoBox = { minLat: number; maxLat: number; minLon: number; maxLon: number };

/** Nautical miles to a lat/lon box. One degree of latitude is 60 nm; longitude shrinks with cos(lat). */
export function chokepointBox(latitude: number, longitude: number, radiusNm: number): GeoBox {
  const dLat = radiusNm / 60;
  const cos = Math.max(0.2, Math.cos((latitude * Math.PI) / 180));
  const dLon = radiusNm / (60 * cos);
  return {
    minLat: latitude - dLat,
    maxLat: latitude + dLat,
    minLon: longitude - dLon,
    maxLon: longitude + dLon,
  };
}

export function liveActivityLabel(activity: ChokepointLiveActivity | null | undefined): string {
  if (!activity) return "Live activity unavailable";
  const air = `${activity.militaryAircraft24h} military aircraft (24h)`;
  const nat = `${activity.naturalEvents7d} natural events (7d)`;
  return `${air} · ${nat}`;
}
