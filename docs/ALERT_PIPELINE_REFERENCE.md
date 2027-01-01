# Region Alerts Mission Control — Alert Pipeline & Data Flow Reference
**Version:** 2.0 (High-Reliability Architecture)  
**Scope:** Complete Ingestion-to-Notification Data Pipeline (Endpoints, Processing, Spatial Filtering, Classification, Rules, Toggles, and Dispatch Decision Trees)

---

## 1. High-Level Architectural Pipeline

The Region Alerts Mission Control backend executes an automated, high-cadence monitoring loop (via Cloudflare Cron Triggers or Node.js Standalone Runner) that fetches live hazard alerts across **10 scheduled federal and scientific endpoints**, supplemented by **5 on-demand map-only browsable layers** (`iem` hurricane model tracks, `ndbc` ocean buoys, `rivers` USGS height gauges, `tides` NOAA CO-OPS coastal water levels, and `thermalHotspots` NASA/VIIRS 375m satellite thermal anomalies). 

The lifecycle follows an 8-stage funnel from raw ingestion to the notification gateway:

```mermaid
flowchart TD
    A["10 Scheduled Alert Endpoints\n(NWS, USGS, NHC, NIFC, SPC, WPC, IPAWS, Space, Tsunami, AirNow)"] -->|Union Ingestion + fetchWithTimeout + Bounded Pools| B["Stage 1: Parallel Ingestion & Unified processFeedResult Guard\n(Overlapped NIFC fetch; retains active alerts if feed degrades)"]
    B -->|Raw Feeds Payload| C["Stage 2: Spatial & Proximity Engine\n(Buffered BBox Fast-Reject + Ray-casting, Cluster BBoxes, UGC Zones, Radial Haversine)"]
    C -->|Impacted Facilities Identified| D["Stage 3: Parsing, Enrichment & Telemetry\n(Hail/Wind scale, Tornado Verified vs Radar, SPS 10 IEM IBW types, River Gauges)"]
    D -->|Enriched Alert Objects| E["Stage 4: Per-User Filtering & Tree Silence Gate\n(Owner/Admin Scope, silencedGroupIds Cascade, syncFeedToggles, Blacklists, Thresholds)"]
    E -->|Per-User Filtered Alerts| F["Stage 5: Per-User Lifecycle State Engine\n(Tracks per-user USER_DISPATCH_STATE:<uid> & shared feedState; offloads via DISPATCH_QUEUE or inline DISPATCH_USER_CONCURRENCY)"]
    F -->|Active Hazard Comparison| G["Stage 6: Resolution & All-Clear Guard\n(Distinguishes Cancellation vs Expiration; prevents false All-Clear if same hazard ongoing)"]
    G -->|Approved Per-User Dispatches| H["Stage 7: Dispatch Formatter & Hierarchical Rollup\n(Group Tree Summaries, Clean Headlines, Time Windows, Threat Badges)"]
    H -->|SSRF-Validated Shared Gateways & Personal Targets| I["Stage 8: Notification System Gateway\n(Email/SMTP/SES, Telegram, WhatsApp, Signal, Cached-Auth FCM v1 Mobile Push)"]
```

---

## 1.1. Single Comprehensive Flowchart (Option 3)

The complete end-to-end pipeline connecting all 10 scheduled alert endpoints (plus 5 on-demand map-only layers), spatial engines, classification layers, filtering gates, and lifecycle queues to their final notification types.

> [!TIP]
> **Diagram Indicator Legend:**
> - 👤 **User Icon (`👤 [USER]`)**: **User-Controlled Gate or Setting** (Master feed toggles, custom polygon buffers, severity thresholds, alert type blacklists, quiet hours, All-Clear rules).
> - ⚙️ / 📦 **Standard Process Nodes**: **Automated Ingestion, Spatial Matching, Telemetry & VTEC Parsing**.
> - 🚨 / 🔔 / ✅ **Notification Nodes**: **Dispatched Alerts, Warnings, Subtle Notifications, and All-Clear Notices**.

```mermaid
flowchart TD
    classDef userControl stroke:#38bdf8,stroke-width:2px,stroke-dasharray:4 2;

    subgraph S1["Stage 1: 10 Scheduled Alert Feeds + 5 On-Demand Map Layers"]
        NWS["NWS Weather (api.weather.gov)"]
        SPC["SPC Convective (spc.noaa.gov)"]
        WPC["WPC Rain (mapservices.weather.noaa.gov)"]
        NHC["NHC Tropical (nhc.noaa.gov)"]
        NIFC["NIFC Fires (services3.arcgis.com)"]
        TSU["Tsunami Center (tsunami.gov)"]
        USGS["USGS Quakes (earthquake.usgs.gov)"]
        AIR["EPA AirNow (airnowapi.org)"]
        SWPC["SWPC Space (services.swpc.noaa.gov)"]
        IPAW["FEMA IPAWS (Custom CAP-XML + OpenFEMA)"]
        MAP_ONLY["Map-Only On-Demand Layers\n(Hurricane Model Tracks, NDBC Buoys, USGS Rivers, CO-OPS Tides, VIIRS Thermal)"]
    end

    subgraph S2["Stage 2: Spatial & Proximity Engine"]
        POLY["Polygon Ray-casting + Buffer\n(NWS, NHC, SPC, WPC, NIFC)"]
        RAD["Physical Distance & Dynamic Radius\n(USGS)"]
        UGC["Zone UGC & EAS SAME Match\n(NWS fallback, IPAWS, Tsunami)"]
        ENT["Global / Enterprise\n(AirNow lat/lon, SWPC Space, USGS Global)"]
    end

    subgraph S3["Stage 3: Sub-Alert Classification & Telemetry"]
        C_TOR["Tornado Classification\n(Verified vs Radar)"]
        C_SPS["Special Weather Statements\n(10 IEM IBW Categories)"]
        C_NHC["Tropical Category\n(Disturbance / Storm / Cat 1-5)"]
        C_SEIS["Earthquake Intensity\n(MMI & PAGER Impact)"]
        C_AQI["Air Quality Index\n(Ozone / PM2.5 / PM10)"]
    end

    subgraph S4["Stage 4: Configuration & Filtering Gate"]
        G_MAST{"👤 [USER] Master Feed Toggle\n(feeds.<feed>.enabled)"}:::userControl
        G_TYPE{"👤 [USER] Alert Type Blacklist\n(disabledAlertTypes.<feed>)"}:::userControl
        G_THRE{"👤 [USER] Minimum Threshold\n(minAqi, minMag, minRisk)"}:::userControl
    end

    subgraph S5["Stage 5: Multi-Dimensional Lifecycle Engine"]
        L_REC{"ALERT_RECORD in Storage?"}
        L_ESC{"Tornado Escalated?\n(Radar to Verified)"}
        L_EXT{"👤 [USER] Time Extension Rule\n(notificationRules.extended)"}:::userControl
        L_EXP{"Geographic Expansion?\n(New Facilities)"}
        L_END{"👤 [USER] All-Clear Resolution\n(allClear.mode / defaultLevel / perLevel)"}:::userControl
        L_QH{"👤 [USER] Quiet Hours Gate\n(quietHours.bypassLevels)"}:::userControl
    end

    subgraph S6["Stage 6: Dispatched Notification Types"]
        NOTIF_NEW["🚨 HAZARD ALERT (Immediate 24/7)"]
        NOTIF_ESC["🚨 [ESCALATION] HAZARD ALERT"]
        NOTIF_EXT["⏳ [EXTENDED] HAZARD NOTICE"]
        NOTIF_EXP["⚠️ [EXPANDED WARNING AREA]"]
        NOTIF_SUB["Subtle Notification (Silent Shade)"]
        NOTIF_CLR["🟢 [ALL-CLEAR] / 🟢 [CANCELLED EARLY]"]
    end

    NWS --> POLY & UGC
    SPC & WPC & NHC & NIFC --> POLY
    USGS --> RAD
    IPAW & TSU --> UGC
    USGS & AIR & SWPC --> ENT

    POLY & UGC --> C_TOR & C_SPS
    RAD --> C_SEIS
    POLY --> C_NHC
    ENT --> C_AQI

    C_TOR & C_SPS & C_NHC & C_SEIS & C_AQI --> G_MAST
    G_MAST -- Enabled --> G_TYPE
    G_TYPE -- Allowed --> G_THRE
    G_THRE -- Passes --> L_REC

    L_REC -- No Record --> NOTIF_NEW
    L_REC -- Record Exists --> L_ESC
    L_ESC -- Yes --> NOTIF_ESC
    L_ESC -- No --> L_EXT
    L_EXT -- Yes --> NOTIF_EXT
    L_EXT -- No --> L_EXP
    L_EXP -- Yes --> NOTIF_EXP
    L_EXP -- No --> L_QH
    L_QH -- Stepped Down --> NOTIF_SUB
    L_REC -. Dropped from Feed .-> L_END
    L_END -- Cleared Facilities --> NOTIF_CLR
```

---

## 1.2. Interactive Dynamic Canvas (Option 2)

For deep interactive exploration with live pan, zoom, keyword searching, and click-to-trace paths, open the interactive canvas visualizer:

* **File:** [`docs/pipeline_explorer.html`](./pipeline_explorer.html)
* **Features:**
  * Click any endpoint (e.g. `NWS`, `USGS`, `Rivers`) to highlight its animated downstream trace directly to its dispatched notification types.
  * Search box for filtering nodes by keyword (e.g., `verified`, `hail`, `action stage`, `extended`, `ozone`).
  * Slide-out inspection tray with exact API endpoints, polling cadence, spatial matching rules, and notification sample payloads.

---

## 1.3. Modular Domain Sub-Charts (Option 1)

### Sub-Chart A: Atmospheric & Convective Pipeline (`nws`, `spc`, `wpc`)

```mermaid
flowchart TD
    classDef userControl stroke:#38bdf8,stroke-width:2px,stroke-dasharray:4 2;

    subgraph INGEST_A["1. Ingestion"]
        NWS["NOAA NWS\n(/alerts/active)"]
        SPC["NOAA SPC\n(/day1otlk_cat.lyr.geojson)"]
        WPC["NOAA WPC\n(MapServer/0 Day 1 ERO)"]
    end

    subgraph SPATIAL_A["2. Spatial Matching"]
        N_POLY{"NWS Polygon?"}
        N_RAY["Ray-cast in Polygon\n(User Buffer: nws.bufferMiles)"]
        N_UGC["Fallback: Match County FIPS\nor Zone UGC"]
        SPC_RAY["Ray-cast in Convective Risk Polygon\n(Buffer: spc.bufferMiles)"]
        WPC_RAY["Ray-cast in Flash Flood ERO Polygon\n(Buffer: wpc.bufferMiles)"]
    end

    subgraph PARSE_A["3. Classification, Telemetry & Deduplication"]
        DEDUP_ID["VTEC + Canonical PRODUCT_ID & SeriesKey\n(Merges Multi-Segment Polygons & Non-VTEC Updates)"]
        TOR_CHK{"Tornado Warning?"}
        TOR_VER["Tornado: Verified (🎯 Observed)"]
        TOR_RAD["Tornado: Radar (📡 Rotation)"]
        SPS_CHK{"Special Weather Statement?"}
        SPS_CAT["10 IEM IBW Categories\n(Rotation, Lightning, Snow Squalls, Fog, etc.)"]
        RIV_NWS["Prefix River Gauge Location\n(from Description)"]
        TEL_HW["Extract Hail Size & Wind Gusts\n(CAP parameters & text)"]
    end

    subgraph FILTER_A["4. Filtering Gates"]
        FLT_MAST{"👤 [USER] Master Feed Toggle\n(feeds.nws.enabled)"}:::userControl
        FLT_TYP{"👤 [USER] Alert Type Blacklist\n(disabledAlertTypes.nws)"}:::userControl
        FLT_SPC{"👤 [USER] Minimum Convective Risk\n(spc.minRiskLevel >= 2)"}:::userControl
        FLT_WPC{"👤 [USER] Minimum Rainfall Risk\n(wpc.minRiskLevel >= 2)"}:::userControl
    end

    subgraph NOTIFY_A["5. Notification Trigger"]
        A_NEW["🚨 HAZARD ALERT (Immediate 24/7)"]
        A_ESC["🚨 [ESCALATION] Tornado Verified"]
        A_EXT["⏳ [EXTENDED] Hazard Notice (>= 15m)"]
        A_EXP["⚠️ [EXPANDED WARNING AREA]"]
        A_CLR["🟢 [ALL-CLEAR] / 🟢 [CANCELLED EARLY]"]
    end

    NWS --> N_POLY
    N_POLY -- Has Polygon --> N_RAY
    N_POLY -- No Polygon --> N_UGC
    SPC --> SPC_RAY
    WPC --> WPC_RAY

    N_RAY & N_UGC --> DEDUP_ID
    DEDUP_ID --> TOR_CHK & SPS_CHK & RIV_NWS & TEL_HW
    TOR_CHK -- Confirmed Ground --> TOR_VER
    TOR_CHK -- Radar Rotation --> TOR_RAD
    SPS_CHK --> SPS_CAT

    TOR_VER & TOR_RAD & SPS_CAT & RIV_NWS & TEL_HW --> FLT_MAST
    FLT_MAST -- Yes --> FLT_TYP
    SPC_RAY --> FLT_SPC
    WPC_RAY --> FLT_WPC

    FLT_TYP -- New --> A_NEW
    FLT_TYP -- Radar to Ground --> A_ESC
    FLT_TYP -- ends extended >= 15m --> A_EXT
    FLT_TYP -- New Facilities --> A_EXP
    FLT_TYP -- Threat Ended --> A_CLR
    FLT_SPC -- Passed --> A_NEW
    FLT_WPC -- Passed --> A_NEW
```

