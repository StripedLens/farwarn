// server/src/worker.js
// Cloudflare entry file. The Workers runtime only accepts handlers and classes as exports, so index.js, which also
// exports constants and helpers, can't be the entry itself.

export { default, WeatherCheck } from "./index.js";
