// ---------------------------------------------------------------------------
// Country geography utilities — TopoJSON loading, point-in-polygon, borders
// Separated from GlobeCountryLayer component for fast refresh compatibility
// ---------------------------------------------------------------------------

import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Feature, Geometry, Position } from 'geojson';
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEG2RAD = Math.PI / 180;

const TOPOJSON_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';

// Border line offset — slightly above surface to avoid z-fighting
const BORDER_OFFSET = 1.002;

// ---------------------------------------------------------------------------
// ISO 3166-1 numeric -> alpha-2 lookup
// ---------------------------------------------------------------------------

const NUMERIC_TO_ALPHA2: Record<string, string> = {
  '004': 'AF',
  '008': 'AL',
  '010': 'AQ',
  '012': 'DZ',
  '016': 'AS',
  '020': 'AD',
  '024': 'AO',
  '028': 'AG',
  '031': 'AZ',
  '032': 'AR',
  '036': 'AU',
  '040': 'AT',
  '044': 'BS',
  '048': 'BH',
  '050': 'BD',
  '051': 'AM',
  '052': 'BB',
  '056': 'BE',
  '060': 'BM',
  '064': 'BT',
  '068': 'BO',
  '070': 'BA',
  '072': 'BW',
  '074': 'BV',
  '076': 'BR',
  '084': 'BZ',
  '086': 'IO',
  '090': 'SB',
  '092': 'VG',
  '096': 'BN',
  '100': 'BG',
  '104': 'MM',
  '108': 'BI',
  '112': 'BY',
  '116': 'KH',
  '120': 'CM',
  '124': 'CA',
  '132': 'CV',
  '136': 'KY',
  '140': 'CF',
  '144': 'LK',
  '148': 'TD',
  '152': 'CL',
  '156': 'CN',
  '158': 'TW',
  '162': 'CX',
  '166': 'CC',
  '170': 'CO',
  '174': 'KM',
  '175': 'YT',
  '178': 'CG',
  '180': 'CD',
  '184': 'CK',
  '188': 'CR',
  '191': 'HR',
  '192': 'CU',
  '196': 'CY',
  '203': 'CZ',
  '204': 'BJ',
  '208': 'DK',
  '212': 'DM',
  '214': 'DO',
  '218': 'EC',
  '222': 'SV',
  '226': 'GQ',
  '231': 'ET',
  '232': 'ER',
  '233': 'EE',
  '234': 'FO',
  '238': 'FK',
  '242': 'FJ',
  '246': 'FI',
  '248': 'AX',
  '250': 'FR',
  '254': 'GF',
  '258': 'PF',
  '260': 'TF',
  '262': 'DJ',
  '266': 'GA',
  '268': 'GE',
  '270': 'GM',
  '275': 'PS',
  '276': 'DE',
  '288': 'GH',
  '292': 'GI',
  '296': 'KI',
  '300': 'GR',
  '304': 'GL',
  '308': 'GD',
  '312': 'GP',
  '316': 'GU',
  '320': 'GT',
  '324': 'GN',
  '328': 'GY',
  '332': 'HT',
  '334': 'HM',
  '336': 'VA',
  '340': 'HN',
  '344': 'HK',
  '348': 'HU',
  '352': 'IS',
  '356': 'IN',
  '360': 'ID',
  '364': 'IR',
  '368': 'IQ',
  '372': 'IE',
  '376': 'IL',
  '380': 'IT',
  '384': 'CI',
  '388': 'JM',
  '392': 'JP',
  '398': 'KZ',
  '400': 'JO',
  '404': 'KE',
  '408': 'KP',
  '410': 'KR',
  '414': 'KW',
  '417': 'KG',
  '418': 'LA',
  '422': 'LB',
  '426': 'LS',
  '428': 'LV',
  '430': 'LR',
  '434': 'LY',
  '438': 'LI',
  '440': 'LT',
  '442': 'LU',
  '446': 'MO',
  '450': 'MG',
  '454': 'MW',
  '458': 'MY',
  '462': 'MV',
  '466': 'ML',
  '470': 'MT',
  '474': 'MQ',
  '478': 'MR',
  '480': 'MU',
  '484': 'MX',
  '492': 'MC',
  '496': 'MN',
  '498': 'MD',
  '499': 'ME',
  '500': 'MS',
  '504': 'MA',
  '508': 'MZ',
  '512': 'OM',
  '516': 'NA',
  '520': 'NR',
  '524': 'NP',
  '528': 'NL',
  '531': 'CW',
  '533': 'AW',
  '534': 'SX',
  '535': 'BQ',
  '540': 'NC',
  '548': 'VU',
  '554': 'NZ',
  '558': 'NI',
  '562': 'NE',
  '566': 'NG',
  '570': 'NU',
  '574': 'NF',
  '578': 'NO',
  '580': 'MP',
  '581': 'UM',
  '583': 'FM',
  '584': 'MH',
  '585': 'PW',
  '586': 'PK',
  '591': 'PA',
  '598': 'PG',
  '600': 'PY',
  '604': 'PE',
  '608': 'PH',
  '612': 'PN',
  '616': 'PL',
  '620': 'PT',
  '624': 'GW',
  '626': 'TL',
  '630': 'PR',
  '634': 'QA',
  '638': 'RE',
  '642': 'RO',
  '643': 'RU',
  '646': 'RW',
  '652': 'BL',
  '654': 'SH',
  '659': 'KN',
  '660': 'AI',
  '662': 'LC',
  '663': 'MF',
  '666': 'PM',
  '670': 'VC',
  '674': 'SM',
  '678': 'ST',
  '682': 'SA',
  '686': 'SN',
  '688': 'RS',
  '690': 'SC',
  '694': 'SL',
  '702': 'SG',
  '703': 'SK',
  '704': 'VN',
  '705': 'SI',
  '706': 'SO',
  '710': 'ZA',
  '716': 'ZW',
  '724': 'ES',
  '728': 'SS',
  '729': 'SD',
  '732': 'EH',
  '740': 'SR',
  '744': 'SJ',
  '748': 'SZ',
  '752': 'SE',
  '756': 'CH',
  '760': 'SY',
  '762': 'TJ',
  '764': 'TH',
  '768': 'TG',
  '772': 'TK',
  '776': 'TO',
  '780': 'TT',
  '784': 'AE',
  '788': 'TN',
  '792': 'TR',
  '795': 'TM',
  '796': 'TC',
  '798': 'TV',
  '800': 'UG',
  '804': 'UA',
  '807': 'MK',
  '818': 'EG',
  '826': 'GB',
  '831': 'GG',
  '832': 'JE',
  '833': 'IM',
  '834': 'TZ',
  '840': 'US',
  '850': 'VI',
  '854': 'BF',
  '858': 'UY',
  '860': 'UZ',
  '862': 'VE',
  '876': 'WF',
  '882': 'WS',
  '887': 'YE',
  '894': 'ZM',
  // Kosovo (user-assigned)
  '-99': 'XK',
  '900': 'XK',
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CountryProperties {
  name: string;
  [key: string]: unknown;
}

export interface CountryFeature extends Feature<Geometry, CountryProperties> {
  id?: string | number;
  /** Alpha-2 code attached after processing */
  _alpha2?: string;
}

// ---------------------------------------------------------------------------
// Coordinate conversion
// ---------------------------------------------------------------------------

export function latLngToVec3(
  lat: number,
  lng: number,
  radius: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const phi = (90 - lat) * DEG2RAD;
  const theta = (lng + 180) * DEG2RAD;
  out.x = -radius * Math.sin(phi) * Math.cos(theta);
  out.y = radius * Math.cos(phi);
  out.z = radius * Math.sin(phi) * Math.sin(theta);
  return out;
}

// ---------------------------------------------------------------------------
// Point-in-polygon (ray casting algorithm on 2D lat/lng coordinates)
// ---------------------------------------------------------------------------

/**
 * Ray casting algorithm — test if a point is inside a 2D polygon ring.
 * Handles wrapping at antimeridian by checking if the polygon spans
 * more than 180 degrees and shifting coordinates when needed.
 */
function pointInRing(lat: number, lng: number, ring: Position[]): boolean {
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const rLng = ring[i][0];
    if (rLng < minLng) minLng = rLng;
    if (rLng > maxLng) maxLng = rLng;
  }

  // If polygon spans > 180 degrees, it wraps the antimeridian
  const wraps = maxLng - minLng > 180;
  const testLng = wraps && lng < 0 ? lng + 360 : lng;

  let inside = false;
  const n = ring.length;

  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const lngI = wraps && xi < 0 ? xi + 360 : xi;
    const lngJ = wraps && xj < 0 ? xj + 360 : xj;

    // GeoJSON: [lng, lat], so x = lng, y = lat
    const intersect =
      yi > lat !== yj > lat && testLng < ((lngJ - lngI) * (lat - yi)) / (yj - yi) + lngI;

    if (intersect) inside = !inside;
  }

  return inside;
}