### Sub-Chart B: Tropical & Wildfire Pipeline (`nhc`, `nifc`)

```mermaid
flowchart TD
    classDef userControl stroke:#38bdf8,stroke-width:2px,stroke-dasharray:4 2;

    subgraph INGEST_B["1. Ingestion"]
        NHC["NOAA NHC\n(Cyclones GeoJSON & Track KML)"]
        NHC_TWO["NOAA NHC & CPHC TWO\n(gtwo_atl.kmz, gtwo_pac.kmz, gtwo_cpac.kmz)"]
        NIFC["NIFC Wildfires\n(ArcGIS FeatureServer REST)"]
    end

    subgraph SPATIAL_B["2. Spatial Matching"]
        NHC_WIND{"Within Wind Radii?"}
        NHC_64["Inside 64kt Swath (Extreme)"]
        NHC_34["Inside 34kt Swath (Severe)"]
        NHC_CONE["Inside Forecast Track Cone (Buffer: 25mi)"]
        NHC_DIST["🌐 Enterprise-Wide Broadcast\n(Bypasses Facility Proximity Check)"]
        NIFC_PERIM{"Perimeter Polygon?"}
        NIFC_POLY["Ray-cast Inside Fire Polygon"]
        NIFC_RAD["Radial Acreage Buffer (5.0-15.0 miles)"]
    end

    subgraph CLASSIFY_B["3. Classification"]
        NHC_CLASS["Classification: Disturbance, Tropical Storm, Hurricane Cat 1-5"]
        NHC_TWO_EVAL["Dual Horizons: 48-Hour & 7-Day Genesis Probabilities"]
        NIFC_CLASS["Correlate with NWS Red Flag Warning & Containment %"]
    end

    subgraph FILTER_B["4. Filters"]
        NHC_FLT{"👤 [USER] Sub-Type Blacklist & Basins\n(disabledAlertTypes.nhc)"}:::userControl
        NHC_DIST_FLT{"👤 [USER] Disturbance Thresholds & Basins\n(nhc.disturbances.basins, 48h/7d min %)"}:::userControl
        NIFC_FLT{"👤 [USER] Master Feed Toggle\n(feeds.nifc.enabled)"}:::userControl
    end

    subgraph NOTIFY_B["5. Notifications"]
        B_NEW["🚨 HAZARD ALERT: Hurricane / Wildfire"]
        B_EXT["⏳ [EXTENDED] Tropical Warning Notice"]
        B_DIST_NEW["🌊 [OCEAN DISTURBANCE]: Formation Area Detected"]
        B_DIST_INC["📈 [CYCLOGENESIS RISK INCREASE]: Prob Jump ≥ Delta"]
        B_DIST_DEC["📉 [CYCLOGENESIS RISK DECREASE]: Prob Drop ≥ Delta"]
        B_CLR["🟢 [ALL-CLEAR] Storm Moved Past / Fire Out"]
    end

    NHC --> NHC_WIND
    NHC_WIND -- 64kt --> NHC_64
    NHC_WIND -- 34kt --> NHC_34
    NHC_WIND -- Cone --> NHC_CONE
    NHC_TWO --> NHC_DIST --> NHC_TWO_EVAL --> NHC_DIST_FLT
    NIFC --> NIFC_PERIM
    NIFC_PERIM -- Yes --> NIFC_POLY
    NIFC_PERIM -- No --> NIFC_RAD

    NHC_64 & NHC_34 & NHC_CONE --> NHC_CLASS --> NHC_FLT
    NIFC_POLY & NIFC_RAD --> NIFC_CLASS --> NIFC_FLT

    NHC_FLT -- Allowed --> B_NEW
    NHC_FLT -- Extended --> B_EXT
    NHC_FLT -- Passed --> B_CLR
    NHC_DIST_FLT -- New Disturbance --> B_DIST_NEW
    NHC_DIST_FLT -- Probability Rose --> B_DIST_INC
    NHC_DIST_FLT -- Probability Dropped --> B_DIST_DEC
    NIFC_FLT -- Allowed --> B_NEW
    NIFC_FLT -- Contained --> B_CLR
```

### Sub-Chart C: Coastal, Marine & On-Demand Observation Layers (`tsunami`, map-only `rivers`, `ndbc`, `tides`, `thermalHotspots`)

```mermaid
flowchart TD
    classDef userControl stroke:#38bdf8,stroke-width:2px,stroke-dasharray:4 2;

    subgraph INGEST_C["1. Scheduled Coastal Feed + On-Demand Map Layers"]
        TSU["NTWC & PTWC Tsunami\n(CAP Atom XML)"]
        TID["NOAA CO-OPS Coastal Tides\n(Map-Only: /api/map/tides)"]
        RIV["USGS River Gauges\n(Map-Only: /api/map/rivers)"]
        NDBC["NOAA NDBC Buoys\n(Map-Only: /api/map/buoys)"]
        VIIRS["NASA/Esri VIIRS Thermal Hotspots\n(Map-Only: /api/map/thermal-hotspots)"]
    end

    subgraph SPATIAL_C["2. Spatial Matching / Viewport Browsing"]
        TSU_ZONE["Oceanic Coastal Basin Zones (+50mi buffer)"]
        MAP_BBOX["On-Demand Viewport BBox Query\n(No Cron Polling, No Alert Dispatch)"]
    end

    subgraph FILTERS_C["3. Threshold Gates"]
        TSU_GATE{"👤 [USER] Master Feed Toggle\n(feeds.tsunami.enabled)"}:::userControl
    end

    subgraph NOTIFY_C["4. Notifications / Map Output"]
        C_NEW["🚨 HAZARD ALERT: Tsunami Warning / Watch / Advisory"]
        C_MAP["🗺️ Interactive Map Markers & Popups Only"]
    end

    TSU --> TSU_ZONE --> TSU_GATE
    TID & RIV & NDBC & VIIRS --> MAP_BBOX --> C_MAP

    TSU_GATE -- Meets Threshold --> C_NEW
```

### Sub-Chart D: Geophysical, Air Quality & Civil Emergency Pipeline (`usgs`, `airnow`, `space`, `ipaws`)

```mermaid
flowchart TD
    classDef userControl stroke:#38bdf8,stroke-width:2px,stroke-dasharray:4 2;

    subgraph INGEST_D["1. Ingestion"]
        USGS["USGS Earthquakes\n(Magnitude, Depth, MMI, PAGER)"]
        AIR["EPA AirNow\n(AQI, Ozone, PM2.5, PM10)"]
        SWPC["NOAA SWPC\n(alerts.json: G3-G5, R3-R5, S3-S5)"]
        IPAW["FEMA IPAWS\n(Civil Emergency CAP-XML)"]
    end

    subgraph SPATIAL_D["2. Spatial Matching"]
        USGS_PHYS["Depth-aware GMPE felt radius:\n10^(0.43*M - 0.003*d - 0.75) mi (15-500mi)"]
        AIR_POINT["Facility Lat/Lon Cluster Query (distance: 25mi)"]
        SWPC_ENT["Global / Enterprise-Wide Broadcast"]
        IPAW_SAME["Custom CAP-XML areaDesc Substring Match + OpenFEMA State/County"]
    end

    subgraph FILTERS_D["3. Filtering & Thresholds"]
        USGS_THRE{"👤 [USER] Minimum Magnitude\n(earthquakes.minMagnitude: 2.8)"}:::userControl
        AIR_THRE{"👤 [USER] Minimum AQI & Pollutant Filter\n(airnow.minAqi: 151, Ozone/PM2.5)"}:::userControl
        SWPC_GATE{"👤 [USER] Master Feed Toggle\n(feeds.space.enabled)"}:::userControl
        IPAW_GATE{"👤 [USER] Master Feed & OpenFEMA\n(feeds.ipaws.enabled)"}:::userControl
    end

    subgraph NOTIFY_D["4. Notifications"]
        D_NEW["🚨 HAZARD ALERT: Earthquake, AQI, Space Storm"]
        D_EMERG["🚨 CIVIL EMERGENCY: Evacuation / Shelter"]
        D_CLR["🟢 [ALL-CLEAR] AQI Improved / Event Ended"]
    end

    USGS --> USGS_PHYS --> USGS_THRE
    AIR --> AIR_POINT --> AIR_THRE
    SWPC --> SWPC_ENT --> SWPC_GATE
    IPAW --> IPAW_SAME --> IPAW_GATE

    USGS_THRE -- Passes --> D_NEW
    AIR_THRE -- Passes --> D_NEW
    AIR_THRE -- Receded --> D_CLR
    SWPC_GATE -- Passes --> D_NEW
    IPAW_GATE -- Passes --> D_EMERG
```

---

---

## 2. Ingestion Endpoints Reference Matrix

| # | Provider / Key | Upstream API Source | Protocol / Format | Polling Cadence | Geographic Scope |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | `nws` | NOAA National Weather Service (`api.weather.gov/alerts/active`) | HTTPS / GeoJSON (CAP 1.2) | 5 minutes | Statewide (facilities states) or Nationwide batch (>5 states) |
| **2** | `usgs` | USGS Earthquake Hazards Program (`earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson`) | HTTPS / GeoJSON | 5 minutes | Global / US Proximity |
| **3** | `nhc` | NOAA National Hurricane Center (`nhc.noaa.gov/CurrentStorms.json` & KMZ) | HTTPS / JSON & KMZ | 5 minutes (outlooks 15; storm map files when an advisory changes) | Atlantic, Eastern & Central Pacific Basins |
| **4** | `nifc` | National Interagency Fire Center (`services3.arcgis.com/.../FeatureServer/0/query`) | HTTPS / Esri FeatureServer GeoJSON | 15 minutes | Contiguous US & Alaska |
| **5** | `spc` | NOAA Storm Prediction Center (`spc.noaa.gov/products/outlook/day1otlk_cat.lyr.geojson`) | HTTPS / GeoJSON (Day 1) | 15 minutes | Continental US (CONUS) |
| **6** | `wpc` | NOAA Weather Prediction Center (`mapservices.weather.noaa.gov/.../wpc_precip_hazards/MapServer/0/query`) | HTTPS / GeoJSON (Day 1) | 15 minutes | Continental US (CONUS) |
| **7** | `ipaws` | Optional Custom CAP-XML (`env.IPAWS_OPEN_URL` / `config.ipaws.feedUrl`) + OpenFEMA Disaster Declarations | HTTPS / CAP-XML & JSON | 60 minutes (5 with a custom feed) | Custom CAP `areaDesc` substring match + OpenFEMA state/county |
| **8** | `space` | NOAA Space Weather Prediction Center (`services.swpc.noaa.gov/products/alerts.json`) | HTTPS / JSON (`G3-G5`, `R3-R5`, `S3-S5`) | 5 minutes | Enterprise / Global Space Environment |
| **9** | `tsunami`| NOAA NTWC (`tsunami.gov/events/xml/PAAQAtom.xml`) & PTWC (`tsunami.gov/events/xml/PHEBAtom.xml`) | HTTPS / Atom XML (CAP-XML) | 5 minutes | Pacific, Atlantic, Gulf Coast, Caribbean (+50 mi default buffer) |
| **10**| `airnow`| EPA AirNow API (`airnowapi.org/aq/observation/latLong/current/`) | HTTPS / JSON | 60 minutes | 0.1-degree Facility Coordinate Clusters (max 10 clusters/run) |
| **M1**| `iem` *(Map Only)* | National Hurricane Center ATCF model files (`ftp.nhc.noaa.gov/atcf/aid_public/`) | Gzipped ATCF text, served as GeoJSON (`/api/storms/spaghetti`) | 30 min while a named storm is active (Map Only) | Real Tracks of up to 11 Models, Runs from the Last 12 Hours |
| **M2**| `ndbc` *(Map Only)* | NOAA National Data Buoy Center (`ndbc.noaa.gov/data/latest_obs/latest_obs.txt`) | HTTPS / GeoJSON (`/api/map/buoys`) | On-Demand (5m cache, Map Only) | US & Global Offshore Buoys in Map Viewport |
| **M3**| `rivers` *(Map Only)* | USGS Water Data API (`api.waterdata.usgs.gov/ogcapi/v1`) | HTTPS / GeoJSON (`/api/map/rivers`) | On-Demand (3m cache, Zoom 7+, Map Only) | Active USGS River Height Gauges (`00065`) in Viewport (≤24 deg²) |
| **M4**| `thermalHotspots` *(Map Only)* | Esri / NASA FIRMS VIIRS 375m (`Satellite_VIIRS_Thermal_Hotspots_and_Fire_Activity/FeatureServer/0`) | HTTPS / GeoJSON (`/api/map/thermal-hotspots`) | On-Demand (5m cache, Map Only) | Global VIIRS 375m Thermal Anomalies in Viewport (24h/48h/7d) |
| **M5**| `tides` *(Map Only)* | NOAA CO-OPS Coastal Tides (`api.tidesandcurrents.noaa.gov/api/prod/datagetter`) | HTTPS / GeoJSON (`/api/map/tides`, MLLW) | On-Demand (5m cache, Map Only) | US Coastal & Great Lakes Stations in Viewport (max 24 stations) |

---

## 3. Detailed Endpoint-by-Endpoint Processing & Data Extraction

