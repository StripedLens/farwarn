// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
var c=Object.freeze({adsblol:"adsb.lol",flyitaly:"FlyItalyADSB"}),a=3e5;function e(t,o){return Math.max(0,t)*o/3600}var i=t=>t>=10?Math.round(t).toLocaleString("en-US"):t.toFixed(1);function u(t,o){if(!t)return"";let r=t.period==="month"?"this month":"today",n=s=>Number(s).toLocaleString("en-US"),l=i(e(t.remaining,o));return`${n(t.used)} of ${n(t.limit)} requests used ${r}. About ${l} viewing hours left at ${o} seconds.`}function x(t){return`${t} seconds: about ${i(e(a,t))} viewing hours a month`}export{c as a,u as b,x as c};
