// web/tests/spotlight_canvas.helpers.js
// Shared mock Leaflet / DOM / Canvas / rAF harness for SpotlightCanvasLayer tests and benchmarks.

export function installSpotlightTestGlobals() {
  const listenersByMap = new WeakMap();
  const metrics = {
    canvasCreations: 0,
    canvasRemovals: 0,
    widthWrites: 0,
    heightWrites: 0,
    clearRectCalls: 0,
    fillRectCalls: 0,
    beginPathCalls: 0,
    moveToCalls: 0,
    arcCalls: 0,
    fillCalls: 0,
    destinationOutFillCalls: 0,
    projections: 0,
    listenerAdds: 0,
    listenerRemoves: 0,
    rafSchedules: 0,
    rafCancels: 0
  };

  function resetMetrics() {
    for (const key of Object.keys(metrics)) {
      metrics[key] = 0;
    }
  }

  let nextRafId = 1;
  const rafQueue = new Map();

  function flushAnimationFrames() {
    const callbacks = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of callbacks) {
      cb(performance.now());
    }
    return callbacks.length;
  }

  function pendingAnimationFrameCount() {
    return rafQueue.size;
  }

  globalThis.requestAnimationFrame = (cb) => {
    metrics.rafSchedules += 1;
    const id = nextRafId++;
    rafQueue.set(id, cb);
    return id;
  };

  globalThis.cancelAnimationFrame = (id) => {
    if (rafQueue.has(id)) {
      rafQueue.delete(id);
      metrics.rafCancels += 1;
    }
  };

  const storage = new Map();
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear()
  };

  const domElements = new Map();
  globalThis.document = {
    getElementById: (id) => domElements.get(id) || null,
    querySelectorAll: (sel) => {
      if (sel === ".spotlight-opacity-badge") return domElements.get("__badges__") || [];
      if (sel === ".spotlight-opacity-slider") return domElements.get("__sliders__") || [];
      return [];
    },
    createElement: (tag) => createMockElement(tag)
  };

  globalThis.window = {
    location: { origin: "http://localhost:8787" },
    devicePixelRatio: 1,
    renderHazardPolygons: () => {}
  };

  function createMockContext() {
    const drawLog = [];
    const ctx = {
      fillStyle: "",
      globalCompositeOperation: "source-over",
      _drawLog: drawLog,
      save() {
        drawLog.push({ op: "save" });
      },
      restore() {
        this.globalCompositeOperation = "source-over";
        drawLog.push({ op: "restore" });
      },
      clearRect(x, y, w, h) {
        metrics.clearRectCalls += 1;
        drawLog.push({ op: "clearRect", x, y, w, h });
      },
      fillRect(x, y, w, h) {
        metrics.fillRectCalls += 1;
        drawLog.push({ op: "fillRect", x, y, w, h, fillStyle: this.fillStyle });
      },
      beginPath() {
        metrics.beginPathCalls += 1;
        drawLog.push({ op: "beginPath", composite: this.globalCompositeOperation });
      },
      moveTo(x, y) {
        metrics.moveToCalls += 1;
        drawLog.push({ op: "moveTo", x, y });
      },
      arc(x, y, r, start, end) {
        metrics.arcCalls += 1;
        drawLog.push({ op: "arc", x, y, r, start, end });
      },
      fill() {
        metrics.fillCalls += 1;
        if (this.globalCompositeOperation === "destination-out") {
          metrics.destinationOutFillCalls += 1;
        }
        drawLog.push({ op: "fill", composite: this.globalCompositeOperation });
      }
    };
    return ctx;
  }

  function createMockElement(tag) {
    const el = {
      tagName: String(tag || "div").toUpperCase(),
      className: "",
      style: {},
      children: [],
      parentNode: null,
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) this.children.splice(idx, 1);
        child.parentNode = null;
        if (child.tagName === "CANVAS") {
          metrics.canvasRemovals += 1;
        }
        return child;
      }
    };

    if (el.tagName === "CANVAS") {
      metrics.canvasCreations += 1;
      let _width = 300;
      let _height = 150;
      const ctx = createMockContext();
      Object.defineProperty(el, "width", {
        get() {
          return _width;
        },
        set(v) {
          metrics.widthWrites += 1;
          _width = v;
        }
      });
      Object.defineProperty(el, "height", {
        get() {
          return _height;
        },
        set(v) {
          metrics.heightWrites += 1;
          _height = v;
        }
      });
      el.getContext = () => ctx;
      el._ctx = ctx;
    }

    return el;
  }

  class MockLayer {}
  MockLayer.extend = (props) => {
    function SubLayer() {}
    SubLayer.prototype = Object.create(MockLayer.prototype);
    Object.assign(SubLayer.prototype, props);
    SubLayer.prototype.constructor = SubLayer;
    return SubLayer;
  };

  class MockLayerGroup {
    constructor() {
      this._layers = [];
      this._map = null;
    }
    addLayer(layer) {
      if (!this._layers.includes(layer)) {
        this._layers.push(layer);
        if (this._map && typeof layer.onAdd === "function") {
          layer.onAdd(this._map);
        }
      }
      return this;
    }
    removeLayer(layer) {
      const idx = this._layers.indexOf(layer);
      if (idx >= 0) {
        this._layers.splice(idx, 1);
        if (this._map && typeof layer.onRemove === "function") {
          layer.onRemove(this._map);
        }
      }
      return this;
    }
    clearLayers() {
      const copy = [...this._layers];
      this._layers.length = 0;
      for (const layer of copy) {
        if (this._map && typeof layer.onRemove === "function") {
          layer.onRemove(this._map);
        }
      }
      return this;
    }
    getLayers() {
      return [...this._layers];
    }
    hasLayer(layer) {
      return this._layers.includes(layer);
    }
    onAdd(map) {
      this._map = map;
      for (const layer of this._layers) {
        if (typeof layer.onAdd === "function") {
          layer.onAdd(map);
        }
      }
    }
    onRemove(map) {
      for (const layer of this._layers) {
        if (typeof layer.onRemove === "function") {
          layer.onRemove(map);
        }
      }
      this._map = null;
    }
  }

  globalThis.L = {
    Layer: MockLayer,
    layerGroup: () => new MockLayerGroup(),
    DomUtil: {
      create(tag, className) {
        const el = createMockElement(tag);
        el.className = className || "";
        return el;
      },
      setPosition(el, pt) {
        el._position = pt;
      }
    }
  };

  function createMockMap({
    width = 1280,
    height = 720,
    zoom = 7,
    centerLat = 39.0,
    centerLon = -95.0,
    spanLat = 10.0,
    spanLon = 18.0
  } = {}) {
    const overlayPane = createMockElement("div");
    const activeLayers = new Set();
    const eventListeners = new Map();
    listenersByMap.set(eventListeners, true);

    const map = {
      _width: width,
      _height: height,
      _zoom: zoom,
      _centerLat: centerLat,
      _centerLon: centerLon,
      _spanLat: spanLat,
      _spanLon: spanLon,
      _overlayPane: overlayPane,
      getPane(name) {
        return name === "overlayPane" ? overlayPane : null;
      },
      getSize() {
        return { x: this._width, y: this._height };
      },
      setSize(w, h) {
        this._width = w;
        this._height = h;
      },
      getZoom() {
        return this._zoom;
      },
      setZoom(z) {
        this._zoom = z;
      },
      setCenter(lat, lon) {
        this._centerLat = lat;
        this._centerLon = lon;
      },
      setViewSpan(sLat, sLon) {
        this._spanLat = sLat;
        this._spanLon = sLon;
      },
      containerPointToLayerPoint(pt) {
        return { x: pt[0], y: pt[1] };
      },
      getBounds() {
        const south = this._centerLat - this._spanLat / 2;
        const north = this._centerLat + this._spanLat / 2;
        const west = this._centerLon - this._spanLon / 2;
        const east = this._centerLon + this._spanLon / 2;
        return {
          getSouth: () => south,
          getNorth: () => north,
          getWest: () => west,
          getEast: () => east
        };
      },
      latLngToContainerPoint([lat, lon]) {
        metrics.projections += 1;
        const west = this._centerLon - this._spanLon / 2;
        const north = this._centerLat + this._spanLat / 2;
        const x = ((lon - west) / this._spanLon) * this._width;
        const y = ((north - lat) / this._spanLat) * this._height;
        return { x, y };
      },
      on(event, fn, ctx) {
        metrics.listenerAdds += 1;
        if (!eventListeners.has(event)) eventListeners.set(event, []);
        eventListeners.get(event).push({ fn, ctx });
      },
      off(event, fn, ctx) {
        metrics.listenerRemoves += 1;
        const list = eventListeners.get(event);
        if (!list) return;
        const idx = list.findIndex((entry) => entry.fn === fn && entry.ctx === ctx);
        if (idx >= 0) list.splice(idx, 1);
      },
      fire(event) {
        const list = eventListeners.get(event) || [];
        for (const entry of [...list]) {
          entry.fn.call(entry.ctx);
        }
      },
      listenerCount(event) {
        if (event) return (eventListeners.get(event) || []).length;
        let total = 0;
        for (const list of eventListeners.values()) total += list.length;
        return total;
      },
      addLayer(layer) {
        if (!activeLayers.has(layer)) {
          activeLayers.add(layer);
          if (typeof layer.onAdd === "function") layer.onAdd(this);
        }
        return this;
      },
      removeLayer(layer) {
        if (activeLayers.has(layer)) {
          activeLayers.delete(layer);
          if (typeof layer.onRemove === "function") layer.onRemove(this);
        }
        return this;
      },
      hasLayer(layer) {
        return activeLayers.has(layer);
      }
    };
    return map;
  }

  return {
    metrics,
    resetMetrics,
    createMockMap,
    flushAnimationFrames,
    pendingAnimationFrameCount,
    domElements
  };
}

/**
 * Generates N deterministic facilities where `visibleCount` sit inside the default
 * viewport (lat 34..44, lon -104..-86) and the rest sit well outside.
 */
export function generateFacilities(total = 500, visibleCount = 25) {
  const facilities = [];
  for (let i = 0; i < total; i++) {
    if (i < visibleCount) {
      const row = Math.floor(i / 5);
      const col = i % 5;
      facilities.push({
        id: `fac-vis-${i}`,
        name: `Visible Facility ${i}`,
        lat: 35.5 + row * 1.5,
        lon: -101.0 + col * 3.0,
        isSilenced: false
      });
    } else {
      const offIdx = i - visibleCount;
      // Spread across Europe, Asia, South America, and distant US regions
      const lat = -35 + ((offIdx * 13) % 45);
      const lon = 10 + ((offIdx * 17) % 140);
      facilities.push({
        id: `fac-off-${i}`,
        name: `Offscreen Facility ${i}`,
        lat,
        lon,
        isSilenced: false
      });
    }
  }
  return facilities;
}