### 3.1. NOAA National Weather Service (`nws`)
* **URL:** `https://api.weather.gov/alerts/active?status=actual&message_type=alert,update` (nationwide batch when >5 states or marine/territory zones are monitored) or per-state queries `https://api.weather.gov/alerts/active?area={STATE}&status=actual&message_type=alert,update`.
* **Operational Ingestion & VTEC Filtering (`server/src/feeds/nws.js`):**
  * **Status & Message Type Rejection:** Drops any feature where `properties.status` is non-`actual` (`Exercise`, `System`, `Test`, `Draft`) or `properties.messageType` is `cancel`, and skips expired bulletins where `ends <= sent`.
  * **Operational VTEC Enforcement:** Inspects `parameters.VTEC` and rejects any alert containing `/T.` test VTEC or non-`/O.` operational VTEC (including alerts whose only matched VTEC strings are non-`/O.` or terminal `CAN`/`EXP`/`UPG` actions). Test/drill products (`Practice/Demo Warning`, `Test Message`) are filtered out rather than dispatched as active alerts.
* **Data Extracted:**
  * VTEC Parameter: `/action.office.phenomena.significance.etn.times/` (e.g., `/O.CON.KCHS.TO.A.0679.000000T0000Z-261011T0000Z/`).
  * WMO & AWIPS Product Headers: `parameters.WMOidentifier` (`TTAAii CCCC DDHHMM [CCA]`, e.g., `WWUS82 KCHS 171830 CCA`) and `parameters.AWIPSidentifier` (`AFOSPIL`, e.g., `SPSCHS`).
  * Telemetry: `parameters.maxHailSize`, `parameters.maxWindGust`, `parameters.tornadoDetection`, `parameters.damageThreat`, `parameters.flashFloodDamageThreat`.
  * Timestamps: `props.onset` (fallback `props.effective`), `props.ends` (fallback `props.expires`), `props.sent`.
  * Geometry: Exact GeoJSON polygon coordinates; fallback to `geocode.UGC` and `geocode.SAME`.
* **Spatial Matching Rules:**
  1. **Buffered Bounding-Box Fast-Reject (`expandBoundingBox`):** Before traversing polygon rings or segments, `pointNearGeometry` computes a latitude-aware, antimeridian-safe buffered bounding box to immediately skip distant facilities in $O(1)$.
  2. **Strict Polygon Priority:** If the alert provides a Polygon or MultiPolygon, ray-casting (`pointInGeometry` / `pointNearGeometry`) is tested with a configurable buffer (`config.nws.bufferMiles`, default `2.0 miles`). Facilities within the county but outside the polygon are **strictly unimpacted**.
  3. **UGC / SAME Fallback:** If and only if no polygon exists, the facility matches if its `zoneUgc`, `countyFips`, or `fireZone` is listed in the alert's `geocode.UGC` or `geocode.SAME`.
* **Sub-Alert Classification & All 111 Official Event Types:**
  * **13 Simplified Hazard Accordion Families:** In Mission Control System Settings and Map layers, all **111 official NOAA NWS hazard event types** (plus 10 Special Weather Statement sub-categories) are categorized into 13 collapsible accordion groups (collapsed by default for clean vertical hierarchy and optimal 3-column mosaic tiling):
    1. `🌪️ Tornado` (4 types: Tornado Warning, Tornado Watch, Extreme Wind Warning, Severe Weather Statement)
    2. `⚡ Storms & Convective` (5 types: Severe Storm Warning, Severe Storm Watch, Flash Flood Statement, Severe Storm Winds/Hail SPS, Severe Storm Lightning/Rain SPS)
    3. `🌊 Flood` (8 types: Flash Flood Warning, Flash Flood Watch, Flood Warning, Flood Watch, Flood Advisory, Hydrologic Advisory, Flood Statement, Hydrologic Statement)
    4. `❄️ Winter` (18 types: Blizzard Warning/Watch, Ice Storm Warning, Winter Storm Warning/Watch, Heavy Snow Warning, Winter Weather Advisory, Snow Squall Warning, Lake Effect Snow Warning/Watch/Advisory, Freezing Rain/Drizzle Advisory, Freezing Fog Advisory, Frost Advisory, Freeze Warning/Watch, Extreme Cold Warning/Watch, Cold Weather Advisory, Avalanche Warning/Watch/Advisory, Winter Snow Squalls SPS, Winter Black Ice SPS)
    5. `🌀 Tropical` (11 types: Hurricane Warning/Watch, Tropical Storm Warning/Watch, Storm Surge Warning/Watch, Hurricane Statement, Tropical Depression Statement, Typhoon Warning/Watch, Tropical Disturbance SPS)
    6. `🌊 Tsunami` (3 types: Tsunami Warning, Tsunami Watch, Tsunami Advisory)
    7. `💨 Wind & Gale` (8 types: High Wind Warning/Watch, Wind Advisory, Lake Wind Advisory, Gale Warning/Watch, Storm Warning/Watch, Hurricane Force Wind Warning/Watch, Gusty Wind Bursts SPS)
    8. `🌊 Marine & Surf` (21 types: Marine Weather Statement, Special Marine Warning, Coastal Flood Warning/Watch/Advisory/Statement, Lakeshore Flood Warning/Watch/Advisory/Statement, High Surf Warning/Advisory, Rip Current Statement, Beach Hazards Statement, Hazardous Seas Warning/Watch, Heavy Freezing Spray Warning/Watch, Freezing Spray Advisory, Low Water Advisory, Small Craft Advisory, Brisk Wind Advisory)
    9. `🔥 Fire` (7 types: Red Flag Warning, Fire Weather Watch, Extreme Fire Danger, Dense Smoke Advisory, Fire Warning, Elevated Fire Danger SPS)
    10. `🌡️ Heat & Temp` (3 types: Extreme Heat Warning, Extreme Heat Watch, Heat Advisory)
    11. `🌫️ Air, Fog & Dust` (10 types: Air Quality Alert, Air Stagnation Advisory, Dense Fog Advisory, Dust Storm Warning, Blowing Dust Warning/Advisory, Dust Advisory, General Notice SPS, Blowing Dust SPS, Special Weather Statement)
    12. `🌋 Seismic & Volcano` (4 types: Earthquake Warning, Volcano Warning, Ashfall Warning, Ashfall Advisory)
    13. `🏛️ Civil Emergencies` (13 types: Civil Emergency Message, Civil Danger Warning, Law Enforcement Warning, Shelter in Place Warning, Evacuation Immediate, Hazardous Materials Warning, Child Abduction Emergency, Blue Alert, 911 Telephone Outage Emergency, Local Area Emergency, Emergency Action Notification, Disaster Declaration, Administrative Message)
  * **Tornado Warning:**
    * *Verified:* If `tornadoDetection === "OBSERVED"` or description indicates confirmed spotted tornado on the ground $\rightarrow$ `Tornado Warning - Verified` (`🎯 SPOTTED ON GROUND`).
    * *Radar Indicated:* Doppler radar rotation $\rightarrow$ `Tornado Warning - Radar` (`📡 DOPPLER RADAR INDICATED ROTATION`).
  * **Special Weather Statement (10 IEM IBW Sub-types):**
    1. `Strong Thunderstorms (Brief Spin-Up / Rotation Possible)`
    2. `Strong Thunderstorms (Frequent Lightning, Heavy Rain)`
    3. `Strong Thunderstorms (Winds to X MPH, Hail)`
    4. `Elevated Fire Danger`
    5. `Patchy Dense Fog`
    6. `Snow Squalls`
    7. `Black Ice & Flash Freeze`
    8. `Gusty Wind Bursts`
    9. `Blowing Dust`
    10. `General Notice`
  * **River Flood Warning / Advisory Disambiguation:**
    * Description is parsed for river name and gauge station (`Congaree River At Carolina Eastman`). The headline is cleanly prefixed so concurrent river warnings in the same county are immediately distinguishable.
* **Stable Event Key & Canonical `PRODUCT_ID` Deduplication (`extractNwsProductId`):**
  * **VTEC Alerts (Watches, Warnings, Advisories):** Scoped per WFO, phenomena, significance, and Event Tracking Number $\rightarrow$ `nws:<office>:<phenomena>:<significance>:<etn>` (e.g. `nws:KCHS:TO:A:0679`, `nws:PAFC:HW:A:0001`).
  * **Non-VTEC Bulletins (`SPS`, `FLS`, `ESF`, `RVS`, `AQA`):**
    1. **Canonical IEM/NWS `PRODUCT_ID`:** Constructed from `props.sent` UTC minute (`YYYYMMDDHHmm`), 4-char WFO (`CCCC`), 6-char WMO data designator (`TTAAii`), and 6-char AWIPS PIL (`AFOSPIL`) $\rightarrow$ `YYYYMMDDHHmm-CCCC-TTAAii-AFOSPIL` (e.g., `202610171830-KCHS-WWUS82-SPSCHS`). Automatically strips WMO `CCA`/`CCB` correction suffixes.
    2. **In-Batch Deduplication Key (`nonVtecEventKey`):** `nws:product:${productId}:${ugcSig}` (where `ugcSig` is the sorted UGC/SAME zone signature). Deduplicates multi-state border queries, multi-segment broadcasts, and same-minute WMO corrections while keeping simultaneous storm cells in different counties distinct.
    3. **Multi-Segment Geometry Union (`mergeAlertGeometries`):** When multiple polygon segments merge under the same event key, their geometries are combined into a unified `MultiPolygon` so the Map renders every segment.
    4. **Cross-Cron Series Key (`seriesKey`):** `nws:series:${wfo}:${awipsId}:${ugcSig}:${expMin}`. Remains invariant when a forecaster re-transmits a non-VTEC statement minutes later (shifting the WMO timestamp minute) to fix a typo for the same WFO, PIL, zones, and expiration window—preventing both duplicate alert notifications and false All-Clear dispatches.

---

### 3.2. USGS Earthquakes (`usgs`)
* **URL:** `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson`
* **Defaults:** `earthquakes.minMagnitude = 2.8`, `earthquakes.maxAgeMinutes = 120`, `earthquakes.global.minMagnitude = 6.5`.
* **Data Extracted:**
  * `properties.mag` (Magnitude, e.g. 5.4)
  * `properties.place` (Geographic description, e.g. "12 km S of Ridgecrest, CA")
  * `geometry.coordinates` (`[longitude, latitude, depthKm]`, defaulting depth to `10` km when omitted)
  * `properties.time` (Epoch ms; filtered to `maxAgeMinutes` = 120 min)
* **Spatial Matching Rules:**
  * Distance from epicenter to facility calculated via Haversine formula.
  * Depth-Aware GMPE Felt Shaking Radius (`server/src/engine/physics.js`):
    $$\text{Felt Radius (miles)} = 10^{(0.43 \times M - 0.003 \times \text{depthKm} - 0.75)}$$
    Returns `0` for $M < 2.5$; clamps hypocentral depth to $\ge 1\text{ km}$; enforces a **15-mile** floor for $M \ge 3.0$ (**5-mile** floor for $2.5 \le M < 3.0$) and a **500-mile** hard ceiling cap.

<!-- DOC_SYNC:GMPE_PARAMS:START -->
| Parameter Key | Value | Unit / Description |
| :--- | :--- | :--- |
| `minMagnitudeForRadius` | `2.5` | Minimum magnitude to compute non-zero felt radius |
| `defaultDepthKm` | `10` | Default hypocentral depth (km) when omitted |
| `minDepthKm` | `1` | Minimum clamped depth (km) |
| `magnitudeCoeff` | `0.43` | Magnitude coefficient in depth-aware GMPE exponent |
| `depthCoeff` | `0.003` | Depth attenuation coefficient per km |
| `intercept` | `0.75` | Empirical logarithmic intercept |
| `minFloorM3PlusMiles` | `15` | Minimum felt radius floor (miles) for M >= 3.0 |
| `minFloorSubM3Miles` | `5` | Minimum felt radius floor (miles) for 2.5 <= M < 3.0 |
| `maxCapMiles` | `500` | Maximum felt radius hard cap (miles) |
<!-- DOC_SYNC:GMPE_PARAMS:END -->

* **Sub-Alert Classification (Severity Tiers in `server/src/feeds/usgs.js`):**
  * `Extreme` ($M \ge 7.0$)
  * `Severe` ($5.0 \le M < 7.0$)
  * `Moderate` ($4.0 \le M < 5.0$)
  * `Minor` ($M < 4.0$)

<!-- DOC_SYNC:USGS_SEVERITY:START -->
| Tier Key | Severity | Minimum Magnitude |
| :--- | :--- | :--- |
| `extremeMinMag` | `Extreme` | `7.0` |
| `severeMinMag` | `Severe` | `5.0` |
| `moderateMinMag` | `Moderate` | `4.0` |
<!-- DOC_SYNC:USGS_SEVERITY:END -->

---

### 3.3. NOAA National Hurricane Center (`nhc`)
* **URL:** `https://www.nhc.noaa.gov/CurrentStorms.json` (Active cyclones JSON + KMZ forecast track, cone of uncertainty, best track, and wind radii + GTWO disturbance genesis KMZ/RSS).
* **Data Extracted:**
  * Storm Name, Basin (Atlantic, Eastern Pacific, Central Pacific), Classification (Tropical Depression, Tropical Storm, Hurricane, Major Hurricane).
  * Wind Speed (MPH), Central Pressure (mb), Direction (`headingDeg`), Forward Speed (`speedMph`).
  * Wind Radii Polygons: 34-knot (Tropical Storm force), 50-knot, and 64-knot (Hurricane force) parsed from KMZ layers for threat matching and map visualization.
  * Forecast Cone: 5-day uncertainty polygon parsed from KMZ layers for threat matching and map visualization.
