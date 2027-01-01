// web/src/radar/radar-canvas.js
// Draws one radar picture at a time on a canvas. Changing pictures happens in a single draw, so nothing fades or blinks,
// and a picture from before the map moved stays in its right place. Smoothing between two pictures can be added in draw().

const PAD = 0.2;

export function createRadarCanvasLayer(opacity) {
  const RadarCanvas = L.Layer.extend({
    onAdd(map) {
      if (!map.getPane("radarPane")) {
        const pane = map.createPane("radarPane");
        pane.style.zIndex = "250"; // above the background map, below outlines and markers
        pane.style.pointerEvents = "none";
      }
      this.canvas = L.DomUtil.create("canvas", "radar-canvas leaflet-zoom-animated", map.getPane("radarPane"));
      this.canvas.style.opacity = String(this.opacity);
      map.on("moveend viewreset resize", this.place, this);
      map.on("zoomanim", this.animateZoom, this);
      this.place();
    },

    onRemove(map) {
      map.off("moveend viewreset resize", this.place, this);
      map.off("zoomanim", this.animateZoom, this);
      this.canvas.remove();
      this.canvas = null;
    },

    getAttribution: () => "Radar: NOAA / National Weather Service",

    setOpacity(value) {
      this.opacity = value;
      if (this.canvas) this.canvas.style.opacity = String(value);
    },

    /** `picture` is { image, box: [west, south, east, north] in degrees }, or null for none. */
    show(picture) {
      this.picture = picture;
      this.draw();
    },

    place() {
      const map = this._map;
      if (!map || !this.canvas) return;
      const size = map.getSize();
      this.origin = map.containerPointToLayerPoint(size.multiplyBy(-PAD)).round();
      const full = size.multiplyBy(1 + PAD * 2).round();
      this.corner = map.layerPointToLatLng(this.origin);
      this.zoom = map.getZoom();
      L.DomUtil.setPosition(this.canvas, this.origin);
      // Setting a size clears a canvas, so it's only done when it changes
      if (this.canvas.width !== full.x || this.canvas.height !== full.y) {
        this.canvas.width = full.x;
        this.canvas.height = full.y;
      }
      this.draw();
    },

    animateZoom(e) {
      const scale = this._map.getZoomScale(e.zoom, this.zoom);
      const at = this._map._latLngToNewLayerPoint(this.corner, e.zoom, e.center);
      L.DomUtil.setTransform(this.canvas, at, scale);
    },

    draw() {
      if (!this._map || !this.canvas) return;
      const ctx = this.canvas.getContext("2d");
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      if (!this.picture) return;
      const [west, south, east, north] = this.picture.box;
      const from = this._map.latLngToLayerPoint([north, west]).subtract(this.origin);
      const to = this._map.latLngToLayerPoint([south, east]).subtract(this.origin);
      ctx.drawImage(this.picture.image, from.x, from.y, to.x - from.x, to.y - from.y);
    }
  });
  const layer = new RadarCanvas();
  layer.opacity = opacity;
  return layer;
}
