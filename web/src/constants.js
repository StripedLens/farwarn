// web/src/constants.js
// Mission Control Global Constants, Alert Definitions & Provider Configuration

export const API_BASE = typeof window !== "undefined" ? window.location.origin : "";
export const APP_VERSION = "2.125";

export const MAX_DIAGNOSTIC_LOGS = 200;

export const ALL_FEED_PROVIDERS = [
  "nws",
  "usgs",
  "nhc",
  "nifc",
  "spc",
  "airnow",
  "space",
  "ipaws",
  "wpc",
  "tsunami",
  "gdelt"
];

import { state } from "./core/state.js";

export const DROPDOWN_ALERT_CONFIG = {
  spc: {
    label: "Minimum Risk Level:",
    tooltip: "Only convective outlook tiers at or above this threshold will appear on the Command Map.",
    defaultVal: "2",
    options: [
      { value: "0", label: "General Thunderstorms (Level 0)" },
      { value: "1", label: "Marginal Risk (Level 1)" },
      { value: "2", label: "Slight Risk (Level 2 - Recommended)" },
      { value: "3", label: "Enhanced Risk (Level 3)" },
      { value: "4", label: "Moderate Risk (Level 4)" },
      { value: "5", label: "High Risk (Level 5)" }
    ],
    orderedTiers: [
      { key: "General Thunderstorms", level: 0 },
      { key: "Marginal Risk", level: 1 },
      { key: "Slight Risk", level: 2 },
      { key: "Enhanced Risk", level: 3 },
      { key: "Moderate Risk", level: 4 },
      { key: "High Risk", level: 5 }
    ],
    getDisabledTypes: (thresholdVal) => {
      const val = Number(thresholdVal);
      return DROPDOWN_ALERT_CONFIG.spc.orderedTiers.filter((t) => t.level < val).map((t) => t.key);
    },
    getCurrentValue: () => {
      const disabledList = state.sessionDisabledAlertTypes?.spc;
      if (!Array.isArray(disabledList) || disabledList.length === 0) {
        if (state.systemConfig?.spc?.minRiskLevel !== undefined) return String(state.systemConfig.spc.minRiskLevel);
        return "2";
      }
      const has = (key) => disabledList.some((k) => k.toLowerCase() === key.toLowerCase());
      if (has("Moderate Risk")) return "5";
      if (has("Enhanced Risk")) return "4";
      if (has("Slight Risk")) return "3";
      if (has("Marginal Risk")) return "2";
      if (has("General Thunderstorms")) return "1";
      return "0";
    }
  },
  wpc: {
    label: "Minimum Flash Flood Risk Tier:",
    tooltip: "Only flash flood risk polygons at or above this tier will appear on the Command Map.",
    defaultVal: "2",
    options: [
      { value: "1", label: "Marginal Risk (Level 1 - Isolated)" },
      { value: "2", label: "Slight Risk (Level 2 - Recommended)" },
      { value: "3", label: "Moderate Risk (Level 3 - Numerous)" },
      { value: "4", label: "High Risk (Level 4 - Widespread)" }
    ],
    orderedTiers: [
      { key: "Marginal Risk", level: 1 },
      { key: "Slight Risk", level: 2 },
      { key: "Moderate Risk", level: 3 },
      { key: "High Risk", level: 4 }
    ],
    getDisabledTypes: (thresholdVal) => {
      const val = Number(thresholdVal);
      return DROPDOWN_ALERT_CONFIG.wpc.orderedTiers.filter((t) => t.level < val).map((t) => t.key);
    },
    getCurrentValue: () => {
      const disabledList = state.sessionDisabledAlertTypes?.wpc;
      if (!Array.isArray(disabledList) || disabledList.length === 0) {
        if (state.systemConfig?.wpc?.minRiskLevel !== undefined) return String(state.systemConfig.wpc.minRiskLevel);
        return "2";
      }
      const has = (key) => disabledList.some((k) => k.toLowerCase() === key.toLowerCase());
      if (has("Moderate Risk")) return "4";
      if (has("Slight Risk")) return "3";
      if (has("Marginal Risk")) return "2";
      return "1";
    }
  }
};