* **Spatial Matching Rules:**
  * `chooseStormFiles` prioritizes matching-critical assets (`coneGeometry` and `windData`) ahead of display-only tracks (`trackData` and `bestData`) within the 12-file (`STORM_FILES_PER_CHECK`) per-poll budget.
  * Active storms in `server/src/feeds/nhc.js` evaluate each facility after `fetchStormKmzAssets` using:
    1. Always-on **200-mile** inner safety floor (`FEED_DEFAULTS.nhc.innerSafetyRadiusMiles`, `dist <= 200` mi) around the storm center.
    2. Buffered 5-day forecast cone and wind-radii (34-kt, 50-kt, 64-kt) polygon matching via `matchFacilitiesToGeometry` with `config.nhc.bufferMiles` (default `25.0` mi, negative/non-finite clamped to `0`) and antimeridian-safe ray-casting in `pointInPolygon`.
    3. Graded **500-mile** Haversine fallback (`FEED_DEFAULTS.nhc.proximityRadiusMiles`): per-asset status (`fresh`, `cached_same_advisory`, `stale_advisory`, `none_published`, `failed`) reuses the last cached copy (up to 12 hours for map display) plus the 200-mile inner radius for up to 1 hour (`STORM_FILE_REFRESH_MINUTES`) on transient download failures or stale advisories; the 500-mile fallback is added only when no cached copy exists or a required layer stays missing/out of date for more than 1 hour (never triggered solely because `windData` is `none_published` when `coneGeometry` is fresh or `cached_same_advisory`).
  * **Two-Advisory Cancellation Hysteresis (`kept` / `memo.holds`):** Previously matched facilities that leave the matched set are held in `affectedFacilityIds` and `threatenedFacilityIds` while matching data is degraded or until two consecutive distinct storm advisories place them outside (derived from `publicAdvisory.advNum`, falling back to `trackCone.advNum` / `forecastTrack.advNum` / issuance). Holds reset immediately on re-match, are capped at **24 hours**, and are pruned immediately when NHC removes the storm so full All Clears fire normally.
  * Per-facility match reasons (`matchReasonsByFacility` / `affectedFacilities`) label each site (highest wind tier, near storm center, forecast cone, 500-mile fallback, or held from prior advisory) and render in grouped alert summaries.
  * *(Note: `calculateStormApproachTrajectory` in `server/src/engine/physics.js` classifies $\le 25^\circ$ red, $26^\circ - 50^\circ$ yellow, and $> 50^\circ$ green, but is currently an unused helper not invoked by `server/src/feeds/nhc.js` during ingestion.)*
* **Sub-Alert Classification:**
  * `Tropical Disturbance (Formation Area)`
  * `Tropical Depression`
  * `Tropical Storm`
  * `Hurricane (Category 1-2)`
  * `Major Hurricane (Category 3-5)`
* **Change Detection, Resilience & Concurrency:**
  * Routed through the unified `processFeedResult` health guard alongside all other feeds, retaining active storm data during transient NHC outages and fetching active basins/storm packages via bounded concurrency (`runWithConcurrency`) with `fetchWithTimeout`.
  * `computeStormsSig` hashes `s.id`, `s.category` / `s.intensity`, `s.bearing`, and `s.summary`. Any textual update to NHC tropical disturbance outlook narratives or discussions immediately updates the signature, busting stale KV cache states and delivering fresh narratives to clients instantly.

---

### 3.4. NIFC Active Wildfires (`nifc`)
* **URL:** National Interagency Fire Center WFIGS ArcGIS REST API (`WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query`).
* **Overlapped Fetch & Post-NWS Matching:** Split into `fetchNifcWildfireFeatures()` (fetched concurrently in Stage 1 alongside NWS under `fetchWithTimeout` and the unified `processFeedResult` health guard, using adaptive multi-cluster bounding boxes for $\le 5$ clusters or a single fleet bounding box for $> 5$ clusters) and `matchNifcWildfires()` (executed once NWS alerts resolve so active Red Flag Warnings or Fire Weather Watches automatically expand fire perimeter buffers).
* **Data Extracted:**
  * Queries 4 explicit `outFields`: `attr_UniqueFireIdentifier`, `attr_IncidentName`, `attr_IncidentSize`, and `poly_GISAcres` (used when the incident size is missing), plus GeoJSON perimeter geometry simplified to about 100 m.
  * Leaves out prescribed burns (`RX`); includes wildfires, multi-fire complexes, and unlabelled perimeters.
  * An ArcGIS `error` object inside an HTTP 200 reply counts as a feed failure.
* **Spatial Matching Rules:**
  * Evaluates `pointNearGeometry` against each wildfire feature geometry using `calculateWildfireBuffer`:
    * Standard buffer: `config.wildfires.standardBufferMiles` (default `5.0` miles).
    * Escalated buffer: `config.wildfires.escalatedBufferMiles` (default `15.0` miles) when the facility has an active NWS `Red Flag Warning` or `Fire Weather Watch`.
* **Sub-Alert Classification:**
  * Event title: `Wildfire: <IncidentName>`.
  * Severity: `Extreme` when the fire exceeds 500 acres, otherwise `Severe`.

---

### 3.5. NOAA Storm Prediction Center Convective Outlooks (`spc`)
* **URL:** `https://www.spc.noaa.gov/products/outlook/day1otlk_cat.lyr.geojson` (**Day 1 only**).
* **Data Extracted:**
  * `LABEL` / `LABEL2`: Categorical risk levels (`TSTM`, `MRGL`, `SLGT`, `ENH`, `MDT`, `HIGH`).
  * Convective Cycle Issue Time & Expiration Time.
* **Spatial Matching Rules:**
  * Multi-polygon ray-casting against facility coordinates with configurable buffer (`config.spc.bufferMiles`, default `5.0` miles).
* **Sub-Alert Classification:**
  * Convective Day 1 risk category (1=Marginal, 2=Slight, 3=Enhanced, 4=Moderate, 5=High; default `minRiskLevel: 2`).
  * User-facing event title: `Severe Weather Outlook: <Risk> (Level N/5)` (or `Thunderstorm Outlook: General Thunderstorms` for Level 0), with `headline` and `description` spelling out `NOAA Storm Prediction Center (SPC)`.
  * Cycle ID stabilization: Day 1 convective outlooks that cross midnight UTC are unified under the convective day identifier to prevent midday update churn.

---

### 3.6. NOAA Weather Prediction Center Excessive Rainfall (`wpc`)
* **URL:** `https://mapservices.weather.noaa.gov/vector/rest/services/hazards/wpc_precip_hazards/MapServer/0/query?where=1%3D1&outFields=*&f=geojson` (**Day 1 only**).
* **Data Extracted:**
  * Excessive Rainfall Risk Category: `MRGL` (Marginal, 5-15% flash flood risk), `SLGT` (Slight, 15-40%), `MDT` (Moderate, 40-70%), `HIGH` (High, >70%).
* **Spatial Matching Rules:**
  * GeoJSON polygon intersection with facilities + configurable buffer (`config.wpc.bufferMiles`, default `5.0` miles; default `minRiskLevel: 2`).

---

### 3.7. USGS River Height Gauges (`rivers` — Map-Only On-Demand Layer)
* **Route / Upstream URL:** `GET /api/map/rivers?bbox=w,s,e,n` → `https://api.waterdata.usgs.gov/ogcapi/v1/collections/latest-continuous/items?bbox=<w,s,e,n>&parameter_code=00065&time=<24 hours ago>/..`, with site names from the `monitoring-locations` collection
* **Behavior:** Strictly an **on-demand browsable map layer** (default OFF in the Map Layer Dock, Zoom 7+). Never polled by the backend cron and never dispatches user alerts.
* **Data Extracted:** Live gauge height in feet (`00065`), site code, station name, observation timestamp, and direct USGS hydrograph link.
* **Guards & Caching:** Enforces USGS's 25 deg² bounding-box area limit (`maxBboxAreaDeg2: 24.0`), returns up to `300` gauges per viewport, and caches per rounded bbox in memory for 3 minutes.

---

### 3.8. NOAA CO-OPS Coastal Tides (`tides`) — Map-Only On-Demand Layer
* **URL:** `GET /api/map/tides?bbox=w,s,e,n` → `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter` (plus 24h-cached station metadata discovery via `https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=waterlevels`).
* **Behavior:** Strictly an **on-demand browsable map layer** (default OFF in the Map Layer Dock). Never polled by the backend cron and never dispatches user alerts.
* **Data Extracted:** Live coastal water level (`product=water_level`, `datum=MLLW`, English feet), station ID, station name, and observation timestamp.
* **Guards & Caching:** Queries stations within the requested viewport with bounded concurrency and `fetchWithTimeout`, returns up to `24` stations per viewport (`tides.maxFeatures: 24`), and caches station observations in memory for 5 minutes (`cacheTtlMs: 300000`).

---

### 3.9. FEMA IPAWS Emergency Alerts (`ipaws`)
* **URLs:**
  * **Optional Custom CAP-XML Feed:** Fetched only when `env.IPAWS_OPEN_URL` or `config.ipaws.feedUrl` is configured (SSRF-validated via `validateOutboundUrlPinned` with `redirect: "error"` and `fetchWithTimeout`). No hardcoded external IPAWS endpoint is queried by default.
  * **OpenFEMA Disaster Declarations API:** `https://www.fema.gov/api/open/v2/DisasterDeclarationsSummaries` (last 7 days, only the states with monitored facilities, 1,000 county rows per page, up to 3 pages, enabled unless `config.ipaws.includeOpenFema === false`).
* **Data Extracted:**
  * Custom CAP-XML: `identifier`, `event`, `headline`, `description`, `severity`, `urgency`, `areaDesc`, `expires`, mapped against the 11 official EAS SAME civil emergency event codes (`CEM`, `CDW`, `LEW`, `SPW`, `EVI`, `HMW`, `CAE`, `BLU`, `TOE`, `LAE`, `EAN`).
  * OpenFEMA: Major Disaster Declarations, Emergency Declarations, and Fire Management Assistance grouped by `disasterNumber` with `state` and `designatedArea`.
* **Spatial Matching Rules:**
  * **Custom CAP-XML:** Case-insensitive substring matching on `areaDesc` against each facility's `state`, `county`, or `name`. If no facility matches any substring, the alert falls back to all monitored facilities.
  * **OpenFEMA Declarations:** Matches facilities by `state` plus county FIPS code, falling back to the normalized `designatedArea` county name; statewide / `"all counties"` declarations match the whole state. A facility whose county is unknown gets a separate `fema:dec:<number>:unconfirmed` alert labelled `[County not confirmed]` instead of being skipped.
* **Sub-Alert Classification & 12 Dedicated Individual Toggles:**
  Instead of lumped aggregate toggles, FEMA IPAWS alerts provide **12 granular hazard toggles**:
  1. `CEM` — **Civil Emergency Message**: Broad non-weather civil crisis or municipal hazard directive.
  2. `CDW` — **Civil Danger Warning**: Imminent airborne contamination, infrastructure collapse, or catastrophic civilian danger.
  3. `LEW` — **Law Enforcement Warning**: Active shooter, armed perimeter containment, or hostage/tactical operations.
  4. `SPW` — **Shelter in Place Warning**: Hazardous gas release, chemical plume, or external danger requiring airtight sheltering.
  5. `EVI` — **Evacuation Immediate**: Immediate life-safety evacuation corridor order issued by civil authorities.
  6. `HMW` — **Hazardous Materials Warning**: Industrial toxin, rail tanker breach, or radiation leak requiring isolation.
  7. `CAE` — **Child Abduction Emergency (Amber Alert)**: Critical missing youth broadcast with vehicle/suspect identifiers.
  8. `BLU` — **Blue Alert**: Law enforcement officer killed, seriously injured, or missing with armed suspect at large.
  9. `TOE` — **911 Telephone Outage Emergency**: Public Safety Answering Point (PSAP) failure with alternative emergency dispatch contacts.
  10. `LAE` — **Local Area Emergency**: Municipal drinking water advisory, boil-water order, or local power grid emergency.
  11. `EAN` — **Emergency Action Notification**: National EAS activation / Presidential civil alert.
  12. `Disaster Declaration` — **Federal Disaster Declaration**: Presidential Major Disaster Declaration authorizing FEMA emergency funding.

---

### 3.10. NOAA National Data Buoy Center (`ndbc` — Map-Only On-Demand Layer)
* **Route / Upstream URL:** `GET /api/map/buoys?bbox=w,s,e,n` → `https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt`
* **Behavior:** Strictly an **on-demand browsable map layer** (default OFF in the Map Layer Dock). Never polled by the backend cron and never dispatches user alerts.
* **Data Extracted:** Single-file global latest observations parsed into GeoJSON Point features with wave height (`WVHT` ft), dominant wave period (`DPD` s), wind speed/gust/direction (`WSPD`/`GST`/`WDIR`), sea-level pressure & tendency (`PRES`/`PTDY`), water/air temperature (`WTMP`/`ATMP` °F), and direct NDBC station links.
* **Guards & Caching:** 5-minute in-memory cache of the parsed table, filtered to viewport `bbox` and capped at `300` buoys per response.

---

