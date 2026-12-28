# Roadmap & Planned Capabilities

> Back to [README](../README.md) · See also: [Operations & Deployment](OPERATIONS_AND_DEPLOYMENT.md) · [Alert Pipeline Reference](ALERT_PIPELINE_REFERENCE.md)

---

## Shipped Production Capabilities

### Scheduled Cron Alert Feeds (11 Active Providers)
The core engine polls 11 scheduled alert providers in parallel (`Promise.allSettled` + `isFeedDue`) under [`server/src/feeds/`](../server/src/feeds/):

1. **NOAA NWS Active Alerts (`nws.js`, 5m)**: Unified weather alerts and civil Non-Weather Emergency Messages (`LEW`, `CEM`, `SPW`, `HMW`, `EVI`), enriched with shipped **Tornado Warning Discrimination** (`classifyTornadoDetection`) and **Severe Hail Threat Detection** (`classifyHailDamageThreat`, `parseHailAndWindTelemetry`).
2. **USGS Earthquakes (`usgs.js`, 5m)**: Ground Motion Prediction Equations (GMPE) felt-radius physics.
3. **NOAA NHC Tropical Cyclones (`nhc.js`, 30m)**: Active Atlantic, Eastern Pacific, and Central Pacific storm tracking with flat 500-mile Haversine proximity matching.
4. **NIFC Wildfire Perimeters (`nifc.js`, 120m)**: Active fire perimeters with Red Flag auto-expansion ($5\text{ mi} \rightarrow 15\text{ mi}$).
5. **NOAA SPC Convective Outlooks (`spc.js`, 360m)**: Day 1 severe thunderstorm and tornado risk polygons.
6. **EPA AirNow AQI (`airnow.js`, 60m)**: Surface air quality particulate index ($\ge 151$ alerts).
7. **NOAA Space Weather (`space.js`, 60m)**: SWPC `G3–G5` geomagnetic storms, `R3–R5` radio blackouts, and `S3–S5` solar radiation storms.
8. **FEMA IPAWS-OPEN (`ipaws.js`, 5m)**: Civil emergencies and Federal Disaster Declarations.
9. **NOAA WPC Excessive Rainfall (`wpc.js`, 180m)**: Day 1 flash flood probability polygons (`MRGL`, `SLGT`, `MDT`, `HIGH`).
10. **NOAA / USGS Tsunami Warning Centers (`tsunami.js`, 15m)**: NTWC & PTWC coastal warnings and watches across Atlantic, Gulf, Pacific, AK, HI, and Caribbean.
11. **GDELT Localized Incident Intelligence (`gdelt.js`, 30m)**: Geo-fenced security and civil news reports within facility proximity radius.

### On-Demand Map-Only Layers & Live Overlays (Never Polled by Cron)
These 5 on-demand map-only layers (`rivers`, `ndbc`, `tides`, `iem`, `thermalHotspots`) plus live ADS-B flight tracking are fetched on demand for interactive Command Map browsing (`mapOnly: true` for diagnostics on `rivers`, `ndbc`, and `tides`) and do **not** run on cron or dispatch alerts:

* **USGS River & Stream Gauges (`rivers.js`, `mapOnly: true`)**: On-demand viewport layer (`GET /api/map/rivers`, zoom $\ge 7$, $\le 24\text{ deg}^2$ bbox, 3-minute cache) displaying live USGS NWIS (`parameterCd=00065`) gauge heights.
* **NOAA NDBC Marine Buoys (`ndbc.js`, `mapOnly: true`)**: On-demand viewport layer (`GET /api/map/buoys`, 5-minute cache) parsing `https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt` for live offshore wave, wind, pressure, and temperature observations.
* **NOAA CO-OPS Coastal Tides (`tides.js`, `mapOnly: true`)**: On-demand viewport layer (`GET /api/map/tides`, 5-minute cache, `datum=MLLW`, up to 24 stations) displaying live coastal water levels. Never polled by cron or used for alerting.
* **NASA / Esri VIIRS 375m Thermal Hotspots (`nifc.js` / `fetchThermalHotspotsMap`, `mapOnly: true`)**: Shipped on-demand satellite thermal anomaly map layer (`GET /api/map/thermal-hotspots`, 24h/48h/7d lookback, 5-minute cache). Automated VIIRS alerting remains on the unbuilt backlog below.
* **IEM Tropical Spaghetti Models (`iem`, `enabled: false` in cron)**: On-demand local synthetic track generator (`/api/storms/spaghetti`) synthesizing 9 model tracks (`GFS`, `ECMWF`, `HAFS-A`, `HAFS-B`, `HWRF`, `UKMET`, `CMC`, `ICON`, `TVCA`) from active NHC storm waypoints with zero external IEM or ATCF requests.
* **Live ADS-B Flight & Aircraft Tracking (`flights.js`)**: Multi-provider zero-API-key ADS-B state vectors (`GET /api/flights`, [`web/src/radar/flights.js`](../web/src/radar/flights.js)) with callsign/registration/hex/squawk/type/airline lookups and emergency squawk detection (`7500`, `7600`, `7700`).

