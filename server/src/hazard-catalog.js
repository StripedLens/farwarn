// server/src/hazard-catalog.js
// Single canonical catalog for the 11 cron-ingested alerting feeds.
// Map-only layers (rivers, ndbc, tides, iem, flights, thermalHotspots) are intentionally excluded.

export const ALERTING_FEED_IDS = Object.freeze([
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
]);

export const URGENCY_LEVELS = Object.freeze(["critical", "urgent", "standard", "subtle", "off"]);

export const ACTIVE_URGENCY_LEVELS = Object.freeze(["critical", "urgent", "standard", "subtle"]);

export const LEGACY_TIER_MAP = Object.freeze({
  extreme: "critical",
  high: "urgent",
  medium: "standard",
  low: "subtle",
  critical: "critical",
  urgent: "urgent",
  standard: "standard",
  subtle: "subtle",
  off: "off"
});

export const ALERT_SOUND_CATALOG = Object.freeze([
  {
    id: "eas_attention",
    label: "Attention Tone",
    category: "Alert",
    description: "Dual-tone attention alert for high-priority location notices."
  },
  {
    id: "klaxon_pulse",
    label: "Pulsing Tone",
    category: "Alert",
    description: "Rapid pulsing alert tone for urgent location notifications."
  },
  {
    id: "high_low_siren",
    label: "High-Low Tone",
    category: "Alert",
    description: "Alternating high-low alert tone for critical location alerts."
  },
  {
    id: "classic_bell",
    label: "Classic Bell",
    category: "Alert",
    description: "Ringing bell tone for prominent location alerts."
  },
  {
    id: "urgent_triad",
    label: "Ascending Triad",
    category: "Notification",
    description: "Bright three-note alert tone for severe advisories."
  },
  {
    id: "double_ping",
    label: "Double Ping",
    category: "Notification",
    description: "Crisp double-tap alert tone for standard notifications."
  },
  {
    id: "radar_blip",
    label: "Radar Ping",
    category: "Notification",
    description: "Rising three-pulse weather radar ping."
  },
  {
    id: "soft_chime",
    label: "Soft Chime",
    category: "Notification",
    description: "Gentle two-note chime for low-priority notices."
  },
  {
    id: "none",
    label: "Silent (No Sound)",
    category: "Notification",
    description: "No audio playback; delivers silent notifications only."
  }
]);