### 3.10b. NASA / Esri VIIRS 375m Satellite Thermal Hotspots (`thermalHotspots` — Map-Only On-Demand Layer)
* **Route / Upstream URL:** `GET /api/map/thermal-hotspots?bbox=w,s,e,n&hours=24` → `https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/Satellite_VIIRS_Thermal_Hotspots_and_Fire_Activity/FeatureServer/0/query`
* **Behavior:** Strictly an **on-demand browsable map layer** (default OFF in the Map Layer Dock; no API key required). Never polled by the backend cron and never dispatches user alerts (NIFC alerting uses WFIGS wildfire perimeters only).
* **Data Extracted:** VIIRS 375m thermal anomalies within the user-selected lookback window (`24`, `48`, or `168` hours), ordered by Fire Radiative Power (`frp` MW), with brightness temperature (`bright_ti4`), confidence (`low`/`nominal`/`high`), satellite, day/night pass, and age.
* **Guards & Caching:** 5-minute in-memory cache per rounded bbox + hours window, capped at `500` hotspots per viewport.

---

### 3.11. NOAA Space Weather Prediction Center (`space`)
* **URL:** `https://services.swpc.noaa.gov/products/alerts.json`
* **Data Extracted:**
  * High-impact SWPC `WARNING`, `WATCH`, and `ALERT` bulletins issued within the last **4 hours** matching:
    * `G3`–`G5` (Geomagnetic Storms)
    * `R3`–`R5` (Radio Blackouts)
    * `S3`–`S5` (Solar Radiation Storms)
  * Level 5 alerts map to `Extreme`; Level 3–4 alerts map to `Severe`. Lower-tier levels (`G1`–`G2`, `R1`–`R2`, `S1`–`S2`) are ignored.
* **Spatial Matching Rules:**
  * **Enterprise-wide / Global** (`isBasinWide = true`, affecting telecommunications, satellite navigation, grid infrastructure).

---

### 3.12. NOAA Tsunami Warning Centers (`tsunami`)
* **URLs:** Fetches both NOAA Tsunami Warning Center Atom/CAP-XML feeds in parallel:
  * **NTWC (US Atlantic/East Coast, Gulf Coast, West Coast, Alaska, Canada):** `https://www.tsunami.gov/events/xml/PAAQAtom.xml`
  * **PTWC (Hawaii, Caribbean PR/VI, Pacific Ocean):** `https://www.tsunami.gov/events/xml/PHEBAtom.xml`
* **Data Extracted:**
  * Actionable `Tsunami Warning`, `Tsunami Watch`, and `Tsunami Advisory` entries (routine cancellations and non-actionable informational statements are filtered out).
  * Event, severity, urgency, headline, summary description, `areaDesc`, CAP polygon or epicenter point geometry, and `updated`/`expires` timestamps.
  * The linked CAP bulletin (`tsunami.gov` or `weather.gov`, HTTPS only) for every entry that is not information only: level, forecast zones, expiry, cancellation and incident number. At most 6 listed bulletins per check, within 5 seconds in total.
* **Following bulletins:** The feeds list only the newest message, so an alert from the last check stays until its bulletin expires or a later one replaces or cancels it. FarWarn looks for the next bulletin number at each check. PTWC sends Hawaii, Guam and the Northern Marianas, American Samoa, and Puerto Rico and the Virgin Islands separate messages under one incident number, so each area is its own alert (`tsunami:ptwc:<incident>:wehw`). Areas the feed doesn't show are looked up when someone has a location there.
* **Same warning from the Weather Service:** Each person gets one notification per location. The NWS alert wins when that person's settings allow it.
* **Spatial Matching Rules:**
  * Uses the first of these that applies:
    1. **Polygon containment & buffer:** within `config.tsunami.bufferMiles` (default `50.0`) of the bulletin's polygon.
    2. **Forecast zones:** the facility's `zoneUgc` is one of the bulletin's UGC zones.
    3. **Coastal state fallback:** for facilities without a `zoneUgc`, the states of the bulletin's zones. When the bulletin can't be read, the last readable one of the same level is used while in effect. Otherwise coastal states named in the feed, or within $300 + \text{bufferMiles}$ miles of the epicenter, get an alert marked **Preliminary**. If the bulletin then leaves a location out, it gets a correction instead of "cancelled".

---

### 3.13. EPA AirNow Air Quality (`airnow`)
* **URL:** `https://www.airnowapi.org/aq/observation/latLong/current/`
* **API Key:** Configured at `config.feeds.airnow.apiKey` (with `env.AIRNOW_API_KEY` fallback).
* **Data Extracted:**
  * Overall AQI, Dominant Pollutant (`OZONE`, `PM2.5`, `PM10`), Category name (`Unhealthy`, `Very Unhealthy`, `Hazardous`), and observation date/hour.
* **Spatial Matching Rules:**
  * Deduplicates facility queries using **0.1-degree coordinate clustering** (`lat.toFixed(1),lon.toFixed(1)`), querying EPA AirNow with `distance=25` miles.
  * Capped at **10 clusters per run** (`FEED_DEFAULTS.airnow.maxClustersPerRun = 10`) to stay safely within Cloudflare Workers subrequest limits, executed via bounded concurrency (`runWithConcurrency`, default `4`) and `fetchWithTimeout`.
* **Sub-Alert Classification:**
  * `Good` (0-50)
  * `Moderate` (51-100)
  * `Unhealthy for Sensitive Groups` (101-150)
  * `Unhealthy` (151-200)
  * `Very Unhealthy` (201-300)
  * `Hazardous` (301-500)

---

### 3.14. Hurricane Model Tracks (`iem`)
* **Endpoint:** `GET /api/storms/spaghetti`, from the National Hurricane Center's ATCF model file of each active named storm (`server/src/feeds/storm-models.js`).
* **Data:**
  * The weather check reads the files last, at most every 30 minutes, two per check, and only when they changed. It saves the newest run of **11 models** (`GFS`, `HAFS-A`, `HAFS-B`, `HWRF`, `HMON`, `UKMET`, `CMC`, `NAVGEM`, `GEFS`, `TVCN`, `HCCA`) in `STORM_MODELS`. Runs older than 12 hours are not sent, and positions are never estimated. ECMWF is not in the public files. A Worker without the Durable Object skips this, as the files need more processing than a free request allows.
  * Projects each model's `LineString` coordinates and forecast points (`tau`, `lat`, `lon`, `windMph`) from active NHC storm waypoints (or a default 0h–120h centerline) using deterministic per-model drift and wind modifiers.
* **Spatial & Visualization Rules:**
  * Curated model forecast lines mapped across antimeridian wraps (`lonOffsets: [0, -360, 360]`) with model identity tooltips.
* **Alert Pipeline & Configuration Gate:**
  * **Map-Only Guidance:** Muted for notification dispatch (`feeds.iem.enabled: false`). Master toggle in Settings is intentionally disabled/greyed out with an explanatory note confirming active visual guidance on the Map without dispatching automated alerts.
  * **Planned Future Endpoints:** Local Storm Reports (LSR ground truth), WFO Chat / IEMBot telemetry, NWS Text Products (by canonical `PRODUCT_ID`), Tornado & Flash Flood Emergencies, NEXRAD composite tiles, and Warning Polygon Contraction / Extension tracking.

---

## 4. Filtering, Thresholds & Deduplication Matrix

Before an ingested alert can be considered for dispatch, it passes through **three concentric filter layers**:

```mermaid
flowchart LR
    A[Ingested & Matched Alert] --> B{Layer 1: Master Feed Toggle\nfeeds.provider.enabled}
    B -- Disabled --> M[Mute Notification\nPreserve on Map]
    B -- Enabled --> C{Layer 2: Alert Type Blacklist\ndisabledAlertTypes.provider}
    C -- Matched Blacklist --> X[Dropped Completely]
    C -- Allowed --> D{Layer 3: Numeric / Stage Filter\nThresholds & Minimums}
    D -- Below Threshold --> X
    D -- Meets Threshold --> E[Proceed to Lifecycle Engine]
```

### 4.1. Master Feed Toggles (`config.feeds.<provider>.enabled`)
* An administrator can turn off notifications for an entire scheduled alerting provider (e.g. `config.feeds.airnow.enabled = false`).
* **Dual-Path Normalization (`syncFeedToggles`):** `server/src/config.js` keeps `config.feeds.<provider>.enabled` and legacy provider-level `.enabled` flags synchronized via a pure helper so API saves and union ingestion never drift.
* **Behavior:** Suppresses all notification dispatches. Active hazards remain available via API for manual viewing on the Map.

### 4.2. Sub-Event & Alert Type Blacklist (`config.disabledAlertTypes.<provider>`)
The system performs collision-safe, exact-hazard matching against `disabledAlertTypes`:

| Provider | Toggle Key | Match Logic & Collision Prevention |
| :--- | :--- | :--- |
| **NWS** | `Wind Advisory` | Matches `wind advisory`; **never** collides with `Lake Wind Advisory` or `High Wind Warning`. |
| **NWS** | `High Surf Advisory` | Matches `high surf advisory`; **never** collides with `High Surf Warning`. |
| **NWS** | `Flood Warning` | Matches `flood warning`; **never** collides with `Flash Flood Warning`, `Coastal Flood Warning`, or `Lakeshore Flood Warning`. |
| **NWS** | `Flood Watch` | Matches inland `flood watch` / `flash flood watch`. |
| **NWS** | `Flood Advisory` | Matches `flood advisory`, `urban and small stream`, `hydrologic`, and `flood watch` (backward compatible). |
| **NWS** | `Coastal Flood Advisory` | Matches `coastal flood advisory`, `coastal flood watch`, `coastal flood statement`; **never** collides with `Lakeshore Flood Advisory`. |
| **NWS** | `Freeze Warning` | Matches `freeze warning` and `freeze watch`. |
| **NWS** | `Hurricane Warning` | Matches `hurricane warning` and `hurricane watch`. |
| **NWS** | `sps:<Category>` | Matches exact SPS category (`sps:Strong Thunderstorms`, `sps:Elevated Fire Danger`, `sps:Patchy Dense Fog`, `sps:Snow Squalls`, `sps:Black Ice & Flash Freeze`, `sps:Gusty Winds`, `sps:Blowing Dust`, `sps:Other Statements`). Integrated directly into their respective hazard families with `(SPS)` tags. |
| **FEMA IPAWS** | `CEM`, `CDW`, `LEW`, `SPW`, `EVI`, `HMW`, `CAE`, `BLU`, `TOE`, `LAE`, `EAN`, `Disaster Declaration` | Evaluated against `alert.rawId` or `alert.event` matching the official EAS SAME code; granularly disables specific non-weather emergencies without blanket muting. |
| **AirNow** | `Ozone` | Matches `ozone` or `o3`. |
| **AirNow** | `PM2.5` | Matches `pm2.5` or `fine particulate`. |
| **AirNow** | `PM10` | Matches `pm10` or `coarse particulate`. |
| **NHC** | `Tropical Storm`, `Formation Area` | Matches storm classification or disturbance formation area. |

> [!IMPORTANT]
> **Description Isolation Rule:** Alert type matching checks `alert.event` and `alert.telemetry.spsCategory`. It **never** scans free-form `alert.description` text, ensuring that Tornado Warnings or Flash Flood Warnings ending with boilerplate text like *"A Tornado Watch remains in effect..."* are **never** accidentally muted.

### 4.3. Numeric Thresholds, Spatial Buffers & Operational Parameters Matrix

Administrators can finely calibrate physical radii, buffer distances, minimum severity thresholds, and search parameters for every endpoint via the System Settings interface or API (`POST /api/config`):

