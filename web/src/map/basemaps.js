// web/src/map/basemaps.js
// Background maps: OpenFreeMap (street and dark) drawn by MapLibre, and USGS (satellite and terrain) pictures.
// MapLibre is large, so it's loaded only when a map first needs it.

import { getCssToken } from "../core/theme-tokens.js";

const UNPKG = "https://unpkg.com";
const MAPLIBRE_FILES = [
  {
    href: `${UNPKG}/maplibre-gl@5.24.2/dist/maplibre-gl.css`,
    integrity: "sha256-qx5w1Z7EBGW65+cDDaLzzPKBM/1QLmK9WY7vut/XpzI="
  },
  {
    src: `${UNPKG}/maplibre-gl@5.24.2/dist/maplibre-gl.js`,
    integrity: "sha256-6ZgdNFWrBbxJPxG37BYUjURFM1ci3B9I7/uKvM+Jbbk="
  },
  {
    src: `${UNPKG}/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js`,
    integrity: "sha256-Hmz4yz61/ZCYeaob82o4P7UGyaWy27+rq85lopTdH8s="
  }
];
const STYLES = "https://tiles.openfreemap.org/styles";
const OPENFREEMAP_CREDIT =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ' +
  '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">&copy; OpenMapTiles</a> ' +
  'Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const USGS_CREDIT = '<a href="https://www.usgs.gov/" target="_blank" rel="noopener">USGS</a> The National Map';

export const BASEMAPS = Object.freeze({
  street: "🗺️ Street",
  dark: "🌑 Dark",
  satellite: "🛰️ Satellite (US)",
  terrain: "🏔️ Terrain (US)"
});

/** Choices saved before 2.136 move to the nearest of today's maps. */
export function currentBasemapName(saved) {
  const name = String(saved || "");
  if (Object.values(BASEMAPS).includes(name)) return name;
  if (/satellite|imagery/i.test(name)) return BASEMAPS.satellite;
  if (/topo|terrain/i.test(name)) return BASEMAPS.terrain;
  if (/dark/i.test(name)) return BASEMAPS.dark;
  return name ? BASEMAPS.street : "";
}

const isLabel = (layer) => layer.type === "symbol" && layer.layout?.["text-field"];

/** The dark style's place names are too faint to read behind weather, and names over pictures need an outline. */
export function adjustStyle(style, { dark = false, namesOnly = false } = {}) {
  const layers = namesOnly ? style.layers.filter((l) => isLabel(l) || l.id.startsWith("boundary")) : style.layers;
  return {
    ...style,
    layers: layers.map((layer) => {
      if (namesOnly && layer.type === "line") {
        return { ...layer, paint: { ...layer.paint, "line-color": "rgba(255,255,255,0.65)" } };
      }
      if (dark && layer.type === "line" && layer.id.startsWith("boundary")) {
        return { ...layer, paint: { ...layer.paint, "line-color": getCssToken("--map-boundary") } };
      }
      if (!isLabel(layer) || (!dark && !namesOnly)) return layer;
      const color = namesOnly
        ? "white"
        : layer.id.startsWith("place")
          ? getCssToken("--map-label")
          : getCssToken("--map-label-minor");
      const halo = { "text-halo-color": "rgba(0,0,0,0.85)", "text-halo-width": 1.3, "text-halo-blur": 0 };
      const { "icon-image": _missing, ...layout } = layer.layout; // this style asks for a dot its pictures don't have
      if (typeof layout["text-size"] === "number") layout["text-size"] += 2;
      return { ...layer, layout, paint: { ...layer.paint, "text-color": color, ...halo } };
    })
  };
}

let mapLibreLoading = null;

function addToPage(file) {
  return new Promise((resolve, reject) => {
    const el = document.createElement(file.src ? "script" : "link");
    if (file.src) el.src = file.src;
    else {
      el.rel = "stylesheet";
      el.href = file.href;
    }
    el.integrity = file.integrity;
    el.crossOrigin = "";
    el.onload = () => resolve();
    el.onerror = () => {
      el.remove();
      reject(new Error("The map drawing code didn't load"));
    };
    document.head.appendChild(el);
  });
}

/** Loads MapLibre once. A failed load is tried again next time. */
function loadMapLibre() {
  mapLibreLoading ||= (async () => {
    const [css, main, bridge] = MAPLIBRE_FILES;
    await Promise.all([addToPage(css), addToPage(main)]);
    await addToPage(bridge);
  })().catch((err) => {
    mapLibreLoading = null;
    throw err;
  });
  return mapLibreLoading;
}

/** A Leaflet layer that becomes an OpenFreeMap map once MapLibre has loaded. */
function createVectorLayer(styleName, options, { onProblem, onReady }) {
  const VectorBasemap = L.Layer.extend({
    onAdd(map) {
      this.wanted = true;
      void this.start(map);
    },
    onRemove(map) {
      this.wanted = false;
      if (this.drawn) map.removeLayer(this.drawn);
      this.drawn = null;
    },
    getAttribution: () => OPENFREEMAP_CREDIT,
    redraw() {
      const map = this._map;
      if (!map) return;
      this.onRemove(map);
      this.onAdd(map);
    },
    async start(map) {
      try {
        const [style] = await Promise.all([
          fetch(`${STYLES}/${styleName}`).then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
          }),
          loadMapLibre()
        ]);
        if (!this.wanted || this.drawn) return;
        const pane = options.namesOnly ? "basemapNames" : "tilePane";
        if (!map.getPane(pane)) {
          const el = map.createPane(pane);
          el.style.zIndex = "210"; // right above the pictures
          el.style.pointerEvents = "none";
        }
        this.drawn = L.maplibreGL({ style: adjustStyle(style, options), attributionControl: false, pane });
        this.drawn.addTo(map);
        const gl = this.drawn.getMaplibreMap();
        gl.on("error", (e) => console.warn("[Basemap]", e?.error?.message || e));
        gl.once("idle", () => this.wanted && onReady?.());
      } catch (err) {
        console.warn("[Basemap] Couldn't draw the map:", err?.message || err);
        if (this.wanted) onProblem?.(err);
      }
    }
  });
  return new VectorBasemap();
}

function createUsgsTiles(service) {
  return L.tileLayer(`https://basemap.nationalmap.gov/arcgis/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`, {
    attribution: USGS_CREDIT,
    maxNativeZoom: 16,
    maxZoom: 19
  });
}

/** Imagery with names drawn on top. Tile events come from the imagery, which is what can fail as a whole. */
function createSatellite(callbacks) {
  const imagery = createUsgsTiles("USGSImageryOnly");
  const names = createVectorLayer("dark", { namesOnly: true }, { onReady: callbacks.onReady });
  imagery.on("add", () => imagery._map.addLayer(names));
  imagery.on("remove", () => names._map?.removeLayer(names));
  return imagery;
}

/** All background maps by name. `onProblem` and `onReady` report on the OpenFreeMap ones. */
export function createBasemaps(callbacks) {
  return {
    [BASEMAPS.street]: createVectorLayer("liberty", {}, callbacks),
    [BASEMAPS.dark]: createVectorLayer("dark", { dark: true }, callbacks),
    [BASEMAPS.satellite]: createSatellite(callbacks),
    [BASEMAPS.terrain]: createUsgsTiles("USGSTopo")
  };
}
