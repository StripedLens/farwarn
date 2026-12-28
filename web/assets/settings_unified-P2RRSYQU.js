// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{b as de,e as I,f as B}from"./chunk-2F4WXOHH.js";import{a as we,b as L}from"./chunk-PBTIF2V2.js";import{a as q,aa as N,q as ce,u as c,w as T}from"./chunk-7GMZJDR7.js";var Se=Object.freeze({alert:'<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',weather:'<path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.95 12.65a4 4 0 0 0-5.93-4.13"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/>',tornado:'<path d="M21 4H3"/><path d="M18 8H6"/><path d="M19 12H9"/><path d="M16 16h-6"/><path d="M11 20H9"/>',storm:'<path d="M6 16.33A6 6 0 0 1 7 4.5h.79a7 7 0 0 1 12.95 4A4.5 4.5 0 0 1 18.5 16.4"/><path d="m13 11-4 6h6l-4 6"/>',hurricane:'<circle cx="12" cy="12" r="3"/><path d="M20 3c-3-1-9-1.5-12.5 2.5C4.5 9 4.7 14 8 17"/><path d="M4 21c3 1 9 1.5 12.5-2.5 3-3.5 2.8-8.5-.5-11.5"/>',flood:'<path d="M20 15.2A4.5 4.5 0 0 0 17.5 7h-1.8A7 7 0 1 0 4 13.9"/><path d="M8 15v3"/><path d="M12 13v5"/><path d="M16 15v3"/><path d="M5 22h14"/>',snowflake:'<path d="M12 2v20"/><path d="m4 7 16 10"/><path d="m20 7-16 10"/><path d="m9 4 3 3 3-3"/><path d="m9 20 3-3 3 3"/>',ice:'<path d="M3 4h18"/><path d="M5 4l2 9 2-9"/><path d="m10 4 2 16 2-16"/><path d="m15 4 2 11 2-11"/>',flame:'<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',wind:'<path d="M9.59 4.59A2 2 0 1 1 11 8H2"/><path d="M12.59 19.41A2 2 0 1 0 14 16H2"/><path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',fog:'<path d="M4 14.9A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.24"/><path d="M16 17H7"/><path d="M17 21H9"/>',waves:'<path d="M2 7c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 12c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 17c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/>',earthquake:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',air:'<circle cx="7" cy="8" r="3"/><circle cx="16" cy="6" r="2"/><circle cx="17" cy="15" r="4"/><circle cx="7" cy="17" r="2"/>',solar:'<circle cx="8" cy="12" r="4"/><path d="M8 3v2"/><path d="M8 19v2"/><path d="M15 6c2 4 2 8 0 12"/><path d="M19 4c3 5 3 11 0 16"/>',publicAlert:'<path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',news:'<path d="M4 4h13v16H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v9a2 2 0 0 1-2 2h-1"/><path d="M8 8h5"/><path d="M8 12h5"/><path d="M8 16h5"/>'});function J(e,t=16){return`<svg class="s4-hazard-icon" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Se[e]||Se.alert}</svg>`}var Ke=Object.freeze({nws:"weather",spc:"storm",wpc:"flood",nhc:"hurricane",usgs:"earthquake",tsunami:"waves",nifc:"flame",airnow:"air",space:"solar",ipaws:"publicAlert",gdelt:"news"}),ee=e=>Ke[e]||"alert",ze=Object.freeze({nws_severe:"storm",nws_tropical:"hurricane",nws_flood:"flood",nws_winter:"snowflake",nws_fire_wind:"flame",nws_marine_other:"waves"}),pe=(e,t)=>ze[e.id]||ee(t),We=Object.freeze({nws_tropical:[{label:"Hurricane",icon:"hurricane",events:["Hurricane Warning","Hurricane Watch"]},{label:"Tropical storm",icon:"storm",events:["Tropical Storm Warning","Tropical Storm Watch"]},{label:"Storm surge",icon:"waves",events:["Storm Surge Warning"]}],nws_flood:[{label:"Flash flood",icon:"flood",events:["Flash Flood Emergency","Flash Flood Warning","Flash Flood Watch"]},{label:"River & area flooding",icon:"waves",events:["Flood Warning","Flood Advisory"]}],nws_severe:[{label:"Tornado",icon:"tornado",events:["Tornado Emergency","Tornado Warning","Tornado Watch"]},{label:"Thunderstorm & wind",icon:"storm",events:["Severe Thunderstorm Warning","Severe Thunderstorm Watch","Extreme Wind Warning"]},{label:"Dust & other",icon:"alert",events:["Dust Storm Warning","Special Weather Statement"]}],nws_winter:[{label:"Snow & blizzard",icon:"snowflake",events:["Blizzard Warning","Winter Storm Warning","Winter Weather Advisory"]},{label:"Ice & freeze",icon:"ice",events:["Ice Storm Warning","Freeze Warning"]}],nws_fire_wind:[{label:"Fire",icon:"flame",events:["Red Flag Warning"]},{label:"Wind",icon:"wind",events:["High Wind Warning","Wind Advisory","Lake Wind Advisory"]},{label:"Heat",icon:"sun",events:["Excessive Heat Warning"]}],nws_marine_other:[{label:"Marine",icon:"waves",events:["Special Marine Warning"]},{label:"Fog",icon:"fog",events:["Dense Fog Advisory"]}]});function ue(e,t){let a=e.events||[],n=We[e.id];if(!n)return[{label:e.label,icon:pe(e,t),events:a}];let i=new Set(a),r=n.map(({label:h,icon:u,events:d})=>{let o=a.filter(f=>d.includes(String(f.key).replace(/^nws:/,"")));for(let f of o)i.delete(f);return{label:h,icon:u,events:o}});return r.push({label:"Other",icon:"alert",events:[...i]}),r.filter(h=>h.events.length>0)}var _=Object.freeze({critical:{label:L.critical.label,color:L.critical.color,cls:L.critical.settingsCls},urgent:{label:L.urgent.label,color:L.urgent.color,cls:L.urgent.settingsCls},standard:{label:L.standard.label,color:L.standard.color,cls:L.standard.settingsCls},subtle:{label:L.subtle.label,color:L.subtle.color,cls:L.subtle.settingsCls},off:{label:"Off",color:"var(--urgency-off)",cls:"s4-lvl-off"}}),Q=[...we],Ve=Object.freeze([{id:"eas_attention",label:"Attention Tone"},{id:"klaxon_pulse",label:"Pulsing Tone"},{id:"high_low_siren",label:"High-Low Tone"},{id:"classic_bell",label:"Classic Bell"},{id:"urgent_triad",label:"Ascending Triad"},{id:"double_ping",label:"Double Ping"},{id:"radar_blip",label:"Radar Ping"},{id:"soft_chime",label:"Soft Chime"},{id:"none",label:"Silent (No Sound)"}]);function P({id:e,title:t,description:a,helpText:n=""}){return!t||!a?"":`<button type="button" class="s4-help-trigger" data-action="s4-toggle-help" data-help-id="${c(e||t)}" data-help-title="${c(t)}" data-help-desc="${c(a)}" data-help-extra="${c(n)}" aria-expanded="false" aria-controls="s4-help-popover" aria-label="Help: ${c(t)}">i</button>`}function z(e,t){return`<section class="s4-section">${t&&e[t]!==void 0?e[t]:Object.values(e).join("")}</section>`}function ve(e){let t=`Polled every ${e.cadenceMinutes} minutes.`,a=String(e.helpText||"");return`${/polled every/i.test(a)?a:`${a} ${t}`.trim()} Feed ID: ${e.id}.`}var Ae='<svg class="s4-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',ke=[...Q,"off"];function te(e){return ke.map(t=>`<option value="${t}" ${e===t?"selected":""}>${_[t].label}</option>`).join("")}var fe=Object.freeze({critical_24x7:{label:"High-Alert (24/7)",bypassLevels:["critical","urgent"],allClearDefault:"standard",categoryDefaults:{nws_severe:"critical",nws_tropical:"critical",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"urgent",nws_marine_other:"standard",spc:"standard",wpc:"standard",usgs:"urgent",nifc:"urgent",nhc:"critical",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical",gdelt:"subtle"}},balanced:{label:"Balanced",bypassLevels:["critical"],allClearDefault:"subtle",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"standard",nws_marine_other:"subtle",spc:"subtle",wpc:"subtle",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical",gdelt:"subtle"}},emergency_only:{label:"Critical Only",bypassLevels:["critical"],allClearDefault:"off",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"standard",nws_winter:"off",nws_fire_wind:"off",nws_marine_other:"off",spc:"off",wpc:"off",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"off",space:"off",ipaws:"critical",gdelt:"off"}}}),K=null;function Te(e="double_ping"){if(e==="none"){T("Notice level is silent (no audio preview).");return}try{let t=window.AudioContext||window.webkitAudioContext;if(!t)return;K||(K=new t);let a=K.createOscillator(),n=K.createGain();a.connect(n),n.connect(K.destination);let i={eas_attention:[853,"square",.35],klaxon_pulse:[660,"sawtooth",.3],high_low_siren:[740,"triangle",.3],classic_bell:[980,"sine",.25],urgent_triad:[660,"triangle",.25],double_ping:[523,"sine",.2],radar_blip:[784,"sine",.18],soft_chime:[440,"sine",.16]},[r,h,u]=i[e]||[523,"sine",.2];a.type=h,a.frequency.value=r,n.gain.setValueAtTime(.08,K.currentTime),n.gain.exponentialRampToValueAtTime(.001,K.currentTime+u),a.start(),a.stop(K.currentTime+u)}catch{T("Audio preview unavailable in this browser.")}}function qe(e={}){let t=(u,d)=>{let o=String(u||d).match(/^(\d{1,2}):(\d{2})$/);return o?Math.min(100,Math.max(0,(Number(o[1])*60+Number(o[2]))/1440*100)):0},a=e.enabled!==!1,n=t(e.startTime,"20:00"),i=t(e.endTime,"08:00");return`
    <div class="s4-qh-track" aria-label="24-hour quiet hours timeline">
      ${(a?n>i?[[n,100-n],[0,i]]:[[n,Math.max(0,i-n)]]:[]).map(([u,d])=>`<div class="s4-qh-band" style="left:${u.toFixed(2)}%;width:${d.toFixed(2)}%;"></div>`).join("")}
    </div>
    <div class="s4-qh-axis">
      <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span>
    </div>
  `}var he=Object.freeze([{value:"America/New_York",label:"America/New_York (ET)"},{value:"America/Chicago",label:"America/Chicago (CT)"},{value:"America/Denver",label:"America/Denver (MT)"},{value:"America/Phoenix",label:"America/Phoenix (MST)"},{value:"America/Los_Angeles",label:"America/Los_Angeles (PT)"},{value:"America/Anchorage",label:"America/Anchorage (AKT)"},{value:"America/Adak",label:"America/Adak (HST/HDT)"},{value:"Pacific/Honolulu",label:"Pacific/Honolulu (HST)"},{value:"America/Puerto_Rico",label:"America/Puerto_Rico (AST)"},{value:"UTC",label:"UTC"},{value:"Europe/London",label:"Europe/London (GMT/BST)"},{value:"Europe/Berlin",label:"Europe/Berlin (CET)"},{value:"Asia/Tokyo",label:"Asia/Tokyo (JST)"},{value:"Australia/Sydney",label:"Australia/Sydney (AET)"}]);function ie(e,t,a={}){let n=e?.id||t.id;return a?.[n]?a[n]:n==="wpc"&&a?.wpc_ero?a.wpc_ero:e?.defaultLevel||t.defaultLevel||"standard"}function Je(e,t={}){let a=Array.isArray(e.categories)&&e.categories.length>0?e.categories:null;if(!a){let r=t?.[e.id]||(e.id==="wpc"?t?.wpc_ero:null)||e.defaultLevel||"standard";return{level:r,isMixed:!1,categoryLevels:[r]}}let n=a.map(r=>ie(r,e,t));return new Set(n).size>1?{level:"mixed",isMixed:!0,categoryLevels:n}:{level:n[0],isMixed:!1,categoryLevels:n}}function Qe(e){let t=new Set;for(let a of e.categories||[])for(let n of a.events||[])n?.key&&t.add(n.key);return t}function Ce(e,t={}){let a=Qe(e),n=Object.entries(t||{});return a.size>0?n.filter(([i])=>a.has(i)?!0:e.id==="wpc"&&i.startsWith("wpc_ero:")?a.has(`wpc:${i.slice(8)}`):!1):n.filter(([i])=>i.startsWith(`${e.id}:`))}var ge=e=>`${e} alert${e===1?"":"s"}`;function Ge(e,t,a){let n=a;for(let u of e.path.split("."))n=n?.[u];n===void 0&&(n=e.default);let i=`s4-thresh-${t.id}-${e.key}`.replace(/[^a-zA-Z0-9_-]/g,"_"),r=P({id:`thresh:${t.id}:${e.key}`,title:e.plainLabel||e.label,description:e.description||`Configures ${e.label} for ${t.label}.`,helpText:e.helpText||""});if(e.type==="boolean")return`
      <div class="s4-param-row">
        <label class="s4-check" for="${i}">
          <input type="checkbox" id="${i}" ${n?"checked":""} data-action="s4-update-threshold-bool" data-threshold-path="${c(e.path)}">
          <span>${c(e.label)}</span>
        </label>
        ${r}
      </div>
    `;let h=e.type==="select"?`<select id="${i}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${c(e.path)}">
          ${(e.options||[]).map(u=>`<option value="${c(u.value)}" ${String(n)===String(u.value)?"selected":""}>${c(u.label)}</option>`).join("")}
        </select>`:`<input type="number" id="${i}" class="s4-mono-input" min="${e.min}" max="${e.max}" step="${e.step}" value="${c(n)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${c(e.path)}">`;return`
    <div class="s4-param-row s4-field">
      <div class="s4-field-label-row">
        <label for="${i}">${c(e.label)}${e.type!=="select"&&e.unit?` (${c(e.unit)})`:""}</label>
        ${r}
      </div>
      ${h}
    </div>
  `}function Ye(e,t,a,n,i){let r=n.eventOverrides?.[e.key]||"",h=_[r||a]||_.standard,u=i?.notificationRules?.[e.key]||{},d=(o,f,g,$)=>`
    <label class="s4-check" title="${g}">
      <input type="checkbox" ${u[o]===void 0||u[o]?"checked":""} aria-label="${$} ${c(e.label)}" data-action="s4-update-lifecycle" data-event-key="${c(e.key)}" data-lifecycle-field="${o}"> ${f}
    </label>`;return`
    <div class="s4-event-row ${r==="off"?"is-muted":""}">
      <div class="s4-event-name-wrap">
        <span class="s4-event-name">${c(e.label)}</span>
        ${P({id:`event:${e.key}`,title:e.plainLabel||e.label,description:e.description||`${e.label} alerts from ${t.label}.`,helpText:e.helpText||""})}
      </div>
      <div class="s4-event-controls">
        ${d("extended","Updates","Notify when this alert is updated or extended","Notify on updates for")}
        ${d("ended","Ended","Notify when this alert ends (All-Clear)","Notify when ended for")}
        <select class="s4-level-select ${h.cls}" aria-label="Alert level for ${c(e.label)}" data-action="s4-set-event-override" data-event-key="${c(e.key)}">
          <option value="" ${r?"":"selected"}>Inherit (${_[a]?.label||"Standard"})</option>
          ${te(r)}
        </select>
      </div>
    </div>
  `}function Ze(e,{q:t,filterLevel:a,profile:n}){let i=(...g)=>g.some($=>$&&String($).toLowerCase().includes(t)),r=new Map(Ce(e,n.eventOverrides)),h=(g,$)=>a==="all"||(a==="customized"?$:g===a),u=(e.categories?.length?e.categories:[{id:e.id,label:e.label,events:[]}]).map(g=>{let $=ie(g,e,n.categoryDefaults),E=ue(g,e.id).flatMap(v=>v.events.map(l=>({ev:l,named:!!t&&i(l.label,l.plainLabel,v.label)}))),A=E.filter(({ev:v})=>{let l=r.get(v.key)||r.get(String(v.key).replace(/^wpc:/,"wpc_ero:"));return h(l||$,!!l)}),x=E.length>0?A.length>0:h($,r.size>0);return{cat:g,passes:x,allowed:A,named:A.filter(v=>v.named),catNamed:!!t&&i(g.label)}}),d=(g,$)=>new Map(g.map(E=>[E.cat.id,new Set($(E).map(({ev:A})=>A.key))])),o=u.filter(g=>g.passes);if(o.length===0)return null;if(!t)return{shown:d(o,g=>g.allowed),open:!0};let f=o.filter(g=>g.named.length>0||g.catNamed);return f.length>0?{shown:d(f,g=>g.named.length>0?g.named:g.allowed),open:!0}:i(e.label,e.plainLabel,e.id)?{shown:d(o,g=>g.allowed),open:!1}:null}function be({userAlerts:e,catalog:t,feedStatus:a,search:n="",filterLevel:i="all",expandedFeedIds:r=new Set,narrowToggledIds:h=new Set}){let u=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},d=n.trim().toLowerCase(),o=!!d||i!=="all",f=(l,y)=>o?y.open!==h.has(l):r.has(l),g=(t||[]).filter(l=>e?.feeds?.[l.id]?.enabled!==!1&&a?.[l.id]?.enabled!==!1).length,$=(l,y,m)=>{let S=ie(l,y,u.categoryDefaults);return ue(l,y.id).map(C=>{let p=m?C.events.filter(D=>m.has(D.key)):C.events;return p.length===0?"":`
          ${C.label?`<h5 class="s4-hazard-title">${J(C.icon)}<span>${c(C.label)}</span></h5>`:""}
          <div class="s4-event-list">${p.map(D=>Ye(D,y,S,u,e)).join("")}</div>
        `}).join("")},E=(l,y,m)=>{let S=`cat:${l.id}`,C=f(S,m),p=(l.events||[]).length,D=m?.shown.get(l.id),U=ie(l,y,u.categoryDefaults),b=(l.events||[]).filter(F=>u.eventOverrides?.[F.key]).length,O=D&&D.size<p?`${D.size} of ${ge(p)}`:ge(p);return`
      <div class="s4-category ${C?"is-expanded":""}" data-category-id="${c(l.id)}">
        <div class="s4-category-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${c(S)}" aria-expanded="${C}">
            ${Ae}${J(pe(l,y.id))}
            <span class="s4-expand-text"><span class="s4-category-name">${c(l.label)}</span>
            <span class="s4-muted-inline">${O}${b>0?` \xB7 ${b} custom`:""}</span></span>
          </button>
          <select class="s4-level-select ${(_[U]||_.standard).cls}" aria-label="Default level for ${c(l.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${c(l.id)}">
            ${te(U)}
          </select>
        </div>
        ${C?`<div class="s4-category-body">${$(l,y,D)}</div>`:""}
      </div>
    `},A=({feed:l,narrowed:y})=>{let m=a?.[l.id]?.enabled===!1,S=e?.feeds?.[l.id]?.enabled!==!1,{level:C,isMixed:p}=Je(l,u.categoryDefaults),D=p?{label:"Mixed",cls:"s4-lvl-mixed"}:_[C]||_.standard,U=f(l.id,y),b=Ce(l,u.eventOverrides).length,O=(l.categories||[]).filter(j=>!y||y.shown.has(j.id)),F=(l.categories||[]).reduce((j,V)=>j+(V.events||[]).length,0),R=[F>0?ge(F):"",b>0?`${b} custom`:""].filter(Boolean),X=l.thresholds||[],W="";if(U){let j=(l.categories||[]).length>1?O.map(H=>E(H,l,y)).join(""):O.map(H=>$(H,l,y?.shown.get(H.id))).join(""),V=X.length>0?`
        <div class="s4-detection">
          <h5 class="s4-block-heading">Detection settings</h5>
          <div class="s4-param-grid">${X.map(H=>Ge(H,l,e)).join("")}</div>
        </div>`:"";W=`
        <div class="s4-feed-expand">
          ${j.trim()||V?j+V:`<div class="s4-muted-note">Every alert from this feed uses its ${D.label} level.</div>`}
        </div>`}return`
      <div class="s4-feed-row ${!S||m?"is-off":""} ${U?"is-expanded":""}" data-feed-id="${c(l.id)}">
        <div class="s4-feed-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${c(l.id)}" aria-expanded="${U}">
            ${Ae}${J(ee(l.id),18)}
            <span class="s4-expand-text"><span class="s4-feed-name">${c(l.label)}</span>
            ${R.length>0?`<span class="s4-muted-inline">${R.join(" \xB7 ")}</span>`:""}
            ${m?'<span class="s4-warn-pill">Feed off</span>':""}</span>
          </button>
          <div class="s4-feed-controls">
            ${P({id:`feed:${l.id}`,title:l.plainLabel||l.label,description:l.description||`${l.label} location alerts checked every ${l.cadenceMinutes} minutes.`,helpText:ve(l)})}
            <select class="s4-level-select ${D.cls}" aria-label="Default level for ${c(l.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${c(l.id)}">
              ${p?'<option value="mixed" selected disabled>Mixed</option>':""}
              ${te(p?"":C)}
            </select>
            <label class="switch-toggle" title="Enable ${c(l.label)}">
              <input type="checkbox" aria-label="Enable ${c(l.label)}" ${S?"checked":""} data-change-action="s4ToggleUserFeed" data-action-arg="${c(l.id)}">
              <span class="switch-slider"></span>
            </label>
          </div>
        </div>
        ${W}
      </div>
    `},x=(t||[]).map(l=>({feed:l,narrowed:o?Ze(l,{q:d,filterLevel:i,profile:u}):null})).filter(({narrowed:l})=>!o||l);return{html:x.map(A).join("")||'<div class="s4-muted-note">No alerts match. Clear the search or choose All.</div>',filteredCount:x.length,activeFeedCount:g}}function xe({userAlerts:e,catalog:t,soundCatalog:a=null,feedStatus:n,search:i="",filterLevel:r="all",expandedFeedIds:h=new Set,narrowToggledIds:u=new Set,subPage:d=null}){let o=Array.isArray(a)&&a.length>0?a:Ve,f=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},g=e?.quietHours||{enabled:!0,startTime:"20:00",endTime:"08:00",bypassLevels:["critical"]},$=e?.timeZone||"America/New_York",E=he.some(b=>b.value===$)?he:[{value:$,label:$},...he],A=e?.allClear||{mode:"uniform",defaultLevel:"subtle",perLevel:{}},x=e?.snooze||{untilIso:null,criticalBypass:!0},v=x.untilIso&&new Date(x.untilIso).getTime()>Date.now(),l=`
    <div class="s4-level-editor">
      ${Q.map(b=>{let O=_[b],F=f.tiers?.[b]||{};return`
          <div class="s4-tier-card" data-level="${b}">
            <div class="s4-tier-head">
              <span class="s4-summary-pill ${O.cls}">
                <span class="s4-level-dot ${O.cls}"></span>
                ${O.label}
              </span>
              <button type="button" class="s4-btn-ghost" data-action="s4-preview-tone" data-sound-id="${c(F.soundId||"double_ping")}">Preview Sound</button>
            </div>
            <div class="s4-tier-grid">
              <label class="s4-field">
                <span>Delivery Mode</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${b}" data-action-arg2="mode">
                  <option value="alarm" ${F.mode==="alarm"?"selected":""}>Full-Screen Alarm</option>
                  <option value="notification" ${F.mode==="notification"?"selected":""}>Notification Banner</option>
                  <option value="silent" ${F.mode==="silent"?"selected":""}>Silent Shade Only</option>
                </select>
              </label>
              <label class="s4-field">
                <span>Alert Sound</span>
                <select aria-label="${O.label} Alert Sound" data-change-action="s4UpdateTierFieldValue" data-action-arg="${b}" data-action-arg2="soundId">
                  ${o.map(R=>`
                    <option value="${c(R.id)}" ${(F.soundId||"double_ping")===R.id?"selected":""}>${c(R.label)}</option>
                  `).join("")}
                </select>
              </label>
              <label class="s4-field">
                <span>Vibration</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${b}" data-action-arg2="vibrate">
                  <option value="constant" ${F.vibrate==="constant"?"selected":""}>Constant</option>
                  <option value="once" ${F.vibrate==="once"?"selected":""}>Once</option>
                  <option value="none" ${F.vibrate==="none"?"selected":""}>None</option>
                </select>
              </label>
              <label class="s4-field">
                <span data-s4-volume-label="${b}">Volume (${Math.round((F.overrideVolume??.8)*100)}%)</span>
                <input type="range" min="0" max="1" step="0.05" value="${F.overrideVolume??.8}" data-input-action="s4UpdateTierFieldNumber" data-action-arg="${b}" data-action-arg2="overrideVolume">
              </label>
            </div>
            <div class="s4-tier-checks">
              <label class="s4-check"><input type="checkbox" ${F.overrideSilent?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${b}" data-action-arg2="overrideSilent"> Override Silent Mode</label>
              <label class="s4-check"><input type="checkbox" ${F.bypassDnd?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${b}" data-action-arg2="bypassDnd"> Bypass Do Not Disturb</label>
            </div>
          </div>
        `}).join("")}
    </div>
  `,{html:y,filteredCount:m,activeFeedCount:S}=be({userAlerts:e,catalog:t,feedStatus:n,search:i,filterLevel:r,expandedFeedIds:h,narrowToggledIds:u}),C=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-card-head-title">
            <h3>Alert Types (<span data-s4-feed-count>${m}</span>)</h3>
            <span class="s4-muted-inline">${S} active</span>
            ${P({id:"section:alert-feeds",title:"Alert Types",description:"Choose which data feeds monitor your tracked locations and set the notification level for each feed or specific alert type.",helpText:"Updates = notify when an active alert expands or changes. Ended = notify when an alert expires. Map-only layers live in the Map dock."})}
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds" data-s4-expand-all>${h.size>0?"Collapse All":"Expand All"}</button>
            <select class="s4-preset-select" aria-label="Apply alert preset" data-change-action="s4ApplyPosturePreset">
              <option value="">Apply Preset\u2026</option>
              ${Object.entries(fe).map(([b,O])=>`<option value="${b}">${c(O.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types\u2026" value="${c(i)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all",...ke,"customized"].map(b=>`
              <button type="button" class="s4-chip ${r===b?"active":""}" aria-pressed="${r===b}" data-click-action="s4SetFilter" data-action-arg="${b}">${b==="all"?"All":b==="customized"?"Custom":_[b].label}</button>
            `).join("")}
          </div>
        </div>
        <div class="s4-feed-list">${y}</div>
      </div>
  `,p=`
      <div class="s4-card">
        <div class="s4-card-head">
          <h3>Levels &amp; Sounds</h3>
        </div>
        <p class="s4-muted">How each alert level reaches you on your signed-in devices.</p>
        ${l}
      </div>
  `,D=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>Quiet Hours &amp; Snooze</h3>
              ${P({id:"section:quiet-hours",title:"Quiet Hours & Snooze",description:"Reduce overnight or temporary notifications for your tracked locations while letting selected higher-priority levels break through.",helpText:"By default, Critical alerts bypass Quiet Hours."})}
            </div>
            <label class="switch-toggle" title="Enable Quiet Hours">
              <input type="checkbox" aria-label="Enable Quiet Hours" ${g.enabled!==!1?"checked":""} data-change-action="s4UpdateQuietHoursChecked" data-action-arg="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <div class="s4-mt-md">${qe(g)}</div>
          <div class="s4-qh-grid s4-mt-md">
            <label class="s4-field">
              <span>Start</span>
              <input type="time" value="${c(g.startTime||"20:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="startTime">
            </label>
            <label class="s4-field">
              <span>End</span>
              <input type="time" value="${c(g.endTime||"08:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="endTime">
            </label>
            <label class="s4-field">
              <span>Timezone</span>
              <select aria-label="Quiet Hours Timezone" data-change-action="s4UpdateSimpleFieldValue" data-action-arg="timeZone">
                ${E.map(b=>`<option value="${c(b.value)}" ${$===b.value?"selected":""}>${c(b.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="s4-subhead">Levels Allowed to Bypass Quiet Hours</div>
          <div class="s4-tier-checks">
            ${Q.map(b=>`<label class="s4-check"><input type="checkbox" ${(g.bypassLevels||["critical"]).includes(b)?"checked":""} data-change-action="s4ToggleQuietBypass" data-action-arg="${b}"> ${_[b].label}</label>`).join("")}
          </div>
          <div class="s4-subhead">Quick Snooze</div>
          <div class="s4-chips">
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="1">1h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="4">4h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="0">${v?"Clear Snooze":"Off"}</button>
          </div>
          ${v?`<p class="s4-muted s4-mt-xs">Snoozed until ${c(new Date(x.untilIso).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}))}.</p>`:""}
        </div>
  `,U=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>All-Clear Notifications</h3>
              ${P({id:"section:all-clear",title:"All-Clear Notifications",description:"Choose how you are notified when an active alert affecting a tracked location ends or expires.",helpText:"Use Uniform for one shared level, or Customize per level to vary by original alert severity."})}
            </div>
            <select class="s4-level-select" aria-label="All-Clear mode" data-change-action="s4UpdateAllClearValue" data-action-arg="mode">
              <option value="uniform" ${A.mode!=="per_level"?"selected":""}>Same for all levels</option>
              <option value="per_level" ${A.mode==="per_level"?"selected":""}>Customize per level</option>
            </select>
          </div>
          ${A.mode!=="per_level"?`
            <label class="s4-field s4-field-short s4-mt-md">
              <span>All-Clear Level</span>
              <select data-change-action="s4UpdateAllClearValue" data-action-arg="defaultLevel">
                ${te(A.defaultLevel||"subtle")}
              </select>
            </label>
          `:`
            <div class="s4-event-list">
              ${Q.map(b=>`
                <div class="s4-event-row">
                  <span>When a <strong>${_[b].label}</strong> alert ends</span>
                  <select class="s4-level-select" aria-label="All-Clear level when ${_[b].label} alert ends" data-change-action="s4UpdateAllClearPerLevel" data-action-arg="${b}">
                    ${te(A.perLevel?.[b]||A.defaultLevel||"subtle")}
                  </select>
                </div>
              `).join("")}
            </div>
          `}
        </div>
  `;return z({types:C,levels:p,quiet:D,allclear:U},d)}var Xe='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',et='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',tt='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="s4-test-spinner"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';function st(e,t=Date.now()){if(!e)return"";let a=typeof e=="number"?e:Date.parse(e);if(!Number.isFinite(a))return"";let n=Math.max(0,Math.round((t-a)/1e3));if(n<45)return"Checked just now";let i=Math.round(n/60);if(i<60)return`Checked ${i}m ago`;let r=Math.round(i/60);return r<24?`Checked ${r}h ago`:`Checked ${Math.round(r/24)}d ago`}function G(e,t={}){let{isTesting:a=!1,configureAction:n="",configureArg:i="",configureLabel:r="Configure"}=t;if(a)return`
      <div class="s4-test-strip is-testing" role="status" aria-live="polite">
        <span class="s4-test-strip-icon">${tt}</span>
        <div class="s4-test-strip-body">
          <span class="s4-test-strip-label">Testing\u2026</span>
          <span class="s4-test-strip-sep">\xB7</span>
          <span class="s4-test-strip-msg">Verifying live connectivity</span>
        </div>
      </div>
    `;if(!e||typeof e!="object")return"";let h=!!e.success,u=Number.isFinite(Number(e.latencyMs))?`${Math.max(0,Math.round(Number(e.latencyMs)))} ms`:"",d=String(e.message||e.error||(h?"Connection verified.":"Test failed.")),o=st(e.checkedAt),f=[];u&&f.push(`<span class="s4-test-strip-latency">${c(u)}</span>`),f.push(`<span class="s4-test-strip-msg">${c(d)}</span>`),o&&f.push(`<span class="s4-test-strip-time">${c(o)}</span>`);let g=!h&&n&&i?`<button type="button" class="s4-test-strip-action" data-click-action="${c(n)}" data-action-arg="${c(i)}">${c(r)}</button>`:"";return`
    <div class="s4-test-strip ${h?"is-pass":"is-fail"}" role="${h?"status":"alert"}" aria-live="polite">
      <span class="s4-test-strip-icon">${h?Xe:et}</span>
      <div class="s4-test-strip-body">
        <span class="s4-test-strip-label">${h?"Passed":"Failed"}</span>
        <span class="s4-test-strip-sep">\xB7</span>
        ${f.join('<span class="s4-test-strip-sep">\xB7</span>')}
      </div>
      ${g}
    </div>
  `}var at=[{id:"email",label:"Email",placeholder:"you@company.com, ops@agency.gov"},{id:"telegram",label:"Telegram",placeholder:"-100123456789"},{id:"whatsapp",label:"WhatsApp",placeholder:"+15551234567"},{id:"signal",label:"Signal",placeholder:"+15559876543"}],nt=[{tier:"critical",text:`${L.critical.label} \xB7 Attention Tone`},{tier:"urgent",text:`${L.urgent.label} \xB7 Heads-Up`},{tier:"standard",text:`${L.standard.label} \xB7 Double Ping`},{tier:"subtle",text:`${L.subtle.label} \xB7 Silent Shade`}],se=Object.freeze({smartphone:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',tune:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>',desktop:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',web:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'});function it(e){let t=String(e||"").toLowerCase();return t.includes("win")||t.includes("mac")||t.includes("linux")||t.includes("desktop")?se.desktop:t.includes("web")||t.includes("browser")||t.includes("chrome")?se.web:se.smartphone}function rt(e){let t=e?.lastSeen||e?.updatedAt||e?.lastSeenIso;if(!t)return e?.platform?`${e.platform} \xB7 registered`:"Active session";let a=typeof t=="number"?t:Date.parse(t);if(!Number.isFinite(a))return String(t);let n=Math.max(0,Math.round((Date.now()-a)/6e4));if(n<1)return"Last seen just now";if(n<60)return`Last seen ${n}m ago`;let i=Math.round(n/60);return i<24?`Last seen ${i}h ago`:`Last seen ${Math.round(i/24)}d ago`}function Ee({userContacts:e,dispatcherAvailability:t={},isAdmin:a=!1,displayRollup:n=!0,testResults:i={},testingKeys:r=new Set,subPage:h=null}){let u=Array.isArray(e?.devices)?e.devices:[],d=!!t?.push?.configured,o=v=>G(i?.[`contact:${v}`]||null,{isTesting:!!r?.has?.(`contact:${v}`)}),f=v=>!!r?.has?.(`contact:${v}`),g=u.length>0?u.map(v=>`
        <div class="s4-device-row">
          <div class="s4-device-info">
            <span class="s4-device-platform-icon">${it(v.platform)}</span>
            <div class="s4-device-text">
              <strong class="s4-device-name">${c(v.deviceName||"Connected Device")}${v.platform?` \xB7 ${c(v.platform)}`:""}</strong>
              <span class="s4-device-seen">${c(rt(v))}</span>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <span class="s4-status-pill ${d?"ok":"warn"}">${d?"Ready":"Push Needs Setup"}</span>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push">Test</button>
          </div>
        </div>
      `).join(""):'<div class="s4-device-empty">No mobile devices registered yet. Sign in on the Android, iOS, or Windows app to link a device automatically.</div>',$=at.map(v=>{let l=t?.[v.id]||{enabled:!1,configured:!1},y=e?.[v.id]||{enabled:!1,destination:"",levels:["critical","urgent"]};return l.enabled?`
      <article class="s4-list-row">
        <div class="s4-method-body">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h4>${c(v.label)}</h4>
              <span class="s4-status-pill ${l.configured?"ok":"warn"}">${l.configured?"Ready":"Needs Config"}</span>
            </div>
            <label class="switch-toggle" title="Enable ${c(v.label)} notifications">
              <input type="checkbox" aria-label="Enable ${c(v.label)} notifications" ${y.enabled?"checked":""} data-change-action="s4UpdateContactFieldChecked" data-action-arg="${v.id}" data-action-arg2="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <label class="s4-field">
            <span>Destination</span>
            <input type="text" class="s4-input-mono" aria-label="${c(v.label)} destination" placeholder="${c(v.placeholder)}" value="${c(y.destination||"")}" data-change-action="s4UpdateContactFieldValue" data-action-arg="${v.id}" data-action-arg2="destination">
          </label>
          <div class="s4-subhead">Send these alert levels</div>
          <div class="s4-tier-checks">
            ${Q.map(m=>`
                <label class="s4-check">
                  <input type="checkbox" ${Array.isArray(y.levels)&&y.levels.includes(m)?"checked":""} data-change-action="s4ToggleContactLevel" data-action-arg="${v.id}" data-action-arg2="${m}">
                  <span class="s4-level-dot s4-dot-${m}"></span>
                  ${_[m].label}
                </label>
              `).join("")}
          </div>
        </div>
        ${o(v.id)}
        <footer class="s4-card-footer">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="${v.id}" ${f(v.id)?"disabled":""}>${f(v.id)?"Testing\u2026":"Send Test"}</button>
        </footer>
      </article>
    `:`
        <article class="s4-list-row is-off">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h4>${c(v.label)}</h4>
              <span class="s4-subtle-pill">Disabled by admin</span>
            </div>
            ${a?'<button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4SwitchTab" data-action-arg="dispatchers" data-action-arg2="gateways">Configure in Dispatchers \u2192</button>':""}
          </div>
        </article>
      `}).join(""),E=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${se.smartphone}</span>
            <div>
              <div class="s4-inline-title">
                <h3>Connected App</h3>
                <span class="s4-always-on-pill">Always On</span>
                ${P({id:"section:connected-app",title:"Connected App",description:"Alerts matching your rules are always sent via Mobile Push to devices signed into your account.",helpText:"Use Device Notification Settings on your phone to customize sound and Do Not Disturb behavior."})}
              </div>
              <p class="s4-muted">Primary push delivery to your signed-in devices. Cannot be switched off.</p>
            </div>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-icon-text" data-click-action="s4SwitchTab" data-action-arg="alerts" data-action-arg2="levels">
            ${se.tune}
            <span>Device Notification Settings</span>
          </button>
        </div>

        <div class="s4-os-channels-strip">
          <span class="s4-os-channels-label">4 Local OS Channels:</span>
          <div class="s4-os-channels-pills">
            ${nt.map(v=>`<span class="s4-tier-pill s4-tier-pill-${v.tier}">${c(v.text)}</span>`).join("")}
          </div>
        </div>

        <div class="s4-device-table">${g}</div>

        ${o("push")}

        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push" ${f("push")?"disabled":""}>${f("push")?"Testing\u2026":"Test Connected App"}</button>
        </div>
      </div>
  `,A=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h3>Monitored Places</h3>
              ${P({id:"section:monitored-places",title:"Monitored Places Display Rollup",description:"Controls whether notifications summarize a fully impacted location group under one group name instead of listing every site individually.",helpText:"Display grouping only \u2014 every tracked location continues to be monitored."})}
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
          <h3>Other Contact Methods</h3>
          ${P({id:"section:external-contacts",title:"Other Contact Methods",description:"Forward matching location alerts to Email, Telegram, WhatsApp, or Signal based on the alert levels you choose.",helpText:"Each method must be enabled by an administrator in Dispatchers before you can activate it."})}
        </div>
        <p class="s4-muted">Optional. Also send matching alerts by email or messaging app.</p>
        <div class="s4-row-list">${$}</div>
      </div>
  `;return z({app:E,places:A,methods:x},h)}var lt='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';function ae(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function me(e,t){return t?.configured?t.source==="env"?`<span class="s4-secret-status is-ok">${c(e)}: Configured via environment</span>`:`<span class="s4-secret-status is-ok">${c(e)}: Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>`:`<span class="s4-secret-status is-missing">${c(e)}: Not configured</span>`}function Fe({systemDispatchers:e,expandedDispatcherId:t=null,testResults:a={},testingKeys:n=new Set,pendingMutations:i=new Set,fieldErrors:r={},subPage:h=null}){let u=e||{},d=u.push||{configured:!1,serviceAccount:{}},o=u.email||{enabled:!1,provider:"ses",configured:!1},f=u.telegram||{enabled:!1,configured:!1},g=u.whatsapp||{enabled:!1,configured:!1},$=u.signal||{enabled:!1,configured:!1},E=p=>G(a?.[`dispatcher:${p}`]||null,{isTesting:!!n?.has?.(`dispatcher:${p}`),configureAction:"s4ToggleDispatcherConfig",configureArg:p,configureLabel:"Configure"}),A=p=>!!n?.has?.(`dispatcher:${p}`),x=p=>!!i?.has?.(`save:dispatcher:${p}`),v=p=>!!i?.has?.(`clear:dispatcher:${p}`),l=p=>x(p)||v(p),y=o.provider==="ses"?o.sesSecret:o.provider==="smtp"?o.smtpPass:o[`${o.provider}Key`],m=`
      ${d.configured?"":'<div class="s4-banner-warn">Mobile Push credentials are not configured. Background mobile push notifications will not be delivered until configured below.</div>'}

      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${lt}</span>
            <div>
              <div class="s4-inline-title">
                <h3>Connected App / Mobile Push</h3>
                <span class="s4-always-on-pill">Always On${d.configured?" \xB7 Ready":""}</span>
                ${d.configured?"":'<span class="s4-status-pill warn">Needs Config</span>'}
                ${P({id:"dispatcher:push",title:"Connected App / Mobile Push",description:"Delivers real-time location alerts directly to signed-in mobile devices using your write-only push service account credentials.",helpText:"Credentials are stored write-only and never displayed again after saving."})}
              </div>
              <p class="s4-muted">Mobile Push service account credentials (write-only).</p>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="push" ${A("push")?"disabled":""}>${A("push")?"Testing\u2026":"Send Test"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact ${t==="push"?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${t==="push"?"Close":"Configure"}</button>
          </div>
        </div>

        ${E("push")}

        <div class="s4-secret-inline-bar">
          ${me("Service Account JSON",d.serviceAccount)}
          <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${d.serviceAccount?.configured?"Replace":"Add Key"}</button>
        </div>

        ${t==="push"?`
          <div class="s4-endpoint-drawer">
            <div class="s4-secret-row">
              <label for="s4-secret-fcm">Mobile Push Service Account JSON</label>
              ${ae(d.serviceAccount)}
            </div>
            <textarea id="s4-secret-fcm" aria-label="Mobile Push Service Account JSON" rows="3" placeholder="Paste service account JSON to replace" class="s4-textarea ${r["s4-secret-fcm"]?"field-invalid":""}" ${I("s4-secret-fcm",r["s4-secret-fcm"])}></textarea>
            ${B("s4-secret-fcm",r["s4-secret-fcm"])}
            <div class="s4-row-actions">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" data-action-arg3="s4-secret-fcm" ${l("push.serviceAccount")?"disabled":""}>${x("push.serviceAccount")?"Saving\u2026":"Save Key"}</button>
              ${d.serviceAccount?.configured?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" ${l("push.serviceAccount")?"disabled":""}>${v("push.serviceAccount")?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
          </div>
        `:""}
      </div>

  `,S=`
      <div class="s4-card">
        <h3>Email &amp; Messaging Gateways</h3>
        <p class="s4-muted">Turn on a gateway here before anyone can choose it under Dispatch.</p>
        <div class="s4-row-list">
        <!-- Email Gateway -->
        <article class="s4-list-row ${o.enabled?"":"is-off"}">
          <div class="s4-method-body">
            <div class="s4-card-head">
              <div class="s4-inline-title">
                <h4>Email Gateway</h4>
                <span class="s4-status-pill ${o.enabled?o.configured?"ok":"warn":"off"}">${o.enabled?o.configured?"Ready":"Needs Config":"Disabled"}</span>
                ${P({id:"dispatcher:email",title:"Email Gateway",description:"Sends matching location alerts to user email addresses using your configured outbound email provider.",helpText:"Supports SES, SMTP, Resend, SendGrid, and Postmark."})}
              </div>
              <label class="switch-toggle" title="Toggle Email Gateway">
                <input type="checkbox" aria-label="Enable Email Gateway" ${o.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="email.enabled">
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="s4-inline-two-col">
              <select aria-label="Email Provider" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.provider">
                ${["ses","smtp","resend","sendgrid","postmark"].map(p=>`<option value="${p}" ${o.provider===p?"selected":""}>${p.toUpperCase()}</option>`).join("")}
              </select>
              <input type="email" class="s4-input-mono" aria-label="From address" value="${c(o.from||"")}" placeholder="alerts@yourdomain.com" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.from">
            </div>

            <div class="s4-secret-inline-bar">
              ${me("Credentials",y)}
              <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${y?.configured?"Replace":"Set Key"}</button>
            </div>

            ${t==="email"?`
              <div class="s4-endpoint-drawer">
                ${o.provider==="ses"?`
                  <label class="s4-field s4-mb-sm">
                    <span>AWS SES Region</span>
                    <select class="s4-input-mono" aria-label="AWS SES Region" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.sesRegion">
                      ${Array.from(new Set([...o.sesRegion?[o.sesRegion]:[],"us-east-1","us-east-2","us-west-2","ca-central-1","eu-west-1","eu-west-2","eu-central-1","ap-south-1","ap-southeast-1","ap-southeast-2","ap-northeast-1"])).map(p=>`<option value="${c(p)}" ${(o.sesRegion||"us-east-1")===p?"selected":""}>${c(p)}</option>`).join("")}
                    </select>
                  </label>
                  <div class="s4-secret-row"><span>AWS Access Key / Secret</span>${ae(o.sesSecret)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-ses-key" aria-label="AWS Access Key ID" class="s4-input-mono ${r["s4-secret-ses-key"]?"field-invalid":""}" ${I("s4-secret-ses-key",r["s4-secret-ses-key"])} placeholder="AWS Access Key ID">
                    <input type="password" id="s4-secret-ses-sec" aria-label="AWS Secret Access Key" class="s4-input-mono ${r["s4-secret-ses-sec"]?"field-invalid":""}" ${I("s4-secret-ses-sec",r["s4-secret-ses-sec"])} placeholder="AWS Secret Access Key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSesSecrets" ${x("email.ses")?"disabled":""}>${x("email.ses")?"Saving\u2026":"Save SES"}</button>
                  </div>
                  ${B("s4-secret-ses-key",r["s4-secret-ses-key"])}
                  ${r["s4-secret-ses-sec"]&&r["s4-secret-ses-sec"]!==r["s4-secret-ses-key"]?B("s4-secret-ses-sec",r["s4-secret-ses-sec"]):r["s4-secret-ses-sec"]?`<span id="s4-secret-ses-sec-error" class="sr-only" data-validation-managed="true">${c(r["s4-secret-ses-sec"])}</span>`:""}
                `:""}
                ${o.provider==="smtp"?`
                  <div class="s4-tier-grid">
                    <label class="s4-field"><span>SMTP Host</span><input type="text" class="s4-input-mono" value="${c(o.smtpHost||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpHost"></label>
                    <label class="s4-field"><span>Port</span><input type="number" class="s4-input-mono" value="${c(o.smtpPort||587)}" data-change-action="s4UpdateDispatcherFieldNumber" data-action-arg="email.smtpPort"></label>
                    <label class="s4-field"><span>Username</span><input type="text" class="s4-input-mono" value="${c(o.smtpUser||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpUser"></label>
                    <label class="s4-field"><span>Password ${ae(o.smtpPass)}</span><input type="password" id="s4-secret-smtp" class="s4-input-mono ${r["s4-secret-smtp"]?"field-invalid":""}" ${I("s4-secret-smtp",r["s4-secret-smtp"])} placeholder="Replace password">${B("s4-secret-smtp",r["s4-secret-smtp"])}</label>
                  </div>
                  <div class="s4-row-actions">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.smtpPass" data-action-arg3="s4-secret-smtp" ${l("email.smtpPass")?"disabled":""}>${x("email.smtpPass")?"Saving\u2026":"Save Key"}</button>
                  </div>
                `:""}
                ${["resend","sendgrid","postmark"].includes(o.provider)?`
                  <div class="s4-secret-row"><label for="s4-secret-${o.provider}">${o.provider.toUpperCase()} API Key</label>${ae(o[`${o.provider}Key`])}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${o.provider}" aria-label="${o.provider.toUpperCase()} API Key" class="s4-input-mono ${r[`s4-secret-${o.provider}`]?"field-invalid":""}" ${I(`s4-secret-${o.provider}`,r[`s4-secret-${o.provider}`])} placeholder="Paste new ${o.provider} key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.${o.provider}Key" data-action-arg3="s4-secret-${o.provider}" ${l(`email.${o.provider}Key`)?"disabled":""}>${x(`email.${o.provider}Key`)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="email.${o.provider}Key" ${l(`email.${o.provider}Key`)?"disabled":""}>${v(`email.${o.provider}Key`)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${B(`s4-secret-${o.provider}`,r[`s4-secret-${o.provider}`])}
                `:""}
              </div>
            `:""}
          </div>

          ${E("email")}

          <footer class="s4-card-footer">
            <button type="button" class="s4-btn-secondary s4-btn-compact ${t==="email"?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${t==="email"?"Close":"Configure"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="email" ${A("email")?"disabled":""}>${A("email")?"Testing\u2026":"Send Test"}</button>
          </footer>
        </article>

        ${[{id:"telegram",label:"Telegram Bot",credLabel:"Bot Token",obj:f,secretField:"telegram.botToken",secretObj:f.botToken,placeholder:"bot123456:ABC..."},{id:"whatsapp",label:"WhatsApp Cloud API",credLabel:"Cloud API Token",obj:g,secretField:"whatsapp.accessToken",secretObj:g.accessToken,placeholder:"Enter Meta Cloud API Token (write-only)\u2026"},{id:"signal",label:"Signal REST Gateway",credLabel:"API Token",obj:$,secretField:"signal.apiToken",secretObj:$.apiToken,placeholder:"Bearer token (optional)"}].map(p=>`
          <article class="s4-list-row ${p.obj.enabled?"":"is-off"}">
            <div class="s4-method-body">
              <div class="s4-card-head">
                <div class="s4-inline-title">
                  <h4>${c(p.label)}</h4>
                  <span class="s4-status-pill ${p.obj.enabled?p.obj.configured?"ok":"warn":"off"}">${p.obj.enabled?p.obj.configured?"Ready":"Needs Config":"Disabled"}</span>
                  ${P({id:`dispatcher:${p.id}`,title:p.label,description:`Enables outbound location alert delivery through ${p.label} when users opt in under Dispatch.`,helpText:"Credentials are stored write-only."})}
                </div>
                <label class="switch-toggle" title="Toggle ${c(p.label)}">
                  <input type="checkbox" aria-label="Enable ${c(p.label)}" ${p.obj.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="${p.id}.enabled">
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div class="s4-secret-inline-bar">
                ${me(p.credLabel,p.secretObj)}
                <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${p.id}">${p.secretObj?.configured?"Replace":"Set Key"}</button>
              </div>

              ${t===p.id?`
                <div class="s4-endpoint-drawer">
                  ${p.id==="whatsapp"?`<label class="s4-field"><span>Phone Number ID</span><input type="text" class="s4-input-mono" value="${c(g.phoneNumberId||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="whatsapp.phoneNumberId"></label>`:""}
                  ${p.id==="signal"?`
                    <div class="s4-tier-grid">
                      <label class="s4-field"><span>Signal API URL (HTTPS)</span><input type="url" class="s4-input-mono" value="${c($.apiUrl||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.apiUrl"></label>
                      <label class="s4-field"><span>Sender Number</span><input type="tel" class="s4-input-mono" value="${c($.senderNumber||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.senderNumber"></label>
                    </div>
                  `:""}
                  <div class="s4-secret-row"><label for="s4-secret-${p.id}">${c(p.credLabel)}</label>${ae(p.secretObj)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${p.id}" aria-label="${c(p.label)} ${c(p.credLabel)}" class="s4-input-mono ${r[`s4-secret-${p.id}`]?"field-invalid":""}" ${I(`s4-secret-${p.id}`,r[`s4-secret-${p.id}`])} placeholder="${c(p.placeholder)}" autocomplete="new-password">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="${p.secretField}" data-action-arg3="s4-secret-${p.id}" ${l(p.secretField)?"disabled":""}>${x(p.secretField)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="${p.secretField}" ${l(p.secretField)?"disabled":""}>${v(p.secretField)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${B(`s4-secret-${p.id}`,r[`s4-secret-${p.id}`])}
                </div>
              `:""}
            </div>

            ${E(p.id)}

            <footer class="s4-card-footer">
              <button type="button" class="s4-btn-secondary s4-btn-compact ${t===p.id?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${p.id}">${t===p.id?"Close":"Configure"}</button>
              <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="${p.id}" ${A(p.id)?"disabled":""}>${A(p.id)?"Testing\u2026":"Send Test"}</button>
            </footer>
          </article>
        `).join("")}
        </div>
      </div>
  `,C=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h3>Simulated Alert Drills</h3>
              ${P({id:"section:simulated-drills",title:"Simulated Alert Drills",description:"Sends a clearly labeled test alert across active delivery channels so you can verify routing end-to-end.",helpText:"Simulated alerts do not represent real weather or public safety events."})}
            </div>
            <p class="s4-muted">Trigger a simulated multi-channel test alert across active gateways to verify delivery routing.</p>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="triggerEmergencyDrill">Launch Drill</button>
        </div>
      </div>
  `;return z({push:m,gateways:S,drills:C},h)}function ot(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function Me({systemFeeds:e,catalog:t,expandedFeedConfigId:a=null,liveFeedStatus:n=null,testResults:i={},testingKeys:r=new Set,pendingMutations:h=new Set,fieldErrors:u={},subPage:d=null}){let o=e?.feeds||{},f=!!h?.has?.("save:feed:airnow.apiKey"),g=!!h?.has?.("clear:feed:airnow.apiKey"),$=f||g,E=l=>{let y=o[l.id]?.enabled!==!1,m=a===l.id,S=n?.[l.id],C=y&&l.id==="airnow"&&!e?.airnow?.apiKey?.configured,p=y&&S&&S.ok===!1,D=y?"Active":"Disabled",U=y?"ok":"off";if(C)D="Needs Config",U="warn";else if(p){let H=typeof S.unreachableMins=="number"?` (${S.unreachableMins}m ago)`:"";D=`Error \xB7 ${S.error?String(S.error).slice(0,28):"Upstream"}${H}`,U="error"}else y&&S?.lastCheck&&(D=`Active \xB7 ${Math.max(1,Math.round((Date.now()-Number(S.lastCheck))/6e4))}m ago`);let b=["s4-endpoint-card",y?"":"is-off",C?"is-needs-config":"",m?"is-expanded":""].filter(Boolean).join(" "),O=!!e?.airnow?.apiKey?.configured,F=m?`
      <div class="s4-endpoint-drawer">
        ${l.id==="nws"?`
          <label class="s4-field">
            <span>NOAA Fair-Use Compliance Email (NWS User-Agent)</span>
            <input type="email" class="s4-input-mono" placeholder="alerts@yourdomain.com" value="${c(e?.nws?.contactEmail||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="nws.contactEmail">
          </label>
          ${e?.nws?.envContactEmailConfigured?'<p class="s4-muted">Also supplied via environment variable <code class="s4-code-inline">NWS_CONTACT_EMAIL</code>.</p>':""}
        `:""}
        ${l.id==="airnow"?`
          <div class="s4-secret-box">
            <div class="s4-secret-row">
              <label for="s4-secret-airnow">AirNow API Key (Write-Only)</label>
              ${ot(e?.airnow?.apiKey)}
            </div>
            <div class="s4-secret-controls">
              <input type="password" id="s4-secret-airnow" aria-label="AirNow API Key" class="s4-input-mono ${u["s4-secret-airnow"]?"field-invalid":""}" ${I("s4-secret-airnow",u["s4-secret-airnow"])} placeholder="${O?"Paste new API key to replace\u2026":"Enter AirNow API Key (write-only)\u2026"}" autocomplete="new-password">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow" ${$?"disabled":""}>${f?"Saving\u2026":O?"Replace":"Save Key"}</button>
              ${O?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" ${$?"disabled":""}>${g?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
            ${B("s4-secret-airnow",u["s4-secret-airnow"])}
          </div>
        `:""}
        ${l.id==="ipaws"?`
          <label class="s4-field">
            <span>Custom Public Alert Feed URL (Optional)</span>
            <input type="url" class="s4-input-mono" placeholder="https://..." value="${c(e?.ipaws?.feedUrl||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="ipaws.feedUrl">
          </label>
          <label class="s4-check">
            <input type="checkbox" ${e?.ipaws?.includeOpenFema!==!1?"checked":""} data-change-action="s4UpdateAdminFeedFieldChecked" data-action-arg="ipaws.includeOpenFema">
            Include OpenFEMA Disaster Declarations
          </label>
        `:""}
        ${l.requiresAdminConfig?"":`<div class="s4-muted-note">No credentials required. Public endpoint polled every ${l.cadenceMinutes} minutes.</div>`}
      </div>
    `:"",R=!m&&C?`
        <div class="s4-inline-secret-prompt">
          <input type="password" id="s4-secret-airnow-inline" aria-label="AirNow API Key" class="s4-input-mono ${u["s4-secret-airnow-inline"]?"field-invalid":""}" ${I("s4-secret-airnow-inline",u["s4-secret-airnow-inline"])} placeholder="Enter AirNow API Key (write-only)\u2026" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow-inline" ${$?"disabled":""}>${f?"Saving\u2026":"Save Key"}</button>
        </div>
        ${B("s4-secret-airnow-inline",u["s4-secret-airnow-inline"])}
      `:"",X=`feed:${l.id}`,W=!!r?.has?.(X),j=i?.[X]||null,V=G(j,{isTesting:W,configureAction:l.requiresAdminConfig?"s4ToggleAdminFeedConfig":"",configureArg:l.id,configureLabel:"Configure"});return`
      <article class="${b}">
        <div class="s4-endpoint-head">
          <div class="s4-endpoint-head-left">
            <label class="switch-toggle" title="Toggle ${c(l.label)}">
              <input type="checkbox" aria-label="Enable ${c(l.label)} feed" ${y?"checked":""} data-change-action="s4ToggleAdminFeed" data-action-arg="${l.id}">
              <span class="switch-slider"></span>
            </label>
            ${J(ee(l.id),18)}
            <span class="s4-feed-name">${c(l.label)}</span>
            ${P({id:`admin-feed:${l.id}`,title:l.plainLabel||l.label,description:l.description||`${l.label} server-polled feed.`,helpText:ve(l)})}
            <span class="s4-status-pill ${U}">${c(D)}</span>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestAdminFeed" data-action-arg="${l.id}" ${W?"disabled":""}>${W?"Testing\u2026":"Test Connection"}</button>
            ${l.requiresAdminConfig?`<button type="button" class="s4-btn-secondary s4-btn-compact ${m?"s4-btn-active":""}" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="${l.id}">${m?"Configure \u25B4":"Configure \u25BE"}</button>`:""}
          </div>
        </div>
        ${V}
        ${R}
        ${F}
      </article>
    `},x=`
      <div class="s4-card">
        <h3>Feeds</h3>
        <p class="s4-muted">
          Turning a feed off here stops it for everyone and marks it "Feed off" on their Alerts screen; their own rules are kept. Map-only layers (Rivers, NDBC, IEM, Flights) load in the browser when switched on.
        </p>
        <div class="s4-feed-list">${(t||[]).map(E).join("")}</div>
      </div>
  `,v=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-inline-title">
            <h3>Feed Outage &amp; Stale Threshold</h3>
            ${P({id:"section:system-policy",title:"Feed Outage & Stale Threshold",description:"Sets how long a feed can go without a successful check before it is flagged as stale.",helpText:"Stale feed threshold defaults to 20 minutes. User registration policy is managed in the Users tab."})}
          </div>
        </div>
        <div class="s4-tier-grid s4-mt-md">
          <label class="s4-field s4-field-short">
            <span>Feed Outage / Stale Alert Threshold</span>
            <select data-change-action="s4UpdateAdminFeedFieldNumber" data-action-arg="feedStaleThresholdMinutes">
              ${[5,10,15,20,30,45,60,90,120].map(l=>`<option value="${l}" ${Number(e?.feedStaleThresholdMinutes??20)===l?"selected":""}>${l} minutes</option>`).join("")}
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
  `;return z({feeds:x,policy:v},d)}var s={loaded:!1,activeTab:"alerts",subPages:{alerts:"types",contacts:"app",feeds:"feeds",dispatchers:"push"},userAlerts:null,origUserAlerts:null,userContacts:null,origUserContacts:null,systemFeeds:null,origSystemFeeds:null,systemDispatchers:null,origSystemDispatchers:null,dispatcherAvailability:{},feedStatus:null,catalog:[],soundCatalog:[],search:"",filterLevel:"all",expandedFeedIds:new Set,narrowToggledIds:new Set,expandedFeedConfigId:null,expandedDispatcherId:null,dirtySlices:new Set,testResults:{},testingKeys:new Set,loadErrors:{feeds:null,dispatchers:null},retryingSlices:new Set,savingAll:!1,pendingMutations:new Set,fieldErrors:{},formError:""},De=new WeakSet,Oe=Object.freeze({alerts:"Alerts",contacts:"Dispatch",feeds:"Feed Endpoints",dispatchers:"Dispatchers"});function Fs(){return s.dirtySlices.size>0}function Ms(){return Array.from(s.dirtySlices)}function Ds(){return Array.from(s.dirtySlices).map(e=>Oe[e]||e)}var ye=Object.freeze({alerts:[{id:"types",label:"Alert types"},{id:"levels",label:"Levels & sounds"},{id:"quiet",label:"Quiet hours & snooze"},{id:"allclear",label:"All-clear"}],contacts:[{id:"app",label:"Connected app"},{id:"places",label:"Monitored places"},{id:"methods",label:"Other contact methods"}],feeds:[{id:"feeds",label:"Feeds"},{id:"policy",label:"Outage limit & export"}],dispatchers:[{id:"push",label:"Mobile push"},{id:"gateways",label:"Email & messaging gateways"},{id:"drills",label:"Test drills"}]}),re=Object.freeze({alerts:{scopeLabel:"Personal settings",saveLabel:"Save Alerts",railTitle:"Independent Saving",railNote:"Changes to Alerts save on their own without affecting Dispatch or System settings."},contacts:{scopeLabel:"Personal settings",saveLabel:"Save Dispatch",railTitle:"Personal Routing",railNote:"Controls where matching alerts are delivered outside the app."},feeds:{scopeLabel:"System settings",saveLabel:"Save Feed Endpoints",railTitle:"Protected Credentials",railNote:"Saved credentials are hidden and never shown again after saving."},dispatchers:{scopeLabel:"System settings",saveLabel:"Save Dispatchers",railTitle:"Outbound Security",railNote:"Only verified secure web addresses are allowed; private network links and redirects are blocked."}}),ne=Object.freeze({radar:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="12" x2="18.5" y2="5.5"/></svg>',alerts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',contacts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',feeds:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5" fill="currentColor"/></svg>',dispatchers:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><line x1="6.7" y1="7.3" x2="9.8" y2="9.8"/><line x1="17.3" y1="7.3" x2="14.2" y2="9.8"/><line x1="6.7" y1="16.7" x2="9.8" y2="14.2"/><line x1="17.3" y1="16.7" x2="14.2" y2="14.2"/></svg>'});function _e(){return String(q.currentUser?.role||"").toLowerCase()==="admin"||!!q.currentUser?.isSysAdmin||!q.currentUser?.uid||q.currentUser?.uid==="system_admin"}function ct(e,t){let a=String(t).split("."),n=e;for(let i of a){if(!n||typeof n!="object")return;n=n[i]}return n}function k(e,t,a){let n=String(t).split("."),i=e;for(let r=0;r<n.length-1;r++)(!i[n[r]]||typeof i[n[r]]!="object")&&(i[n[r]]={}),i=i[n[r]];i[n[n.length-1]]=a}function Ue(){return s.feedStatus||s.systemFeeds?.feeds||{}}function Ie(e){if(e<=0)return"";let t=s.savingAll?"disabled":"";return`
    <div class="s4-sticky-bar" role="status">
      <span><strong>${e}</strong> section${e>1?"s":""} modified</span>
      <div class="s4-row-actions-inline">
        <button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${t}>Discard</button>
        <button type="button" class="s4-btn-primary" data-click-action="s4SaveAll" ${t}>${s.savingAll?"Saving\u2026":"Save Changes"}</button>
      </div>
    </div>
  `}function Be(e,t){let a=s.savingAll?"disabled":"";return`
    ${e>0?`<button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${a}>Discard</button>`:""}
    <button type="button" class="s4-btn-primary ${e>0?"is-dirty":""}" data-click-action="s4SaveAll" ${a}>
      ${e>0?'<span class="s4-dirty-dot" aria-hidden="true"></span>':""}${s.savingAll?"Saving\u2026":t.saveLabel}
    </button>
  `}function dt(){let e=[{key:"feeds",label:"Feed Endpoints",err:s.loadErrors.feeds},{key:"dispatchers",label:"Dispatchers",err:s.loadErrors.dispatchers}].filter(t=>!!t.err);return e.length===0?"":e.map(t=>{let a=s.retryingSlices.has(t.key);return`
        <div class="s4-banner-warn s4-load-error-banner" role="alert" data-s4-load-error="${t.key}">
          <span class="s4-load-error-copy">Unable to load ${c(t.label)}: ${c(t.err)}</span>
          <button type="button" class="s4-btn-secondary s4-btn-compact s4-banner-retry-btn" data-click-action="s4RetryLoadSlice" data-action-arg="${t.key}" ${a?"disabled":""}>${a?"Retrying\u2026":"Retry"}</button>
        </div>
      `}).join("")}function pt(){let e=document.getElementById("settings-4screen-root");if(!e)return!1;let t=s.dirtySlices.size,a=re[s.activeTab]||re.alerts,n=e.querySelector?.(".s4-header-actions");n&&(n.innerHTML=Be(t,a));let i=e.querySelector?.(".s4-sticky-bar");if(t>0){let r=Ie(t).trim();if(i){let h=i.querySelector?.("span");h&&(h.innerHTML=`<strong>${t}</strong> section${t>1?"s":""} modified`)}else typeof e.insertAdjacentHTML=="function"&&e.insertAdjacentHTML("beforeend",r)}else i&&typeof i.remove=="function"&&i.remove();return!0}var ut=["clickAction","changeAction","action","actionArg","actionArg2"].concat(["eventKey","lifecycleField","helpId","soundId"]);function He(e,t){let a=r=>r.id||[r.tagName,...ut.map(h=>r.dataset?.[h]||"")].join("|"),n=document.activeElement,i=n&&n!==e&&e.contains?.(n)?a(n):null;t(),!(!i||e.contains(document.activeElement))&&Array.from(e.querySelectorAll("button, input, select, textarea")).find(r=>a(r)===i)?.focus({preventScroll:!0})}function Re(){let e=document.getElementById("settings-4screen-root"),t=e?.querySelector?.(".s4-feed-list");if(!t)return!1;let{html:a,filteredCount:n}=be({userAlerts:s.userAlerts,catalog:s.catalog,feedStatus:Ue(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds});He(e,()=>{t.innerHTML=a});let i=e.querySelector?.("[data-s4-expand-all]");i&&(i.textContent=s.expandedFeedIds.size>0?"Collapse All":"Expand All");let r=e.querySelector?.("[data-s4-feed-count]");return r&&(r.textContent=String(n)),!0}function ht(e,t){let n=document.getElementById("settings-4screen-root")?.querySelector?.(`[data-s4-volume-label="${e}"]`);return n?(n.textContent=`Volume (${Math.round(Number(t)*100)}%)`,pt(),!0):!1}function oe(e,t,a){let n=e==="feed"?s.systemFeeds:s.systemDispatchers,i=e==="feed"?s.origSystemFeeds:s.origSystemDispatchers;if(!(!t||typeof t!="object"))for(let r of a){let h=ct(t,r);if(h!==void 0&&(n&&k(n,r,JSON.parse(JSON.stringify(h))),i&&k(i,r,JSON.parse(JSON.stringify(h)))),e==="dispatcher"){let u=String(r).split(".")[0];u&&t[u]&&typeof t[u].configured=="boolean"&&(n&&k(n,`${u}.configured`,t[u].configured),i&&k(i,`${u}.configured`,t[u].configured))}}}function M(e){s.dirtySlices.add(e),w()}async function $e({force:e=!1}={}){let t=document.getElementById("settings-4screen-root");if(t)try{let a=_e(),n=async d=>{try{return{data:await N(d),error:null}}catch(o){return{data:null,error:String(o?.message||o||"Request failed")}}},[i,r,h,u]=await Promise.all([N("/api/me/alerts"),N("/api/me/contacts"),a?n("/api/admin/feeds"):Promise.resolve({data:null,error:null}),a?n("/api/admin/dispatchers"):Promise.resolve({data:null,error:null})]);(e||!s.dirtySlices.has("alerts")||!s.userAlerts)&&(s.userAlerts=i?.alerts||{},s.origUserAlerts=JSON.parse(JSON.stringify(s.userAlerts))),s.feedStatus=i?.feedStatus||null,s.catalog=Array.isArray(i?.feedCatalog)?i.feedCatalog:[],s.soundCatalog=Array.isArray(i?.soundCatalog)?i.soundCatalog:[],(e||!s.dirtySlices.has("contacts")||!s.userContacts)&&(s.userContacts=r?.contacts||{},s.origUserContacts=JSON.parse(JSON.stringify(s.userContacts))),s.dispatcherAvailability=r?.dispatcherAvailability||{},a?(s.loadErrors.feeds=h.error,h.data?.feeds&&(e||!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=h.data.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(h.data.feeds))),s.loadErrors.dispatchers=u.error,u.data?.dispatchers&&(e||!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=u.data.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(u.data.dispatchers)))):(s.loadErrors.feeds=null,s.loadErrors.dispatchers=null),e&&s.dirtySlices.clear(),s.loaded=!0,w()}catch(a){let n=document.createElement("div");n.className="s4-banner-warn",n.setAttribute?.("role","alert"),n.textContent=`Unable to load unified settings: ${String(a?.message||a)}`;let i=document.createElement("button");i.type="button",i.className="s4-btn-secondary s4-btn-compact s4-banner-retry-btn",i.textContent="Retry",i.addEventListener?.("click",()=>{i.disabled=!0,i.textContent="Retrying\u2026",$e({force:e})}),n.appendChild(i),t.textContent="",t.appendChild(n)}}async function gt(e){if(e!=="feeds"&&e!=="dispatchers")return $e();if(!s.retryingSlices.has(e)){s.retryingSlices.add(e),w();try{if(e==="feeds"){let t=await N("/api/admin/feeds");s.loadErrors.feeds=null,t?.feeds&&(!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=t.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(t.feeds))),T("Feed Endpoints loaded.")}else{let t=await N("/api/admin/dispatchers");s.loadErrors.dispatchers=null,t?.dispatchers&&(!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=t.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(t.dispatchers))),T("Dispatchers loaded.")}}catch(t){s.loadErrors[e]=String(t?.message||t||"Request failed"),T(`Failed to reload ${Oe[e]||e}: ${s.loadErrors[e]}`)}finally{s.retryingSlices.delete(e),w()}}}var Le=new WeakSet,le=new WeakMap;function Y(e,{restoreFocus:t=!1}={}){if(!e)return;let a=e.querySelector?.("#s4-help-popover"),n=le.get(e)||null;a&&(a.hidden=!0,a.innerHTML=""),n&&(n.setAttribute("aria-expanded","false"),n.classList?.remove?.("is-active"),le.delete(e),t&&typeof n.focus=="function"&&n.focus())}function Pe(e,t){if(!e||!t)return;let a=t.querySelector?.("#s4-help-popover");if(!a)return;if((le.get(t)||null)===e&&!a.hidden){Y(t,{restoreFocus:!0});return}Y(t,{restoreFocus:!1});let i=e.dataset?.helpTitle||"Alert Guide",r=e.dataset?.helpDesc||"",h=e.dataset?.helpExtra||"";a.innerHTML=`
    <div class="s4-help-popover-head">
      <span class="s4-help-popover-badge">Catalog Plain-Language Guide</span>
      <button type="button" class="s4-help-popover-close" data-action="s4-close-help" aria-label="Close guide">&times;</button>
    </div>
    <h4 class="s4-help-popover-title" id="s4-help-popover-title">${c(i)}</h4>
    <p class="s4-help-popover-desc">${c(r)}</p>
    ${h?`<div class="s4-help-popover-threshold"><span class="s4-help-popover-threshold-label">Threshold &amp; Details</span><span class="s4-help-popover-threshold-text">${c(h)}</span></div>`:""}
    <div class="s4-help-popover-footer">
      <span>Press Esc to close</span>
    </div>
  `,a.hidden=!1,e.setAttribute("aria-expanded","true"),e.classList?.add?.("is-active"),le.set(t,e)}function vt(e){!e||Le.has(e)||typeof e.addEventListener!="function"||(Le.add(e),e.addEventListener("click",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a)){let i=e.querySelector?.("#s4-help-popover");i&&!i.hidden&&!i.contains(t.target)&&Y(e,{restoreFocus:!1});return}let n=a.dataset.action;n==="s4-preview-tone"?typeof window.s4PreviewTone=="function"&&window.s4PreviewTone(a.dataset.soundId):n==="s4-toggle-help"?(t.stopPropagation?.(),Pe(a,e)):n==="s4-close-help"&&(t.stopPropagation?.(),Y(e,{restoreFocus:!0}))}),e.addEventListener("keydown",t=>{if(t.key==="Escape"){let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),Y(e,{restoreFocus:!0}));return}if(t.key==="Enter"||t.key===" "){let a=t.target?.closest?.('[data-action="s4-toggle-help"]');a&&e.contains(a)&&(t.preventDefault?.(),Pe(a,e))}}),typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("keydown",t=>{if(t.key!=="Escape")return;let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),Y(e,{restoreFocus:!0}))}),e.addEventListener("change",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a))return;let n=a.dataset.action;n==="s4-update-threshold-bool"?je(a.dataset.thresholdPath,a.checked):n==="s4-update-lifecycle"?Tt(a.dataset.eventKey,a.dataset.lifecycleField,a.checked):n==="s4-set-event-override"&&kt(a.dataset.eventKey,a.value)}))}var Ne=null;function w(){let e=document.getElementById("settings-4screen-root");if(!e)return;if(vt(e),!s.loaded){e.innerHTML='<div class="s4-muted-note">Loading settings\u2026</div>';return}let t=_e();!t&&(s.activeTab==="feeds"||s.activeTab==="dispatchers")&&(s.activeTab="alerts");let a=re[s.activeTab]||re.alerts,n=ye[s.activeTab]||ye.alerts,i=s.subPages[s.activeTab],r=[{id:"alerts",label:"Alerts",shortLabel:"Alerts",icon:ne.alerts},{id:"contacts",label:"Dispatch",shortLabel:"Dispatch",icon:ne.contacts}],h=t?[{id:"feeds",label:"Feed Endpoints",shortLabel:"Feeds",icon:ne.feeds},{id:"dispatchers",label:"Dispatchers",shortLabel:"Dispatchers",icon:ne.dispatchers}]:[],u=[...r,...h],d="";s.activeTab==="alerts"?d=xe({userAlerts:s.userAlerts,catalog:s.catalog,soundCatalog:s.soundCatalog,feedStatus:Ue(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds,subPage:i}):s.activeTab==="contacts"?d=Ee({userContacts:s.userContacts,dispatcherAvailability:s.dispatcherAvailability,isAdmin:t,displayRollup:s.userAlerts?.displayRollup!==!1,testResults:s.testResults,testingKeys:s.testingKeys,subPage:i}):s.activeTab==="feeds"?d=Me({systemFeeds:s.systemFeeds,catalog:s.catalog,expandedFeedConfigId:s.expandedFeedConfigId,liveFeedStatus:q.currentFeedStatus?.feeds||null,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:i}):s.activeTab==="dispatchers"&&(d=Fe({systemDispatchers:s.systemDispatchers,expandedDispatcherId:s.expandedDispatcherId,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:i}));let o=t?dt():"",f=s.formError?`<div id="s4-save-error-summary" class="form-error-summary" role="alert"><div class="form-error-summary-title">Unable to save settings</div><div>${c(s.formError)}</div></div>`:"",g=s.dirtySlices.size,$=Ie(g),E=m=>`
    <div class="${m}">
      ${n.map(S=>`<button type="button" class="s4-subnav-item ${S.id===i?"active":""}" ${S.id===i?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${s.activeTab}" data-action-arg2="${S.id}">${c(S.label)}</button>`).join("")}
    </div>
  `,A=m=>`
    <button type="button" class="s4-nav-item ${s.activeTab===m.id?"active":""}" data-click-action="s4SwitchTab" data-action-arg="${m.id}">
      <span class="s4-nav-icon">${m.icon}</span>
      <span class="s4-nav-label">${m.label}</span>
    </button>
    ${s.activeTab===m.id?E("s4-subnav"):""}
  `,x=`${s.activeTab}/${i}`,v=e.closest?.(".view-panel"),l=x===Ne?v?.scrollTop:0;Ne=x;let y=`
    <div class="s4-workspace">
      <header class="s4-header">
        <div class="s4-header-brand">
          <span class="s4-brand-icon">${ne.radar}</span>
          <h2 class="s4-header-title">Settings</h2>
          <span class="s4-scope-label">${a.scopeLabel}</span>
        </div>
        <div class="s4-header-actions">
          ${Be(g,a)}
        </div>
      </header>

      <div class="s4-mobile-switcher" role="tablist" aria-label="Settings sections" data-tab-count="${u.length}">
        ${u.map(m=>`
          <button type="button" role="tab" aria-selected="${s.activeTab===m.id?"true":"false"}" class="s4-mobile-seg ${s.activeTab===m.id?"active":""}" data-click-action="s4SwitchTab" data-action-arg="${m.id}">
            ${m.shortLabel}
          </button>
        `).join("")}
      </div>
      ${E("s4-mobile-subnav")}

      <div class="s4-shell">
        <aside class="s4-nav" aria-label="Settings sections">
          <div class="s4-nav-group">
            <div class="s4-nav-group-title">Your Settings</div>
            ${r.map(A).join("")}
          </div>
          ${h.length>0?`
            <div class="s4-nav-group">
              <div class="s4-nav-group-title">Admin / System</div>
              ${h.map(A).join("")}
            </div>
          `:""}
          <div class="s4-rail-info">
            <div class="s4-rail-info-title">${a.railTitle}</div>
            <p class="s4-rail-info-note">${a.railNote}</p>
          </div>
        </aside>
        <div class="s4-main">${o}${f}${d}</div>
      </div>
      <div id="s4-help-popover" class="s4-help-popover" role="dialog" aria-labelledby="s4-help-popover-title" aria-modal="false" hidden></div>
    </div>
    ${$}
  `;He(e,()=>{e.innerHTML=y}),!De.has(e)&&typeof e.addEventListener=="function"&&(De.add(e),e.addEventListener("input",m=>{let S=m?.target;if(S?.id&&s.fieldErrors[S.id]&&(delete s.fieldErrors[S.id],de(S)),s.formError){s.formError="";let C=document.getElementById("s4-save-error-summary");C&&typeof C.remove=="function"&&C.remove()}})),v&&(v.scrollTop=l)}function Ls(e){e&&(delete s.fieldErrors[e],de(document.getElementById(e)))}function ft(e,t=null){s.activeTab=e,ye[e]?.some(a=>a.id===t)&&(s.subPages[e]=t),s.fieldErrors={},s.formError="",w()}function bt(e){s.search=String(e||""),s.narrowToggledIds.clear(),Re()||w()}function mt(e){s.filterLevel=String(e||"all"),s.narrowToggledIds.clear(),w()}function yt(e){if(!e)return;let t=s.search.trim()||s.filterLevel!=="all"?s.narrowToggledIds:s.expandedFeedIds;t.delete(e)||t.add(e),Re()||w()}function $t(){if(s.expandedFeedIds.size>0)s.expandedFeedIds.clear();else for(let e of s.catalog||[]){s.expandedFeedIds.add(e.id);for(let t of e.categories||[])s.expandedFeedIds.add(`cat:${t.id}`)}w()}function wt(e,t){k(s.userAlerts,`feeds.${e}.enabled`,!!t),M("alerts")}function St(e,t){if(!t||t==="mixed")return;let a=(s.catalog||[]).find(i=>i.id===e),n=Array.isArray(a?.categories)&&a.categories.length>0?a.categories:null;if(n){for(let i of n)i?.id&&k(s.userAlerts,`mobileAlertProfile.categoryDefaults.${i.id}`,t);n.length>1&&s.userAlerts?.mobileAlertProfile?.categoryDefaults?.[e]!==void 0&&delete s.userAlerts.mobileAlertProfile.categoryDefaults[e]}else k(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t);M("alerts")}function At(e,t){!e||!t||(k(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t),M("alerts"))}function kt(e,t){s.userAlerts.mobileAlertProfile||(s.userAlerts.mobileAlertProfile={}),s.userAlerts.mobileAlertProfile.eventOverrides||(s.userAlerts.mobileAlertProfile.eventOverrides={}),t?s.userAlerts.mobileAlertProfile.eventOverrides[e]=t:delete s.userAlerts.mobileAlertProfile.eventOverrides[e],M("alerts")}function je(e,t){k(s.userAlerts,e,t),M("alerts")}function Tt(e,t,a){k(s.userAlerts,`notificationRules.${e}.${t}`,!!a),M("alerts")}function Ct(e,t,a){if(k(s.userAlerts,`mobileAlertProfile.tiers.${e}.${t}`,a),t==="overrideVolume"){s.dirtySlices.add("alerts"),ht(e,a)||w();return}M("alerts")}function xt(e,t){s.userAlerts[e]=t,M("alerts")}function Et(e,t){k(s.userAlerts,`quietHours.${e}`,t),M("alerts")}function Ft(e,t){let a=new Set(s.userAlerts?.quietHours?.bypassLevels||["critical"]);t?a.add(e):a.delete(e),k(s.userAlerts,"quietHours.bypassLevels",Array.from(a)),M("alerts")}function Mt(e){let t=Number(e||0);k(s.userAlerts,"snooze.untilIso",t>0?new Date(Date.now()+t*36e5).toISOString():null),M("alerts")}function Dt(e,t){k(s.userAlerts,`allClear.${e}`,t),M("alerts")}function Lt(e,t){k(s.userAlerts,`allClear.perLevel.${e}`,t),M("alerts")}function Pt(e){let t=fe[e];t&&(k(s.userAlerts,"quietHours.bypassLevels",[...t.bypassLevels]),k(s.userAlerts,"allClear.defaultLevel",t.allClearDefault),k(s.userAlerts,"mobileAlertProfile.categoryDefaults",{...t.categoryDefaults}),T(`Applied "${t.label}" preset (unsaved).`),M("alerts"))}function Nt(e,t,a){k(s.userContacts,`${e}.${t}`,a),M("contacts")}function Ot(e,t,a){let n=new Set(s.userContacts?.[e]?.levels||[]);a?n.add(t):n.delete(t),k(s.userContacts,`${e}.levels`,Array.from(n)),M("contacts")}function Z(e,t=null,a=Date.now()){let n=t?.details&&typeof t.details=="object"?t.details:null,i=e&&typeof e=="object"?e:n||{},r=t?!1:i.success!==!1,h=Number.isFinite(Number(i.latencyMs))?Math.max(0,Math.round(Number(i.latencyMs))):Math.max(0,Date.now()-a);return{success:r,status:i.status||(r?"ok":"error"),latencyMs:h,checkedAt:i.checkedAt||new Date().toISOString(),message:i.message||(t?t.message:"")||(r?"Verified.":"Test failed."),error:i.error||(t?t.message:null)}}async function _t(e){let t=`contact:${e}`,a=Date.now();s.testingKeys.add(t),w();try{let n=await N(`/api/me/contacts/${e}/test`,{method:"POST"}),i=Z(n,null,a);s.testResults[t]=i,T(i.message||`Test triggered for ${e}.`)}catch(n){let i=Z(null,n,a);s.testResults[t]=i,T(`Test failed: ${i.message}`)}finally{s.testingKeys.delete(t),w()}}function Ut(e,t){k(s.systemFeeds,`feeds.${e}.enabled`,!!t),M("feeds")}function It(e){s.expandedFeedConfigId=s.expandedFeedConfigId===e?null:e,w()}function Bt(e,t){k(s.systemFeeds,e,t),M("feeds")}async function Ht(e){let t=`feed:${e}`,a=Date.now();s.testingKeys.add(t),w();try{let n=await N(`/api/admin/feeds/${e}/test`,{method:"POST"}),i=Z(n,null,a);s.testResults[t]=i,T(i.message||`${e.toUpperCase()} verified.`)}catch(n){let i=Z(null,n,a);s.testResults[t]=i,T(`Feed test failed: ${i.message}`)}finally{s.testingKeys.delete(t),w()}}function Rt(e){s.expandedDispatcherId=s.expandedDispatcherId===e?null:e,w()}function jt(e,t){k(s.systemDispatchers,e,t),M("dispatchers")}async function Kt(e){let t=`dispatcher:${e}`,a=Date.now();s.testingKeys.add(t),w();try{let n=await N(`/api/admin/dispatchers/${e}/test`,{method:"POST"}),i=Z(n,null,a);s.testResults[t]=i,T(i.message||`${e} gateway ready.`)}catch(n){let i=Z(null,n,a);s.testResults[t]=i,T(`Dispatcher test failed: ${i.message}`)}finally{s.testingKeys.delete(t),w()}}async function zt(e,t,a){let n=`save:${e}:${t}`,i=`clear:${e}:${t}`;if(s.pendingMutations.has(n)||s.pendingMutations.has(i))return;let r=document.getElementById(a),h=r?.value?.trim();if(!h){s.fieldErrors[a]="Enter or paste a credential value before saving.",w(),document.getElementById(a)?.focus?.();return}delete s.fieldErrors[a];let u={};k(u,t,{value:h}),s.pendingMutations.add(n),w();let d=!1;try{let f=await N(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(u)}),g=e==="feed"?f?.feeds:f?.dispatchers;oe(e,g,[t]),r&&(r.value=""),T("Credential saved securely (write-only).")}catch(o){d=!0;let f=`Failed to save credential: ${o.message}. Check the value and try again.`;s.fieldErrors[a]=f,T(`Failed to save credential: ${o.message}`)}finally{s.pendingMutations.delete(n),w(),d&&document.getElementById(a)?.focus?.()}}var Wt=Object.freeze({"push.serviceAccount":"Mobile Push Service Account JSON","email.resendKey":"Resend API Key","email.sendgridKey":"SendGrid API Key","email.postmarkKey":"Postmark API Key","telegram.botToken":"Telegram Bot Token","whatsapp.accessToken":"WhatsApp Cloud API Token","signal.apiToken":"Signal API Token","airnow.apiKey":"AirNow API Key"});async function Vt(){let e="save:dispatcher:email.ses";if(s.pendingMutations.has(e))return;let t=document.getElementById("s4-secret-ses-key"),a=document.getElementById("s4-secret-ses-sec"),n=t?.value?.trim(),i=a?.value?.trim();if(!n&&!i){let d="Enter an AWS Access Key ID or Secret Access Key before saving.";s.fieldErrors["s4-secret-ses-key"]=d,s.fieldErrors["s4-secret-ses-sec"]=d,w(),document.getElementById("s4-secret-ses-key")?.focus?.();return}delete s.fieldErrors["s4-secret-ses-key"],delete s.fieldErrors["s4-secret-ses-sec"];let r={},h=[];n&&(r.sesKeyId={value:n},h.push("email.sesKeyId")),i&&(r.sesSecret={value:i},h.push("email.sesSecret")),s.pendingMutations.add(e),w();let u="";try{let d=await N("/api/admin/dispatchers",{method:"PUT",body:JSON.stringify({email:r})});oe("dispatcher",d?.dispatchers,h),t&&n&&(t.value=""),a&&i&&(a.value=""),T("SES credentials saved securely (write-only).")}catch(d){let o=`Failed to save SES credentials: ${d.message}. Check the AWS credentials and try again.`;n&&(s.fieldErrors["s4-secret-ses-key"]=o,u="s4-secret-ses-key"),i&&(s.fieldErrors["s4-secret-ses-sec"]=o,u||(u="s4-secret-ses-sec")),T(`Failed to save SES credentials: ${d.message}`)}finally{s.pendingMutations.delete(e),w(),u&&document.getElementById(u)?.focus?.()}}async function Ps(e,t=[]){let a={},n=[],i=[],r=[];for(let d of t||[]){if(!d?.fieldPath||!d?.inputId)continue;let o=document.getElementById(d.inputId),f=o?.value?.trim();f&&(k(a,d.fieldPath,{value:f}),n.push(o),i.push(d.inputId),r.push(d.fieldPath))}if(r.length===0){let d=(t||[]).map(o=>o?.inputId).filter(Boolean);for(let o of d)s.fieldErrors[o]="Enter or paste a credential value before saving.";w(),d[0]&&document.getElementById(d[0])?.focus?.();return}let h=r.map(d=>`save:${e}:${d}`);if(h.some(d=>s.pendingMutations.has(d))||r.some(d=>s.pendingMutations.has(`clear:${e}:${d}`)))return;for(let d of t||[])d?.inputId&&delete s.fieldErrors[d.inputId];for(let d of h)s.pendingMutations.add(d);w();let u=!1;try{let o=await N(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(a)}),f=e==="feed"?o?.feeds:o?.dispatchers;oe(e,f,r);for(let g of n)g&&(g.value="");T("Credentials saved securely (write-only).")}catch(d){u=!0;let o=`Failed to save credentials: ${d.message}. Check the values and try again.`;for(let f of i)s.fieldErrors[f]=o;T(`Failed to save credentials: ${d.message}`)}finally{for(let d of h)s.pendingMutations.delete(d);w(),u&&i[0]&&document.getElementById(i[0])?.focus?.()}}async function qt(e,t){let a=`save:${e}:${t}`,n=`clear:${e}:${t}`;if(s.pendingMutations.has(a)||s.pendingMutations.has(n))return!1;let i=Wt[t]||"Saved Credential",r=e==="feed"?"feed polling":"live alert delivery";if(!await ce({title:`Clear ${i}`,message:`Remove the saved ${i}? Write-only credentials cannot be recovered after clearing, and ${r} may stop until a new key is saved.`,confirmLabel:"Clear Credential",cancelLabel:"Cancel",danger:!0})||s.pendingMutations.has(a)||s.pendingMutations.has(n))return!1;let u={};k(u,t,{clear:!0}),s.pendingMutations.add(n),w();try{let o=await N(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(u)}),f=e==="feed"?o?.feeds:o?.dispatchers;return oe(e,f,[t]),T("Saved credential cleared."),!0}catch(d){return T(`Failed to clear credential: ${d.message}`),!1}finally{s.pendingMutations.delete(n),w()}}function Jt(){s.savingAll||(s.origUserAlerts&&(s.userAlerts=JSON.parse(JSON.stringify(s.origUserAlerts))),s.origUserContacts&&(s.userContacts=JSON.parse(JSON.stringify(s.origUserContacts))),s.origSystemFeeds&&(s.systemFeeds=JSON.parse(JSON.stringify(s.origSystemFeeds))),s.origSystemDispatchers&&(s.systemDispatchers=JSON.parse(JSON.stringify(s.origSystemDispatchers))),s.dirtySlices.clear(),s.fieldErrors={},s.formError="",T("Discarded unsaved changes."),w())}async function Qt(){if(s.savingAll)return!1;s.savingAll=!0,s.formError="",w();try{let e=[];if(s.dirtySlices.has("alerts")&&e.push(N("/api/me/alerts",{method:"PUT",body:JSON.stringify({alerts:s.userAlerts})})),s.dirtySlices.has("contacts")&&e.push(N("/api/me/contacts",{method:"PUT",body:JSON.stringify({contacts:s.userContacts})})),s.dirtySlices.has("feeds")){let{auth:t,...a}=s.systemFeeds||{};e.push(N("/api/admin/feeds",{method:"PUT",body:JSON.stringify(a)}))}return s.dirtySlices.has("dispatchers")&&e.push(N("/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(s.systemDispatchers)})),await Promise.all(e),s.savingAll=!1,await $e({force:!0}),T("Settings saved."),!0}catch(e){return s.formError=`Save failed: ${e.message}. Review your settings and try again.`,T(`Save failed: ${e.message}`,"error"),!1}finally{s.savingAll&&(s.savingAll=!1,w())}}async function Gt(){return s.dirtySlices.size>0&&!await ce({title:"Unsaved Settings Changes",message:"You have unsaved changes in Settings. Leave without saving and open the Users tab?",confirmLabel:"Leave Without Saving",cancelLabel:"Stay Here",danger:!0})?!1:(window.activateTab?.("view-users",!0),!0)}typeof window<"u"&&typeof window.addEventListener=="function"&&window.addEventListener("beforeunload",e=>{s.dirtySlices.size>0&&(e.preventDefault(),e.returnValue="")});typeof window<"u"&&(window.s4SwitchTab=ft,window.s4SetSearch=bt,window.s4SetFilter=mt,window.s4ToggleExpandFeed=yt,window.s4ToggleAllFeeds=$t,window.s4ToggleUserFeed=wt,window.s4SetFeedDefaultLevel=St,window.s4SetCategoryDefaultLevel=At,window.s4UpdateThreshold=je,window.s4UpdateTierField=Ct,window.s4UpdateSimpleField=xt,window.s4UpdateQuietHours=Et,window.s4ToggleQuietBypass=Ft,window.s4SetSnooze=Mt,window.s4UpdateAllClear=Dt,window.s4UpdateAllClearPerLevel=Lt,window.s4ApplyPosturePreset=Pt,window.s4PreviewTone=Te,window.s4UpdateContactField=Nt,window.s4ToggleContactLevel=Ot,window.s4TestContactMethod=_t,window.s4ToggleAdminFeed=Ut,window.s4ToggleAdminFeedConfig=It,window.s4UpdateAdminFeedField=Bt,window.s4TestAdminFeed=Ht,window.s4ToggleDispatcherConfig=Rt,window.s4UpdateDispatcherField=jt,window.s4TestDispatcher=Kt,window.s4SaveSecret=zt,window.s4SaveSesSecrets=Vt,window.s4ClearSecret=qt,window.s4DiscardAll=Jt,window.s4SaveAll=Qt,window.s4RetryLoadSlice=gt,window.s4OpenUsersAccessPolicy=Gt);export{vt as bindSettings4ScreenDelegation,Y as closeSettingsHelpPopover,Ds as getDirtySettingsLabels,Ms as getDirtySettingsSlices,Fs as hasUnsavedSettingsChanges,$e as load4ScreenSettings,Pe as openSettingsHelpPopover,w as render4ScreenSettings,Pt as s4ApplyPosturePreset,Ls as s4ClearFieldError,qt as s4ClearSecret,Jt as s4DiscardAll,Gt as s4OpenUsersAccessPolicy,gt as s4RetryLoadSlice,Qt as s4SaveAll,zt as s4SaveSecret,Ps as s4SaveSecretBatch,Vt as s4SaveSesSecrets,At as s4SetCategoryDefaultLevel,kt as s4SetEventOverride,St as s4SetFeedDefaultLevel,mt as s4SetFilter,bt as s4SetSearch,Mt as s4SetSnooze,ft as s4SwitchTab,Ht as s4TestAdminFeed,_t as s4TestContactMethod,Kt as s4TestDispatcher,Ut as s4ToggleAdminFeed,It as s4ToggleAdminFeedConfig,$t as s4ToggleAllFeeds,Ot as s4ToggleContactLevel,Rt as s4ToggleDispatcherConfig,yt as s4ToggleExpandFeed,Ft as s4ToggleQuietBypass,wt as s4ToggleUserFeed,Bt as s4UpdateAdminFeedField,Dt as s4UpdateAllClear,Lt as s4UpdateAllClearPerLevel,Nt as s4UpdateContactField,jt as s4UpdateDispatcherField,Tt as s4UpdateLifecycleRule,Et as s4UpdateQuietHours,xt as s4UpdateSimpleField,je as s4UpdateThreshold,Ct as s4UpdateTierField};