| Endpoint / Feed | Config Key | Type | Default Value | User-Configurable Purpose & Impact |
| :--- | :--- | :---: | :---: | :--- |
| **NWS Weather** | `nws.bufferMiles` | Number | `2.0` mi | Expands radar polygon boundaries by radial buffer to include facilities on storm fringes or near warning perimeters. |
| **NWS Weather** | `nws.contactEmail` | String | `""` | User-Agent contact email sent to `api.weather.gov` for compliance and priority routing. |
| **NWS Weather** | `feeds.nws.intervalMinutes` | Integer | `5` min | Polling cadence for NWS active alerts. |
| **USGS Earthquakes** | `earthquakes.minMagnitude` | Number | `2.8` mag | Minimum earthquake magnitude required to trigger regional facility notification (default `2.8`). |
| **USGS Earthquakes** | `earthquakes.maxRadiusMiles`| Number | `300` mi | Config field default (`300` mi); note `calculateEarthquakeFeltRadius` enforces a 15-mile floor (M3.0+) / 5-mile floor (M2.5–2.9) and a 500-mile hard cap. |
| **USGS Earthquakes** | `earthquakes.bufferMiles` | Number | `0.0` mi | Additional radial buffer config field (`0.0` mi). |
| **NHC Tropical** | `nhc.trackAtlantic` | Boolean | `true` | Enables/disables monitoring for Atlantic tropical cyclone tracks and disturbances. |
| **NHC Tropical** | `nhc.trackEasternPacific` | Boolean | `true` | Enables/disables monitoring for Eastern Pacific tropical cyclones. |
| **NHC Tropical** | `nhc.trackCentralPacific` | Boolean | `true` | Enables/disables monitoring for Central Pacific (Hawaii/CPHC) cyclones. |
| **NHC Tropical** | `nhc.filterThreatOnly` | Boolean | `true` | When true, suppresses notifications for distant tropical disturbances that do not directly threaten facility waters. |
| **NHC Tropical** | `nhc.bufferMiles` | Number | `25.0` mi | Buffer distance applied to NHC 5-day forecast cone and wind-radii polygons (`nhc.js` clamps negative or non-finite values to `0`). |
| **NIFC Wildfires** | `wildfires.standardBufferMiles`| Number | `5.0` mi | Radial buffer applied to standard active wildfire incident point coordinates. |
| **NIFC Wildfires** | `wildfires.escalatedBufferMiles`| Number | `15.0` mi | Expanded radial buffer applied to complex, uncontained, or red flag wildfire incidents. |
| **SPC Convective** | `spc.minRiskLevel` | Integer (1–5) | `2` (Slight) | Minimum SPC **Day 1** Convective Risk required to dispatch (`1=Marginal, 2=Slight, 3=Enhanced, 4=Moderate, 5=High`). |
| **SPC Convective** | `spc.bufferMiles` | Number | `5.0` mi | Radial buffer applied to SPC Day 1 convective risk polygons. |
| **WPC Excessive Rain** | `wpc.minRiskLevel` | Integer (1–4) | `2` (Slight) | Minimum WPC **Day 1** Excessive Rainfall Risk required to dispatch (`1=Marginal, 2=Slight, 3=Moderate, 4=High`). |
| **WPC Excessive Rain** | `wpc.bufferMiles` | Number | `5.0` mi | Radial buffer applied to WPC Day 1 flash flood risk polygons. |
| **FEMA IPAWS** | `ipaws.includeOpenFema` | Boolean | `true` | Queries OpenFEMA Disaster Declarations API in addition to any configured custom CAP-XML feed (`ipaws.feedUrl` / `env.IPAWS_OPEN_URL`). |
| **FEMA IPAWS** | `ipaws.feedUrl` | String | `""` | Optional SSRF-validated custom CAP-XML feed URL (matched via case-insensitive `areaDesc` substring against facility state/county/name). |
| **EPA AirNow AQI** | `airnow.minAqi` | Integer | `151` | Minimum Air Quality Index to dispatch (`151` = Unhealthy). |
| **EPA AirNow AQI** | `airnow.maxRadiusMiles` | Number | `25.0` mi | Config field default (`25.0` mi); `airnow.js` queries EPA AirNow with `distance=25` miles across 0.1-degree clusters (capped at 10 clusters/run). |
| **EPA AirNow AQI** | `config.feeds.airnow.apiKey` | String | `""` | Admin-configured server-shared EPA AirNow Gateway API key (with `env.AIRNOW_API_KEY` fallback) for live air quality queries. |
| **NOAA Tsunami** | `tsunami.bufferMiles` | Number | `50.0` mi | Coastal buffer distance to include inland facilities near surge-prone inlets and bays. |
| **Facility Defaults** | `facilities.radiusMiles` | Number | `1.0` mi | Default geofence radius around facility coordinates if point-based. |
| **System Resilience** | `feedStaleThresholdMinutes` | Integer | `20` min | Admin Feed Endpoints (`SYSTEM_FEEDS`) threshold for retained-alert staleness (`computeFeedFailureStaleness`, measured from `firstFailureAt`) and outage notices (`source_down`). NWS caps at `min(10, feedStaleThresholdMinutes)`, partial-data notices (`source_partial`) use `30` min, and all effective thresholds clamp to `Math.max(limit, feedIntervalMins)` (e.g., `60` min for `airnow` and default `ipaws`). Grouped `dispatchType: "system"` notices fan out via `findAdministrators` to approved administrators with a reachable channel (falling back to `system_admin`); FCM push uses the `standard` tier (subject to quiet hours and snooze), while enabled external channels (email, Telegram, WhatsApp, Signal) bypass quiet hours and level gating. |

#### Canonical Runtime Metadata Manifest (Verified by `server/tests/doc-sync.test.js`)

<!-- DOC_SYNC:FEED_DEFAULTS:START -->
| Key | Value | Scope / Notes |
| :--- | :--- | :--- |
| `endpoints.usgs` | `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson` | USGS Earthquakes GeoJSON feed |
| `endpoints.nhc` | `https://www.nhc.noaa.gov/CurrentStorms.json` | NOAA NHC active storms JSON |
| `endpoints.spc` | `https://www.spc.noaa.gov/products/outlook/day1otlk_cat.lyr.geojson` | NOAA SPC Day 1 convective outlook GeoJSON |
| `endpoints.wpc` | `https://mapservices.weather.noaa.gov/vector/rest/services/hazards/wpc_precip_hazards/MapServer/0/query?where=1%3D1&outFields=*&f=geojson` | NOAA WPC Day 1 Excessive Rainfall Outlook GeoJSON |
| `endpoints.rivers` | `https://api.waterdata.usgs.gov/ogcapi/v1/collections/` | USGS Water Data API base URL (Map-Only `/api/map/rivers`) |
| `endpoints.ndbcLatestObs` | `https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt` | NOAA NDBC latest buoy observations table (Map-Only `/api/map/buoys`) |
| `endpoints.thermalHotspots` | `https://services9.arcgis.com/RHVPKKiFTONKtxq3/arcgis/rest/services/Satellite_VIIRS_Thermal_Hotspots_and_Fire_Activity/FeatureServer/0/query` | Esri / NASA FIRMS VIIRS 375m Thermal Hotspots (Map-Only `/api/map/thermal-hotspots`) |
| `endpoints.tidesStations` | `https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=waterlevels` | NOAA CO-OPS station metadata discovery (Map-Only `/api/map/tides`) |
| `endpoints.tidesData` | `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter` | NOAA CO-OPS water level observations (Map-Only `/api/map/tides`) |
| `endpoints.airnow` | `https://www.airnowapi.org/aq/observation/latLong/current/` | EPA AirNow current AQI observation endpoint |
| `endpoints.space` | `https://services.swpc.noaa.gov/products/alerts.json` | NOAA SWPC space weather alerts JSON |
| `usgs.minMagnitude` | `2.8` | Default regional minimum earthquake magnitude |
| `usgs.maxAgeMinutes` | `120` | Default earthquake recency window (minutes) |
| `usgs.configMaxRadiusMiles` | `300` | Config field default (`config.earthquakes.maxRadiusMiles`); GMPE hard cap is 500 mi |
| `usgs.globalMinMagnitude` | `6.5` | Default global earthquake minimum magnitude |
| `nhc.innerSafetyRadiusMiles` | `200` | Always-on inner storm center safety radius (miles) |
| `nhc.proximityRadiusMiles` | `500` | Graded Haversine fallback radius (miles) when cone/wind KMZ is missing or stale > 60 min |
| `nhc.bufferMiles` | `25` | Default NHC cone and wind-radii polygon buffer (miles) |
| `rivers.maxBboxAreaDeg2` | `24` | Max viewport bBox area (deg²) for on-demand river gauge queries |
| `rivers.minZoom` | `7` | Minimum Leaflet map zoom required to query river height gauges on demand |
| `rivers.maxFeatures` | `300` | Maximum river gauge markers returned per viewport |
| `ndbc.maxFeatures` | `300` | Maximum NDBC buoy markers returned per viewport |
| `thermalHotspots.defaultHours` | `24` | Default VIIRS thermal hotspot lookback window (hours) |
| `thermalHotspots.maxHours` | `168` | Maximum VIIRS thermal hotspot lookback window (7 days / 168 hours) |
| `thermalHotspots.maxFeatures` | `500` | Maximum VIIRS thermal hotspot markers returned per viewport |
| `airnow.minAqi` | `151` | Default minimum AQI threshold (Unhealthy) |
| `airnow.queryDistanceMiles` | `25` | Hardcoded AirNow query `distance` parameter (miles) |
| `tides.maxFeatures` | `24` | Maximum NOAA CO-OPS coastal tide stations returned per viewport (Map-Only `/api/map/tides`) |
| `tides.datum` | `MLLW` | CO-OPS water level vertical datum |
| `spc.minRiskLevel` | `2` | Default SPC Day 1 minimum risk level (Slight) |
| `spc.bufferMiles` | `5` | Default SPC polygon buffer (miles) |
| `spc.outlookDays` | `Day 1` | Active SPC outlook horizon |
| `wpc.minRiskLevel` | `2` | Default WPC Day 1 minimum risk level (Slight) |
| `wpc.bufferMiles` | `5` | Default WPC polygon buffer (miles) |
| `wpc.outlookDays` | `Day 1` | Active WPC outlook horizon |
| `space.maxAlertAgeHours` | `4` | Recency cutoff for SWPC `alerts.json` items (hours) |
| `space.scales` | `G3-G5, R3-R5, S3-S5` | Active SWPC storm scale levels parsed |
| `quietHours.enabled` | `true` | Enable Quiet Hours gating |
| `quietHours.startTime` | `20:00` | Default Quiet Hours start time (local) |
| `quietHours.endTime` | `08:00` | Default Quiet Hours end time (local) |
| `quietHours.bypassLevels` | `critical` | Urgency levels allowed to bypass Quiet Hours |
| `sqlite.journalMode` | `WAL` | Standalone SQLite `PRAGMA journal_mode` |
| `sqlite.busyTimeoutMs` | `5000` | Standalone SQLite `PRAGMA busy_timeout` (ms) |
<!-- DOC_SYNC:FEED_DEFAULTS:END -->

<!-- DOC_SYNC:ADMIN_NOTICES:START -->
| Key | Value | Scope / Notes |
| :--- | :--- | :--- |
| `feedStaleThresholdMinutes` | `20` | Default Admin Feed Endpoints (`SYSTEM_FEEDS`) outage & staleness threshold (minutes) |
| `nwsOutageCapMinutes` | `10` | NWS `source_down` cap (`Math.min(10, feedStaleThresholdMinutes)`) before interval clamp |
| `partialDataThresholdMinutes` | `30` | Base `source_partial` notice threshold (minutes) before interval clamp |
| `intervalClampFormula` | `Math.max(limit, feedIntervalMins)` | Per-feed polling-interval clamp for `source_down`, `source_partial`, and `computeFeedFailureStaleness` |
| `fallbackScopeUid` | `system_admin` | `findAdministrators` fallback scope when no approved administrator has a reachable channel |
| `dispatchType` | `system` | Dispatch type used by `sendAdminNotices` for grouped administrator problem notices |
| `fcmTier` | `standard` | Mobile push (FCM) urgency tier for `dispatchType: "system"` notices |
| `fcmQuietHoursApply` | `true` | Quiet hours and snooze apply to FCM push delivery of `system` notices |
| `externalChannelsBypassQuietHoursAndLevelGating` | `true` | Enabled external channels (email, Telegram, WhatsApp, Signal) bypass quiet hours and level gating for `system` notices |
<!-- DOC_SYNC:ADMIN_NOTICES:END -->

---

## 5. Multi-Dimensional Lifecycle State Engine

Every alert is tracked in storage (`ALERT_RECORD:<alertId>`). During each cron poll, `server/src/index.js` (`runScopeLifecycleAndDispatch`) delegates pure lifecycle transition evaluation to `evaluateAlertLifecycle` and record consolidation to `mergeAlertRecords` in `server/src/engine/lifecycle.js` (zero KV or network I/O). `evaluateAlertLifecycle` compares each incoming active alert against its stored record to determine its **dispatch categories**, **partial cancellations**, and **record mutations**:

```mermaid
flowchart TD
    A[Incoming Alert & Impacted Facilities] --> B{Record Exists & Not Resolved?}
    B -- No --> BD{NHC Disturbance & Quiet Hours?}
    BD -- Yes --> BS[Suppress: disturbance_quiet_hours]
    BD -- No --> C[Dispatch: NEW ALERT\nImmediate 24/7 Priority]
    B -- Yes --> PC{Partial Contraction?\nPreviously notified facility dropped & no concurrent same hazard}
    PC -- Yes --> PCE[Emit Partial Cancellation\nUpdate notifiedFacilityIds]
    PC -- No --> DIST
    PCE --> DIST{NHC Disturbance?}
    DIST -- Yes --> DD{48h/7d Prob Delta >= deltaThreshold\n& Not Quiet Hours?}
    DD -- Rise --> DI[Dispatch: increased]
    DD -- Drop --> DDEC[Dispatch: decreased]
    DD -- No / Quiet --> H[Silent Update / No Dispatch]
    DIST -- No --> D{Tornado Escalation?\nRadar -> Verified}
    D -- Yes --> C
    D -- No --> E{Substantial Time Extension?\nOfficial bulletin ends >= 15 min}
    E -- Yes --> F{isNotificationTriggerAllowed\ntrigger: 'extended'}
    F -- True --> G[Dispatch: ⏳ EXTENDED HAZARD NOTICE\nRemaining previously notified facilities]
    F -- False --> F2[Suppress & advance expiresAt]
    E -- No --> I
    G --> I
    F2 --> I{Geographic Expansion?\nNew facilities added & not basin-wide}
    I -- Yes --> J[Dispatch: ⚠️ EXPANDED WARNING AREA\nNewly added facilities in same poll]
    I -- No --> H
```

### 5.1. Dispatch Types & Priority (`server/src/engine/lifecycle.js`)

`server/src/index.js` invokes `evaluateAlertLifecycle` for every active alert in a user's scope and consolidates multiple transitions on the same `recordKey` via `mergeAlertRecords` (preserving the earliest `firstSentAt`, latest `lastSentAt`, latest `expiresAt`, union of `notifiedFacilityIds`, and upgraded `Verified` tornado classification):

1. **Brand New Alert (`new`):**
   * Dispatched **immediately 24/7** for non-disturbance hazards when no active record exists (or the prior record was `resolved`).
   * **NHC Disturbance Quiet-Hours Suppression:** For `alert.isDisturbance`, if `scopeConfig.nhc.disturbances.respectQuietHours !== false` and `isInQuietHours(now, scopeConfig)` is true, the initial `new` dispatch is suppressed (`reason: "disturbance_quiet_hours"`).