/**
 * Test if a point is inside a polygon (with holes).
 * Must be inside the outer ring and NOT inside any hole.
 */
function pointInPolygon(lat: number, lng: number, coordinates: Position[][]): boolean {
  if (!pointInRing(lat, lng, coordinates[0])) return false;
  for (let i = 1; i < coordinates.length; i++) {
    if (pointInRing(lat, lng, coordinates[i])) return false;
  }
  return true;
}

/**
 * Find which country a lat/lng point falls in.
 * Returns the alpha-2 country code, or null if none found.
 */
export function findCountryAtLatLng(
  lat: number,
  lng: number,
  features: CountryFeature[],
): string | null {
  for (let i = 0; i < features.length; i++) {
    const feat = features[i];
    const geo = feat.geometry;
    if (!geo || !feat._alpha2) continue;

    if (geo.type === 'Polygon') {
      if (pointInPolygon(lat, lng, geo.coordinates)) {
        return feat._alpha2;
      }
    } else if (geo.type === 'MultiPolygon') {
      for (let j = 0; j < geo.coordinates.length; j++) {
        if (pointInPolygon(lat, lng, geo.coordinates[j])) {
          return feat._alpha2;
        }
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Build border LineSegments geometry from GeoJSON features
// ---------------------------------------------------------------------------

export function buildBorderGeometry(
  features: CountryFeature[],
  radius: number,
): THREE.BufferGeometry {
  // First pass: count total line segments
  let segmentCount = 0;

  function countRing(ring: Position[]): void {
    if (ring.length > 1) segmentCount += ring.length - 1;
  }

  function countGeometry(geo: Geometry): void {
    if (geo.type === 'Polygon') {
      for (const ring of geo.coordinates) countRing(ring);
    } else if (geo.type === 'MultiPolygon') {
      for (const polygon of geo.coordinates) {
        for (const ring of polygon) countRing(ring);
      }
    }
  }

  for (const feat of features) {
    if (feat.geometry) countGeometry(feat.geometry);
  }

  // Each segment needs 2 vertices, each vertex has 3 components
  const positions = new Float32Array(segmentCount * 2 * 3);
  let offset = 0;

  const r = radius * BORDER_OFFSET;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();

  function writeRing(ring: Position[]): void {
    for (let i = 0; i < ring.length - 1; i++) {
      // GeoJSON: [lng, lat]
      latLngToVec3(ring[i][1], ring[i][0], r, a);
      latLngToVec3(ring[i + 1][1], ring[i + 1][0], r, b);

      positions[offset++] = a.x;
      positions[offset++] = a.y;
      positions[offset++] = a.z;
      positions[offset++] = b.x;
      positions[offset++] = b.y;
      positions[offset++] = b.z;
    }
  }

  function writeGeometry(geo: Geometry): void {
    if (geo.type === 'Polygon') {
      for (const ring of geo.coordinates) writeRing(ring);
    } else if (geo.type === 'MultiPolygon') {
      for (const polygon of geo.coordinates) {
        for (const ring of polygon) writeRing(ring);
      }
    }
  }

  for (const feat of features) {
    if (feat.geometry) writeGeometry(feat.geometry);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geometry;
}

// ---------------------------------------------------------------------------
// Async feature loading (cached, deduped)
// ---------------------------------------------------------------------------

let cachedFeatures: CountryFeature[] | null = null;
let fetchPromise: Promise<CountryFeature[]> | null = null;

export function fetchCountryFeatures(): Promise<CountryFeature[]> {
  if (cachedFeatures) return Promise.resolve(cachedFeatures);
  if (fetchPromise) return fetchPromise;

  fetchPromise = fetch(TOPOJSON_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((topo: Topology) => {
      const geojsonObj = topo.objects['countries'] as GeometryCollection<CountryProperties>;
      if (!geojsonObj) {
        console.warn('[countryGeo] No "countries" object in TopoJSON');
        return [];
      }

      const fc: FeatureCollection<Geometry, CountryProperties> = feature(topo, geojsonObj);

      const features: CountryFeature[] = fc.features.map((f) => {
        const numericId = String(f.id ?? '');
        const alpha2 = NUMERIC_TO_ALPHA2[numericId] ?? '';
        return { ...f, _alpha2: alpha2 };
      });

      cachedFeatures = features;
      return features;
    })
    .catch((err: unknown) => {
      console.warn('[countryGeo] Error loading country polygons:', err);
      fetchPromise = null;
      return [];
    });

  return fetchPromise;
}

/**
 * Return cached features synchronously, or null if not yet loaded.
 */
export function getCachedFeatures(): CountryFeature[] | null {
  return cachedFeatures;
}
