// server/src/engine/county.js
// Ponytail: Zero-dependency county UGC/FIPS normalization and lookup

export const SC_COUNTY_MAP = {
  "001": "Abbeville",
  "003": "Aiken",
  "005": "Allendale",
  "007": "Anderson",
  "009": "Bamberg",
  "011": "Barnwell",
  "013": "Beaufort",
  "015": "Berkeley",
  "017": "Calhoun",
  "019": "Charleston",
  "021": "Cherokee",
  "023": "Chester",
  "025": "Chesterfield",
  "027": "Clarendon",
  "029": "Colleton",
  "031": "Darlington",
  "033": "Dillon",
  "035": "Dorchester",
  "037": "Edgefield",
  "039": "Fairfield",
  "041": "Florence",
  "043": "Georgetown",
  "045": "Greenville",
  "047": "Greenwood",
  "049": "Hampton",
  "051": "Horry",
  "053": "Jasper",
  "055": "Kershaw",
  "057": "Lancaster",
  "059": "Laurens",
  "061": "Lee",
  "063": "Lexington",
  "065": "McCormick",
  "067": "Marion",
  "069": "Marlboro",
  "071": "Newberry",
  "073": "Oconee",
  "075": "Orangeburg",
  "077": "Pickens",
  "079": "Richland",
  "081": "Saluda",
  "083": "Spartanburg",
  "085": "Sumter",
  "087": "Union",
  "089": "Williamsburg",
  "091": "York"
};

export function isCountyCode(val) {
  if (!val || typeof val !== "string") return false;
  const s = val.trim();
  // UGC format: e.g. SCC079, GAC121, NCC001 or 5-digit FIPS: 45079
  return /^[A-Za-z]{2,3}[CZ]\d{3}$/i.test(s) || /^\d{5}$/.test(s);
}

export function lookupCountyNameFromCode(code) {
  if (!code || typeof code !== "string") return null;
  const clean = code.trim().toUpperCase();
  const scMatch = clean.match(/^SC[CZ](\d{3})$/i) || clean.match(/^45(\d{3})$/);
  if (scMatch && SC_COUNTY_MAP[scMatch[1]]) {
    return SC_COUNTY_MAP[scMatch[1]];
  }
  return null;
}

export function cleanCountyName(val) {
  if (!val || typeof val !== "string") return "";
  const s = val.trim();
  if (isCountyCode(s)) {
    const resolved = lookupCountyNameFromCode(s);
    return resolved || s.toUpperCase();
  }
  return s.replace(/\s+County$/i, "").trim();
}