export const ALERT_TYPE_DEFINITIONS = [
  {
    provider: "nws",
    name: "NOAA NWS Weather Alerts",
    icon: "🌪️",
    categories: [
      {
        label: "🌪️ Tornado",
        types: [
          {
            key: "Tornado Warning",
            label: "Tornado Warning"
          },
          {
            key: "Tornado Watch",
            label: "Tornado Watch"
          },
          {
            key: "Extreme Wind Warning",
            label: "Extreme Wind Warning"
          },
          {
            key: "Severe Weather Statement",
            label: "Severe Weather Statement"
          }
        ]
      },
      {
        label: "⚡ Storms & Convective",
        types: [
          {
            key: "Severe Thunderstorm Warning",
            label: "Severe Storm Warning"
          },
          {
            key: "Severe Thunderstorm Watch",
            label: "Severe Storm Watch"
          },
          {
            key: "Special Marine Warning",
            label: "Special Marine Warning"
          },
          {
            key: "sps:Strong Thunderstorms",
            label: "Strong Storms (SPS)"
          },
          {
            key: "sps:Gusty Winds",
            label: "Gusty Wind Bursts (SPS)"
          }
        ]
      },
      {
        label: "🌊 Flood",
        types: [
          {
            key: "Flash Flood Warning",
            label: "Flash Flood Warning"
          },
          {
            key: "Flash Flood Watch",
            label: "Flash Flood Watch"
          },
          {
            key: "Flash Flood Statement",
            label: "Flash Flood Statement"
          },
          {
            key: "Flood Warning",
            label: "Flood Warning"
          },
          {
            key: "Flood Watch",
            label: "Flood Watch"
          },
          {
            key: "Flood Advisory",
            label: "Flood Advisory"
          },
          {
            key: "Flood Statement",
            label: "Flood Statement"
          },
          {
            key: "Hydrologic Outlook",
            label: "Hydrologic Outlook"
          }
        ]
      },
      {
        label: "❄️ Winter",
        types: [
          {
            key: "Blizzard Warning",
            label: "Blizzard Warning"
          },
          {
            key: "Winter Storm Warning",
            label: "Winter Storm Warning"
          },
          {
            key: "Winter Storm Watch",
            label: "Winter Storm Watch"
          },
          {
            key: "Winter Weather Advisory",
            label: "Winter Weather Advisory"
          },
          {
            key: "Ice Storm Warning",
            label: "Ice Storm Warning"
          },
          {
            key: "Lake Effect Snow Warning",
            label: "Lake Effect Snow Warning"
          },
          {
            key: "Snow Squall Warning",
            label: "Snow Squall Warning"
          },
          {
            key: "sps:Snow Squalls",
            label: "Snow Squalls (SPS)"
          },
          {
            key: "sps:Black Ice & Flash Freeze",
            label: "Black Ice & Flash Freeze (SPS)"
          },
          {
            key: "Freezing Fog Advisory",
            label: "Freezing Fog Advisory"
          },
          {
            key: "Freeze Warning",
            label: "Freeze Warning"
          },
          {
            key: "Freeze Watch",
            label: "Freeze Watch"
          },
          {
            key: "Frost Advisory",
            label: "Frost Advisory"
          },
          {
            key: "Extreme Cold Warning",
            label: "Extreme Cold Warning"
          },
          {
            key: "Extreme Cold Watch",
            label: "Extreme Cold Watch"
          },
          {
            key: "Cold Weather Advisory",
            label: "Cold Weather Advisory"
          },
          {
            key: "Avalanche Warning",
            label: "Avalanche Warning"
          },
          {
            key: "Avalanche Watch",
            label: "Avalanche Watch"
          },
          {
            key: "Avalanche Advisory",
            label: "Avalanche Advisory"
          }
        ]
      },
      {
        label: "🌀 Tropical",
        types: [
          {
            key: "Hurricane Warning",
            label: "Hurricane Warning"
          },
          {
            key: "Hurricane Watch",
            label: "Hurricane Watch"
          },
          {
            key: "Hurricane Force Wind Warning",
            label: "Hurricane Force Wind Warning"
          },
          {
            key: "Hurricane Force Wind Watch",
            label: "Hurricane Force Wind Watch"
          },
          {
            key: "Tropical Storm Warning",
            label: "Tropical Storm Warning"
          },
          {
            key: "Tropical Storm Watch",
            label: "Tropical Storm Watch"
          },
          {
            key: "Storm Surge Warning",
            label: "Storm Surge Warning"
          },
          {
            key: "Storm Surge Watch",
            label: "Storm Surge Watch"
          },
          {
            key: "Typhoon Warning",
            label: "Typhoon Warning"
          },
          {
            key: "Typhoon Watch",
            label: "Typhoon Watch"
          },
          {
            key: "Tropical Cyclone Local Statement",
            label: "Tropical Cyclone Local Statement"
          }
        ]
      },
      {
        label: "🌊 Tsunami",
        types: [
          {
            key: "Tsunami Warning",
            label: "Tsunami Warning"
          },
          {
            key: "Tsunami Watch",
            label: "Tsunami Watch"
          },
          {
            key: "Tsunami Advisory",
            label: "Tsunami Advisory"
          }
        ]
      },
      {
        label: "💨 Wind & Gale",
        types: [
          {
            key: "High Wind Warning",
            label: "High Wind Warning"
          },
          {
            key: "High Wind Watch",
            label: "High Wind Watch"
          },
          {
            key: "Wind Advisory",
            label: "Wind Advisory"
          },
          {
            key: "Lake Wind Advisory",
            label: "Lake Wind Advisory"
          },
          {
            key: "Gale Warning",
            label: "Gale Warning"
          },
          {
            key: "Gale Watch",
            label: "Gale Watch"
          },
          {
            key: "Storm Warning",
            label: "Storm Warning"
          },
          {
            key: "Storm Watch",
            label: "Storm Watch"
          }
        ]
      },
      {
        label: "🌊 Marine & Surf",
        types: [
          {
            key: "High Surf Warning",
            label: "High Surf Warning"
          },
          {
            key: "High Surf Advisory",
            label: "High Surf Advisory"
          },
          {
            key: "Rip Current Statement",
            label: "Rip Current Statement"
          },
          {
            key: "Beach Hazards Statement",
            label: "Beach Hazards Statement"
          },
          {
            key: "Coastal Flood Warning",
            label: "Coastal Flood Warning"
          },
          {
            key: "Coastal Flood Watch",
            label: "Coastal Flood Watch"
          },
          {
            key: "Coastal Flood Advisory",
            label: "Coastal Flood Advisory"
          },
          {
            key: "Coastal Flood Statement",
            label: "Coastal Flood Statement"
          },
          {
            key: "Lakeshore Flood Warning",
            label: "Lakeshore Flood Warning"
          },
          {
            key: "Lakeshore Flood Watch",
            label: "Lakeshore Flood Watch"
          },
          {
            key: "Lakeshore Flood Advisory",
            label: "Lakeshore Flood Advisory"
          },
          {
            key: "Lakeshore Flood Statement",
            label: "Lakeshore Flood Statement"
          },
          {
            key: "Small Craft Advisory",
            label: "Small Craft Advisory"
          },
          {
            key: "Brisk Wind Advisory",
            label: "Brisk Wind Advisory"
          },
          {
            key: "Hazardous Seas Warning",
            label: "Hazardous Seas Warning"
          },
          {
            key: "Hazardous Seas Watch",
            label: "Hazardous Seas Watch"
          },
          {
            key: "Heavy Freezing Spray Warning",
            label: "Heavy Freezing Spray Warning"
          },
          {
            key: "Heavy Freezing Spray Watch",
            label: "Heavy Freezing Spray Watch"
          },
          {
            key: "Freezing Spray Advisory",
            label: "Freezing Spray Advisory"
          },
          {
            key: "Low Water Advisory",
            label: "Low Water Advisory"
          },
          {
            key: "Marine Weather Statement",
            label: "Marine Weather Statement"
          },
          {
            key: "sps:Coastal Splashover",
            label: "Coastal Splashover (SPS)"
          }
        ]
      },
      {
        label: "🔥 Fire",
        types: [
          {
            key: "Red Flag Warning",
            label: "Red Flag Warning"
          },
          {
            key: "Fire Weather Watch",
            label: "Fire Weather Watch"
          },
          {
            key: "Extreme Fire Danger",
            label: "Extreme Fire Danger"
          },
          {
            key: "Fire Warning",
            label: "Fire Warning"
          },
          {
            key: "Dense Smoke Advisory",
            label: "Dense Smoke Advisory"
          },
          {
            key: "sps:Elevated Fire Danger",
            label: "Elevated Fire Danger (SPS)"
          },
          {
            key: "sps:Smoke & Haze",
            label: "Smoke & Haze Plumes (SPS)"
          }
        ]
      },
      {
        label: "🌡️ Heat & Temp",
        types: [
          {
            key: "Extreme Heat Warning",
            label: "Extreme Heat Warning"
          },
          {
            key: "Extreme Heat Watch",
            label: "Extreme Heat Watch"
          },
          {
            key: "Heat Advisory",
            label: "Heat Advisory"
          }
        ]
      },
      {
        label: "🌫️ Air, Fog & Dust",
        types: [
          {
            key: "Air Quality Alert",
            label: "Air Quality Alert"
          },
          {
            key: "Air Stagnation Advisory",
            label: "Air Stagnation Advisory"
          },
          {
            key: "Dense Fog Advisory",
            label: "Dense Fog Advisory"
          },
          {
            key: "sps:Patchy Dense Fog",
            label: "Patchy Dense Fog (SPS)"
          },
          {
            key: "Dust Storm Warning",
            label: "Dust Storm Warning"
          },
          {
            key: "Dust Advisory",
            label: "Dust Advisory"
          },
          {
            key: "Blowing Dust Warning",
            label: "Blowing Dust Warning"
          },
          {
            key: "Blowing Dust Advisory",
            label: "Blowing Dust Advisory"
          },
          {
            key: "sps:Blowing Dust",
            label: "Blowing Dust (SPS)"
          },
          {
            key: "Hazardous Weather Outlook",
            label: "Hazardous Weather Outlook"
          },
          {
            key: "sps:Other Statements",
            label: "Other Special Statements (SPS)"
          }
        ]
      },
      {
        label: "🌋 Seismic & Volcano",
        types: [
          {
            key: "Earthquake Warning",
            label: "Earthquake Warning"
          },
          {
            key: "Volcano Warning",
            label: "Volcano Warning"
          },
          {
            key: "Ashfall Warning",
            label: "Ashfall Warning"
          },
          {
            key: "Ashfall Advisory",
            label: "Ashfall Advisory"
          }
        ]
      },
      {
        label: "🏛️ Civil Emergencies",
        types: [
          {
            key: "Civil Emergency Message",
            label: "Civil Emergency Message"
          },
          {
            key: "Civil Danger Warning",
            label: "Civil Danger Warning"
          },
          {
            key: "Law Enforcement Warning",
            label: "Law Enforcement Warning"
          },
          {
            key: "Blue Alert",
            label: "Blue Alert"
          },
          {
            key: "Child Abduction Emergency",
            label: "Child Abduction Emergency"
          },
          {
            key: "Evacuation Immediate",
            label: "Evacuation Immediate"
          },
          {
            key: "Shelter In Place Warning",
            label: "Shelter In Place Warning"
          },
          {
            key: "Hazardous Materials Warning",
            label: "Hazardous Materials Warning"
          },
          {
            key: "Nuclear Power Plant Warning",
            label: "Nuclear Power Plant Warning"
          },
          {
            key: "Radiological Hazard Warning",
            label: "Radiological Hazard Warning"
          },
          {
            key: "911 Telephone Outage",
            label: "911 Telephone Outage"
          },
          {
            key: "Local Area Emergency",
            label: "Local Area Emergency"
          },
          {
            key: "Short Term Forecast",
            label: "Short Term Forecast"
          },
          {
            key: "Administrative Message",
            label: "Administrative Message"
          },
          {
            key: "Test",
            label: "Operational Test Alert"
          }
        ]
      }
    ]
  },
  {
    provider: "nhc",
    name: "NOAA NHC Tropical",
    icon: "🌀",
    categories: [
      {
        label: "🌀 Tropical Hazard Types",
        types: [
          { key: "Hurricane", label: "Hurricane (Cat 1-5)" },
          { key: "Tropical Storm", label: "Tropical Storm" },
          { key: "Tropical Depression", label: "Tropical Depression & Post-Trop" },
          { key: "Subtropical Storm", label: "Subtropical Storm" },
          { key: "Formation Area", label: "Formation Area (TWO Disturbance)" }
        ]
      }
    ]
  },
  {
    provider: "spc",
    name: "NOAA SPC Convective Outlooks",
    icon: "⚡",
    isTiered: true,
    categories: [
      {
        label: "⚡ Convective Risk Tiers",
        types: [
          { key: "High Risk", label: "High Risk (Level 5 - PDS Outbreaks)", rank: 5 },
          { key: "Moderate Risk", label: "Moderate Risk (Level 4)", rank: 4 },
          { key: "Enhanced Risk", label: "Enhanced Risk (Level 3)", rank: 3 },
          { key: "Slight Risk", label: "Slight Risk (Level 2 - Recommended)", rank: 2 },
          { key: "Marginal Risk", label: "Marginal Risk (Level 1)", rank: 1 },
          { key: "General Thunderstorms", label: "General Thunderstorms (Level 0)", rank: 0 }
        ]
      }
    ]
  },
  {
    provider: "wpc",
    name: "NOAA WPC Excessive Rainfall",
    icon: "🌧️",
    isTiered: true,
    categories: [
      {
        label: "🌧️ Excessive Rainfall (ERO) Tiers",
        types: [
          { key: "High Risk", label: "High Risk ERO (Level 4 - Widespread)", rank: 4 },
          { key: "Moderate Risk", label: "Moderate Risk ERO (Level 3 - Numerous)", rank: 3 },
          { key: "Slight Risk", label: "Slight Risk ERO (Level 2 - Recommended)", rank: 2 },
          { key: "Marginal Risk", label: "Marginal Risk ERO (Level 1 - Isolated)", rank: 1 }
        ]
      }
    ]
  },
  {
    provider: "tsunami",
    name: "NOAA Tsunami Centers",
    icon: "🌊",
    categories: [
      {
        label: "🌊 Tsunami Threat Levels",
        types: [
          { key: "Tsunami Warning", label: "Tsunami Warning" },
          { key: "Tsunami Watch", label: "Tsunami Watch" },
          { key: "Tsunami Advisory", label: "Tsunami Advisory" }
        ]
      }
    ]
  },
  {
    provider: "space",
    name: "NOAA SWPC Space Weather",
    icon: "🛰️",
    categories: [
      {
        label: "🛰️ Space Weather Scales",
        types: [
          { key: "Geomagnetic", label: "Geomagnetic Storms (G-Scale G3–G5)" },
          { key: "Radiation", label: "Solar Radiation Storms (S-Scale S3–S5)" },
          { key: "Radio Blackout", label: "Radio Blackouts (R-Scale R3–R5)" }
        ]
      }
    ]
  },
  {
    provider: "nifc",
    name: "NIFC Wildfires",
    icon: "🔥",
    categories: [
      {
        label: "🔥 Wildfire Products",
        types: [{ key: "Active Wildfire", label: "Active Wildfire Perimeters (WFIGS)" }]
      }
    ]
  },
  {
    provider: "airnow",
    name: "EPA AirNow AQI",
    icon: "💨",
    categories: [
      {
        label: "💨 Particulate Pollutants",
        types: [
          { key: "PM2.5", label: "Fine Particulate (PM2.5 Smoke)" },
          { key: "PM10", label: "Coarse Particulate (PM10 Dust)" },
          { key: "Ozone", label: "Ground-Level Ozone (O3)" }
        ]
      }
    ]
  },
  {
    provider: "ipaws",
    name: "FEMA IPAWS & Civil",
    icon: "🏛️",
    categories: [
      {
        label: "🏛️ Civil Emergency Codes",
        types: [
          {
            key: "CEM",
            label: "Civil Emergency Message (CEM)"
          },
          {
            key: "CDW",
            label: "Civil Danger Warning (CDW)"
          },
          {
            key: "LEW",
            label: "Law Enforcement Warning (LEW)"
          },
          {
            key: "SPW",
            label: "Shelter in Place Warning (SPW)"
          },
          {
            key: "EVI",
            label: "Immediate Evacuation Warning (EVI)"
          },
          {
            key: "HMW",
            label: "Hazardous Materials Warning (HMW)"
          },
          {
            key: "CAE",
            label: "Child Abduction Emergency (Amber)"
          },
          {
            key: "BLU",
            label: "Blue Alert (Law Enforcement)"
          },
          {
            key: "TOE",
            label: "911 Telephone Outage Emergency (TOE)"
          },
          {
            key: "LAE",
            label: "Local Area Emergency (LAE)"
          },
          {
            key: "EAN",
            label: "Emergency Action Notification (EAS/WEA)"
          },
          {
            key: "Disaster Declaration",
            label: "OpenFEMA Major Disaster Declarations"
          }
        ]
      }
    ]
  },
  {
    provider: "gdelt",
    name: "GDELT Incident News",
    icon: "📰",
    categories: [
      {
        label: "📰 Security Incident Categories",
        types: [
          { key: "Security Incident", label: "Active Threats & Lockdowns" },
          { key: "Infrastructure Hazard", label: "Hazmat & Infrastructure Hazards" }
        ]
      }
    ]
  }
];