2. **NHC Disturbance Probability Delta (`increased` / `decreased`):**
   * For existing `alert.isDisturbance` records, `evaluateAlertLifecycle` compares current vs. recorded 48-hour (`prob48h`) and 7-day (`prob7d`) formation percentages against `deltaThreshold` (default `10`).
   * When not in quiet hours, rises meeting `deltaThreshold` (when `notifyOnIncrease !== false`) dispatch `increased`, and drops meeting `-deltaThreshold` (when `notifyOnDecrease === true`) dispatch `decreased`.
3. **Tornado Escalation (`new` / `urgent`):**
   * If a Tornado Warning was previously Doppler radar indicated (`Radar`) and a subsequent update confirms a tornado on the ground (`tornadoClassification === "Verified"`), it is re-dispatched immediately as `new` with `🎯 SPOTTED ON GROUND (VERIFIED)`.
4. **Genuine Time Extension (`extended`) & Sequential Extension + Expansion:**
   * Evaluated **only** on official weather bulletins (`nws`, `nhc`, `tsunami`). Non-bulletin feeds and map-only observation layers (`tides`, `rivers`, `ndbc`) are never evaluated for time extensions.
   * Triggered when `currentExpires - recordedExpires >= 15 minutes` (`SUBSTANTIAL_EXTENSION_MS`) and `isNotificationTriggerAllowed(alert, "extended", scopeConfig)` permits it (otherwise suppressed as `trigger_disabled` while advancing `expiresAt`).
   * **Sequential Extension Plus Expansion in a Single Poll:** Time extension and geographic expansion are evaluated **sequentially, not mutually exclusively**. When an official bulletin both extends by ≥15 minutes and expands to new facilities in the same poll, previously notified facilities that remain impacted receive `extended`, newly added facilities receive `expansion`, and `mergeAlertRecords` merges both record writes cleanly.
5. **Geographic Expansion (`expansion`):**
   * When non-basin-wide storm polygons grow or additional counties/zones are placed under warning, existing facilities are preserved and **newly affected facilities** receive an immediate `⚠️ [EXPANDED WARNING AREA]` alert.
6. **Partial Geographic Contraction & All-Clear Resolution (`ended`):**
   * **Partial Contraction:** For active non-basin-wide alerts, any previously notified facility no longer in `affectedFacilityIds` (and not covered by a concurrent active hazard of the same normalized type) immediately receives a partial cancellation (`id: "${alert.id}:partial:${now}"`, `isPartialCancellation: true`, `resolutionType: "cancelled"`) while `notifiedFacilityIds` is pruned to the remaining impacted facilities.
   * **Full Resolution & Concurrent Hazard Guard:** When an alert expires or cancels completely, facilities that have subsided receive an `All-Clear` notification (if `notifyOnAlertEnded !== false`). If a facility's `Flash Flood Warning` ends while a concurrent hazard of the same normalized type remains active at that facility, the All-Clear is safely suppressed to prevent false "all safe" impressions.
   * **Held Alerts:** When a person has no phone that can receive and no other channel delivered, the alert is held instead of recorded as sent. A phone counts as refused only when FCM answers `UNREGISTERED` or rejects the token itself; it is skipped until it registers again, or for 24 hours. Once a phone works, active alerts are dispatched normally at the next check. Held alerts that ended (kept 7 days) are combined into one `subtle`, silent catch-up message that replaces their All-Clears.

### 5.2. Single-Instance Multi-User Architecture, Ownership & Tree Silencing
Region Alerts runs as a single shared instance supporting strictly two roles (`admin` and `user`) with zero cross-user preference bleed and consolidated Cloudflare KV storage (`0–1` writes/cron):

1. **Ownership & Mandatory Group Membership (`server/src/users.js`):**
   * Every facility must belong to a non-root operational group (`default:<uid>` auto-provisioned as `"My Locations"` under the user's hidden master root `root:<uid>`).
   * Standard `user` accounts create, edit, and view only their own facilities and groups (`ownerUid === user.uid`), without seeing `root:<uid>`.
   * `admin` accounts have cross-tenant read visibility over all users' facilities and groups (seeing every user's `root:<uid>` node at top level in the Locations tree) and can edit or delete only their own facilities and groups; cross-user facility and group mutations require `system_admin` (`ADMIN_API_KEY`, `isSysAdmin: true`) and return HTTP `403` for non-sysadmin callers.
