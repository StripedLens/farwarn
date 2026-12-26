// scripts/generate-alert-tones.mjs
// Synthesizes 8 distinct offline PCM WAV alert tones (4 notification chimes + 4 alarm/ring tones)
// into client/assets/audio/, client/android/app/src/main/res/raw/, and client/ios/Runner/Sounds/.

import fs from "node:fs";
import path from "node:path";

const SAMPLE_RATE = 22050;

function encodeWav(samples) {
  const numSamples = samples.length;
  const buffer = Buffer.alloc(44 + numSamples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buffer;
}

function synth(durationSec, fn) {
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    out[i] = fn(t, durationSec);
  }
  return out;
}

function env(t, start, dur, attack = 0.015, release = 0.08) {
  if (t < start || t > start + dur) return 0;
  const local = t - start;
  const a = Math.min(1, local / attack);
  const r = Math.min(1, (dur - local) / release);
  return Math.max(0, Math.min(a, r));
}

const TONES = {
  // --- Notification Chimes ---
  soft_chime: () =>
    synth(0.7, (t) => {
      const e1 = env(t, 0.0, 0.35, 0.01, 0.2);
      const e2 = env(t, 0.18, 0.45, 0.01, 0.25);
      return 0.45 * e1 * Math.sin(2 * Math.PI * 587.33 * t) + 0.45 * e2 * Math.sin(2 * Math.PI * 880.0 * t);
    }),
  double_ping: () =>
    synth(0.75, (t) => {
      const e1 = env(t, 0.0, 0.18, 0.008, 0.08);
      const e2 = env(t, 0.26, 0.25, 0.008, 0.12);
      return 0.55 * (e1 + e2) * Math.sin(2 * Math.PI * 1046.5 * t);
    }),
  radar_blip: () =>
    synth(0.8, (t) => {
      const e1 = env(t, 0.0, 0.12, 0.005, 0.04);
      const e2 = env(t, 0.2, 0.12, 0.005, 0.04);
      const e3 = env(t, 0.4, 0.22, 0.005, 0.08);
      const f = t < 0.35 ? 1200 : 1500;
      return 0.5 * (e1 + e2 + e3) * Math.sin(2 * Math.PI * f * t);
    }),
  urgent_triad: () =>
    synth(0.95, (t) => {
      const e1 = env(t, 0.0, 0.22, 0.008, 0.06);
      const e2 = env(t, 0.24, 0.22, 0.008, 0.06);
      const e3 = env(t, 0.48, 0.4, 0.008, 0.12);
      return (
        0.55 *
        (e1 * Math.sin(2 * Math.PI * 659.25 * t) +
          e2 * Math.sin(2 * Math.PI * 880.0 * t) +
          e3 * Math.sin(2 * Math.PI * 1174.66 * t))
      );
    }),

  // --- Alarm / Ring Tones (designed for seamless looping) ---
  eas_attention: () =>
    synth(2.0, (t) => {
      // Classic NOAA/EAS dual-tone attention signal (853 Hz + 960 Hz) pulsed
      const gate = t % 1.0 < 0.78 ? env(t % 1.0, 0, 0.78, 0.01, 0.02) : 0;
      return 0.42 * gate * (Math.sin(2 * Math.PI * 853 * t) + Math.sin(2 * Math.PI * 960 * t));
    }),
  klaxon_pulse: () =>
    synth(1.6, (t) => {
      const cycle = t % 0.4;
      const gate = cycle < 0.26 ? env(cycle, 0, 0.26, 0.008, 0.02) : 0;
      const base = Math.sin(2 * Math.PI * 740 * t) + 0.45 * Math.sin(2 * Math.PI * 1480 * t);
      return 0.52 * gate * Math.tanh(base * 1.4);
    }),
  high_low_siren: () =>
    synth(1.6, (t) => {
      const freq = t % 0.8 < 0.4 ? 980 : 660;
      const gate = env(t % 0.4, 0, 0.4, 0.01, 0.01);
      return 0.72 * gate * Math.sin(2 * Math.PI * freq * t);
    }),
  classic_bell: () =>
    synth(1.6, (t) => {
      const cycle = t % 0.8;
      const gate = cycle < 0.55 ? env(cycle, 0, 0.55, 0.005, 0.05) : 0;
      const mod = 0.5 + 0.5 * Math.sin(2 * Math.PI * 18 * t);
      const tone = Math.sin(2 * Math.PI * 1320 * t) + 0.5 * Math.sin(2 * Math.PI * 2640 * t);
      return 0.48 * gate * mod * tone;
    })
};

const outDirs = [
  path.resolve("client/assets/audio"),
  path.resolve("client/android/app/src/main/res/raw"),
  path.resolve("client/ios/Runner/Sounds")
];

for (const dir of outDirs) {
  fs.mkdirSync(dir, { recursive: true });
}

for (const [name, generator] of Object.entries(TONES)) {
  const wav = encodeWav(generator());
  for (const dir of outDirs) {
    fs.writeFileSync(path.join(dir, `${name}.wav`), wav);
  }
}

console.log(`Generated ${Object.keys(TONES).length} alert WAV tones across ${outDirs.length} target directories.`);
