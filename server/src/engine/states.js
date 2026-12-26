// server/src/engine/states.js
// Zero-dependency shared US state/territory maps, coastal classification,
// county FIPS/SAME/UGC code equivalence, and word-boundary text matching.

export const US_STATE_NAMES = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "District of Columbia",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
  AS: "American Samoa",
  GU: "Guam",
  MP: "Northern Mariana Islands",
  PR: "Puerto Rico",
  VI: "Virgin Islands"
};

export const US_COASTAL_STATES = new Set([
  "AK",
  "AL",
  "AS",
  "CA",
  "CT",
  "DE",
  "FL",
  "GA",
  "GU",
  "HI",
  "LA",
  "MA",
  "MD",
  "ME",
  "MP",
  "MS",
  "NC",
  "NH",
  "NJ",
  "NY",
  "OR",
  "PR",
  "RI",
  "SC",
  "TX",
  "VA",
  "VI",
  "WA"
]);

export const STATE_FIPS_TO_CODE = {
  "01": "AL",
  "02": "AK",
  "04": "AZ",
  "05": "AR",
  "06": "CA",
  "08": "CO",
  "09": "CT",
  10: "DE",
  11: "DC",
  12: "FL",
  13: "GA",
  15: "HI",
  16: "ID",
  17: "IL",
  18: "IN",
  19: "IA",
  20: "KS",
  21: "KY",
  22: "LA",
  23: "ME",
  24: "MD",
  25: "MA",
  26: "MI",
  27: "MN",
  28: "MS",
  29: "MO",
  30: "MT",
  31: "NE",
  32: "NV",
  33: "NH",
  34: "NJ",
  35: "NM",
  36: "NY",
  37: "NC",
  38: "ND",
  39: "OH",
  40: "OK",
  41: "OR",
  42: "PA",
  44: "RI",
  45: "SC",
  46: "SD",
  47: "TN",
  48: "TX",
  49: "UT",
  50: "VT",
  51: "VA",
  53: "WA",
  54: "WV",
  55: "WI",
  56: "WY",
  60: "AS",
  66: "GU",
  69: "MP",
  72: "PR",
  78: "VI"
};

export const STATE_CODE_TO_FIPS = Object.fromEntries(
  Object.entries(STATE_FIPS_TO_CODE).map(([fips, code]) => [code, fips])
);

export function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Tests whether `term` appears in `text` on word boundaries.
 */
export function matchesWordBoundary(text, term, { caseSensitive = false } = {}) {
  if (!text || !term) return false;
  const clean = String(term).trim();
  if (!clean) return false;
  const regex = new RegExp(`\\b${escapeRegex(clean)}\\b`, caseSensitive ? "" : "i");
  return regex.test(String(text));
}

/**
 * Matches a US state/territory against geographic text using word boundaries:
 * - Case-sensitive 2-letter abbreviation (avoids matching lowercase English words like "in", "or", "me")
 * - Case-insensitive full state name from US_STATE_NAMES
 */
export function matchesStateInText(text, stateCode) {
  if (!text || !stateCode) return false;
  const abbr = String(stateCode).trim().toUpperCase();
  if (!abbr) return false;

  if (abbr.length === 2 && matchesWordBoundary(text, abbr, { caseSensitive: true })) {
    return true;
  }
  const fullName = US_STATE_NAMES[abbr];
  if (fullName && matchesWordBoundary(text, fullName, { caseSensitive: false })) {
    return true;
  }
  return false;
}

/**
 * Expands a county/zone code into equivalent uppercase forms across
 * UGC (e.g. "GAC121"), 5-digit FIPS ("13121"), and 6-digit SAME/FIPS6 ("013121").
 */
export function expandCountyCodeVariants(code) {
  const variants = new Set();
  if (!code || typeof code !== "string") return variants;
  const clean = code.trim().toUpperCase();
  if (!clean) return variants;
  variants.add(clean);

  // 6-digit SAME / FIPS6: e.g. "013121" -> "13121" + "013121" + "GAC121"
  const sameMatch = clean.match(/^\d(\d{2})(\d{3})$/);
  if (sameMatch) {
    const fips5 = `${sameMatch[1]}${sameMatch[2]}`;
    variants.add(fips5);
    variants.add(`0${fips5}`);
    const st = STATE_FIPS_TO_CODE[sameMatch[1]];
    if (st) variants.add(`${st}C${sameMatch[2]}`);
    return variants;
  }

  // 5-digit FIPS: e.g. "13121" -> "013121" + "GAC121"
  const fips5Match = clean.match(/^(\d{2})(\d{3})$/);
  if (fips5Match) {
    variants.add(`0${clean}`);
    const st = STATE_FIPS_TO_CODE[fips5Match[1]];
    if (st) variants.add(`${st}C${fips5Match[2]}`);
    return variants;
  }

  // County UGC: e.g. "GAC121" -> "13121" + "013121"
  const ugcMatch = clean.match(/^([A-Z]{2})C(\d{3})$/);
  if (ugcMatch) {
    const stFips = STATE_CODE_TO_FIPS[ugcMatch[1]];
    if (stFips) {
      const fips5 = `${stFips}${ugcMatch[2]}`;
      variants.add(fips5);
      variants.add(`0${fips5}`);
    }
  }

  return variants;
}

/**
 * Combines state and county FIPS components (e.g. OpenFEMA fipsStateCode/fipsCountyCode)
 * into a 5-digit county FIPS code. Returns "" for invalid or statewide ("000") county codes.
 */
export function buildCountyFips5(stateFips, countyFips) {
  const rawState = stateFips != null ? String(stateFips).trim() : "";
  const rawCounty = countyFips != null ? String(countyFips).trim() : "";
  if (!/^\d{1,2}$/.test(rawState) || !/^\d{1,3}$/.test(rawCounty)) return "";
  const paddedState = rawState.padStart(2, "0");
  const paddedCounty = rawCounty.padStart(3, "0");
  if (paddedState === "00" || paddedCounty === "000") return "";
  return `${paddedState}${paddedCounty}`;
}