---

## Future Candidate Backlog (Unbuilt)

The following items remain on the future feature backlog and are **not** active in current releases:

* **NOAA NWPS (National Water Prediction Service) Flood Stage Calibration (`water.noaa.gov`)**:
  * Ingest site-specific, calibrated hydrologic flood stages (**Action**, **Minor Flood**, **Moderate Flood**, **Major Flood**, and **Record Crest**) from NOAA NWPS REST endpoints per USGS station identifier.
  * Replace flat-threshold baseline evaluations (e.g. static 15.0 ft) with real-world river basin hydrology, eliminating false-positive alarms on gauges whose stage values are referenced to vertical datum elevations (e.g. NAVD 1988 sea-level datum).
  * Ingest River Forecast Center (RFC) 5-day predictive river crest projections and rate-of-rise trends to provide automated advance notice before floodwaters reach facility perimeters.
* **NASA FIRMS Automated VIIRS/MODIS Alerting**:
  * *(Note: On-demand VIIRS 375m map browsing is already shipped via `GET /api/map/thermal-hotspots`; automated cron alerting remains unbuilt.)*
  * Ingest near real-time satellite thermal anomaly detections from NASA VIIRS (375 m resolution) and MODIS satellites into the scheduled alerting pipeline.
  * Detect active thermal heat signatures within 3 hours of orbital overpass—alerting facilities hours or days before incident teams survey and publish official NIFC perimeters. *(Held on backlog to evaluate false-positive mitigation for permitted agricultural burns.)*
* **Iowa Environmental Mesonet (IEM) Failover Mirror (`mesonet.agron.iastate.edu`)**:
  * Automated failover mirror for NOAA NWS active alerts, watch boxes, and Local Storm Reports (LSRs).
  * Automatically engage if `api.weather.gov` returns HTTP 503/504 timeouts during intense nationwide severe weather outbreaks. *(Held on backlog until secondary upstream fallback routing is configured.)*
* **Iowa Environmental Mesonet (IEM) Local Storm Reports (LSR) Enrichment (`mesonet.agron.iastate.edu/geojson/lsr.geojson`)**:
  * Ingest pre-parsed, structured GeoJSON Local Storm Reports (`typetext`, `magnitude`, `unit`, `remark`, `wfo`, and exact `lat`/`lon` coordinates) to enrich active NWS warnings, alert descriptions, and Command Map popup details with ground-truth spotter confirmations (e.g., measured wind gusts, hail sizes, flood depths, and tornado sightings) without creating separate notification spam.
* **WFO Chat / IEMBot Live Operations Intelligence Page (`mesonet.agron.iastate.edu`)**:
  * Dedicated page in the Command Console to view real-time National Weather Service Weather Forecast Office (WFO) operational chat rooms and IEMBot streams for the WFOs covering monitored facilities, giving operators live meteorological context and radar analysis ahead of formal warning issuance.
* **Frequent Escalation Alerts & Automated Voice Phone Calls for CONFIRMED Tornadoes (`TORNADO...OBSERVED`)**:
  * High-frequency repeating alert cadence and automated outbound voice phone call escalation (e.g., via Twilio Programmable Voice / SIP) triggered specifically when an impacting Tornado Warning is verified on the ground (`parameters.tornadoDetection = ["OBSERVED"]` or `Tornado Emergency`), bypassing standard quiet/cooldown windows to guarantee immediate life-safety wakeup.
* **1-Click Installer Cloudflare Storage Profiles (D1-Only vs. KV-Only)**:
  * **D1-Only Mode (Planned Recommended)**: Unified serverless SQLite across all reads, writes, and active telemetry—unlocking **100,000 writes/day** (100× KV) and **5,000,000 read rows/month** on Cloudflare's free tier with 10–25ms read queries, zero cache-invalidation bugs, and 100% schema parity with the Docker/Node SQLite engine.
  * **KV-Only Mode**: Zero-database alternative using Workers KV with delta-writing, kept for micro-deployments (<50 facilities) operating within the 1,000 writes/day free ceiling.
  *(Note: A hybrid KV+D1 approach was rejected to avoid dual-write synchronization bugs and installer complexity.)*
* **Automated Offsite Disaster Recovery Backups via Cloudflare R2**:
  * Opt-in toggle in System Settings for scheduled encrypted AES-256 snapshots exported directly to Cloudflare R2 object storage (10 GB free, 1M write operations/mo, $0 egress).
