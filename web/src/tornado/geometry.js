// web/src/tornado/geometry.js
// Small distance and shape helpers. Points are [longitude, latitude]; distances are miles.

const RAD = Math.PI / 180;

export const milesPerDegree = (lat) => ({ lat: 69.05, lon: 69.17 * Math.cos(lat * RAD) });

export function distanceMiles(a, b) {
  const per = milesPerDegree((a[1] + b[1]) / 2);
  return Math.hypot((a[0] - b[0]) * per.lon, (a[1] - b[1]) * per.lat);
}

/** Every point of a line or group of lines, in order. */
export function pathPoints(geometry) {
  return geometry.type === "MultiLineString" ? geometry.coordinates.flat() : geometry.coordinates;
}

/** Where something ends up after going this far in this direction (degrees clockwise from north). */
export function pointToward([lon, lat], degrees, miles) {
  const per = milesPerDegree(lat);
  return [lon + (miles * Math.sin(degrees * RAD)) / per.lon, lat + (miles * Math.cos(degrees * RAD)) / per.lat];
}

export function directionDegrees(a, b) {
  const per = milesPerDegree((a[1] + b[1]) / 2);
  return (((Math.atan2((b[0] - a[0]) * per.lon, (b[1] - a[1]) * per.lat) / RAD) % 360) + 360) % 360;
}

export function compassName(degrees) {
  const names = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
  return names[Math.round(degrees / 45) % 8];
}

/** Square miles inside a ring. */
export function ringArea(ring) {
  const per = milesPerDegree(ring[0][1]);
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += (a[0] - ring[0][0]) * (b[1] - ring[0][1]) - (b[0] - ring[0][0]) * (a[1] - ring[0][1]);
  }
  return Math.abs(sum / 2) * per.lon * per.lat;
}

export function isInside([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Miles of a line that lie inside a ring, measured in short steps. */
export function insideLength(points, ring) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const miles = distanceMiles(a, b);
    const steps = Math.min(200, Math.max(1, Math.ceil(miles / 0.1)));
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      if (isInside([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], ring)) total += miles / steps;
    }
  }
  return total;
}

/** [west, south, east, north] of any GeoJSON shape. */
export function boundsOf(geometry) {
  const box = [180, 90, -180, -90];
  const visit = (c) => {
    if (typeof c[0] !== "number") return c.forEach(visit);
    box[0] = Math.min(box[0], c[0]);
    box[1] = Math.min(box[1], c[1]);
    box[2] = Math.max(box[2], c[0]);
    box[3] = Math.max(box[3], c[1]);
  };
  visit(geometry.coordinates);
  return box;
}

/** A path's outline at its real width, for when it's wide enough to see. */
export function pathOutline(points, yards) {
  if (points.length < 2) return null;
  const half = yards / 1760 / 2;
  const left = [];
  const right = [];
  points.forEach((point, i) => {
    const way = directionDegrees(points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]);
    left.push(pointToward(point, way - 90, half));
    right.unshift(pointToward(point, way + 90, half));
  });
  return { type: "Polygon", coordinates: [[...left, ...right, left[0]]] };
}
