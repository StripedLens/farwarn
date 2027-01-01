// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
var i=[["all","All storms"],["rotating","Rotating storms"],["strong","Strong rotation only"]],l=[[12,"Last 12 hours"],[24,"Last 24 hours"],[168,"Last week"]],r={stormStrength:{key:"map_storm_strength",choices:i,fallback:"rotating"},historyHours:{key:"map_history_hours",choices:l,fallback:24}},n=new Set;function f(t){let{key:e,choices:o,fallback:s}=r[t],a=localStorage.getItem(e);return o.find(([c])=>String(c)===a)?.[0]??s}function g(t,e){if(r[t]){localStorage.setItem(r[t].key,String(e));for(let o of n)o(t)}}function S(t){n.add(t)}export{i as a,l as b,f as c,g as d,S as e};