2. **Independent Per-User Tree Silencing (`prefs.silencedGroupIds`):**
   * Silencing or un-silencing a group affects **only the signed-in user** (neither Admins nor other Users can silence groups on someone else's behalf).
   * Silencing parent `G` cascades downward to all descendants; un-silencing subgroup `C` cascades upward along its ancestors up to `root:<uid>` while preserving silence on sibling branches (`computeToggledSilencedGroups`).
   * Silenced facilities (`isSilenced: true`) are hidden on that user's Command Map, excluded from viewport alert overlap (`alertOverlapsFacilityRadius`), and suppressed from that user's cron alert evaluation.
3. **Union Ingestion + Per-User Fan-Out (`computeUnionIngestionConfig` & `buildUserEffectiveConfig`):**
   * `scheduled()` computes the union of enabled feeds, maximum buffers, and minimum thresholds across all approved users so every upstream endpoint is fetched **at most once per cron cycle**.
   * Alerts are then filtered and evaluated independently per user against each user's effective configuration (`user.prefs`) and isolated lifecycle history (`USER_DISPATCH_STATE:<uid>`).
   * **Optional Cloudflare Queues Offload (`DISPATCH_QUEUE`):** When `env.DISPATCH_QUEUE` is bound in `server/wrangler.toml` (`region-alerts-dispatch` with dead-letter queue `region-alerts-dispatch-dlq`), `scheduled()` writes a short-lived `DISPATCH_SNAPSHOT:<snapshotId>` (3600-second / 1-hour TTL) and calls `enqueueUserDispatchJobs` (batches of up to 100 messages). The Worker's `queue()` consumer loads each snapshot once per batch, groups messages by `uid` to prevent KV write races, executes `processUserDispatch`, and routes permanently failing messages after 3 retries to `region-alerts-dispatch-dlq`. When `DISPATCH_QUEUE` is unbound, `scheduled()` automatically falls back to inline per-user dispatch bounded by `DISPATCH_USER_CONCURRENCY` (default `4`).
4. **KV Storage Split & Client Caching (`HAZARD_TELEMETRY`, `HAZARD_DISPATCH_STATE`, & `USER_DISPATCH_STATE:<uid>`):**
   * Client-facing alert data (`alerts`, `tropicalStorms`, `feedStatus`, `lastUpdated`) lives in `HAZARD_TELEMETRY`, served on `GET /api/alerts` via `conditionalCachedResponse` backed by the bounded in-isolate cache in `server/src/alerts-cache.js` with strong ETag / `If-None-Match` (`304 Not Modified`) support to eliminate redundant client downloads and rebuilds.
   * Shared server-only cron state (`feedState`, plus legacy `dispatchRecords` and `userDispatchRecords` retained solely for lazy per-user migration) is isolated in `HAZARD_DISPATCH_STATE`, while active per-user dispatch & lifecycle history is stored in isolated `USER_DISPATCH_STATE:<uid>` keys (written only when a user's records change or migrate) alongside 7-day delivery logs in `NOTIFICATION_HISTORY`, keeping client payloads small and minimizing KV write amplification.
5. **4 Isolated KV Settings Slices & v2 Dispatch Architecture (`server/src/settings-store.js`, `server/src/config.js`, `server/src/dispatch/fcm.js`):**
   * Settings are split across **4 isolated Cloudflare KV slices** to prevent concurrent overwrite races: `SYSTEM_FEEDS` (admin: 10 cron alerting feeds, write-only `config.feeds.airnow.apiKey`, outage threshold, and auth policy), `SYSTEM_DISPATCHERS` (admin: always-on FCM plus shared Email `SES`/`SMTP`/`Resend`/`SendGrid`/`Postmark`, Telegram, WhatsApp, and Signal gateways with write-only secrets and `nws.contactEmail`), `USER_ALERTS:<uid>` (per-user monitored places, `displayRollup`, v2 urgency levels, hazard rules, `quietHours`, `snooze`, and `allClear`), and `USER_CONTACTS:<uid>` (per-user delivery destinations, per-level channel checkboxes, and registered mobile FCM devices via `POST /api/devices/register`).
   * **Unified Decision Evaluator (`resolveEffectiveNotificationDecision()`):** Shared deterministically by live cron dispatch and `POST /api/me/alerts/check`. Evaluates admin feed kill-switches, user thresholds and muted events, extension/All-Clear triggers, v2 urgency levels (`critical`, `urgent`, `standard`, `subtle`, `off`) via `resolveAlertMobileTier()` (exact event override → category default → `allClear` uniform `defaultLevel` or per-level `perLevel` mapping), temporary `snooze` (`untilIso` with `criticalBypass`, stepping down non-bypassed alerts to `subtle`), and `quietHours.bypassLevels` (default `["critical"]`, stepping down non-bypassed alerts to `subtle` and suppressing non-push contact methods while stepped down).
   * **Tier-Aware Mobile FCM v1 Dispatch (`server/src/dispatch/fcm.js`):** `off` skips mobile push; `subtle` and `silent` tiers route to the silent Android `Subtle` channel (`tier_subtle_none_none_0` with `PRIORITY_LOW` and `NORMAL` transport priority). Android `Notification`-mode tiers send hybrid `notification` + `android.notification.channel_id` payloads (surviving Samsung/OEM Deep Sleep) with consolidated FCM fields (`collapse_key`, `tag`, `icon`, `color`, and `facNames` in the data payload), while Android `Alarm`-mode tiers send high-priority data-only payloads so the Flutter background isolate triggers a `fullScreenIntent` + `FLAG_INSISTENT` looping alarm. iOS devices receive APNs `interruption-level` (`critical` / `time-sensitive` / `active`) with `apns-collapse-id` and bundled sound / critical volume. End-to-end verification is available via `POST /api/devices/test` (auto-prunes `UNREGISTERED` tokens). OAuth2 access tokens and imported RSA `CryptoKey` instances are deduplicated and cached in-memory to avoid redundant Google token exchanges across concurrent user dispatches.

### 5.3. Runtime Resilience, Concurrency & Outbound Security
1. **Per-Request Timeout Budgets (`server/src/http.js`):** Every upstream feed poll and outbound notification transport uses `fetchWithTimeout` with explicit abort signals so a single stalled government API or webhook cannot starve the cron worker.
2. **Bounded Concurrency (`server/src/concurrency.js`):** Shared `runWithConcurrency` pools cap concurrent outbound requests across AirNow, Rivers, NHC, NDBC, Tides, and multi-user cron dispatch (`DISPATCH_USER_CONCURRENCY`, default `4`).
3. **Outbound SSRF & Transport Hardening (`server/src/security/outbound.js` & `server/src/dispatch/email.js`):**
   * Custom outbound targets (`ipaws.feedUrl`, `feeds.ipaws.feedUrl`, `channels.signal.apiUrl`, `channels.email.relayUrl`, `channels.email.host`, and `channels.email.region`) are validated syntactically on config save (`POST /api/config`, returning HTTP `400` `invalid_config` on failure). URLs require `https:` by default (`allowHttp = false`), outbound fetches enforce `redirect: "error"`, `AWS_REGION` must match `/^[a-z]{2}-[a-z]+-\d$/`, and `localhost`, `*.localhost`, loopback, private RFC1918, link-local, CGNAT, and non-public/ULA/mapped IPv6 ranges are blocked. At request time, `resolveAndValidateHostDns` enforces fail-closed DNS validation: Node.js resolves hostnames via `node:dns/promises`, rejects targets that fail to resolve or resolve to blocked IPs, and pins validated IPs via `createPinnedLookup` (`validateOutboundUrlPinned` / `validateOutboundHostPinned`) to prevent DNS rebinding; non-Node runtimes such as Cloudflare Workers run fail-closed DNS-over-HTTPS (`A` and `AAAA`) queries via `resolveHostViaDoh` against `https://cloudflare-dns.com/dns-query` (`5000ms` timeout) and reject requests on DoH failure, empty answers, or blocked IPs.
   * Direct SMTP dispatch strictly parses and validates `MAIL FROM`/`RCPT TO` addresses, strips header CRLF and NUL (`\r`, `\n`, `\0`) injection sequences, enforces `rejectUnauthorized: true` TLS certificate verification on ports `465` and `587`, and applies RFC 5321 dot-stuffing to message bodies.
4. **Endpoint Access Control & Standalone Durability (`server/src/index.js`, `server/src/standalone.js`):**
   * The Feed Data Inspector (`GET /api/feeds/data/:provider` and `GET /api/feeds/data`) requires authentication and enforces tenant facility scoping (`admin` required for `?live=true` / `?live=1` and global/all-tenant feeds).
   * `POST /api/channels/test` enforces non-admin target restrictions (`403` for unverified email or unsaved Telegram Chat IDs) and a 3-request per 15-minute per-caller rate limit (`CHANNEL_TEST_RL:<userKey>`, `429` with `Retry-After`); unauthenticated/misconfigured instances fail closed unless explicitly configured.
   * Node.js standalone mode runs SQLite in WAL mode with `busy_timeout`, uses a single-flight cron guard to prevent overlapping poll cycles, and keys auth rate limits off the peer socket IP unless trusted proxies are configured.

---

## 6. What the User is Notified About (Notification Payload)

When the dispatch gateway constructs a notification envelope, it formats the data into a high-visibility, scannable briefing:

### 6.1. Alert Title & Status Badge
* **New:** Clean hazard title (e.g., `Tornado Warning - Verified`) with deterministic `hazard_<slug>` tag and per-hazard monochrome icon tinted by level (`critical` crimson, `urgent` orange, `standard` amber, `subtle` slate).
* **Extended:** `Extended: Flash Flood Warning`
* **Expanded:** `Expanded Area: Severe Thunderstorm Warning`
* **All-Clear (Natural Expiration):** `🟢 [ALL-CLEAR] Tornado Warning - Verified`
* **Cancelled Early:** `🟢 [CANCELLED EARLY] Tornado Warning - Verified`

*(Note: Periodic reminders are completely removed. Only Initial, Escalation/Extension/Expanded, and All-Clear/Ended alerts dispatch. FCM data payloads include `facNames`, `area`, `instr`, `tw`, and `tag` for rich consolidated mobile expansion.)*

### 6.2. Telemetry Section
Precomputed, machine-readable threat parameters:
* `🧊 Hail: 2.00" (Hen Egg) - RADAR INDICATED`
* `💨 Max Wind: 60 MPH - RADAR INDICATED`
* `🎯 Detection: SPOTTED ON GROUND (VERIFIED)`
* `⚠️ Damage Threat: SIGNIFICANT / CATASTROPHIC`
* `🌊 River Gauge: Congaree River At Carolina Eastman (Stage: 18.2 ft, Moderate Flood)`
* `🌊 Water Level: Charleston Ocean Pier (Surge: +2.4 ft MLLW, Minor Coastal Flood)`

### 6.3. Time Window Display (`⏱️`)
* Abbreviated start and expiration window converted to the organization's local timezone (e.g., `America/New_York`):
  * Same-day: `⏱️ Sat 02:00 PM - 03:30 PM EDT`
  * Multi-day / Cross-day: `⏱️ Sun 01:00 AM - 09:00 AM EDT`
  * End-only: `⏱️ Until Thu 10:00 AM EDT`

### 6.4. Meaningful Clean Headline (`📢`)
* Extracted clean headline from bulletin parameters, stripping generic boilerplate (`Special Weather Statement issued at...`) and isolating the relevant hazard from compound statements.

### 6.5. Impacted Facilities Roster
* Facilities are rolled up hierarchically through the organization's 20-level group tree:
  ```text
  • Lowcountry Region > Charleston Logistics Hub (Summerville, SC)
  • Midlands Division > Columbia Distribution Center (Columbia, SC)
  ```
* If more than 30 facilities are impacted, the notification summarizes the top 30 and attaches a direct deep-link to the Map.

---

## 7. Endpoint & Sub-Event Spatial Area Identification Matrix

Each of the 10 scheduled alert endpoints and 5 on-demand map layers expose their spatial matching or browsing rules:

| Provider | Endpoint Spatial Identification Methods (Pills) | Sub-Event Specific Spatial Rules |
| :--- | :--- | :--- |
| **NWS (`nws`)** | `🎯 GeoJSON Polygon (Ray-Casting)` · `📏 Polygon Buffer (+mi)` · `🏛️ County FIPS / SAME (UGC: C)` · `🗺️ Forecast Zone (UGC: Z)` · `⚓ Marine / Coastal Zone (UGC)` · `🔥 Fire Weather Zone (UGC)` · `📋 County / Area Name Match` | **Strict Polygon Warnings** (`Tornado Warning`, `Severe Storm Warning`, `Flash Flood Warning`, `Flood Warning`, `Flood Advisory`, `Snow Squall Warning`, `Dust Storm Warning`, `Extreme Wind Warning`, `Special Marine Warning`, `Fire Warning`, `sps:*`): Ray-cast polygon + buffer; suppresses county-wide false positives unless polygon is omitted.<br>**Watches**: County FIPS (`UGC: C`) + Forecast Zone (`UGC: Z`) + Polygon.<br>**Marine/Coastal**: Marine UGC (`AM/GM/PZ/PK/LH/LS/LM/LE/LO`) + Coastal Zone + Polygon.<br>**Fire Weather**: Fire Weather Zone UGC + Forecast Zone + Polygon. |
| **NHC (`nhc`)** | `🎯 Buffered 5-Day Cone & Wind Radii (34/50/64 kt)` · `📍 200-mi Inner Safety Floor` · `🛡️ Graded 500-mi Fallback (>1h Stale/Missing)` · `⏳ Two-Advisory Hold (24h Cap)` · `🌊 Basin Filter (AL / EP / CP)` · `🌐 Enterprise-Wide Ocean Broadcast` · `📊 Dual-Horizon Genesis Thresholds (48h & 7d)` | **Tropical Cyclones**: Active storms in `nhc.js` match facilities within a 200-mile inner safety radius or inside/within `nhc.bufferMiles` (`25.0` mi default) of antimeridian-safe 5-day forecast cone and 34/50/64-kt wind-radii polygons; transient KMZ failures reuse cached copies for up to 1 hour before adding a 500-mile fallback (never triggered solely by `none_published` wind radii with a healthy cone), and exiting facilities are held for two consecutive advisories (capped at 24h, cleared immediately if NHC drops the storm).<br>**Oceanic Disturbances & Cyclogenesis**: Evaluated enterprise-wide (`isBasinWide = true`) across AL/EP/CP basins when 48-hour or 7-day formation percentages meet configured thresholds or shift by the configured delta step. |
| **SPC (`spc`)** | `🎯 Day 1 Risk Contour Polygon (Ray-Casting)` · `📏 Contour Perimeter Buffer (+mi)` · `📊 Categorical Risk Tier (Levels 0–5)` | Each Day 1 tier (`General Thunderstorms` through `High Risk`) ray-casts its respective categorical probability polygon + buffer (`5.0` mi default). |
| **WPC (`wpc`)** | `🎯 Day 1 ERO Contour Polygon (Ray-Casting)` · `📏 ERO Contour Buffer (+mi)` · `📊 Flash Flood Risk Tier (Levels 1–4)` | Each Day 1 ERO tier (`Marginal` through `High Risk`) ray-casts its flash flood contour polygon + buffer (`5.0` mi default). |
| **CO-OPS (`tides`)** *(Map Only)* | `🗺️ On-Demand Viewport BBox (/api/map/tides, MLLW)` · `🔇 Map-Only Browsing (No Cron / No Alerts)` | Queries NOAA CO-OPS water level stations (`datum=MLLW`, 5-minute cache, max 24 stations per viewport) on demand; displays live coastal water levels on the Map only. |
| **NDBC (`ndbc`)** *(Map Only)* | `🗺️ On-Demand Viewport BBox (/api/map/buoys)` · `🔇 Map-Only Browsing (No Cron / No Alerts)` | Single-file `latest_obs.txt` cached 5 minutes in memory; displays live offshore wave/wind/temp/pressure markers on the Map only. |
| **Tsunami (`tsunami`)** | `🎯 Coastal Warning Polygon (Ray-Casting)` · `📏 Coastal Polygon Buffer (50 mi default)` · `📍 Epicenter Point Proximity (300 mi + Buffer)` · `🗺️ Coastal State & Area Name Match` | Fetches both NTWC (`PAAQAtom.xml`) and PTWC (`PHEBAtom.xml`) feeds; matches CAP coastal warning polygon + buffer (`tsunami.bufferMiles`, default `50.0` mi), epicenter proximity (`300 + buffer` mi), or coastal state/area name in `areaDesc`. |
| **SWPC (`space`)** | `🌐 Global / Enterprise-Wide Broadcast` · `🛰️ SWPC alerts.json (G3–G5, R3–R5, S3–S5)` | Broadcasts globally across all monitored facilities when `alerts.json` emits G3–G5, R3–R5, or S3–S5 warnings/watches/alerts within the last 4 hours. |
| **USGS (`usgs`)** | `🌐 Global Enterprise-Wide Broadcast (M6.5+)` · `📐 Depth-Aware GMPE Felt-Radius Physics` · `📍 Epicenter Haversine Distance (mi)` · `📏 15–500 mi Felt Radius Bounds` · `📊 Minimum Magnitude Gate (2.8)` | Depth-aware GMPE felt radius $10^{(0.43 M - 0.003 \text{depth} - 0.75)}\text{ mi}$ (15-mile floor for M3.0+, 5-mile floor for M2.5–2.9, 500-mile cap) from `all_day.geojson`, plus optional Global Earthquake Surveillance (`minMagnitude: 6.5` default). |
| **NIFC (`nifc`)** | `🎯 Active Fire Perimeter Geometry (WFIGS)` · `📏 Standard Perimeter Buffer (5.0 mi)` · `🔥 Escalated Red Flag Buffer (15.0 mi)` | Queries `attr_UniqueFireIdentifier`, `attr_IncidentName`, `attr_IncidentSize`, and `poly_GISAcres` from WFIGS; evaluates `pointNearGeometry` using standard (`5.0` mi) or Red Flag / Fire Weather Watch escalated (`15.0` mi) buffer. |
| **AirNow (`airnow`)** | `📍 0.1-Degree Facility Coordinate Cluster Query` · `📏 Sensor Query Distance (25 mi)` · `🛡️ 10-Cluster Cap per Run` · `💨 EPA AQI ≥ 151 Breakpoint Gate` | Queries EPA AirNow observations (`distance=25` miles, 0.1-degree clustering, max 10 clusters/run) using `config.feeds.airnow.apiKey` (or `env.AIRNOW_API_KEY`) with default `minAqi: 151` (Unhealthy). |
| **Rivers (`rivers`)** *(Map Only)* | `🗺️ On-Demand Viewport BBox (/api/map/rivers, Zoom 7+)` · `🔇 Map-Only Browsing (No Cron / No Alerts)` | Queries the USGS Water Data API (`parameter_code=00065`) in viewport (≤24 deg²) on demand with 3-minute cache; displays live river height markers on the Map only. |
| **Thermal Hotspots (`thermalHotspots`)** *(Map Only)* | `🛰️ On-Demand VIIRS 375m Viewport BBox (/api/map/thermal-hotspots)` · `🔇 Map-Only Browsing (No Cron / No Alerts)` | Queries Esri/NASA FIRMS VIIRS 375m anomalies (24h/48h/7d) on demand with 5-minute cache; displays Fire Radiative Power markers on the Map only. |
| **IPAWS (`ipaws`)** | `📋 Custom CAP-XML areaDesc Substring Match` · `📄 OpenFEMA Monitored-State Paging (1,000/page, up to 3 pages)` · `🏛️ OpenFEMA 5-Digit County FIPS Priority + designatedArea Fallback` · `⚠️ [County not confirmed] Unconfirmed Notice` | Optional SSRF-validated custom CAP-XML feed (`env.IPAWS_OPEN_URL` / `config.ipaws.feedUrl`) matches case-insensitive `areaDesc` substrings against facility state/county/name (all-facilities fallback); OpenFEMA queries only monitored US states (last 7 days, 1,000 rows per page up to 3 pages), matches facilities by normalized 5-digit county FIPS code before falling back to normalized `designatedArea` county names (with statewide / `"all counties"` whole-state matching), and emits separate `fema:dec:<number>:unconfirmed` notices prefixed with `[County not confirmed]` for facilities lacking county data across 12 civil emergency toggles. |
| **IEM (`iem`)** | `🗺️ Global Command Map Polyline Overlay` · `🔇 Map-Only Guidance` | Real tracks of up to 11 models with `windMph` on `/api/storms/spaghetti`, from the National Hurricane Center's public model files. Never sends alerts. |

---

## 8. Configuration Reference Cheat Sheet

Below is the complete list of system configuration keys controlling the alert pipeline:

```jsonc
{
  "feeds": {
    "nws": { "enabled": true, "intervalMinutes": 5 },
    "usgs": { "enabled": true, "intervalMinutes": 5 },
    "nhc": { "enabled": true, "intervalMinutes": 5 },
    "nifc": { "enabled": true, "intervalMinutes": 15 },
    "spc": { "enabled": true, "intervalMinutes": 15 },
    "wpc": { "enabled": true, "intervalMinutes": 15 },
    "ipaws": { "enabled": true, "intervalMinutes": 60 },
    "space": { "enabled": true, "intervalMinutes": 5 },
    "tsunami": { "enabled": true, "intervalMinutes": 5 },
    "airnow": { "enabled": true, "intervalMinutes": 60, "apiKey": "" }
  },
  "disabledAlertTypes": {
    "nws": ["Lake Wind Advisory", "High Surf Advisory", "sps:Other Statements"],
    "ipaws": ["cae", "blu"],
    "airnow": ["Ozone"],
    "nhc": ["Formation Area"]
  },
  "notificationRules": {
    "nws:Tornado Warning": { "extended": true, "ended": true },
    "nws:Flood Warning": { "extended": true, "ended": false },
    "nws:sps:Strong Thunderstorms": { "extended": true, "ended": false }
  },
  "spc": { "minRiskLevel": 2 },
  "wpc": { "minRiskLevel": 2 },
  "earthquakes": { "minMagnitude": 2.8, "maxRadiusMiles": 300, "global": { "enabled": false, "minMagnitude": 6.5 } },
  "airnow": { "minAqi": 151, "maxRadiusMiles": 25.0 },
  "nws": { "bufferMiles": 2.0 },
  "quietHours": { "enabled": true, "startTime": "20:00", "endTime": "08:00", "bypassLevels": ["critical"] },
  "snooze": { "untilIso": null, "criticalBypass": true },
  "allClear": { "mode": "uniform", "defaultLevel": "subtle", "perLevel": { "critical": "subtle", "urgent": "subtle", "standard": "subtle", "subtle": "subtle" } },
  "displayRollup": true,
  "notifyOnAlertEnded": true,
  "feedStaleThresholdMinutes": 20
}
```