export const HAZARD_CATALOG = Object.freeze([
  {
    id: "nws",
    label: "NWS Weather.gov",
    plainLabel: "National Weather Service Alerts",
    description:
      "Official watches, warnings, and advisories from the National Weather Service matched against your tracked locations.",
    helpText: "Polled every 5 minutes using official NWS polygon and county zone boundaries.",
    cadenceMinutes: 5,
    requiresAdminConfig: true,
    adminConfigFields: [
      { key: "contactEmail", label: "NOAA Fair-Use Compliance Email", type: "email", secret: false, required: false }
    ],
    defaultLevel: "urgent",
    thresholds: [
      {
        key: "bufferMiles",
        path: "nws.bufferMiles",
        label: "Warning Polygon Buffer",
        plainLabel: "Warning Area Buffer",
        description:
          "Adds an extra distance margin around NWS warning polygons so nearby storms trigger location alerts.",
        helpText: "Default: 2.0 mi. Increase to catch alerts just outside a tracked location boundary.",
        type: "number",
        min: 0,
        max: 50,
        step: 0.5,
        default: 2.0,
        unit: "mi"
      }
    ],
    categories: [
      {
        id: "nws_severe",
        label: "Severe Convective",
        plainLabel: "Tornado & Severe Storm Alerts",
        description: "Short-fuse tornado, severe thunderstorm, extreme wind, and dust storm bulletins.",
        helpText: "Triggered when an active NWS convective warning or watch overlaps a tracked location.",
        defaultLevel: "urgent",
        events: [
          {
            key: "nws:Tornado Emergency",
            label: "Tornado Emergency",
            plainLabel: "Tornado Emergency",
            description:
              "Rare, highest-tier NWS tornado bulletin issued when a large, confirmed tornado is tracking toward populated areas near your location.",
            helpText: "Default level: Critical. Issued only for confirmed, high-impact tornado paths.",
            defaultLevel: "critical"
          },
          {
            key: "nws:Tornado Warning",
            label: "Tornado Warning",
            plainLabel: "Tornado Warning",
            description:
              "A tornado has been detected by weather radar or reported nearby within the warned area around your tracked location.",
            helpText: "Default level: Critical. Polygon-based warning with typical duration of 30–60 minutes.",
            defaultLevel: "critical"
          },
          {
            key: "nws:Extreme Wind Warning",
            label: "Extreme Wind Warning",
            plainLabel: "Extreme Wind Warning",
            description:
              "Sustained destructive winds of 115 mph or greater are occurring or imminent near your tracked location.",
            helpText: "Default level: Critical. Threshold: sustained winds >= 115 mph.",
            defaultLevel: "critical"
          },
          {
            key: "nws:Tornado Watch",
            label: "Tornado Watch",
            plainLabel: "Tornado Watch",
            description:
              "Weather conditions over the next several hours are favorable for severe storms capable of producing tornadoes near your location.",
            helpText: "Default level: Urgent. Advance outlook covering a multi-county region.",
            defaultLevel: "urgent"
          },
          {
            key: "nws:Severe Thunderstorm Warning",
            label: "Severe Thunderstorm Warning",
            plainLabel: "Severe Thunderstorm Warning",
            description:
              "A thunderstorm producing wind gusts of 58 mph or higher, or hail at least 1 inch across, is affecting or approaching your location.",
            helpText: "Default level: Urgent. Threshold: winds >= 58 mph or hail >= 1 inch.",
            defaultLevel: "urgent"
          },
          {
            key: "nws:Severe Thunderstorm Watch",
            label: "Severe Thunderstorm Watch",
            plainLabel: "Severe Thunderstorm Watch",
            description:
              "Atmospheric conditions are favorable for severe thunderstorms with damaging winds and large hail in the broader area.",
            helpText: "Default level: Standard. Monitor for follow-up warnings.",
            defaultLevel: "standard"
          },
          {
            key: "nws:Dust Storm Warning",
            label: "Dust Storm Warning",
            plainLabel: "Dust Storm Warning",
            description:
              "Blowing dust with strong winds is rapidly reducing visibility to a quarter mile or less near your tracked location.",
            helpText: "Default level: Urgent. Threshold: visibility <= 1/4 mile with gusty winds.",
            defaultLevel: "urgent"
          },
          {
            key: "nws:Special Weather Statement",
            label: "Special Weather Statement",
            plainLabel: "Special Weather Statement",
            description:
              "Informational NWS notice for sub-severe storms, brief gusty winds, small hail, or localized travel hazards.",
            helpText: "Default level: Notice. Useful for early awareness before warnings are issued.",
            defaultLevel: "subtle"
          }
        ]
      },
      {
        id: "nws_tropical",
        label: "Tropical & Hurricane",
        plainLabel: "Hurricane & Tropical Storm Alerts",
        description: "NWS coastal and inland watches and warnings for tropical cyclones and storm surge.",
        helpText: "Matches official NWS tropical zones covering your tracked locations.",
        defaultLevel: "urgent",
        events: [
          {
            key: "nws:Hurricane Warning",
            label: "Hurricane Warning",
            plainLabel: "Hurricane Warning",
            description:
              "Sustained hurricane-force winds of 74 mph or higher are expected in the warned area within 36 hours.",
            helpText: "Default level: Critical. Threshold: sustained winds >= 74 mph within 36h.",
            defaultLevel: "critical"
          },
          {
            key: "nws:Storm Surge Warning",
            label: "Storm Surge Warning",
            plainLabel: "Storm Surge Warning",
            description:
              "Significant rising coastal water moving inland from the shoreline is expected near your tracked location within 36 hours.",
            helpText: "Default level: Critical. Coastal inundation alert within 36h.",
            defaultLevel: "critical"
          },
          {
            key: "nws:Tropical Storm Warning",
            label: "Tropical Storm Warning",
            plainLabel: "Tropical Storm Warning",
            description:
              "Sustained tropical storm winds of 39 to 73 mph are expected near your tracked location within 36 hours.",
            helpText: "Default level: Urgent. Threshold: sustained winds 39–73 mph within 36h.",
            defaultLevel: "urgent"
          },
          {
            key: "nws:Hurricane Watch",
            label: "Hurricane Watch",
            plainLabel: "Hurricane Watch",
            description: "Hurricane-force wind conditions are possible near your tracked location within 48 hours.",
            helpText: "Default level: Urgent. Advance notice window: 48 hours.",
            defaultLevel: "urgent"
          },
          {
            key: "nws:Tropical Storm Watch",
            label: "Tropical Storm Watch",
            plainLabel: "Tropical Storm Watch",
            description: "Tropical storm wind conditions are possible near your tracked location within 48 hours.",
            helpText: "Default level: Standard. Advance notice window: 48 hours.",
            defaultLevel: "standard"
          }
        ]
      },
      {
        id: "nws_flood",
        label: "Flooding & Hydrology",
        plainLabel: "Flash Flood & River Flood Alerts",
        description: "Warnings, watches, and advisories for rapid flash flooding and river or areal water rise.",
        helpText: "Matched against NWS flood polygons and hydrologic forecast zones.",
        defaultLevel: "urgent",
        events: [
          {
            key: "nws:Flash Flood Emergency",
            label: "Flash Flood Emergency",
            plainLabel: "Flash Flood Emergency",
            description:
              "Rare, highest-tier flood bulletin for severe, rapid water rise affecting areas near your tracked location.",
            helpText: "Default level: Critical. Issued for extreme, confirmed flash flood impacts.",
            defaultLevel: "critical"
          },
          {
            key: "nws:Flash Flood Warning",
            label: "Flash Flood Warning",
            plainLabel: "Flash Flood Warning",
            description:
              "Rapid flooding of creeks, low-lying roads, or drainage areas is occurring or imminent near your tracked location.",
            helpText: "Default level: Urgent. Short-fuse polygon warning from heavy rainfall or runoff.",
            defaultLevel: "urgent"
          },
          {
            key: "nws:Flood Warning",
            label: "Flood Warning",
            plainLabel: "Flood Warning",
            description:
              "River, stream, or widespread areal flooding is occurring or expected near your tracked location.",
            helpText: "Default level: Standard. Longer-duration flooding over hours or days.",
            defaultLevel: "standard"
          },
          {
            key: "nws:Flash Flood Watch",
            label: "Flash Flood Watch",
            plainLabel: "Flash Flood Watch",
            description:
              "Heavy rainfall could overwhelm local drainage or streams near your tracked location in the coming hours.",
            helpText: "Default level: Standard. Monitor for follow-up flood warnings.",
            defaultLevel: "standard"
          },
          {
            key: "nws:Flood Advisory",
            label: "Flood Advisory",
            plainLabel: "Flood Advisory",
            description:
              "Minor water ponding on roads, underpasses, and low-lying areas is expected near your tracked location.",
            helpText: "Default level: Notice. Nuisance flooding and localized travel delays.",
            defaultLevel: "subtle"
          }
        ]
      },
      {
        id: "nws_winter",
        label: "Winter Weather",
        plainLabel: "Snow, Ice & Freeze Alerts",
        description: "Blizzard, ice storm, heavy snow, winter advisory, and freeze notices.",
        helpText: "Matched to NWS winter weather zones around tracked locations.",
        defaultLevel: "standard",
        events: [
          {
            key: "nws:Blizzard Warning",
            label: "Blizzard Warning",
            plainLabel: "Blizzard Warning",
            description:
              "Sustained winds or gusts of 35 mph or higher with blowing snow reducing visibility below a quarter mile for 3+ hours.",
            helpText: "Default level: Urgent. Threshold: winds >= 35 mph and visibility < 1/4 mile.",
            defaultLevel: "urgent"
          },
          {
            key: "nws:Ice Storm Warning",
            label: "Ice Storm Warning",
            plainLabel: "Ice Storm Warning",
            description:
              "Significant freezing rain accumulation of 1/4 inch or more is expected, creating slick surfaces and potential power disruptions.",
            helpText: "Default level: Urgent. Threshold: ice accumulation >= 0.25 inches.",
            defaultLevel: "urgent"
          },
          {
            key: "nws:Winter Storm Warning",
            label: "Winter Storm Warning",
            plainLabel: "Winter Storm Warning",
            description:
              "Heavy snow, sleet, or freezing rain is occurring or expected to make local travel difficult near your tracked location.",
            helpText: "Default level: Standard. Significant winter precipitation accumulation.",
            defaultLevel: "standard"
          },
          {
            key: "nws:Winter Weather Advisory",
            label: "Winter Weather Advisory",
            plainLabel: "Winter Weather Advisory",
            description:
              "Light to moderate snow, sleet, or freezing drizzle may cause slippery roads and slower commutes.",
            helpText: "Default level: Notice. Minor to moderate winter travel impacts.",
            defaultLevel: "subtle"
          },
          {
            key: "nws:Freeze Warning",
            label: "Freeze Warning",
            plainLabel: "Freeze Warning",
            description:
              "Temperatures are expected to drop to 32°F or lower, which may affect exposed pipes and outdoor plants.",
            helpText: "Default level: Standard. Threshold: temperatures <= 32°F.",
            defaultLevel: "standard"
          }
        ]
      },
      {
        id: "nws_fire_wind",
        label: "Fire, Wind & Heat",
        plainLabel: "Fire Weather, High Wind & Heat Alerts",
        description: "Red flag fire conditions, strong non-thunderstorm winds, and excessive heat bulletins.",
        helpText: "Matched to NWS county and fire weather zones.",
        defaultLevel: "standard",
        events: [
          {
            key: "nws:Red Flag Warning",
            label: "Red Flag Warning",
            plainLabel: "Red Flag Warning",
            description:
              "Warm temperatures, low humidity, and gusty winds create heightened wildfire spread conditions near your location.",
            helpText: "Default level: Urgent. Critical fire weather conditions.",
            defaultLevel: "urgent"
          },
          {
            key: "nws:High Wind Warning",
            label: "High Wind Warning",
            plainLabel: "High Wind Warning",
            description:
              "Strong non-thunderstorm winds of 40 mph sustained or gusts of 58 mph or higher may down branches and power lines.",
            helpText: "Default level: Urgent. Threshold: sustained >= 40 mph or gusts >= 58 mph.",
            defaultLevel: "urgent"
          },
          {
            key: "nws:Excessive Heat Warning",
            label: "Excessive Heat Warning",
            plainLabel: "Excessive Heat Warning",
            description:
              "Prolonged high heat and humidity are expected near your tracked location, increasing heat stress outdoors.",
            helpText: "Default level: Standard. High daytime heat index with warm overnight lows.",
            defaultLevel: "standard"
          },
          {
            key: "nws:Wind Advisory",
            label: "Wind Advisory",
            plainLabel: "Wind Advisory",
            description:
              "Breezy to gusty winds may blow around unsecured outdoor items and create crosswinds for high-profile vehicles.",
            helpText: "Default level: Notice. Threshold: sustained 31–39 mph or gusts 46–57 mph.",
            defaultLevel: "subtle"
          },
          {
            key: "nws:Lake Wind Advisory",
            label: "Lake Wind Advisory",
            plainLabel: "Lake Wind Advisory",
            description:
              "Gusty winds across inland lakes and reservoirs are creating choppy waters for small watercraft.",
            helpText: "Default level: Notice. Threshold: winds 15–25 knots on inland lakes.",
            defaultLevel: "subtle"
          }
        ]
      },
      {
        id: "nws_marine_other",
        label: "Marine & Other Advisories",
        plainLabel: "Marine & Fog Advisories",
        description: "Coastal marine squalls and dense fog travel advisories.",
        helpText: "Matched to NWS marine and public forecast zones.",
        defaultLevel: "subtle",
        events: [
          {
            key: "nws:Special Marine Warning",
            label: "Special Marine Warning",
            plainLabel: "Special Marine Warning",
            description:
              "Short-duration marine storm with wind gusts of 34 knots (39 mph) or higher, waterspouts, or hail on nearby waters.",
            helpText: "Default level: Standard. Threshold: marine gusts >= 34 kt.",
            defaultLevel: "standard"
          },
          {
            key: "nws:Dense Fog Advisory",
            label: "Dense Fog Advisory",
            plainLabel: "Dense Fog Advisory",
            description: "Thick fog is reducing road visibility to a quarter mile or less near your tracked location.",
            helpText: "Default level: Notice. Threshold: visibility <= 1/4 mile.",
            defaultLevel: "subtle"
          }
        ]
      }
    ]
  },
  {
    id: "usgs",
    label: "USGS Earthquakes",
    plainLabel: "USGS Earthquake Activity",
    description:
      "Real-time earthquake reports from the U.S. Geological Survey filtered by magnitude and estimated felt distance from your tracked locations.",
    helpText: "Polled every 5 minutes. Alerts fire when a quake exceeds your magnitude and distance limits.",
    cadenceMinutes: 5,
    requiresAdminConfig: false,
    adminConfigFields: [],
    defaultLevel: "urgent",
    thresholds: [
      {
        key: "minMagnitude",
        path: "earthquakes.minMagnitude",
        label: "Min Regional Magnitude",
        plainLabel: "Minimum Nearby Magnitude",
        description: "Smallest earthquake magnitude near your tracked locations that will trigger an alert.",
        helpText: "Default: M 2.8. Higher values reduce alerts from minor tremors.",
        type: "number",
        min: 2.0,
        max: 8.0,
        step: 0.1,
        default: 2.8,
        unit: "M"
      },
      {
        key: "maxRadiusMiles",
        path: "earthquakes.maxRadiusMiles",
        label: "Max Felt Radius",
        plainLabel: "Maximum Alert Distance",
        description:
          "Furthest distance in miles from a tracked location where a regional earthquake can trigger an alert.",
        helpText: "Default: 300 mi. Caps how far away a quake can be and still notify you.",
        type: "number",
        min: 25,
        max: 500,
        step: 25,
        default: 300,
        unit: "mi"
      },
      {
        key: "globalEnabled",
        path: "earthquakes.global.enabled",
        label: "Global Major Quakes",
        plainLabel: "Track Major Worldwide Earthquakes",
        description:
          "Send alerts for major earthquakes anywhere worldwide, regardless of distance from your locations.",
        helpText: "Off by default. Uses the Min Global Magnitude threshold below when enabled.",
        type: "boolean",
        default: false
      },
      {
        key: "globalMinMagnitude",
        path: "earthquakes.global.minMagnitude",
        label: "Min Global Magnitude",
        plainLabel: "Minimum Worldwide Magnitude",
        description: "Smallest earthquake magnitude worldwide that triggers an alert when Global Major Quakes is on.",
        helpText: "Default: M 6.5. Only applies when Global Major Quakes is enabled.",
        type: "number",
        min: 5.0,
        max: 8.5,
        step: 0.1,
        default: 6.5,
        unit: "M"
      }
    ],
    categories: [
      {
        id: "usgs",
        label: "Seismic Events",
        plainLabel: "Earthquake Alerts",
        description: "Regional and optional worldwide earthquakes from USGS.",
        helpText: "Filtered by your magnitude and distance thresholds.",
        defaultLevel: "urgent",
        events: []
      }
    ]
  },
  {
    id: "nhc",
    label: "NHC Tropical Cyclones",
    plainLabel: "National Hurricane Center Storms",
    description:
      "Active hurricanes, tropical storms, forecast cones, and developing ocean disturbances tracked by the National Hurricane Center.",
    helpText: "Polled every 30 minutes across selected ocean basins.",
    cadenceMinutes: 30,
    requiresAdminConfig: false,
    adminConfigFields: [],
    defaultLevel: "urgent",
    thresholds: [
      {
        key: "bufferMiles",
        path: "nhc.bufferMiles",
        label: "Cone Safety Buffer",
        plainLabel: "Forecast Cone Buffer",
        description: "Extra miles added around the official NHC forecast track cone when matching tracked locations.",
        helpText: "Default: 25 mi. Helps give earlier notice if a storm track shifts.",
        type: "number",
        min: 0,
        max: 150,
        step: 5,
        default: 25,
        unit: "mi"
      },
      {
        key: "trackAtlantic",
        path: "nhc.trackAtlantic",
        label: "Atlantic Basin",
        plainLabel: "Track Atlantic Storms",
        description: "Include tropical systems in the Atlantic Ocean, Caribbean Sea, and Gulf of Mexico.",
        helpText: "Enabled by default.",
        type: "boolean",
        default: true
      },
      {
        key: "trackEasternPacific",
        path: "nhc.trackEasternPacific",
        label: "Eastern Pacific",
        plainLabel: "Track Eastern Pacific Storms",
        description: "Include tropical systems forming in the Eastern Pacific basin.",
        helpText: "Enabled by default.",
        type: "boolean",
        default: true
      },
      {
        key: "trackCentralPacific",
        path: "nhc.trackCentralPacific",
        label: "Central Pacific",
        plainLabel: "Track Central Pacific Storms",
        description: "Include tropical systems monitored in the Central Pacific basin (including Hawaii).",
        helpText: "Enabled by default.",
        type: "boolean",
        default: true
      },
      {
        key: "disturbancesEnabled",
        path: "nhc.disturbances.enabled",
        label: "Track Oceanic Disturbances",
        plainLabel: "Track Developing Tropical Disturbances",
        description: "Alert on early tropical waves and disturbances before they become named storms.",
        helpText: "Filtered by the 48-hour and 7-day formation probability thresholds below.",
        type: "boolean",
        default: true
      },
      {
        key: "h48MinProb",
        path: "nhc.disturbances.horizon48h.minProbability",
        label: "48h Min Probability",
        plainLabel: "48-Hour Formation Chance",
        description: "Minimum NHC 48-hour cyclone formation probability required to alert on a disturbance.",
        helpText: "Default: 40% (medium formation chance).",
        type: "number",
        min: 10,
        max: 100,
        step: 10,
        default: 40,
        unit: "%"
      },
      {
        key: "h7dMinProb",
        path: "nhc.disturbances.horizon7d.minProbability",
        label: "7d Min Probability",
        plainLabel: "7-Day Formation Chance",
        description: "Minimum NHC 7-day cyclone formation probability required to alert on a disturbance.",
        helpText: "Default: 40% (medium formation chance).",
        type: "number",
        min: 10,
        max: 100,
        step: 10,
        default: 40,
        unit: "%"
      }
    ],
    categories: [
      {
        id: "nhc",
        label: "Tropical Systems & Disturbances",
        plainLabel: "Hurricanes, Tropical Storms & Disturbances",
        description: "Named storms and developing tropical systems from NHC.",
        helpText: "Uses your cone buffer and basin selections.",
        defaultLevel: "urgent",
        events: []
      }
    ]
  },
  {
    id: "nifc",
    label: "NIFC Wildfires",
    plainLabel: "National Wildfires & Perimeters",
    description:
      "Active wildfire locations and mapped fire perimeters from the National Interagency Fire Center near your tracked locations.",
    helpText: "Polled every 2 hours. Automatically widens the alert radius when a Red Flag Warning is active.",
    cadenceMinutes: 120,
    requiresAdminConfig: false,
    adminConfigFields: [],
    defaultLevel: "urgent",
    thresholds: [
      {
        key: "standardBufferMiles",
        path: "wildfires.standardBufferMiles",
        label: "Standard Buffer",
        plainLabel: "Normal Wildfire Distance",
        description: "Alert distance in miles around active wildfire perimeters under normal weather conditions.",
        helpText: "Default: 5 mi from the mapped wildfire perimeter.",
        type: "number",
        min: 1,
        max: 50,
        step: 1,
        default: 5,
        unit: "mi"
      },
      {
        key: "escalatedBufferMiles",
        path: "wildfires.escalatedBufferMiles",
        label: "Red Flag Buffer",
        plainLabel: "High Fire-Risk Distance",
        description: "Wider alert distance used automatically when a Red Flag Warning is active near your location.",
        helpText: "Default: 15 mi during Red Flag fire weather conditions.",
        type: "number",
        min: 1,
        max: 100,
        step: 1,
        default: 15,
        unit: "mi"
      }
    ],
    categories: [
      {
        id: "nifc",
        label: "Active Wildfires & Perimeters",
        plainLabel: "Wildfire Perimeters",
        description: "Mapped wildfire incidents near your tracked locations.",
        helpText: "Uses Standard Buffer normally and Red Flag Buffer during critical fire weather.",
        defaultLevel: "urgent",
        events: []
      }
    ]
  },
  {
    id: "spc",
    label: "NOAA SPC Convective Outlooks",
    plainLabel: "Storm Prediction Center Severe Weather Outlooks",
    description:
      "Daily severe thunderstorm and tornado risk forecasts (Levels 1 to 5) from NOAA's Storm Prediction Center.",
    helpText: "Polled every 6 hours. Gives same-day advance notice before individual storm warnings are issued.",
    cadenceMinutes: 360,
    requiresAdminConfig: false,
    adminConfigFields: [],
    defaultLevel: "subtle",
    thresholds: [
      {
        key: "minRiskLevel",
        path: "spc.minRiskLevel",
        label: "Min Risk Level (1-5)",
        plainLabel: "Minimum Severe Storm Risk (1-5)",
        description: "Lowest Storm Prediction Center outlook level that will trigger a location alert.",
        helpText: "Default: Slight (Level 2/5). Raise to Enhanced or Moderate for fewer outlook notices.",
        type: "select",
        default: 2,
        options: [
          { value: 1, label: "Marginal (L1)" },
          { value: 2, label: "Slight (L2)" },
          { value: 3, label: "Enhanced (L3)" },
          { value: 4, label: "Moderate (L4)" },
          { value: 5, label: "High (L5)" }
        ]
      },
      {
        key: "bufferMiles",
        path: "spc.bufferMiles",
        label: "Polygon Buffer",
        plainLabel: "Outlook Area Buffer",
        description: "Extra distance margin around severe weather outlook regions when matching your locations.",
        helpText: "Default: 5 mi around the published SPC risk contour.",
        type: "number",
        min: 0,
        max: 50,
        step: 1,
        default: 5,
        unit: "mi"
      }
    ],
    categories: [
      {
        id: "spc",
        label: "Severe Weather Day 1 Outlook",
        plainLabel: "Same-Day Severe Storm Risk",
        description: "Day 1 severe thunderstorm outlook categories from Level 1 (Marginal) to Level 5 (High).",
        helpText: "Alerts when a tracked location falls inside or within the buffer of the outlook area.",
        defaultLevel: "subtle",
        events: [
          {
            key: "spc:HIGH",
            label: "High Risk (Level 5/5)",
            plainLabel: "High Severe Storm Risk (Level 5/5)",
            description:
              "Rare, widespread severe weather outbreak expected with strong tornadoes or destructive straight-line winds near your location.",
            helpText: "Level 5 of 5 — highest SPC convective outlook category.",
            defaultLevel: "critical"
          },
          {
            key: "spc:MDT",
            label: "Moderate Risk (Level 4/5)",
            plainLabel: "Moderate Severe Storm Risk (Level 4/5)",
            description:
              "Widespread severe storms likely near your tracked location, with potential for intense winds, large hail, or tornadoes.",
            helpText: "Level 4 of 5 — high confidence in numerous severe storms.",
            defaultLevel: "urgent"
          },
          {
            key: "spc:ENH",
            label: "Enhanced Risk (Level 3/5)",
            plainLabel: "Enhanced Severe Storm Risk (Level 3/5)",
            description:
              "Numerous severe thunderstorms possible near your tracked location, some potentially intense or persistent.",
            helpText: "Level 3 of 5 — elevated severe thunderstorm potential.",
            defaultLevel: "standard"
          },
          {
            key: "spc:SLGT",
            label: "Slight Risk (Level 2/5)",
            plainLabel: "Slight Severe Storm Risk (Level 2/5)",
            description:
              "Scattered severe thunderstorms are possible near your tracked location, usually short-lived or localized.",
            helpText: "Level 2 of 5 — scattered severe storm potential.",
            defaultLevel: "subtle"
          },
          {
            key: "spc:MRGL",
            label: "Marginal Risk (Level 1/5)",
            plainLabel: "Marginal Severe Storm Risk (Level 1/5)",
            description:
              "Isolated severe thunderstorms are possible near your tracked location with brief gusty winds or hail.",
            helpText: "Level 1 of 5 — isolated severe storm potential.",
            defaultLevel: "subtle"
          }
        ]
      }
    ]
  },
  {
    id: "wpc",
    label: "NOAA WPC Excessive Rainfall",
    plainLabel: "Excessive Rainfall & Flash Flood Outlooks (NOAA)",
    description:
      "Daily excessive rainfall risk forecasts (Levels 1 to 4) from NOAA's Weather Prediction Center highlighting where heavy rain could cause flash flooding.",
    helpText: "Polled every 3 hours. Helps you prepare for heavy rain near tracked locations.",
    cadenceMinutes: 180,
    requiresAdminConfig: false,
    adminConfigFields: [],
    defaultLevel: "subtle",
    thresholds: [
      {
        key: "minRiskLevel",
        path: "wpc.minRiskLevel",
        label: "Min Rainfall Risk (1-4)",
        plainLabel: "Minimum Rainfall Risk (1-4)",
        description:
          "Lowest excessive rainfall risk level that will trigger a location alert before flash flooding develops.",
        helpText: "Default: Slight (Level 2/4). Raise to Moderate or High for fewer rainfall notices.",
        type: "select",
        default: 2,
        options: [
          { value: 1, label: "Marginal (L1)" },
          { value: 2, label: "Slight (L2)" },
          { value: 3, label: "Moderate (L3)" },
          { value: 4, label: "High (L4)" }
        ]
      },
      {
        key: "bufferMiles",
        path: "wpc.bufferMiles",
        label: "Polygon Buffer",
        plainLabel: "Rainfall Area Buffer",
        description: "Extra miles around the rainfall outlook area when checking your tracked locations.",
        helpText: "Default: 5 mi around the published rainfall risk contour.",
        type: "number",
        min: 0,
        max: 50,
        step: 1,
        default: 5,
        unit: "mi"
      }
    ],
    categories: [
      {
        id: "wpc_ero",
        label: "Excessive Rainfall Risk",
        plainLabel: "Excessive Rainfall Risk Levels",
        description: "Four-level flash flood rainfall outlook scale from Marginal (1/4) to High (4/4).",
        helpText: "Based on probability of rainfall exceeding local flash flood guidance within 25 miles.",
        defaultLevel: "subtle",
        events: [
          {
            key: "wpc_ero:HIGH",
            label: "High Risk (Level 4/4)",
            plainLabel: "High Rainfall Risk (Level 4/4)",
            description:
              "Extreme rainfall is likely to cause widespread, significant flash flooding near your tracked location.",
            helpText: "At least 70% chance of rainfall exceeding flash flood guidance.",
            defaultLevel: "urgent"
          },
          {
            key: "wpc_ero:MDT",
            label: "Moderate Risk (Level 3/4)",
            plainLabel: "Moderate Rainfall Risk (Level 3/4)",
            description:
              "Heavy rain could cause flash flooding near your tracked location. Review outdoor property and monitor local updates.",
            helpText: "At least 40% chance of rainfall exceeding flash flood guidance.",
            defaultLevel: "standard"
          },
          {
            key: "wpc_ero:SLGT",
            label: "Slight Risk (Level 2/4)",
            plainLabel: "Slight Rainfall Risk (Level 2/4)",
            description:
              "Scattered heavy downpours could lead to localized flash flooding in urban or low-lying areas near your location.",
            helpText: "At least 15% chance of rainfall exceeding flash flood guidance.",
            defaultLevel: "subtle"
          },
          {
            key: "wpc_ero:MRGL",
            label: "Marginal Risk (Level 1/4)",
            plainLabel: "Marginal Rainfall Risk (Level 1/4)",
            description:
              "Isolated pockets of heavy rain could cause brief localized flooding near your tracked location.",
            helpText: "At least 5% chance of rainfall exceeding flash flood guidance.",
            defaultLevel: "subtle"
          }
        ]
      }
    ]
  },
  {
    id: "tsunami",
    label: "NOAA Tsunami Alerts",
    plainLabel: "Tsunami Warnings & Advisories (NOAA)",
    description:
      "Official tsunami warnings and coastal advisories from NOAA's National and Pacific Tsunami Warning Centers for coastal locations.",
    helpText: "Polled every 15 minutes for coastal locations within your Coastal Buffer.",
    cadenceMinutes: 15,
    requiresAdminConfig: false,
    adminConfigFields: [],
    defaultLevel: "critical",
    thresholds: [
      {
        key: "bufferMiles",
        path: "tsunami.bufferMiles",
        label: "Coastal Buffer",
        plainLabel: "Coastal Alert Distance",
        description: "Distance inland from affected coastlines used to match tsunami alerts to tracked locations.",
        helpText: "Default: 50 mi from affected coastal zones.",
        type: "number",
        min: 5,
        max: 200,
        step: 5,
        default: 50,
        unit: "mi"
      }
    ],
    categories: [
      {
        id: "tsunami",
        label: "Tsunami Advisories & Warnings",
        plainLabel: "Tsunami Warnings & Advisories",
        description: "Official coastal tsunami alerts from NOAA Tsunami Warning Centers.",
        helpText: "Includes both Tsunami Warnings and Tsunami Advisories.",
        defaultLevel: "critical",
        events: [
          {
            key: "nws:Tsunami Warning",
            label: "Tsunami Warning",
            plainLabel: "Tsunami Warning",
            description:
              "A tsunami capable of producing coastal flooding and strong waves is expected or occurring near affected coastal areas.",
            helpText: "Default level: Critical. Highest tsunami alert level for coastal inundation.",
            defaultLevel: "critical"
          },
          {
            key: "nws:Tsunami Advisory",
            label: "Tsunami Advisory",
            plainLabel: "Tsunami Advisory",
            description:
              "A tsunami capable of producing strong currents or hazardous waves near beaches and harbors is expected.",
            helpText: "Default level: Urgent. Focuses on shoreline, beach, and harbor wave hazards.",
            defaultLevel: "urgent"
          }
        ]
      }
    ]
  },
  {
    id: "airnow",
    label: "EPA AirNow Air Quality",
    plainLabel: "Air Quality & Smoke Alerts (EPA AirNow)",
    description:
      "Hourly Air Quality Index (AQI) measurements for wildfire smoke, fine particles (PM2.5), and ozone from EPA monitoring stations.",
    helpText: "Polled every 60 minutes. Requires an AirNow API key configured in Feed Endpoints.",
    cadenceMinutes: 60,
    requiresAdminConfig: true,
    adminConfigFields: [
      { key: "apiKey", label: "AirNow API Key", type: "secret", secret: true, envVar: "AIRNOW_API_KEY" }
    ],
    defaultLevel: "subtle",
    thresholds: [
      {
        key: "minAqi",
        path: "airnow.minAqi",
        label: "Min AQI Threshold",
        plainLabel: "Minimum Air Quality Index",
        description:
          "Lowest AQI score that triggers an air quality alert (101 = Unhealthy for Sensitive Groups, 151 = Unhealthy).",
        helpText: "Default: 151 AQI (Unhealthy). Lower to 101 for earlier smoke notices.",
        type: "number",
        min: 51,
        max: 300,
        step: 5,
        default: 151,
        unit: "AQI"
      },
      {
        key: "maxRadiusMiles",
        path: "airnow.maxRadiusMiles",
        label: "Monitor Radius",
        plainLabel: "Air Monitor Distance",
        description: "Maximum distance in miles from a tracked location to check nearby EPA air quality monitors.",
        helpText: "Default: 25 mi around each tracked location.",
        type: "number",
        min: 5,
        max: 100,
        step: 5,
        default: 25,
        unit: "mi"
      }
    ],
    categories: [
      {
        id: "airnow",
        label: "Smoke, PM2.5 & Ozone",
        plainLabel: "Air Quality & Wildfire Smoke",
        description: "EPA AirNow observations when local air quality crosses your AQI limit.",
        helpText: "Measures particulate matter (PM2.5) and ground-level ozone.",
        defaultLevel: "subtle",
        events: []
      }
    ]
  },
  {
    id: "space",
    label: "NOAA Space Weather",
    plainLabel: "Solar & Geomagnetic Weather (NOAA)",
    description:
      "Strong solar flares, radiation storms, and geomagnetic storms from NOAA's Space Weather Prediction Center that can affect GPS, radio, or power grids.",
    helpText: "Polled every 60 minutes. Tracks strong to extreme storms (G3–G5, R3–R5, S3–S5).",
    cadenceMinutes: 60,
    requiresAdminConfig: false,
    adminConfigFields: [],
    defaultLevel: "subtle",
    thresholds: [],
    categories: [
      {
        id: "space",
        label: "Geomagnetic & Solar Storms (G3-G5, R3-R5, S3-S5)",
        plainLabel: "Strong Solar & Geomagnetic Storms",
        description: "NOAA Space Weather alerts for strong geomagnetic, radio blackout, and solar radiation events.",
        helpText: "Applies globally across all tracked locations.",
        defaultLevel: "subtle",
        events: []
      }
    ]
  },
  {
    id: "ipaws",
    label: "FEMA Public Alerts & Declarations",
    plainLabel: "Federal Public Alerts & Disaster Declarations (FEMA)",
    description:
      "Official non-weather public alerts and federal disaster declarations published via FEMA's public alerting system (IPAWS) and OpenFEMA.",
    helpText: "Polled every 5 minutes. Covers civil notices, shelter advisories, and federal declarations.",
    cadenceMinutes: 5,
    requiresAdminConfig: true,
    adminConfigFields: [
      {
        key: "feedUrl",
        label: "Custom Public Alert Feed URL (Optional)",
        type: "url",
        secret: false,
        envVar: "IPAWS_OPEN_URL"
      },
      { key: "includeOpenFema", label: "Include OpenFEMA Disaster Declarations", type: "boolean", secret: false }
    ],
    defaultLevel: "critical",
    thresholds: [
      {
        key: "bufferMiles",
        path: "ipaws.bufferMiles",
        label: "Safety Buffer",
        plainLabel: "Alert Area Buffer",
        description: "Extra distance margin around FEMA public alert areas when matching tracked locations.",
        helpText: "Default: 2.0 mi around the published alert boundary.",
        type: "number",
        min: 0,
        max: 50,
        step: 0.5,
        default: 2.0,
        unit: "mi"
      }
    ],
    categories: [
      {
        id: "ipaws",
        label: "Public Safety Notices & Federal Declarations",
        plainLabel: "FEMA Public Alerts & Declarations",
        description: "FEMA public alert broadcasts and OpenFEMA disaster declarations.",
        helpText: "Matched to tracked locations by polygon, county, or state.",
        defaultLevel: "critical",
        events: []
      }
    ]
  },
  {
    id: "gdelt",
    label: "Local Incident & Utility News",
    plainLabel: "Local Incident & Utility News",
    description:
      "Regional news monitoring (powered by GDELT and local news feeds) for power outages, water advisories, road closures, and local incidents near your locations.",
    helpText: "Polled every 30 minutes and filtered by proximity and utility/local news toggles.",
    cadenceMinutes: 30,
    requiresAdminConfig: false,
    adminConfigFields: [],
    defaultLevel: "subtle",
    thresholds: [
      {
        key: "maxRadiusMiles",
        path: "gdelt.maxRadiusMiles",
        label: "Proximity Radius",
        plainLabel: "Local News Distance",
        description: "Maximum distance in miles from a tracked location to match geotagged local incident reports.",
        helpText: "Default: 10 mi around each tracked location.",
        type: "number",
        min: 1,
        max: 100,
        step: 1,
        default: 10,
        unit: "mi"
      },
      {
        key: "utilityKeywordsEnabled",
        path: "gdelt.utilityKeywordsEnabled",
        label: "Utilities & Infrastructure",
        plainLabel: "Track Power, Water & Utility Outages",
        description: "Include reports mentioning power outages, gas leaks, water main breaks, or telecom disruptions.",
        helpText: "Enabled by default.",
        type: "boolean",
        default: true
      },
      {
        key: "localNewsRssEnabled",
        path: "gdelt.localNewsRssEnabled",
        label: "Local News RSS",
        plainLabel: "Include Local News Feeds",
        description: "Supplement global news monitoring with local RSS news headlines near your tracked cities.",
        helpText: "Enabled by default.",
        type: "boolean",
        default: true
      },
      {
        key: "cityCountyMatchEnabled",
        path: "gdelt.cityCountyMatchEnabled",
        label: "City/County Title Match",
        plainLabel: "Match City & County Names in Headlines",
        description: "Match local news headlines that explicitly mention a tracked location's city or county name.",
        helpText: "Enabled by default to improve local relevance.",
        type: "boolean",
        default: true
      }
    ],
    categories: [
      {
        id: "gdelt",
        label: "Regional Security & Local Utility News",
        plainLabel: "Local Incident & Utility Reports",
        description: "Local utility disruptions, infrastructure notices, and regional incident news.",
        helpText: "Filtered by proximity radius and keyword toggles.",
        defaultLevel: "subtle",
        events: []
      }
    ]
  }
]);

export function getHazardCatalogFeed(feedId) {
  return (
    HAZARD_CATALOG.find(
      (f) =>
        f.id ===
        String(feedId || "")
          .toLowerCase()
          .trim()
    ) || null
  );
}

export function getAllCatalogEventSpecs() {
  const specs = [];
  for (const feed of HAZARD_CATALOG) {
    for (const cat of feed.categories) {
      for (const ev of cat.events) {
        specs.push({ ...ev, feedId: feed.id, categoryId: cat.id });
      }
    }
  }
  return specs;
}
