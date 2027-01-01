// web/src/tornado/cards.js
// The cards shown when something on the tornado layers is tapped, and the words used in them.

import { escapeHtml } from "../core/utils.js";
import { compassName } from "./geometry.js";

export const LEVEL_NAMES = Object.freeze({
  watch: "Tornado watch",
  warning: "Tornado warning",
  pds: "PDS tornado warning",
  emergency: "Tornado emergency"
});

export const efName = (ef) => (ef >= 0 ? `EF${ef}` : "EF unknown");
const EF_WORDS = ["light", "moderate", "considerable", "severe", "devastating", "incredible"];
const ROTATION_WORDS = ["Little or none", "Rotating", "Strong rotation"];

export function timeText(ms) {
  if (!ms) return "";
  return new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: new Date(ms).getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const miles = (n) => `${n < 10 ? Number(n.toFixed(1)) : Math.round(n)} miles`;

function card(title, rows, { note = "", text = "", source }) {
  const list = rows
    .filter(([, value]) => value)
    .map(([name, value]) => `<div><dt>${escapeHtml(name)}</dt><dd>${escapeHtml(String(value))}</dd></div>`)
    .join("");
  return `<article class="tornado-card">
    <h3>${escapeHtml(title)}</h3>
    ${note ? `<p class="tornado-card-note">${escapeHtml(note)}</p>` : ""}
    <dl>${list}</dl>
    ${text ? `<p class="tornado-card-text">${escapeHtml(text.length > 400 ? `${text.slice(0, 400).trimEnd()}…` : text)}</p>` : ""}
    <p class="tornado-card-source">${escapeHtml(source)}</p>
  </article>`;
}

const CARDS = {
  warning: (w) =>
    card(
      `${w.past ? "Past t" : "T"}${LEVEL_NAMES[w.level].slice(1)}`.replace(/^TDS/, "PDS"),
      [
        [w.past ? "Issued" : "Updated", timeText(w.issued)],
        [w.past ? "Ended" : "Until", timeText(w.expires)],
        ["Tornado", w.past ? "" : w.confirmed ? "Confirmed" : "Indicated by radar"],
        ["Hail", w.hail && !/^0(\.0+)?$/.test(w.hail) ? `Up to ${w.hail.replace(/ ?in$/i, "")} inches` : ""],
        ["Area", w.area],
        ["Office", w.office]
      ],
      {
        note:
          {
            pds: "A particularly dangerous situation.",
            emergency: "The Weather Service's most serious tornado warning."
          }[w.level] || "",
        source: w.past ? "National Weather Service, archived by Iowa State University" : "National Weather Service"
      }
    ),
  watch: (w) =>
    card(
      `${w.past ? "Past tornado watch" : "Tornado watch"}${w.number ? ` ${w.number}` : ""}`,
      [
        ["Issued", timeText(w.issued)],
        [w.past ? "Ended" : "Until", timeText(w.expires)]
      ],
      {
        note: w.past
          ? "This outline is approximate. It isn't the exact list of counties."
          : "Tornadoes are possible in this area.",
        source: w.past ? "Storm Prediction Center, archived by Iowa State University" : "National Weather Service"
      }
    ),
  storm: (s) =>
    card(
      s.level === 2 ? "Storm with strong rotation" : s.level === 1 ? "Rotating storm" : "Storm",
      [
        ["Tornado chance", `${s.tornado}% in the next hour`],
        ["Rotation", ROTATION_WORDS[s.level]],
        ["Moving", s.mph >= 3 ? `${compassName(s.toward)} at ${s.mph} mph` : "Hardly moving"],
        ["Hail chance", `${s.hail}%`],
        ["Damaging wind chance", `${s.wind}%`],
        ["Hail size", s.hailInches >= 0.25 ? `About ${s.hailInches} inches` : ""]
      ],
      { note: "Computer estimate from radar, not a warning.", source: "NOAA ProbSevere" }
    ),
  report: (r) =>
    card(
      "Tornado report",
      [
        ["Reported", timeText(r.issued)],
        ["Place", r.place],
        ["County", r.county],
        ["Reported by", r.reporter]
      ],
      {
        note: "Early report, not yet confirmed by a survey.",
        text: r.text,
        source: "National Weather Service, through Iowa State University"
      }
    ),
  path: (p) =>
    card(
      `Tornado path, ${efName(p.ef)}`,
      [
        ["Started", timeText(p.issued)],
        ["Ended", timeText(p.ended)],
        ["Damage", p.ef >= 0 ? EF_WORDS[p.ef].replace(/^./, (c) => c.toUpperCase()) : "Rating not known"],
        ["Top wind", p.mph ? `${p.mph} mph (estimated)` : ""],
        ["Length", p.miles ? miles(p.miles) : ""],
        ["Widest", p.yards ? plural(p.yards, "yard") : ""],
        ["Injuries", p.injuries ? p.injuries.toLocaleString("en-US") : "None reported"],
        ["Deaths", p.deaths ? p.deaths.toLocaleString("en-US") : "None reported"]
      ],
      {
        note: p.surveyed ? "" : "Drawn as a straight line from start to end. The real path may have curved.",
        text: p.text,
        source: p.surveyed
          ? "National Weather Service damage survey. Details can change."
          : "Storm Prediction Center tornado list"
      }
    ),
  damage: (d) =>
    card(`Damage area, ${efName(d.ef)}`, [["Tornado", timeText(d.issued)]], {
      note: "Damage areas may be incomplete.",
      source: "National Weather Service damage survey"
    }),
  rotation: (r) =>
    card(
      "Radar tornado signature",
      [
        ["Time", timeText(r.issued)],
        ["Wind change across it", r.mph ? `${r.mph} mph` : ""],
        ["Radar", r.radar]
      ],
      {
        note: "Strong rotation seen by radar. It doesn't mean there was a tornado.",
        source: "NOAA National Centers for Environmental Information"
      }
    ),
  outlook: (o) =>
    card(
      `Tornado outlook, ${o.chance}%`,
      [
        ["For", o.day === 2 ? "Tomorrow" : "Today"],
        ["From", timeText(o.starts)],
        ["Until", timeText(o.expires)]
      ],
      {
        note: `About a ${o.chance} in 100 chance of a tornado within 25 miles of any point here. Even 5% is well above a normal day.`,
        source: "Storm Prediction Center"
      }
    ),
  flood: (f) =>
    card(f.title, [["FEMA zone", f.zone]], {
      note: f.meaning,
      text: "Not for insurance decisions.",
      source: "FEMA National Flood Hazard Layer. FEMA doesn't endorse FarWarn."
    })
};

export const cardHtml = (item) => CARDS[item.kind](item);

/** Plain words for FEMA's zone codes. */
export function floodZone({ FLD_ZONE: zone = "", ZONE_SUBTY: detail = "" }) {
  const known = (title, meaning) => ({
    kind: "flood",
    zone: [zone, detail].filter(Boolean).join(", "),
    title,
    meaning
  });
  if (/FLOODWAY/i.test(detail || ""))
    return known("Floodway", "The river channel and the land beside it that carries fast, deep water.");
  if (/^V/.test(zone))
    return known("High flood risk, with waves", "At least a 1% chance of flooding each year, with storm waves.");
  if (/^A/.test(zone))
    return known(
      "High flood risk",
      "At least a 1% chance of flooding each year. That's about 1 in 4 over a 30-year mortgage."
    );
  if (/0\.2 PCT/i.test(detail || "")) return known("Moderate flood risk", "A 0.2% to 1% chance of flooding each year.");
  if (/LEVEE/i.test(detail || ""))
    return known("Lower risk because of a levee", "Protected by a levee. Flooding is still possible if it fails.");
  if (zone === "D")
    return known("Flood risk not studied", "Flooding is possible here, but FEMA hasn't measured the risk.");
  return known("Low flood risk", "Outside FEMA's high and moderate risk areas. Floods can still happen.");
}
