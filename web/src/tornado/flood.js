// web/src/tornado/flood.js
// FEMA flood zones: one picture of the current view, shown once you're close enough for FEMA to draw them.

import { floodZone } from "./cards.js";
import { openCard } from "./draw.js";

const FEMA = "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer";
export const FLOOD_MIN_ZOOM = 13;

export function floodPictureUrl(box, width, height) {
  const params = new URLSearchParams({
    bbox: box.map((v) => v.toFixed(1)).join(","),
    bboxSR: "3857",
    imageSR: "3857",
    size: `${width},${height}`,
    format: "png32",
    transparent: "true",
    layers: "show:28",
    f: "image"
  });
  return `${FEMA}/export?${params}`;
}

export function createFloodLayer(map, { onStatus }) {
  if (!map.getPane("floodPane")) {
    const pane = map.createPane("floodPane");
    pane.style.zIndex = "260";
    pane.style.pointerEvents = "none";
  }
  let picture = null;
  let latest = 0;
  let opacity = 0.6;

  const clear = () => {
    latest++;
    picture?.remove();
    picture = null;
  };

  return {
    setOpacity(value) {
      opacity = value;
      picture?.setOpacity(value);
    },
    clear,
    refresh() {
      if (map.getZoom() < FLOOD_MIN_ZOOM) {
        clear();
        onStatus("Zoom in to see flood zones");
        return;
      }
      const size = map.getSize();
      if (!size.x || !size.y) return;
      const bounds = map.getBounds();
      const [sw, ne] = [bounds.getSouthWest(), bounds.getNorthEast()].map((p) => L.CRS.EPSG3857.project(p));
      const mine = ++latest;
      onStatus(picture ? "" : "Loading flood zones…");
      const next = L.imageOverlay(floodPictureUrl([sw.x, sw.y, ne.x, ne.y], size.x, size.y), bounds, {
        pane: "floodPane",
        opacity,
        alt: ""
      });
      // The old picture stays until the new one has arrived
      next.on("load", () => {
        if (mine !== latest) return next.remove();
        picture?.remove();
        picture = next;
        onStatus("");
      });
      next.on("error", () => {
        next.remove();
        if (mine === latest) onStatus("FEMA's flood map didn't answer. Move the map to try again.");
      });
      next.addTo(map);
    },
    async identify(latLng) {
      if (map.getZoom() < FLOOD_MIN_ZOOM) return false;
      const params = new URLSearchParams({
        geometry: `${latLng.lng},${latLng.lat}`,
        geometryType: "esriGeometryPoint",
        inSR: "4326",
        spatialRel: "esriSpatialRelIntersects",
        outFields: "FLD_ZONE,ZONE_SUBTY",
        returnGeometry: "false",
        f: "json"
      });
      const res = await fetch(`${FEMA}/28/query?${params}`, { signal: AbortSignal.timeout(10_000) });
      const zone = (await res.json()).features?.[0]?.attributes;
      if (!zone) return false;
      openCard(map, latLng, floodZone({ FLD_ZONE: zone.FLD_ZONE || "", ZONE_SUBTY: zone.ZONE_SUBTY || "" }));
      return true;
    }
  };
}
