// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{a as me,b as F}from"./chunk-PBTIF2V2.js";import{a as W,aa as P,q as re,u as l,w as A}from"./chunk-TJ7KDOH6.js";var ye=Object.freeze({alert:'<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',weather:'<path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.95 12.65a4 4 0 0 0-5.93-4.13"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/>',tornado:'<path d="M21 4H3"/><path d="M18 8H6"/><path d="M19 12H9"/><path d="M16 16h-6"/><path d="M11 20H9"/>',storm:'<path d="M6 16.33A6 6 0 0 1 7 4.5h.79a7 7 0 0 1 12.95 4A4.5 4.5 0 0 1 18.5 16.4"/><path d="m13 11-4 6h6l-4 6"/>',hurricane:'<circle cx="12" cy="12" r="3"/><path d="M20 3c-3-1-9-1.5-12.5 2.5C4.5 9 4.7 14 8 17"/><path d="M4 21c3 1 9 1.5 12.5-2.5 3-3.5 2.8-8.5-.5-11.5"/>',flood:'<path d="M20 15.2A4.5 4.5 0 0 0 17.5 7h-1.8A7 7 0 1 0 4 13.9"/><path d="M8 15v3"/><path d="M12 13v5"/><path d="M16 15v3"/><path d="M5 22h14"/>',snowflake:'<path d="M12 2v20"/><path d="m4 7 16 10"/><path d="m20 7-16 10"/><path d="m9 4 3 3 3-3"/><path d="m9 20 3-3 3 3"/>',ice:'<path d="M3 4h18"/><path d="M5 4l2 9 2-9"/><path d="m10 4 2 16 2-16"/><path d="m15 4 2 11 2-11"/>',flame:'<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',wind:'<path d="M9.59 4.59A2 2 0 1 1 11 8H2"/><path d="M12.59 19.41A2 2 0 1 0 14 16H2"/><path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',fog:'<path d="M4 14.9A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.24"/><path d="M16 17H7"/><path d="M17 21H9"/>',waves:'<path d="M2 7c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 12c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 17c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/>',earthquake:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',air:'<circle cx="7" cy="8" r="3"/><circle cx="16" cy="6" r="2"/><circle cx="17" cy="15" r="4"/><circle cx="7" cy="17" r="2"/>',solar:'<circle cx="8" cy="12" r="4"/><path d="M8 3v2"/><path d="M8 19v2"/><path d="M15 6c2 4 2 8 0 12"/><path d="M19 4c3 5 3 11 0 16"/>',publicAlert:'<path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',news:'<path d="M4 4h13v16H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v9a2 2 0 0 1-2 2h-1"/><path d="M8 8h5"/><path d="M8 12h5"/><path d="M8 16h5"/>'});function V(e,t=16){return`<svg class="s4-hazard-icon" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ye[e]||ye.alert}</svg>`}var He=Object.freeze({nws:"weather",spc:"storm",wpc:"flood",nhc:"hurricane",usgs:"earthquake",tsunami:"waves",nifc:"flame",airnow:"air",space:"solar",ipaws:"publicAlert",gdelt:"news"}),Y=e=>He[e]||"alert",je=Object.freeze({nws_severe:"storm",nws_tropical:"hurricane",nws_flood:"flood",nws_winter:"snowflake",nws_fire_wind:"flame",nws_marine_other:"waves"}),oe=(e,t)=>je[e.id]||Y(t),Be=Object.freeze({nws_tropical:[{label:"Hurricane",icon:"hurricane",events:["Hurricane Warning","Hurricane Watch"]},{label:"Tropical storm",icon:"storm",events:["Tropical Storm Warning","Tropical Storm Watch"]},{label:"Storm surge",icon:"waves",events:["Storm Surge Warning"]}],nws_flood:[{label:"Flash flood",icon:"flood",events:["Flash Flood Emergency","Flash Flood Warning","Flash Flood Watch"]},{label:"River & area flooding",icon:"waves",events:["Flood Warning","Flood Advisory"]}],nws_severe:[{label:"Tornado",icon:"tornado",events:["Tornado Emergency","Tornado Warning","Tornado Watch"]},{label:"Thunderstorm & wind",icon:"storm",events:["Severe Thunderstorm Warning","Severe Thunderstorm Watch","Extreme Wind Warning"]},{label:"Dust & other",icon:"alert",events:["Dust Storm Warning","Special Weather Statement"]}],nws_winter:[{label:"Snow & blizzard",icon:"snowflake",events:["Blizzard Warning","Winter Storm Warning","Winter Weather Advisory"]},{label:"Ice & freeze",icon:"ice",events:["Ice Storm Warning","Freeze Warning"]}],nws_fire_wind:[{label:"Fire",icon:"flame",events:["Red Flag Warning"]},{label:"Wind",icon:"wind",events:["High Wind Warning","Wind Advisory","Lake Wind Advisory"]},{label:"Heat",icon:"sun",events:["Excessive Heat Warning"]}],nws_marine_other:[{label:"Marine",icon:"waves",events:["Special Marine Warning"]},{label:"Fog",icon:"fog",events:["Dense Fog Advisory"]}]});function ce(e,t){let a=e.events||[],n=Be[e.id];if(!n)return[{label:e.label,icon:oe(e,t),events:a}];let i=new Set(a),r=n.map(({label:o,icon:h,events:c})=>{let g=a.filter(m=>c.includes(String(m.key).replace(/^nws:/,"")));for(let m of g)i.delete(m);return{label:o,icon:h,events:g}});return r.push({label:"Other",icon:"alert",events:[...i]}),r.filter(o=>o.events.length>0)}var O=Object.freeze({critical:{label:F.critical.label,color:F.critical.color,cls:F.critical.settingsCls},urgent:{label:F.urgent.label,color:F.urgent.color,cls:F.urgent.settingsCls},standard:{label:F.standard.label,color:F.standard.color,cls:F.standard.settingsCls},subtle:{label:F.subtle.label,color:F.subtle.color,cls:F.subtle.settingsCls},off:{label:"Off",color:"var(--urgency-off)",cls:"s4-lvl-off"}}),q=[...me],Re=Object.freeze([{id:"eas_attention",label:"Attention Tone"},{id:"klaxon_pulse",label:"Pulsing Tone"},{id:"high_low_siren",label:"High-Low Tone"},{id:"classic_bell",label:"Classic Bell"},{id:"urgent_triad",label:"Ascending Triad"},{id:"double_ping",label:"Double Ping"},{id:"radar_blip",label:"Radar Ping"},{id:"soft_chime",label:"Soft Chime"},{id:"none",label:"Silent (No Sound)"}]);function D({id:e,title:t,description:a,helpText:n=""}){return!t||!a?"":`<button type="button" class="s4-help-trigger" data-action="s4-toggle-help" data-help-id="${l(e||t)}" data-help-title="${l(t)}" data-help-desc="${l(a)}" data-help-extra="${l(n)}" aria-expanded="false" aria-controls="s4-help-popover" aria-label="Help: ${l(t)}">i</button>`}function R(e,t){return`<section class="s4-section">${t&&e[t]!==void 0?e[t]:Object.values(e).join("")}</section>`}function ue(e){let t=`Polled every ${e.cadenceMinutes} minutes.`,a=String(e.helpText||"");return`${/polled every/i.test(a)?a:`${a} ${t}`.trim()} Feed ID: ${e.id}.`}var $e='<svg class="s4-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',we=[...q,"off"];function Z(e){return we.map(t=>`<option value="${t}" ${e===t?"selected":""}>${O[t].label}</option>`).join("")}var he=Object.freeze({critical_24x7:{label:"High-Alert (24/7)",bypassLevels:["critical","urgent"],allClearDefault:"standard",categoryDefaults:{nws_severe:"critical",nws_tropical:"critical",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"urgent",nws_marine_other:"standard",spc:"standard",wpc:"standard",usgs:"urgent",nifc:"urgent",nhc:"critical",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical",gdelt:"subtle"}},balanced:{label:"Balanced",bypassLevels:["critical"],allClearDefault:"subtle",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"standard",nws_marine_other:"subtle",spc:"subtle",wpc:"subtle",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical",gdelt:"subtle"}},emergency_only:{label:"Critical Only",bypassLevels:["critical"],allClearDefault:"off",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"standard",nws_winter:"off",nws_fire_wind:"off",nws_marine_other:"off",spc:"off",wpc:"off",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"off",space:"off",ipaws:"critical",gdelt:"off"}}}),j=null;function Se(e="double_ping"){if(e==="none"){A("Notice level is silent (no audio preview).");return}try{let t=window.AudioContext||window.webkitAudioContext;if(!t)return;j||(j=new t);let a=j.createOscillator(),n=j.createGain();a.connect(n),n.connect(j.destination);let i={eas_attention:[853,"square",.35],klaxon_pulse:[660,"sawtooth",.3],high_low_siren:[740,"triangle",.3],classic_bell:[980,"sine",.25],urgent_triad:[660,"triangle",.25],double_ping:[523,"sine",.2],radar_blip:[784,"sine",.18],soft_chime:[440,"sine",.16]},[r,o,h]=i[e]||[523,"sine",.2];a.type=o,a.frequency.value=r,n.gain.setValueAtTime(.08,j.currentTime),n.gain.exponentialRampToValueAtTime(.001,j.currentTime+h),a.start(),a.stop(j.currentTime+h)}catch{A("Audio preview unavailable in this browser.")}}function Ke(e={}){let t=(h,c)=>{let g=String(h||c).match(/^(\d{1,2}):(\d{2})$/);return g?Math.min(100,Math.max(0,(Number(g[1])*60+Number(g[2]))/1440*100)):0},a=e.enabled!==!1,n=t(e.startTime,"20:00"),i=t(e.endTime,"08:00");return`
    <div class="s4-qh-track" aria-label="24-hour quiet hours timeline">
      ${(a?n>i?[[n,100-n],[0,i]]:[[n,Math.max(0,i-n)]]:[]).map(([h,c])=>`<div class="s4-qh-band" style="left:${h.toFixed(2)}%;width:${c.toFixed(2)}%;"></div>`).join("")}
    </div>
    <div class="s4-qh-axis">
      <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span>
    </div>
  `}var de=Object.freeze([{value:"America/New_York",label:"America/New_York (ET)"},{value:"America/Chicago",label:"America/Chicago (CT)"},{value:"America/Denver",label:"America/Denver (MT)"},{value:"America/Phoenix",label:"America/Phoenix (MST)"},{value:"America/Los_Angeles",label:"America/Los_Angeles (PT)"},{value:"America/Anchorage",label:"America/Anchorage (AKT)"},{value:"America/Adak",label:"America/Adak (HST/HDT)"},{value:"Pacific/Honolulu",label:"Pacific/Honolulu (HST)"},{value:"America/Puerto_Rico",label:"America/Puerto_Rico (AST)"},{value:"UTC",label:"UTC"},{value:"Europe/London",label:"Europe/London (GMT/BST)"},{value:"Europe/Berlin",label:"Europe/Berlin (CET)"},{value:"Asia/Tokyo",label:"Asia/Tokyo (JST)"},{value:"Australia/Sydney",label:"Australia/Sydney (AET)"}]);function ae(e,t,a={}){let n=e?.id||t.id;return a?.[n]?a[n]:n==="wpc"&&a?.wpc_ero?a.wpc_ero:e?.defaultLevel||t.defaultLevel||"standard"}function ze(e,t={}){let a=Array.isArray(e.categories)&&e.categories.length>0?e.categories:null;if(!a){let r=t?.[e.id]||(e.id==="wpc"?t?.wpc_ero:null)||e.defaultLevel||"standard";return{level:r,isMixed:!1,categoryLevels:[r]}}let n=a.map(r=>ae(r,e,t));return new Set(n).size>1?{level:"mixed",isMixed:!0,categoryLevels:n}:{level:n[0],isMixed:!1,categoryLevels:n}}function We(e){let t=new Set;for(let a of e.categories||[])for(let n of a.events||[])n?.key&&t.add(n.key);return t}function Ae(e,t={}){let a=We(e),n=Object.entries(t||{});return a.size>0?n.filter(([i])=>a.has(i)?!0:e.id==="wpc"&&i.startsWith("wpc_ero:")?a.has(`wpc:${i.slice(8)}`):!1):n.filter(([i])=>i.startsWith(`${e.id}:`))}var pe=e=>`${e} alert${e===1?"":"s"}`;function Ve(e,t,a){let n=a;for(let h of e.path.split("."))n=n?.[h];n===void 0&&(n=e.default);let i=`s4-thresh-${t.id}-${e.key}`.replace(/[^a-zA-Z0-9_-]/g,"_"),r=D({id:`thresh:${t.id}:${e.key}`,title:e.plainLabel||e.label,description:e.description||`Configures ${e.label} for ${t.label}.`,helpText:e.helpText||""});if(e.type==="boolean")return`
      <div class="s4-param-row">
        <label class="s4-check" for="${i}">
          <input type="checkbox" id="${i}" ${n?"checked":""} data-action="s4-update-threshold-bool" data-threshold-path="${l(e.path)}">
          <span>${l(e.label)}</span>
        </label>
        ${r}
      </div>
    `;let o=e.type==="select"?`<select id="${i}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${l(e.path)}">
          ${(e.options||[]).map(h=>`<option value="${l(h.value)}" ${String(n)===String(h.value)?"selected":""}>${l(h.label)}</option>`).join("")}
        </select>`:`<input type="number" id="${i}" class="s4-mono-input" min="${e.min}" max="${e.max}" step="${e.step}" value="${l(n)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${l(e.path)}">`;return`
    <div class="s4-param-row s4-field">
      <div class="s4-field-label-row">
        <label for="${i}">${l(e.label)}${e.type!=="select"&&e.unit?` (${l(e.unit)})`:""}</label>
        ${r}
      </div>
      ${o}
    </div>
  `}function qe(e,t,a,n,i){let r=n.eventOverrides?.[e.key]||"",o=O[r||a]||O.standard,h=i?.notificationRules?.[e.key]||{},c=(g,m,v,$)=>`
    <label class="s4-check" title="${v}">
      <input type="checkbox" ${h[g]===void 0||h[g]?"checked":""} aria-label="${$} ${l(e.label)}" data-action="s4-update-lifecycle" data-event-key="${l(e.key)}" data-lifecycle-field="${g}"> ${m}
    </label>`;return`
    <div class="s4-event-row ${r==="off"?"is-muted":""}">
      <div class="s4-event-name-wrap">
        <span class="s4-event-name">${l(e.label)}</span>
        ${D({id:`event:${e.key}`,title:e.plainLabel||e.label,description:e.description||`${e.label} alerts from ${t.label}.`,helpText:e.helpText||""})}
      </div>
      <div class="s4-event-controls">
        ${c("extended","Updates","Notify when this alert is updated or extended","Notify on updates for")}
        ${c("ended","Ended","Notify when this alert ends (All-Clear)","Notify when ended for")}
        <select class="s4-level-select ${o.cls}" aria-label="Alert level for ${l(e.label)}" data-action="s4-set-event-override" data-event-key="${l(e.key)}">
          <option value="" ${r?"":"selected"}>Inherit (${O[a]?.label||"Standard"})</option>
          ${Z(r)}
        </select>
      </div>
    </div>
  `}function Je(e,{q:t,filterLevel:a,profile:n}){let i=(...v)=>v.some($=>$&&String($).toLowerCase().includes(t)),r=new Map(Ae(e,n.eventOverrides)),o=(v,$)=>a==="all"||(a==="customized"?$:v===a),h=(e.categories?.length?e.categories:[{id:e.id,label:e.label,events:[]}]).map(v=>{let $=ae(v,e,n.categoryDefaults),k=ce(v,e.id).flatMap(d=>d.events.map(p=>({ev:p,named:!!t&&i(p.label,p.plainLabel,d.label)}))),w=k.filter(({ev:d})=>{let p=r.get(d.key)||r.get(String(d.key).replace(/^wpc:/,"wpc_ero:"));return o(p||$,!!p)}),x=k.length>0?w.length>0:o($,r.size>0);return{cat:v,passes:x,allowed:w,named:w.filter(d=>d.named),catNamed:!!t&&i(v.label)}}),c=(v,$)=>new Map(v.map(k=>[k.cat.id,new Set($(k).map(({ev:w})=>w.key))])),g=h.filter(v=>v.passes);if(g.length===0)return null;if(!t)return{shown:c(g,v=>v.allowed),open:!0};let m=g.filter(v=>v.named.length>0||v.catNamed);return m.length>0?{shown:c(m,v=>v.named.length>0?v.named:v.allowed),open:!0}:i(e.label,e.plainLabel,e.id)?{shown:c(g,v=>v.allowed),open:!1}:null}function ge({userAlerts:e,catalog:t,feedStatus:a,search:n="",filterLevel:i="all",expandedFeedIds:r=new Set,narrowToggledIds:o=new Set}){let h=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},c=n.trim().toLowerCase(),g=!!c||i!=="all",m=(p,b)=>g?b.open!==o.has(p):r.has(p),v=(t||[]).filter(p=>e?.feeds?.[p.id]?.enabled!==!1&&a?.[p.id]?.enabled!==!1).length,$=(p,b,y)=>{let N=ae(p,b,h.categoryDefaults);return ce(p,b.id).map(u=>{let E=y?u.events.filter(L=>y.has(L.key)):u.events;return E.length===0?"":`
          ${u.label?`<h3 class="s4-hazard-title">${V(u.icon)}<span>${l(u.label)}</span></h3>`:""}
          <div class="s4-event-list">${E.map(L=>qe(L,b,N,h,e)).join("")}</div>
        `}).join("")},k=(p,b,y)=>{let N=`cat:${p.id}`,u=m(N,y),E=(p.events||[]).length,L=y?.shown.get(p.id),U=ae(p,b,h.categoryDefaults),f=(p.events||[]).filter(C=>h.eventOverrides?.[C.key]).length,_=L&&L.size<E?`${L.size} of ${pe(E)}`:pe(E);return`
      <div class="s4-category ${u?"is-expanded":""}" data-category-id="${l(p.id)}">
        <div class="s4-category-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${l(N)}" aria-expanded="${u}">
            ${$e}${V(oe(p,b.id))}
            <span class="s4-expand-text"><span class="s4-category-name">${l(p.label)}</span>
            <span class="s4-muted-inline">${_}${f>0?` \xB7 ${f} custom`:""}</span></span>
          </button>
          <select class="s4-level-select ${(O[U]||O.standard).cls}" aria-label="Default level for ${l(p.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${l(p.id)}">
            ${Z(U)}
          </select>
        </div>
        ${u?`<div class="s4-category-body">${$(p,b,L)}</div>`:""}
      </div>
    `},w=({feed:p,narrowed:b})=>{let y=a?.[p.id]?.enabled===!1,N=e?.feeds?.[p.id]?.enabled!==!1,{level:u,isMixed:E}=ze(p,h.categoryDefaults),L=E?{label:"Mixed",cls:"s4-lvl-mixed"}:O[u]||O.standard,U=m(p.id,b),f=Ae(p,h.eventOverrides).length,_=(p.categories||[]).filter(H=>!b||b.shown.has(H.id)),C=(p.categories||[]).reduce((H,B)=>H+(B.events||[]).length,0),I=[C>0?pe(C):"",f>0?`${f} custom`:""].filter(Boolean),K=p.thresholds||[],se="";if(U){let H=(p.categories||[]).length>1?_.map(z=>k(z,p,b)).join(""):_.map(z=>$(z,p,b?.shown.get(z.id))).join(""),B=K.length>0?`
        <div class="s4-detection">
          <h3 class="s4-block-heading">Detection settings</h3>
          <div class="s4-param-grid">${K.map(z=>Ve(z,p,e)).join("")}</div>
        </div>`:"";se=`
        <div class="s4-feed-expand">
          ${H.trim()||B?H+B:`<div class="s4-muted-note">Every alert from this feed uses its ${L.label} level.</div>`}
        </div>`}return`
      <div class="s4-feed-row ${!N||y?"is-off":""} ${U?"is-expanded":""}" data-feed-id="${l(p.id)}">
        <div class="s4-feed-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${l(p.id)}" aria-expanded="${U}">
            ${$e}${V(Y(p.id),18)}
            <span class="s4-expand-text"><span class="s4-feed-name">${l(p.label)}</span>
            ${I.length>0?`<span class="s4-muted-inline">${I.join(" \xB7 ")}</span>`:""}
            ${y?'<span class="s4-warn-pill">Feed off</span>':""}</span>
          </button>
          <div class="s4-feed-controls">
            ${D({id:`feed:${p.id}`,title:p.plainLabel||p.label,description:p.description||`${p.label} location alerts checked every ${p.cadenceMinutes} minutes.`,helpText:ue(p)})}
            <select class="s4-level-select ${L.cls}" aria-label="Default level for ${l(p.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${l(p.id)}">
              ${E?'<option value="mixed" selected disabled>Mixed</option>':""}
              ${Z(E?"":u)}
            </select>
            <label class="switch-toggle" title="Enable ${l(p.label)}">
              <input type="checkbox" aria-label="Enable ${l(p.label)}" ${N?"checked":""} data-change-action="s4ToggleUserFeed" data-action-arg="${l(p.id)}">
              <span class="switch-slider"></span>
            </label>
          </div>
        </div>
        ${se}
      </div>
    `},x=(t||[]).map(p=>({feed:p,narrowed:g?Je(p,{q:c,filterLevel:i,profile:h}):null})).filter(({narrowed:p})=>!g||p);return{html:x.map(w).join("")||'<div class="s4-muted-note">No alerts match. Clear the search or choose All.</div>',filteredCount:x.length,activeFeedCount:v}}function Te({userAlerts:e,catalog:t,soundCatalog:a=null,feedStatus:n,search:i="",filterLevel:r="all",expandedFeedIds:o=new Set,narrowToggledIds:h=new Set,subPage:c=null}){let g=Array.isArray(a)&&a.length>0?a:Re,m=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},v=e?.quietHours||{enabled:!0,startTime:"20:00",endTime:"08:00",bypassLevels:["critical"]},$=e?.timeZone||"America/New_York",k=de.some(f=>f.value===$)?de:[{value:$,label:$},...de],w=e?.allClear||{mode:"uniform",defaultLevel:"subtle",perLevel:{}},x=e?.snooze||{untilIso:null,criticalBypass:!0},d=x.untilIso&&new Date(x.untilIso).getTime()>Date.now(),p=`
    <div class="s4-level-editor">
      ${q.map(f=>{let _=O[f],C=m.tiers?.[f]||{};return`
          <div class="s4-tier-card" data-level="${f}">
            <div class="s4-tier-head">
              <span class="s4-summary-pill ${_.cls}">
                <span class="s4-level-dot ${_.cls}"></span>
                ${_.label}
              </span>
              <button type="button" class="s4-btn-ghost" data-action="s4-preview-tone" data-sound-id="${l(C.soundId||"double_ping")}">Preview Sound</button>
            </div>
            <div class="s4-tier-grid">
              <label class="s4-field">
                <span>Delivery Mode</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${f}" data-action-arg2="mode">
                  <option value="alarm" ${C.mode==="alarm"?"selected":""}>Full-Screen Alarm</option>
                  <option value="notification" ${C.mode==="notification"?"selected":""}>Notification Banner</option>
                  <option value="silent" ${C.mode==="silent"?"selected":""}>Silent Shade Only</option>
                </select>
              </label>
              <label class="s4-field">
                <span>Alert Sound</span>
                <select aria-label="${_.label} Alert Sound" data-change-action="s4UpdateTierFieldValue" data-action-arg="${f}" data-action-arg2="soundId">
                  ${g.map(I=>`
                    <option value="${l(I.id)}" ${(C.soundId||"double_ping")===I.id?"selected":""}>${l(I.label)}</option>
                  `).join("")}
                </select>
              </label>
              <label class="s4-field">
                <span>Vibration</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${f}" data-action-arg2="vibrate">
                  <option value="constant" ${C.vibrate==="constant"?"selected":""}>Constant</option>
                  <option value="once" ${C.vibrate==="once"?"selected":""}>Once</option>
                  <option value="none" ${C.vibrate==="none"?"selected":""}>None</option>
                </select>
              </label>
              <label class="s4-field">
                <span data-s4-volume-label="${f}">Volume (${Math.round((C.overrideVolume??.8)*100)}%)</span>
                <input type="range" min="0" max="1" step="0.05" value="${C.overrideVolume??.8}" data-input-action="s4UpdateTierFieldNumber" data-action-arg="${f}" data-action-arg2="overrideVolume">
              </label>
            </div>
            <div class="s4-tier-checks">
              <label class="s4-check"><input type="checkbox" ${C.overrideSilent?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${f}" data-action-arg2="overrideSilent"> Override Silent Mode</label>
              <label class="s4-check"><input type="checkbox" ${C.bypassDnd?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${f}" data-action-arg2="bypassDnd"> Bypass Do Not Disturb</label>
            </div>
          </div>
        `}).join("")}
    </div>
  `,{html:b,filteredCount:y,activeFeedCount:N}=ge({userAlerts:e,catalog:t,feedStatus:n,search:i,filterLevel:r,expandedFeedIds:o,narrowToggledIds:h}),u=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-card-head-title">
            <h2>Alert Types (<span data-s4-feed-count>${y}</span>)</h2>
            <span class="s4-muted-inline">${N} active</span>
            ${D({id:"section:alert-feeds",title:"Alert Types",description:"Choose which data feeds monitor your tracked locations and set the notification level for each feed or specific alert type.",helpText:"Updates = notify when an active alert expands or changes. Ended = notify when an alert expires. Map-only layers live in the Map dock."})}
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds" data-s4-expand-all>${o.size>0?"Collapse All":"Expand All"}</button>
            <select class="s4-preset-select" aria-label="Apply alert preset" data-change-action="s4ApplyPosturePreset">
              <option value="">Apply Preset\u2026</option>
              ${Object.entries(he).map(([f,_])=>`<option value="${f}">${l(_.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types\u2026" value="${l(i)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all",...we,"customized"].map(f=>`
              <button type="button" class="s4-chip ${r===f?"active":""}" aria-pressed="${r===f}" data-click-action="s4SetFilter" data-action-arg="${f}">${f==="all"?"All":f==="customized"?"Custom":O[f].label}</button>
            `).join("")}
          </div>
        </div>
        <div class="s4-feed-list">${b}</div>
      </div>
  `,E=`
      <div class="s4-card">
        <div class="s4-card-head">
          <h2>Levels &amp; Sounds</h2>
        </div>
        <p class="s4-muted">How each alert level reaches you on your signed-in devices.</p>
        ${p}
      </div>
  `,L=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h2>Quiet Hours &amp; Snooze</h2>
              ${D({id:"section:quiet-hours",title:"Quiet Hours & Snooze",description:"Reduce overnight or temporary notifications for your tracked locations while letting selected higher-priority levels break through.",helpText:"By default, Critical alerts bypass Quiet Hours."})}
            </div>
            <label class="switch-toggle" title="Enable Quiet Hours">
              <input type="checkbox" aria-label="Enable Quiet Hours" ${v.enabled!==!1?"checked":""} data-change-action="s4UpdateQuietHoursChecked" data-action-arg="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <div class="s4-mt-md">${Ke(v)}</div>
          <div class="s4-qh-grid s4-mt-md">
            <label class="s4-field">
              <span>Start</span>
              <input type="time" value="${l(v.startTime||"20:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="startTime">
            </label>
            <label class="s4-field">
              <span>End</span>
              <input type="time" value="${l(v.endTime||"08:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="endTime">
            </label>
            <label class="s4-field">
              <span>Timezone</span>
              <select aria-label="Quiet Hours Timezone" data-change-action="s4UpdateSimpleFieldValue" data-action-arg="timeZone">
                ${k.map(f=>`<option value="${l(f.value)}" ${$===f.value?"selected":""}>${l(f.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="s4-subhead">Levels Allowed to Bypass Quiet Hours</div>
          <div class="s4-tier-checks">
            ${q.map(f=>`<label class="s4-check"><input type="checkbox" ${(v.bypassLevels||["critical"]).includes(f)?"checked":""} data-change-action="s4ToggleQuietBypass" data-action-arg="${f}"> ${O[f].label}</label>`).join("")}
          </div>
          <div class="s4-subhead">Quick Snooze</div>
          <div class="s4-chips">
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="1">1h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="4">4h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="0">${d?"Clear Snooze":"Off"}</button>
          </div>
          ${d?`<p class="s4-muted s4-mt-xs">Snoozed until ${l(new Date(x.untilIso).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}))}.</p>`:""}
        </div>
  `,U=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h2>All-Clear Notifications</h2>
              ${D({id:"section:all-clear",title:"All-Clear Notifications",description:"Choose how you are notified when an active alert affecting a tracked location ends or expires.",helpText:"Use Uniform for one shared level, or Customize per level to vary by original alert severity."})}
            </div>
            <select class="s4-level-select" aria-label="All-Clear mode" data-change-action="s4UpdateAllClearValue" data-action-arg="mode">
              <option value="uniform" ${w.mode!=="per_level"?"selected":""}>Same for all levels</option>
              <option value="per_level" ${w.mode==="per_level"?"selected":""}>Customize per level</option>
            </select>
          </div>
          ${w.mode!=="per_level"?`
            <label class="s4-field s4-field-short s4-mt-md">
              <span>All-Clear Level</span>
              <select data-change-action="s4UpdateAllClearValue" data-action-arg="defaultLevel">
                ${Z(w.defaultLevel||"subtle")}
              </select>
            </label>
          `:`
            <div class="s4-event-list">
              ${q.map(f=>`
                <div class="s4-event-row">
                  <span>When a <strong>${O[f].label}</strong> alert ends</span>
                  <select class="s4-level-select" aria-label="All-Clear level when ${O[f].label} alert ends" data-change-action="s4UpdateAllClearPerLevel" data-action-arg="${f}">
                    ${Z(w.perLevel?.[f]||w.defaultLevel||"subtle")}
                  </select>
                </div>
              `).join("")}
            </div>
          `}
        </div>
  `;return R({types:u,levels:E,quiet:L,allclear:U},c)}var Qe='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',Ge='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',Ye='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="s4-test-spinner"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';function Ze(e,t=Date.now()){if(!e)return"";let a=typeof e=="number"?e:Date.parse(e);if(!Number.isFinite(a))return"";let n=Math.max(0,Math.round((t-a)/1e3));if(n<45)return"Checked just now";let i=Math.round(n/60);if(i<60)return`Checked ${i}m ago`;let r=Math.round(i/60);return r<24?`Checked ${r}h ago`:`Checked ${Math.round(r/24)}d ago`}function J(e,t={}){let{isTesting:a=!1,configureAction:n="",configureArg:i="",configureLabel:r="Configure"}=t;if(a)return`
      <div class="s4-test-strip is-testing" role="status" aria-live="polite">
        <span class="s4-test-strip-icon">${Ye}</span>
        <div class="s4-test-strip-body">
          <span class="s4-test-strip-label">Testing\u2026</span>
          <span class="s4-test-strip-sep">\xB7</span>
          <span class="s4-test-strip-msg">Verifying live connectivity</span>
        </div>
      </div>
    `;if(!e||typeof e!="object")return"";let o=!!e.success,h=Number.isFinite(Number(e.latencyMs))?`${Math.max(0,Math.round(Number(e.latencyMs)))} ms`:"",c=String(e.message||e.error||(o?"Connection verified.":"Test failed.")),g=Ze(e.checkedAt),m=[];h&&m.push(`<span class="s4-test-strip-latency">${l(h)}</span>`),m.push(`<span class="s4-test-strip-msg">${l(c)}</span>`),g&&m.push(`<span class="s4-test-strip-time">${l(g)}</span>`);let v=!o&&n&&i?`<button type="button" class="s4-test-strip-action" data-click-action="${l(n)}" data-action-arg="${l(i)}">${l(r)}</button>`:"";return`
    <div class="s4-test-strip ${o?"is-pass":"is-fail"}" role="${o?"status":"alert"}" aria-live="polite">
      <span class="s4-test-strip-icon">${o?Qe:Ge}</span>
      <div class="s4-test-strip-body">
        <span class="s4-test-strip-label">${o?"Passed":"Failed"}</span>
        <span class="s4-test-strip-sep">\xB7</span>
        ${m.join('<span class="s4-test-strip-sep">\xB7</span>')}
      </div>
      ${v}
    </div>
  `}var Xe=[{id:"email",label:"Email",placeholder:"you@company.com, ops@agency.gov"},{id:"telegram",label:"Telegram",placeholder:"-100123456789"},{id:"whatsapp",label:"WhatsApp",placeholder:"+15551234567"},{id:"signal",label:"Signal",placeholder:"+15559876543"}],et=[{tier:"critical",text:`${F.critical.label} \xB7 Attention Tone`},{tier:"urgent",text:`${F.urgent.label} \xB7 Heads-Up`},{tier:"standard",text:`${F.standard.label} \xB7 Double Ping`},{tier:"subtle",text:`${F.subtle.label} \xB7 Silent Shade`}],X=Object.freeze({smartphone:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',tune:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>',desktop:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',web:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'});function tt(e){let t=String(e||"").toLowerCase();return t.includes("win")||t.includes("mac")||t.includes("linux")||t.includes("desktop")?X.desktop:t.includes("web")||t.includes("browser")||t.includes("chrome")?X.web:X.smartphone}function st(e){let t=e?.lastSeen||e?.updatedAt||e?.lastSeenIso;if(!t)return e?.platform?`${e.platform} \xB7 registered`:"Active session";let a=typeof t=="number"?t:Date.parse(t);if(!Number.isFinite(a))return String(t);let n=Math.max(0,Math.round((Date.now()-a)/6e4));if(n<1)return"Last seen just now";if(n<60)return`Last seen ${n}m ago`;let i=Math.round(n/60);return i<24?`Last seen ${i}h ago`:`Last seen ${Math.round(i/24)}d ago`}function ke({userContacts:e,dispatcherAvailability:t={},isAdmin:a=!1,displayRollup:n=!0,testResults:i={},testingKeys:r=new Set,subPage:o=null}){let h=Array.isArray(e?.devices)?e.devices:[],c=!!t?.push?.configured,g=d=>J(i?.[`contact:${d}`]||null,{isTesting:!!r?.has?.(`contact:${d}`)}),m=d=>!!r?.has?.(`contact:${d}`),v=h.length>0?h.map(d=>`
        <div class="s4-device-row">
          <div class="s4-device-info">
            <span class="s4-device-platform-icon">${tt(d.platform)}</span>
            <div class="s4-device-text">
              <strong class="s4-device-name">${l(d.deviceName||"Connected Device")}${d.platform?` \xB7 ${l(d.platform)}`:""}</strong>
              <span class="s4-device-seen">${l(st(d))}</span>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <span class="s4-status-pill ${c?"ok":"warn"}">${c?"Ready":"Push Needs Setup"}</span>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push">Test</button>
          </div>
        </div>
      `).join(""):'<div class="s4-device-empty">No mobile devices registered yet. Sign in on the Android, iOS, or Windows app to link a device automatically.</div>',$=Xe.map(d=>{let p=t?.[d.id]||{enabled:!1,configured:!1},b=e?.[d.id]||{enabled:!1,destination:"",levels:["critical","urgent"]};return p.enabled?`
      <article class="s4-list-row">
        <div class="s4-method-body">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${l(d.label)}</h3>
              <span class="s4-status-pill ${p.configured?"ok":"warn"}">${p.configured?"Ready":"Needs Config"}</span>
            </div>
            <label class="switch-toggle" title="Enable ${l(d.label)} notifications">
              <input type="checkbox" aria-label="Enable ${l(d.label)} notifications" ${b.enabled?"checked":""} data-change-action="s4UpdateContactFieldChecked" data-action-arg="${d.id}" data-action-arg2="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <label class="s4-field">
            <span>Destination</span>
            <input type="text" class="s4-input-mono" aria-label="${l(d.label)} destination" placeholder="${l(d.placeholder)}" value="${l(b.destination||"")}" data-change-action="s4UpdateContactFieldValue" data-action-arg="${d.id}" data-action-arg2="destination">
          </label>
          <div class="s4-subhead">Send these alert levels</div>
          <div class="s4-tier-checks">
            ${q.map(y=>`
                <label class="s4-check">
                  <input type="checkbox" ${Array.isArray(b.levels)&&b.levels.includes(y)?"checked":""} data-change-action="s4ToggleContactLevel" data-action-arg="${d.id}" data-action-arg2="${y}">
                  <span class="s4-level-dot s4-dot-${y}"></span>
                  ${O[y].label}
                </label>
              `).join("")}
          </div>
        </div>
        ${g(d.id)}
        <footer class="s4-card-footer">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="${d.id}" ${m(d.id)?"disabled":""}>${m(d.id)?"Testing\u2026":"Send Test"}</button>
        </footer>
      </article>
    `:`
        <article class="s4-list-row is-off">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${l(d.label)}</h3>
              <span class="s4-subtle-pill">Disabled by admin</span>
            </div>
            ${a?'<button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4SwitchTab" data-action-arg="dispatchers" data-action-arg2="gateways">Configure in Dispatchers \u2192</button>':""}
          </div>
        </article>
      `}).join(""),k=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${X.smartphone}</span>
            <div>
              <div class="s4-inline-title">
                <h2>Connected App</h2>
                <span class="s4-always-on-pill">Always On</span>
                ${D({id:"section:connected-app",title:"Connected App",description:"Alerts matching your rules are always sent via Mobile Push to devices signed into your account.",helpText:"Use Device Notification Settings on your phone to customize sound and Do Not Disturb behavior."})}
              </div>
              <p class="s4-muted">Primary push delivery to your signed-in devices. Cannot be switched off.</p>
            </div>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-icon-text" data-click-action="s4SwitchTab" data-action-arg="alerts" data-action-arg2="levels">
            ${X.tune}
            <span>Device Notification Settings</span>
          </button>
        </div>

        <div class="s4-os-channels-strip">
          <span class="s4-os-channels-label">4 Local OS Channels:</span>
          <div class="s4-os-channels-pills">
            ${et.map(d=>`<span class="s4-tier-pill s4-tier-pill-${d.tier}">${l(d.text)}</span>`).join("")}
          </div>
        </div>

        <div class="s4-device-table">${v}</div>

        ${g("push")}

        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push" ${m("push")?"disabled":""}>${m("push")?"Testing\u2026":"Test Connected App"}</button>
        </div>
      </div>
  `,w=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h2>Monitored Places</h2>
              ${D({id:"section:monitored-places",title:"Monitored Places Display Rollup",description:"Controls whether notifications summarize a fully impacted location group under one group name instead of listing every site individually.",helpText:"Display grouping only \u2014 every tracked location continues to be monitored."})}
            </div>
            <p class="s4-muted">Any impacted site triggers an alert. Manage your site hierarchy in the <strong>Locations</strong> tab; this toggle controls display grouping only.</p>
          </div>
          <label class="s4-check">
            <input type="checkbox" ${n!==!1?"checked":""} data-change-action="s4UpdateSimpleFieldChecked" data-action-arg="displayRollup">
            Collapse 100%-impacted groups into group name
          </label>
        </div>
      </div>

  `,x=`
      <div class="s4-card">
        <div class="s4-inline-title">
          <h2>Other Contact Methods</h2>
          ${D({id:"section:external-contacts",title:"Other Contact Methods",description:"Forward matching location alerts to Email, Telegram, WhatsApp, or Signal based on the alert levels you choose.",helpText:"Each method must be enabled by an administrator in Dispatchers before you can activate it."})}
        </div>
        <p class="s4-muted">Optional. Also send matching alerts by email or messaging app.</p>
        <div class="s4-row-list">${$}</div>
      </div>
  `;return R({app:k,places:w,methods:x},o)}var at='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';function ee(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function ve(e,t){return t?.configured?t.source==="env"?`<span class="s4-secret-status is-ok">${l(e)}: Configured via environment</span>`:`<span class="s4-secret-status is-ok">${l(e)}: Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>`:`<span class="s4-secret-status is-missing">${l(e)}: Not configured</span>`}function xe({systemDispatchers:e,expandedDispatcherId:t=null,testResults:a={},testingKeys:n=new Set,pendingMutations:i=new Set,subPage:r=null}){let o=e||{},h=o.push||{configured:!1,serviceAccount:{}},c=o.email||{enabled:!1,provider:"ses",configured:!1},g=o.telegram||{enabled:!1,configured:!1},m=o.whatsapp||{enabled:!1,configured:!1},v=o.signal||{enabled:!1,configured:!1},$=u=>J(a?.[`dispatcher:${u}`]||null,{isTesting:!!n?.has?.(`dispatcher:${u}`),configureAction:"s4ToggleDispatcherConfig",configureArg:u,configureLabel:"Configure"}),k=u=>!!n?.has?.(`dispatcher:${u}`),w=u=>!!i?.has?.(`save:dispatcher:${u}`),x=u=>!!i?.has?.(`clear:dispatcher:${u}`),d=u=>w(u)||x(u),p=c.provider==="ses"?c.sesSecret:c.provider==="smtp"?c.smtpPass:c[`${c.provider}Key`],b=`
      ${h.configured?"":'<div class="s4-banner-warn">Mobile Push credentials are not configured. Background mobile push notifications will not be delivered until configured below.</div>'}

      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${at}</span>
            <div>
              <div class="s4-inline-title">
                <h2>Connected App / Mobile Push</h2>
                <span class="s4-always-on-pill">Always On${h.configured?" \xB7 Ready":""}</span>
                ${h.configured?"":'<span class="s4-status-pill warn">Needs Config</span>'}
                ${D({id:"dispatcher:push",title:"Connected App / Mobile Push",description:"Delivers real-time location alerts directly to signed-in mobile devices using your write-only push service account credentials.",helpText:"Credentials are stored write-only and never displayed again after saving."})}
              </div>
              <p class="s4-muted">Mobile Push service account credentials (write-only).</p>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="push" ${k("push")?"disabled":""}>${k("push")?"Testing\u2026":"Send Test"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact ${t==="push"?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${t==="push"?"Close":"Configure"}</button>
          </div>
        </div>

        ${$("push")}

        <div class="s4-secret-inline-bar">
          ${ve("Service Account JSON",h.serviceAccount)}
          <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${h.serviceAccount?.configured?"Replace":"Add Key"}</button>
        </div>

        ${t==="push"?`
          <div class="s4-endpoint-drawer">
            <div class="s4-secret-row">
              <label for="s4-secret-fcm">Mobile Push Service Account JSON</label>
              ${ee(h.serviceAccount)}
            </div>
            <textarea id="s4-secret-fcm" aria-label="Mobile Push Service Account JSON" rows="3" placeholder="Paste service account JSON to replace" class="s4-textarea"></textarea>
            <div class="s4-row-actions">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" data-action-arg3="s4-secret-fcm" ${d("push.serviceAccount")?"disabled":""}>${w("push.serviceAccount")?"Saving\u2026":"Save Key"}</button>
              ${h.serviceAccount?.configured?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" ${d("push.serviceAccount")?"disabled":""}>${x("push.serviceAccount")?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
          </div>
        `:""}
      </div>

  `,y=`
      <div class="s4-card">
        <h2>Email &amp; Messaging Gateways</h2>
        <p class="s4-muted">Turn on a gateway here before anyone can choose it under Dispatch.</p>
        <div class="s4-row-list">
        <!-- Email Gateway -->
        <article class="s4-list-row ${c.enabled?"":"is-off"}">
          <div class="s4-method-body">
            <div class="s4-card-head">
              <div class="s4-inline-title">
                <h3>Email Gateway</h3>
                <span class="s4-status-pill ${c.enabled?c.configured?"ok":"warn":"off"}">${c.enabled?c.configured?"Ready":"Needs Config":"Disabled"}</span>
                ${D({id:"dispatcher:email",title:"Email Gateway",description:"Sends matching location alerts to user email addresses using your configured outbound email provider.",helpText:"Supports SES, SMTP, Resend, SendGrid, and Postmark."})}
              </div>
              <label class="switch-toggle" title="Toggle Email Gateway">
                <input type="checkbox" aria-label="Enable Email Gateway" ${c.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="email.enabled">
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="s4-inline-two-col">
              <select aria-label="Email Provider" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.provider">
                ${["ses","smtp","resend","sendgrid","postmark"].map(u=>`<option value="${u}" ${c.provider===u?"selected":""}>${u.toUpperCase()}</option>`).join("")}
              </select>
              <input type="email" class="s4-input-mono" aria-label="From address" value="${l(c.from||"")}" placeholder="alerts@yourdomain.com" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.from">
            </div>

            <div class="s4-secret-inline-bar">
              ${ve("Credentials",p)}
              <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${p?.configured?"Replace":"Set Key"}</button>
            </div>

            ${t==="email"?`
              <div class="s4-endpoint-drawer">
                ${c.provider==="ses"?`
                  <label class="s4-field s4-mb-sm">
                    <span>AWS SES Region</span>
                    <select class="s4-input-mono" aria-label="AWS SES Region" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.sesRegion">
                      ${Array.from(new Set([...c.sesRegion?[c.sesRegion]:[],"us-east-1","us-east-2","us-west-2","ca-central-1","eu-west-1","eu-west-2","eu-central-1","ap-south-1","ap-southeast-1","ap-southeast-2","ap-northeast-1"])).map(u=>`<option value="${l(u)}" ${(c.sesRegion||"us-east-1")===u?"selected":""}>${l(u)}</option>`).join("")}
                    </select>
                  </label>
                  <div class="s4-secret-row"><span>AWS Access Key / Secret</span>${ee(c.sesSecret)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-ses-key" aria-label="AWS Access Key ID" class="s4-input-mono" placeholder="AWS Access Key ID">
                    <input type="password" id="s4-secret-ses-sec" aria-label="AWS Secret Access Key" class="s4-input-mono" placeholder="AWS Secret Access Key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSesSecrets" ${w("email.ses")?"disabled":""}>${w("email.ses")?"Saving\u2026":"Save SES"}</button>
                  </div>
                `:""}
                ${c.provider==="smtp"?`
                  <div class="s4-tier-grid">
                    <label class="s4-field"><span>SMTP Host</span><input type="text" class="s4-input-mono" value="${l(c.smtpHost||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpHost"></label>
                    <label class="s4-field"><span>Port</span><input type="number" class="s4-input-mono" value="${l(c.smtpPort||587)}" data-change-action="s4UpdateDispatcherFieldNumber" data-action-arg="email.smtpPort"></label>
                    <label class="s4-field"><span>Username</span><input type="text" class="s4-input-mono" value="${l(c.smtpUser||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpUser"></label>
                    <label class="s4-field"><span>Password ${ee(c.smtpPass)}</span><input type="password" id="s4-secret-smtp" class="s4-input-mono" placeholder="Replace password"></label>
                  </div>
                  <div class="s4-row-actions">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.smtpPass" data-action-arg3="s4-secret-smtp" ${d("email.smtpPass")?"disabled":""}>${w("email.smtpPass")?"Saving\u2026":"Save Key"}</button>
                  </div>
                `:""}
                ${["resend","sendgrid","postmark"].includes(c.provider)?`
                  <div class="s4-secret-row"><label for="s4-secret-${c.provider}">${c.provider.toUpperCase()} API Key</label>${ee(c[`${c.provider}Key`])}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${c.provider}" aria-label="${c.provider.toUpperCase()} API Key" class="s4-input-mono" placeholder="Paste new ${c.provider} key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.${c.provider}Key" data-action-arg3="s4-secret-${c.provider}" ${d(`email.${c.provider}Key`)?"disabled":""}>${w(`email.${c.provider}Key`)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="email.${c.provider}Key" ${d(`email.${c.provider}Key`)?"disabled":""}>${x(`email.${c.provider}Key`)?"Clearing\u2026":"Clear"}</button>
                  </div>
                `:""}
              </div>
            `:""}
          </div>

          ${$("email")}

          <footer class="s4-card-footer">
            <button type="button" class="s4-btn-secondary s4-btn-compact ${t==="email"?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${t==="email"?"Close":"Configure"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="email" ${k("email")?"disabled":""}>${k("email")?"Testing\u2026":"Send Test"}</button>
          </footer>
        </article>

        ${[{id:"telegram",label:"Telegram Bot",credLabel:"Bot Token",obj:g,secretField:"telegram.botToken",secretObj:g.botToken,placeholder:"bot123456:ABC..."},{id:"whatsapp",label:"WhatsApp Cloud API",credLabel:"Cloud API Token",obj:m,secretField:"whatsapp.accessToken",secretObj:m.accessToken,placeholder:"Enter Meta Cloud API Token (write-only)\u2026"},{id:"signal",label:"Signal REST Gateway",credLabel:"API Token",obj:v,secretField:"signal.apiToken",secretObj:v.apiToken,placeholder:"Bearer token (optional)"}].map(u=>`
          <article class="s4-list-row ${u.obj.enabled?"":"is-off"}">
            <div class="s4-method-body">
              <div class="s4-card-head">
                <div class="s4-inline-title">
                  <h3>${l(u.label)}</h3>
                  <span class="s4-status-pill ${u.obj.enabled?u.obj.configured?"ok":"warn":"off"}">${u.obj.enabled?u.obj.configured?"Ready":"Needs Config":"Disabled"}</span>
                  ${D({id:`dispatcher:${u.id}`,title:u.label,description:`Enables outbound location alert delivery through ${u.label} when users opt in under Dispatch.`,helpText:"Credentials are stored write-only."})}
                </div>
                <label class="switch-toggle" title="Toggle ${l(u.label)}">
                  <input type="checkbox" aria-label="Enable ${l(u.label)}" ${u.obj.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="${u.id}.enabled">
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div class="s4-secret-inline-bar">
                ${ve(u.credLabel,u.secretObj)}
                <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${u.id}">${u.secretObj?.configured?"Replace":"Set Key"}</button>
              </div>

              ${t===u.id?`
                <div class="s4-endpoint-drawer">
                  ${u.id==="whatsapp"?`<label class="s4-field"><span>Phone Number ID</span><input type="text" class="s4-input-mono" value="${l(m.phoneNumberId||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="whatsapp.phoneNumberId"></label>`:""}
                  ${u.id==="signal"?`
                    <div class="s4-tier-grid">
                      <label class="s4-field"><span>Signal API URL (HTTPS)</span><input type="url" class="s4-input-mono" value="${l(v.apiUrl||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.apiUrl"></label>
                      <label class="s4-field"><span>Sender Number</span><input type="tel" class="s4-input-mono" value="${l(v.senderNumber||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.senderNumber"></label>
                    </div>
                  `:""}
                  <div class="s4-secret-row"><label for="s4-secret-${u.id}">${l(u.credLabel)}</label>${ee(u.secretObj)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${u.id}" aria-label="${l(u.label)} ${l(u.credLabel)}" class="s4-input-mono" placeholder="${l(u.placeholder)}" autocomplete="new-password">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="${u.secretField}" data-action-arg3="s4-secret-${u.id}" ${d(u.secretField)?"disabled":""}>${w(u.secretField)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="${u.secretField}" ${d(u.secretField)?"disabled":""}>${x(u.secretField)?"Clearing\u2026":"Clear"}</button>
                  </div>
                </div>
              `:""}
            </div>

            ${$(u.id)}

            <footer class="s4-card-footer">
              <button type="button" class="s4-btn-secondary s4-btn-compact ${t===u.id?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${u.id}">${t===u.id?"Close":"Configure"}</button>
              <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="${u.id}" ${k(u.id)?"disabled":""}>${k(u.id)?"Testing\u2026":"Send Test"}</button>
            </footer>
          </article>
        `).join("")}
        </div>
      </div>
  `,N=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h2>Simulated Alert Drills</h2>
              ${D({id:"section:simulated-drills",title:"Simulated Alert Drills",description:"Sends a clearly labeled test alert across active delivery channels so you can verify routing end-to-end.",helpText:"Simulated alerts do not represent real weather or public safety events."})}
            </div>
            <p class="s4-muted">Trigger a simulated multi-channel test alert across active gateways to verify delivery routing.</p>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="triggerEmergencyDrill">Launch Drill</button>
        </div>
      </div>
  `;return R({push:b,gateways:y,drills:N},r)}function nt(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function Ce({systemFeeds:e,catalog:t,expandedFeedConfigId:a=null,liveFeedStatus:n=null,testResults:i={},testingKeys:r=new Set,pendingMutations:o=new Set,subPage:h=null}){let c=e?.feeds||{},g=!!o?.has?.("save:feed:airnow.apiKey"),m=!!o?.has?.("clear:feed:airnow.apiKey"),v=g||m,$=d=>{let p=c[d.id]?.enabled!==!1,b=a===d.id,y=n?.[d.id],N=p&&d.id==="airnow"&&!e?.airnow?.apiKey?.configured,u=p&&y&&y.ok===!1,E=p?"Active":"Disabled",L=p?"ok":"off";if(N)E="Needs Config",L="warn";else if(u){let B=typeof y.unreachableMins=="number"?` (${y.unreachableMins}m ago)`:"";E=`Error \xB7 ${y.error?String(y.error).slice(0,28):"Upstream"}${B}`,L="error"}else p&&y?.lastCheck&&(E=`Active \xB7 ${Math.max(1,Math.round((Date.now()-Number(y.lastCheck))/6e4))}m ago`);let U=["s4-endpoint-card",p?"":"is-off",N?"is-needs-config":"",b?"is-expanded":""].filter(Boolean).join(" "),f=!!e?.airnow?.apiKey?.configured,_=b?`
      <div class="s4-endpoint-drawer">
        ${d.id==="nws"?`
          <label class="s4-field">
            <span>NOAA Fair-Use Compliance Email (NWS User-Agent)</span>
            <input type="email" class="s4-input-mono" placeholder="alerts@yourdomain.com" value="${l(e?.nws?.contactEmail||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="nws.contactEmail">
          </label>
          ${e?.nws?.envContactEmailConfigured?'<p class="s4-muted">Also supplied via environment variable <code class="s4-code-inline">NWS_CONTACT_EMAIL</code>.</p>':""}
        `:""}
        ${d.id==="airnow"?`
          <div class="s4-secret-box">
            <div class="s4-secret-row">
              <label for="s4-secret-airnow">AirNow API Key (Write-Only)</label>
              ${nt(e?.airnow?.apiKey)}
            </div>
            <div class="s4-secret-controls">
              <input type="password" id="s4-secret-airnow" aria-label="AirNow API Key" class="s4-input-mono" placeholder="${f?"Paste new API key to replace\u2026":"Enter AirNow API Key (write-only)\u2026"}" autocomplete="new-password">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow" ${v?"disabled":""}>${g?"Saving\u2026":f?"Replace":"Save Key"}</button>
              ${f?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" ${v?"disabled":""}>${m?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
          </div>
        `:""}
        ${d.id==="ipaws"?`
          <label class="s4-field">
            <span>Custom Public Alert Feed URL (Optional)</span>
            <input type="url" class="s4-input-mono" placeholder="https://..." value="${l(e?.ipaws?.feedUrl||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="ipaws.feedUrl">
          </label>
          <label class="s4-check">
            <input type="checkbox" ${e?.ipaws?.includeOpenFema!==!1?"checked":""} data-change-action="s4UpdateAdminFeedFieldChecked" data-action-arg="ipaws.includeOpenFema">
            Include OpenFEMA Disaster Declarations
          </label>
        `:""}
        ${d.requiresAdminConfig?"":`<div class="s4-muted-note">No credentials required. Public endpoint polled every ${d.cadenceMinutes} minutes.</div>`}
      </div>
    `:"",C=!b&&N?`
        <div class="s4-inline-secret-prompt">
          <input type="password" id="s4-secret-airnow-inline" aria-label="AirNow API Key" class="s4-input-mono" placeholder="Enter AirNow API Key (write-only)\u2026" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow-inline" ${v?"disabled":""}>${g?"Saving\u2026":"Save Key"}</button>
        </div>
      `:"",I=`feed:${d.id}`,K=!!r?.has?.(I),se=i?.[I]||null,H=J(se,{isTesting:K,configureAction:d.requiresAdminConfig?"s4ToggleAdminFeedConfig":"",configureArg:d.id,configureLabel:"Configure"});return`
      <article class="${U}">
        <div class="s4-endpoint-head">
          <div class="s4-endpoint-head-left">
            <label class="switch-toggle" title="Toggle ${l(d.label)}">
              <input type="checkbox" aria-label="Enable ${l(d.label)} feed" ${p?"checked":""} data-change-action="s4ToggleAdminFeed" data-action-arg="${d.id}">
              <span class="switch-slider"></span>
            </label>
            ${V(Y(d.id),18)}
            <span class="s4-feed-name">${l(d.label)}</span>
            ${D({id:`admin-feed:${d.id}`,title:d.plainLabel||d.label,description:d.description||`${d.label} server-polled feed.`,helpText:ue(d)})}
            <span class="s4-status-pill ${L}">${l(E)}</span>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestAdminFeed" data-action-arg="${d.id}" ${K?"disabled":""}>${K?"Testing\u2026":"Test Connection"}</button>
            ${d.requiresAdminConfig?`<button type="button" class="s4-btn-secondary s4-btn-compact ${b?"s4-btn-active":""}" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="${d.id}">${b?"Configure \u25B4":"Configure \u25BE"}</button>`:""}
          </div>
        </div>
        ${H}
        ${C}
        ${_}
      </article>
    `},w=`
      <div class="s4-card">
        <h2>Feeds</h2>
        <p class="s4-muted">
          Turning a feed off here stops it for everyone and marks it "Feed off" on their Alerts screen; their own rules are kept. Map-only layers (Rivers, NDBC, IEM, Flights) load in the browser when switched on.
        </p>
        <div class="s4-feed-list">${(t||[]).map($).join("")}</div>
      </div>
  `,x=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-inline-title">
            <h2>Feed Outage &amp; Stale Threshold</h2>
            ${D({id:"section:system-policy",title:"Feed Outage & Stale Threshold",description:"Sets how long a feed can go without a successful check before it is flagged as stale.",helpText:"Stale feed threshold defaults to 20 minutes. User registration policy is managed in the Users tab."})}
          </div>
        </div>
        <div class="s4-tier-grid s4-mt-md">
          <label class="s4-field s4-field-short">
            <span>Feed Outage / Stale Alert Threshold</span>
            <select data-change-action="s4UpdateAdminFeedFieldNumber" data-action-arg="feedStaleThresholdMinutes">
              ${[5,10,15,20,30,45,60,90,120].map(d=>`<option value="${d}" ${Number(e?.feedStaleThresholdMinutes??20)===d?"selected":""}>${d} minutes</option>`).join("")}
            </select>
          </label>
        </div>
        <p class="s4-muted s4-mt-sm">
          User registration and sign-in access policy are managed exclusively in the Users tab.
        </p>
        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="openExportSettingsModal">Export Config Snapshot</button>
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4OpenUsersAccessPolicy">Manage Access Policy in Users &rarr;</button>
        </div>
      </div>
  `;return R({feeds:w,policy:x},h)}var s={loaded:!1,activeTab:"alerts",subPages:{alerts:"types",contacts:"app",feeds:"feeds",dispatchers:"push"},userAlerts:null,origUserAlerts:null,userContacts:null,origUserContacts:null,systemFeeds:null,origSystemFeeds:null,systemDispatchers:null,origSystemDispatchers:null,dispatcherAvailability:{},feedStatus:null,catalog:[],soundCatalog:[],search:"",filterLevel:"all",expandedFeedIds:new Set,narrowToggledIds:new Set,expandedFeedConfigId:null,expandedDispatcherId:null,dirtySlices:new Set,testResults:{},testingKeys:new Set,loadErrors:{feeds:null,dispatchers:null},retryingSlices:new Set,savingAll:!1,pendingMutations:new Set},Ee=Object.freeze({alerts:"Alerts",contacts:"Dispatch",feeds:"Feed Endpoints",dispatchers:"Dispatchers"});function Ss(){return s.dirtySlices.size>0}function As(){return Array.from(s.dirtySlices)}function Ts(){return Array.from(s.dirtySlices).map(e=>Ee[e]||e)}var be=Object.freeze({alerts:[{id:"types",label:"Alert types"},{id:"levels",label:"Levels & sounds"},{id:"quiet",label:"Quiet hours & snooze"},{id:"allclear",label:"All-clear"}],contacts:[{id:"app",label:"Connected app"},{id:"places",label:"Monitored places"},{id:"methods",label:"Other contact methods"}],feeds:[{id:"feeds",label:"Feeds"},{id:"policy",label:"Outage limit & export"}],dispatchers:[{id:"push",label:"Mobile push"},{id:"gateways",label:"Email & messaging gateways"},{id:"drills",label:"Test drills"}]}),ne=Object.freeze({alerts:{scopeLabel:"Personal settings",saveLabel:"Save Alerts",railTitle:"Independent Saving",railNote:"Changes to Alerts save on their own without affecting Dispatch or System settings."},contacts:{scopeLabel:"Personal settings",saveLabel:"Save Dispatch",railTitle:"Personal Routing",railNote:"Controls where matching alerts are delivered outside the app."},feeds:{scopeLabel:"System settings",saveLabel:"Save Feed Endpoints",railTitle:"Protected Credentials",railNote:"Saved credentials are hidden and never shown again after saving."},dispatchers:{scopeLabel:"System settings",saveLabel:"Save Dispatchers",railTitle:"Outbound Security",railNote:"Only verified secure web addresses are allowed; private network links and redirects are blocked."}}),te=Object.freeze({radar:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="12" x2="18.5" y2="5.5"/></svg>',alerts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',contacts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',feeds:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5" fill="currentColor"/></svg>',dispatchers:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><line x1="6.7" y1="7.3" x2="9.8" y2="9.8"/><line x1="17.3" y1="7.3" x2="14.2" y2="9.8"/><line x1="6.7" y1="16.7" x2="9.8" y2="14.2"/><line x1="17.3" y1="16.7" x2="14.2" y2="14.2"/></svg>'});function Le(){return String(W.currentUser?.role||"").toLowerCase()==="admin"||!!W.currentUser?.isSysAdmin||!W.currentUser?.uid||W.currentUser?.uid==="system_admin"}function it(e,t){let a=String(t).split("."),n=e;for(let i of a){if(!n||typeof n!="object")return;n=n[i]}return n}function T(e,t,a){let n=String(t).split("."),i=e;for(let r=0;r<n.length-1;r++)(!i[n[r]]||typeof i[n[r]]!="object")&&(i[n[r]]={}),i=i[n[r]];i[n[n.length-1]]=a}function Pe(){return s.feedStatus||s.systemFeeds?.feeds||{}}function Ne(e){if(e<=0)return"";let t=s.savingAll?"disabled":"";return`
    <div class="s4-sticky-bar" role="status">
      <span><strong>${e}</strong> section${e>1?"s":""} modified</span>
      <div class="s4-row-actions-inline">
        <button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${t}>Discard</button>
        <button type="button" class="s4-btn-primary" data-click-action="s4SaveAll" ${t}>${s.savingAll?"Saving\u2026":"Save Changes"}</button>
      </div>
    </div>
  `}function Oe(e,t){let a=s.savingAll?"disabled":"";return`
    ${e>0?`<button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${a}>Discard</button>`:""}
    <button type="button" class="s4-btn-primary ${e>0?"is-dirty":""}" data-click-action="s4SaveAll" ${a}>
      ${e>0?'<span class="s4-dirty-dot" aria-hidden="true"></span>':""}${s.savingAll?"Saving\u2026":t.saveLabel}
    </button>
  `}function lt(){let e=[{key:"feeds",label:"Feed Endpoints",err:s.loadErrors.feeds},{key:"dispatchers",label:"Dispatchers",err:s.loadErrors.dispatchers}].filter(t=>!!t.err);return e.length===0?"":e.map(t=>{let a=s.retryingSlices.has(t.key);return`
        <div class="s4-banner-warn s4-load-error-banner" role="alert" data-s4-load-error="${t.key}">
          <span class="s4-load-error-copy">Unable to load ${l(t.label)}: ${l(t.err)}</span>
          <button type="button" class="s4-btn-secondary s4-btn-compact s4-banner-retry-btn" data-click-action="s4RetryLoadSlice" data-action-arg="${t.key}" ${a?"disabled":""}>${a?"Retrying\u2026":"Retry"}</button>
        </div>
      `}).join("")}function rt(){let e=document.getElementById("settings-4screen-root");if(!e)return!1;let t=s.dirtySlices.size,a=ne[s.activeTab]||ne.alerts,n=e.querySelector?.(".s4-header-actions");n&&(n.innerHTML=Oe(t,a));let i=e.querySelector?.(".s4-sticky-bar");if(t>0){let r=Ne(t).trim();if(i){let o=i.querySelector?.("span");o&&(o.innerHTML=`<strong>${t}</strong> section${t>1?"s":""} modified`)}else typeof e.insertAdjacentHTML=="function"&&e.insertAdjacentHTML("beforeend",r)}else i&&typeof i.remove=="function"&&i.remove();return!0}var ot=["clickAction","changeAction","action","actionArg","actionArg2"].concat(["eventKey","lifecycleField","helpId","soundId"]);function _e(e,t){let a=r=>r.id||[r.tagName,...ot.map(o=>r.dataset?.[o]||"")].join("|"),n=document.activeElement,i=n&&n!==e&&e.contains?.(n)?a(n):null;t(),!(!i||e.contains(document.activeElement))&&Array.from(e.querySelectorAll("button, input, select, textarea")).find(r=>a(r)===i)?.focus({preventScroll:!0})}function Ue(){let e=document.getElementById("settings-4screen-root"),t=e?.querySelector?.(".s4-feed-list");if(!t)return!1;let{html:a,filteredCount:n}=ge({userAlerts:s.userAlerts,catalog:s.catalog,feedStatus:Pe(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds});_e(e,()=>{t.innerHTML=a});let i=e.querySelector?.("[data-s4-expand-all]");i&&(i.textContent=s.expandedFeedIds.size>0?"Collapse All":"Expand All");let r=e.querySelector?.("[data-s4-feed-count]");return r&&(r.textContent=String(n)),!0}function ct(e,t){let n=document.getElementById("settings-4screen-root")?.querySelector?.(`[data-s4-volume-label="${e}"]`);return n?(n.textContent=`Volume (${Math.round(Number(t)*100)}%)`,rt(),!0):!1}function le(e,t,a){let n=e==="feed"?s.systemFeeds:s.systemDispatchers,i=e==="feed"?s.origSystemFeeds:s.origSystemDispatchers;if(!(!t||typeof t!="object"))for(let r of a){let o=it(t,r);if(o!==void 0&&(n&&T(n,r,JSON.parse(JSON.stringify(o))),i&&T(i,r,JSON.parse(JSON.stringify(o)))),e==="dispatcher"){let h=String(r).split(".")[0];h&&t[h]&&typeof t[h].configured=="boolean"&&(n&&T(n,`${h}.configured`,t[h].configured),i&&T(i,`${h}.configured`,t[h].configured))}}}function M(e){s.dirtySlices.add(e),S()}async function fe({force:e=!1}={}){let t=document.getElementById("settings-4screen-root");if(t)try{let a=Le(),n=async c=>{try{return{data:await P(c),error:null}}catch(g){return{data:null,error:String(g?.message||g||"Request failed")}}},[i,r,o,h]=await Promise.all([P("/api/me/alerts"),P("/api/me/contacts"),a?n("/api/admin/feeds"):Promise.resolve({data:null,error:null}),a?n("/api/admin/dispatchers"):Promise.resolve({data:null,error:null})]);(e||!s.dirtySlices.has("alerts")||!s.userAlerts)&&(s.userAlerts=i?.alerts||{},s.origUserAlerts=JSON.parse(JSON.stringify(s.userAlerts))),s.feedStatus=i?.feedStatus||null,s.catalog=Array.isArray(i?.feedCatalog)?i.feedCatalog:[],s.soundCatalog=Array.isArray(i?.soundCatalog)?i.soundCatalog:[],(e||!s.dirtySlices.has("contacts")||!s.userContacts)&&(s.userContacts=r?.contacts||{},s.origUserContacts=JSON.parse(JSON.stringify(s.userContacts))),s.dispatcherAvailability=r?.dispatcherAvailability||{},a?(s.loadErrors.feeds=o.error,o.data?.feeds&&(e||!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=o.data.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(o.data.feeds))),s.loadErrors.dispatchers=h.error,h.data?.dispatchers&&(e||!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=h.data.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(h.data.dispatchers)))):(s.loadErrors.feeds=null,s.loadErrors.dispatchers=null),e&&s.dirtySlices.clear(),s.loaded=!0,S()}catch(a){let n=document.createElement("div");n.className="s4-banner-warn",n.setAttribute?.("role","alert"),n.textContent=`Unable to load unified settings: ${String(a?.message||a)}`;let i=document.createElement("button");i.type="button",i.className="s4-btn-secondary s4-btn-compact s4-banner-retry-btn",i.textContent="Retry",i.addEventListener?.("click",()=>{i.disabled=!0,i.textContent="Retrying\u2026",fe({force:e})}),n.appendChild(i),t.textContent="",t.appendChild(n)}}async function dt(e){if(e!=="feeds"&&e!=="dispatchers")return fe();if(!s.retryingSlices.has(e)){s.retryingSlices.add(e),S();try{if(e==="feeds"){let t=await P("/api/admin/feeds");s.loadErrors.feeds=null,t?.feeds&&(!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=t.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(t.feeds))),A("Feed Endpoints loaded.")}else{let t=await P("/api/admin/dispatchers");s.loadErrors.dispatchers=null,t?.dispatchers&&(!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=t.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(t.dispatchers))),A("Dispatchers loaded.")}}catch(t){s.loadErrors[e]=String(t?.message||t||"Request failed"),A(`Failed to reload ${Ee[e]||e}: ${s.loadErrors[e]}`)}finally{s.retryingSlices.delete(e),S()}}}var Me=new WeakSet,ie=new WeakMap;function Q(e,{restoreFocus:t=!1}={}){if(!e)return;let a=e.querySelector?.("#s4-help-popover"),n=ie.get(e)||null;a&&(a.hidden=!0,a.innerHTML=""),n&&(n.setAttribute("aria-expanded","false"),n.classList?.remove?.("is-active"),ie.delete(e),t&&typeof n.focus=="function"&&n.focus())}function Fe(e,t){if(!e||!t)return;let a=t.querySelector?.("#s4-help-popover");if(!a)return;if((ie.get(t)||null)===e&&!a.hidden){Q(t,{restoreFocus:!0});return}Q(t,{restoreFocus:!1});let i=e.dataset?.helpTitle||"Alert Guide",r=e.dataset?.helpDesc||"",o=e.dataset?.helpExtra||"";a.innerHTML=`
    <div class="s4-help-popover-head">
      <span class="s4-help-popover-badge">Catalog Plain-Language Guide</span>
      <button type="button" class="s4-help-popover-close" data-action="s4-close-help" aria-label="Close guide">&times;</button>
    </div>
    <h4 class="s4-help-popover-title" id="s4-help-popover-title">${l(i)}</h4>
    <p class="s4-help-popover-desc">${l(r)}</p>
    ${o?`<div class="s4-help-popover-threshold"><span class="s4-help-popover-threshold-label">Threshold &amp; Details</span><span class="s4-help-popover-threshold-text">${l(o)}</span></div>`:""}
    <div class="s4-help-popover-footer">
      <span>Press Esc to close</span>
    </div>
  `,a.hidden=!1,e.setAttribute("aria-expanded","true"),e.classList?.add?.("is-active"),ie.set(t,e)}function pt(e){!e||Me.has(e)||typeof e.addEventListener!="function"||(Me.add(e),e.addEventListener("click",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a)){let i=e.querySelector?.("#s4-help-popover");i&&!i.hidden&&!i.contains(t.target)&&Q(e,{restoreFocus:!1});return}let n=a.dataset.action;n==="s4-preview-tone"?typeof window.s4PreviewTone=="function"&&window.s4PreviewTone(a.dataset.soundId):n==="s4-toggle-help"?(t.stopPropagation?.(),Fe(a,e)):n==="s4-close-help"&&(t.stopPropagation?.(),Q(e,{restoreFocus:!0}))}),e.addEventListener("keydown",t=>{if(t.key==="Escape"){let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),Q(e,{restoreFocus:!0}));return}if(t.key==="Enter"||t.key===" "){let a=t.target?.closest?.('[data-action="s4-toggle-help"]');a&&e.contains(a)&&(t.preventDefault?.(),Fe(a,e))}}),typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("keydown",t=>{if(t.key!=="Escape")return;let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),Q(e,{restoreFocus:!0}))}),e.addEventListener("change",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a))return;let n=a.dataset.action;n==="s4-update-threshold-bool"?Ie(a.dataset.thresholdPath,a.checked):n==="s4-update-lifecycle"?wt(a.dataset.eventKey,a.dataset.lifecycleField,a.checked):n==="s4-set-event-override"&&$t(a.dataset.eventKey,a.value)}))}var De=null;function S(){let e=document.getElementById("settings-4screen-root");if(!e)return;if(pt(e),!s.loaded){e.innerHTML='<div class="s4-muted-note">Loading settings\u2026</div>';return}let t=Le();!t&&(s.activeTab==="feeds"||s.activeTab==="dispatchers")&&(s.activeTab="alerts");let a=ne[s.activeTab]||ne.alerts,n=be[s.activeTab]||be.alerts,i=s.subPages[s.activeTab],r=[{id:"alerts",label:"Alerts",shortLabel:"Alerts",icon:te.alerts},{id:"contacts",label:"Dispatch",shortLabel:"Dispatch",icon:te.contacts}],o=t?[{id:"feeds",label:"Feed Endpoints",shortLabel:"Feeds",icon:te.feeds},{id:"dispatchers",label:"Dispatchers",shortLabel:"Dispatchers",icon:te.dispatchers}]:[],h=[...r,...o],c="";s.activeTab==="alerts"?c=Te({userAlerts:s.userAlerts,catalog:s.catalog,soundCatalog:s.soundCatalog,feedStatus:Pe(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds,subPage:i}):s.activeTab==="contacts"?c=ke({userContacts:s.userContacts,dispatcherAvailability:s.dispatcherAvailability,isAdmin:t,displayRollup:s.userAlerts?.displayRollup!==!1,testResults:s.testResults,testingKeys:s.testingKeys,subPage:i}):s.activeTab==="feeds"?c=Ce({systemFeeds:s.systemFeeds,catalog:s.catalog,expandedFeedConfigId:s.expandedFeedConfigId,liveFeedStatus:W.currentFeedStatus?.feeds||null,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,subPage:i}):s.activeTab==="dispatchers"&&(c=xe({systemDispatchers:s.systemDispatchers,expandedDispatcherId:s.expandedDispatcherId,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,subPage:i}));let g=t?lt():"",m=s.dirtySlices.size,v=Ne(m),$=b=>`
    <div class="${b}">
      ${n.map(y=>`<button type="button" class="s4-subnav-item ${y.id===i?"active":""}" ${y.id===i?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${s.activeTab}" data-action-arg2="${y.id}">${l(y.label)}</button>`).join("")}
    </div>
  `,k=b=>`
    <button type="button" class="s4-nav-item ${s.activeTab===b.id?"active":""}" ${s.activeTab===b.id?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${b.id}">
      <span class="s4-nav-icon">${b.icon}</span>
      <span class="s4-nav-label">${b.label}</span>
    </button>
    ${s.activeTab===b.id?$("s4-subnav"):""}
  `,w=`${s.activeTab}/${i}`,x=e.closest?.(".view-panel"),d=w===De?x?.scrollTop:0;De=w;let p=`
    <div class="s4-workspace">
      <header class="s4-header">
        <div class="s4-header-brand">
          <span class="s4-brand-icon">${te.radar}</span>
          <h1 class="s4-header-title">Settings</h1>
          <span class="s4-scope-label">${a.scopeLabel}</span>
        </div>
        <div class="s4-header-actions">
          ${Oe(m,a)}
        </div>
      </header>

      <div class="s4-mobile-switcher" role="tablist" aria-label="Settings sections" data-tab-count="${h.length}">
        ${h.map(b=>`
          <button type="button" role="tab" aria-selected="${s.activeTab===b.id?"true":"false"}" class="s4-mobile-seg ${s.activeTab===b.id?"active":""}" data-click-action="s4SwitchTab" data-action-arg="${b.id}">
            ${b.shortLabel}
          </button>
        `).join("")}
      </div>
      ${$("s4-mobile-subnav")}

      <div class="s4-shell">
        <aside class="s4-nav" aria-label="Settings sections">
          <div class="s4-nav-group">
            <div class="s4-nav-group-title">Your Settings</div>
            ${r.map(k).join("")}
          </div>
          ${o.length>0?`
            <div class="s4-nav-group">
              <div class="s4-nav-group-title">Admin / System</div>
              ${o.map(k).join("")}
            </div>
          `:""}
          <div class="s4-rail-info">
            <div class="s4-rail-info-title">${a.railTitle}</div>
            <p class="s4-rail-info-note">${a.railNote}</p>
          </div>
        </aside>
        <div class="s4-main">${g}${c}</div>
      </div>
      <div id="s4-help-popover" class="s4-help-popover" role="dialog" aria-labelledby="s4-help-popover-title" aria-modal="false" hidden></div>
    </div>
    ${v}
  `;_e(e,()=>{e.innerHTML=p}),x&&(x.scrollTop=d)}function ut(e,t=null){s.activeTab=e,be[e]?.some(a=>a.id===t)&&(s.subPages[e]=t),S()}function ht(e){s.search=String(e||""),s.narrowToggledIds.clear(),Ue()||S()}function gt(e){s.filterLevel=String(e||"all"),s.narrowToggledIds.clear(),S()}function vt(e){if(!e)return;let t=s.search.trim()||s.filterLevel!=="all"?s.narrowToggledIds:s.expandedFeedIds;t.delete(e)||t.add(e),Ue()||S()}function bt(){if(s.expandedFeedIds.size>0)s.expandedFeedIds.clear();else for(let e of s.catalog||[]){s.expandedFeedIds.add(e.id);for(let t of e.categories||[])s.expandedFeedIds.add(`cat:${t.id}`)}S()}function ft(e,t){T(s.userAlerts,`feeds.${e}.enabled`,!!t),M("alerts")}function mt(e,t){if(!t||t==="mixed")return;let a=(s.catalog||[]).find(i=>i.id===e),n=Array.isArray(a?.categories)&&a.categories.length>0?a.categories:null;if(n){for(let i of n)i?.id&&T(s.userAlerts,`mobileAlertProfile.categoryDefaults.${i.id}`,t);n.length>1&&s.userAlerts?.mobileAlertProfile?.categoryDefaults?.[e]!==void 0&&delete s.userAlerts.mobileAlertProfile.categoryDefaults[e]}else T(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t);M("alerts")}function yt(e,t){!e||!t||(T(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t),M("alerts"))}function $t(e,t){s.userAlerts.mobileAlertProfile||(s.userAlerts.mobileAlertProfile={}),s.userAlerts.mobileAlertProfile.eventOverrides||(s.userAlerts.mobileAlertProfile.eventOverrides={}),t?s.userAlerts.mobileAlertProfile.eventOverrides[e]=t:delete s.userAlerts.mobileAlertProfile.eventOverrides[e],M("alerts")}function Ie(e,t){T(s.userAlerts,e,t),M("alerts")}function wt(e,t,a){T(s.userAlerts,`notificationRules.${e}.${t}`,!!a),M("alerts")}function St(e,t,a){if(T(s.userAlerts,`mobileAlertProfile.tiers.${e}.${t}`,a),t==="overrideVolume"){s.dirtySlices.add("alerts"),ct(e,a)||S();return}M("alerts")}function At(e,t){s.userAlerts[e]=t,M("alerts")}function Tt(e,t){T(s.userAlerts,`quietHours.${e}`,t),M("alerts")}function kt(e,t){let a=new Set(s.userAlerts?.quietHours?.bypassLevels||["critical"]);t?a.add(e):a.delete(e),T(s.userAlerts,"quietHours.bypassLevels",Array.from(a)),M("alerts")}function xt(e){let t=Number(e||0);T(s.userAlerts,"snooze.untilIso",t>0?new Date(Date.now()+t*36e5).toISOString():null),M("alerts")}function Ct(e,t){T(s.userAlerts,`allClear.${e}`,t),M("alerts")}function Mt(e,t){T(s.userAlerts,`allClear.perLevel.${e}`,t),M("alerts")}function Ft(e){let t=he[e];t&&(T(s.userAlerts,"quietHours.bypassLevels",[...t.bypassLevels]),T(s.userAlerts,"allClear.defaultLevel",t.allClearDefault),T(s.userAlerts,"mobileAlertProfile.categoryDefaults",{...t.categoryDefaults}),A(`Applied "${t.label}" preset (unsaved).`),M("alerts"))}function Dt(e,t,a){T(s.userContacts,`${e}.${t}`,a),M("contacts")}function Et(e,t,a){let n=new Set(s.userContacts?.[e]?.levels||[]);a?n.add(t):n.delete(t),T(s.userContacts,`${e}.levels`,Array.from(n)),M("contacts")}function G(e,t=null,a=Date.now()){let n=t?.details&&typeof t.details=="object"?t.details:null,i=e&&typeof e=="object"?e:n||{},r=t?!1:i.success!==!1,o=Number.isFinite(Number(i.latencyMs))?Math.max(0,Math.round(Number(i.latencyMs))):Math.max(0,Date.now()-a);return{success:r,status:i.status||(r?"ok":"error"),latencyMs:o,checkedAt:i.checkedAt||new Date().toISOString(),message:i.message||(t?t.message:"")||(r?"Verified.":"Test failed."),error:i.error||(t?t.message:null)}}async function Lt(e){let t=`contact:${e}`,a=Date.now();s.testingKeys.add(t),S();try{let n=await P(`/api/me/contacts/${e}/test`,{method:"POST"}),i=G(n,null,a);s.testResults[t]=i,A(i.message||`Test triggered for ${e}.`)}catch(n){let i=G(null,n,a);s.testResults[t]=i,A(`Test failed: ${i.message}`)}finally{s.testingKeys.delete(t),S()}}function Pt(e,t){T(s.systemFeeds,`feeds.${e}.enabled`,!!t),M("feeds")}function Nt(e){s.expandedFeedConfigId=s.expandedFeedConfigId===e?null:e,S()}function Ot(e,t){T(s.systemFeeds,e,t),M("feeds")}async function _t(e){let t=`feed:${e}`,a=Date.now();s.testingKeys.add(t),S();try{let n=await P(`/api/admin/feeds/${e}/test`,{method:"POST"}),i=G(n,null,a);s.testResults[t]=i,A(i.message||`${e.toUpperCase()} verified.`)}catch(n){let i=G(null,n,a);s.testResults[t]=i,A(`Feed test failed: ${i.message}`)}finally{s.testingKeys.delete(t),S()}}function Ut(e){s.expandedDispatcherId=s.expandedDispatcherId===e?null:e,S()}function It(e,t){T(s.systemDispatchers,e,t),M("dispatchers")}async function Ht(e){let t=`dispatcher:${e}`,a=Date.now();s.testingKeys.add(t),S();try{let n=await P(`/api/admin/dispatchers/${e}/test`,{method:"POST"}),i=G(n,null,a);s.testResults[t]=i,A(i.message||`${e} gateway ready.`)}catch(n){let i=G(null,n,a);s.testResults[t]=i,A(`Dispatcher test failed: ${i.message}`)}finally{s.testingKeys.delete(t),S()}}async function jt(e,t,a){let n=`save:${e}:${t}`,i=`clear:${e}:${t}`;if(s.pendingMutations.has(n)||s.pendingMutations.has(i))return;let r=document.getElementById(a),o=r?.value?.trim();if(!o){A("Paste a credential value first.");return}let h={};T(h,t,{value:o}),s.pendingMutations.add(n),S();try{let g=await P(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(h)}),m=e==="feed"?g?.feeds:g?.dispatchers;le(e,m,[t]),r&&(r.value=""),A("Credential saved securely (write-only).")}catch(c){A(`Failed to save credential: ${c.message}`)}finally{s.pendingMutations.delete(n),S()}}var Bt=Object.freeze({"push.serviceAccount":"Mobile Push Service Account JSON","email.resendKey":"Resend API Key","email.sendgridKey":"SendGrid API Key","email.postmarkKey":"Postmark API Key","telegram.botToken":"Telegram Bot Token","whatsapp.accessToken":"WhatsApp Cloud API Token","signal.apiToken":"Signal API Token","airnow.apiKey":"AirNow API Key"});async function Rt(){let e="save:dispatcher:email.ses";if(s.pendingMutations.has(e))return;let t=document.getElementById("s4-secret-ses-key"),a=document.getElementById("s4-secret-ses-sec"),n=t?.value?.trim(),i=a?.value?.trim();if(!n&&!i){A("Paste an AWS Access Key ID or Secret Access Key first.");return}let r={},o=[];n&&(r.sesKeyId={value:n},o.push("email.sesKeyId")),i&&(r.sesSecret={value:i},o.push("email.sesSecret")),s.pendingMutations.add(e),S();try{let h=await P("/api/admin/dispatchers",{method:"PUT",body:JSON.stringify({email:r})});le("dispatcher",h?.dispatchers,o),t&&n&&(t.value=""),a&&i&&(a.value=""),A("SES credentials saved securely (write-only).")}catch(h){A(`Failed to save SES credentials: ${h.message}`)}finally{s.pendingMutations.delete(e),S()}}async function ks(e,t=[]){let a={},n=[],i=[];for(let o of t||[]){if(!o?.fieldPath||!o?.inputId)continue;let h=document.getElementById(o.inputId),c=h?.value?.trim();c&&(T(a,o.fieldPath,{value:c}),n.push(h),i.push(o.fieldPath))}if(i.length===0){A("Paste a credential value first.");return}let r=i.map(o=>`save:${e}:${o}`);if(!(r.some(o=>s.pendingMutations.has(o))||i.some(o=>s.pendingMutations.has(`clear:${e}:${o}`)))){for(let o of r)s.pendingMutations.add(o);S();try{let h=await P(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(a)}),c=e==="feed"?h?.feeds:h?.dispatchers;le(e,c,i);for(let g of n)g&&(g.value="");A("Credentials saved securely (write-only).")}catch(o){A(`Failed to save credentials: ${o.message}`)}finally{for(let o of r)s.pendingMutations.delete(o);S()}}}async function Kt(e,t){let a=`save:${e}:${t}`,n=`clear:${e}:${t}`;if(s.pendingMutations.has(a)||s.pendingMutations.has(n))return!1;let i=Bt[t]||"Saved Credential",r=e==="feed"?"feed polling":"live alert delivery";if(!await re({title:`Clear ${i}`,message:`Remove the saved ${i}? Write-only credentials cannot be recovered after clearing, and ${r} may stop until a new key is saved.`,confirmLabel:"Clear Credential",cancelLabel:"Cancel",danger:!0})||s.pendingMutations.has(a)||s.pendingMutations.has(n))return!1;let h={};T(h,t,{clear:!0}),s.pendingMutations.add(n),S();try{let g=await P(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(h)}),m=e==="feed"?g?.feeds:g?.dispatchers;return le(e,m,[t]),A("Saved credential cleared."),!0}catch(c){return A(`Failed to clear credential: ${c.message}`),!1}finally{s.pendingMutations.delete(n),S()}}function zt(){s.savingAll||(s.origUserAlerts&&(s.userAlerts=JSON.parse(JSON.stringify(s.origUserAlerts))),s.origUserContacts&&(s.userContacts=JSON.parse(JSON.stringify(s.origUserContacts))),s.origSystemFeeds&&(s.systemFeeds=JSON.parse(JSON.stringify(s.origSystemFeeds))),s.origSystemDispatchers&&(s.systemDispatchers=JSON.parse(JSON.stringify(s.origSystemDispatchers))),s.dirtySlices.clear(),A("Discarded unsaved changes."),S())}async function Wt(){if(s.savingAll)return!1;s.savingAll=!0,S();try{let e=[];if(s.dirtySlices.has("alerts")&&e.push(P("/api/me/alerts",{method:"PUT",body:JSON.stringify({alerts:s.userAlerts})})),s.dirtySlices.has("contacts")&&e.push(P("/api/me/contacts",{method:"PUT",body:JSON.stringify({contacts:s.userContacts})})),s.dirtySlices.has("feeds")){let{auth:t,...a}=s.systemFeeds||{};e.push(P("/api/admin/feeds",{method:"PUT",body:JSON.stringify(a)}))}return s.dirtySlices.has("dispatchers")&&e.push(P("/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(s.systemDispatchers)})),await Promise.all(e),s.savingAll=!1,await fe({force:!0}),A("Settings saved."),!0}catch(e){return A(`Save failed: ${e.message}`,"error"),!1}finally{s.savingAll&&(s.savingAll=!1,S())}}async function Vt(){return s.dirtySlices.size>0&&!await re({title:"Unsaved Settings Changes",message:"You have unsaved changes in Settings. Leave without saving and open the Users tab?",confirmLabel:"Leave Without Saving",cancelLabel:"Stay Here",danger:!0})?!1:(window.activateTab?.("view-users",!0),!0)}typeof window<"u"&&typeof window.addEventListener=="function"&&window.addEventListener("beforeunload",e=>{s.dirtySlices.size>0&&(e.preventDefault(),e.returnValue="")});typeof window<"u"&&(window.s4SwitchTab=ut,window.s4SetSearch=ht,window.s4SetFilter=gt,window.s4ToggleExpandFeed=vt,window.s4ToggleAllFeeds=bt,window.s4ToggleUserFeed=ft,window.s4SetFeedDefaultLevel=mt,window.s4SetCategoryDefaultLevel=yt,window.s4UpdateThreshold=Ie,window.s4UpdateTierField=St,window.s4UpdateSimpleField=At,window.s4UpdateQuietHours=Tt,window.s4ToggleQuietBypass=kt,window.s4SetSnooze=xt,window.s4UpdateAllClear=Ct,window.s4UpdateAllClearPerLevel=Mt,window.s4ApplyPosturePreset=Ft,window.s4PreviewTone=Se,window.s4UpdateContactField=Dt,window.s4ToggleContactLevel=Et,window.s4TestContactMethod=Lt,window.s4ToggleAdminFeed=Pt,window.s4ToggleAdminFeedConfig=Nt,window.s4UpdateAdminFeedField=Ot,window.s4TestAdminFeed=_t,window.s4ToggleDispatcherConfig=Ut,window.s4UpdateDispatcherField=It,window.s4TestDispatcher=Ht,window.s4SaveSecret=jt,window.s4SaveSesSecrets=Rt,window.s4ClearSecret=Kt,window.s4DiscardAll=zt,window.s4SaveAll=Wt,window.s4RetryLoadSlice=dt,window.s4OpenUsersAccessPolicy=Vt);export{pt as bindSettings4ScreenDelegation,Q as closeSettingsHelpPopover,Ts as getDirtySettingsLabels,As as getDirtySettingsSlices,Ss as hasUnsavedSettingsChanges,fe as load4ScreenSettings,Fe as openSettingsHelpPopover,S as render4ScreenSettings,Ft as s4ApplyPosturePreset,Kt as s4ClearSecret,zt as s4DiscardAll,Vt as s4OpenUsersAccessPolicy,dt as s4RetryLoadSlice,Wt as s4SaveAll,jt as s4SaveSecret,ks as s4SaveSecretBatch,Rt as s4SaveSesSecrets,yt as s4SetCategoryDefaultLevel,$t as s4SetEventOverride,mt as s4SetFeedDefaultLevel,gt as s4SetFilter,ht as s4SetSearch,xt as s4SetSnooze,ut as s4SwitchTab,_t as s4TestAdminFeed,Lt as s4TestContactMethod,Ht as s4TestDispatcher,Pt as s4ToggleAdminFeed,Nt as s4ToggleAdminFeedConfig,bt as s4ToggleAllFeeds,Et as s4ToggleContactLevel,Ut as s4ToggleDispatcherConfig,vt as s4ToggleExpandFeed,kt as s4ToggleQuietBypass,ft as s4ToggleUserFeed,Ot as s4UpdateAdminFeedField,Ct as s4UpdateAllClear,Mt as s4UpdateAllClearPerLevel,Dt as s4UpdateContactField,It as s4UpdateDispatcherField,wt as s4UpdateLifecycleRule,Tt as s4UpdateQuietHours,At as s4UpdateSimpleField,Ie as s4UpdateThreshold,St as s4UpdateTierField};
