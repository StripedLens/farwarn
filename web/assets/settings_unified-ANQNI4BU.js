// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{b as he,e as I,f as R}from"./chunk-C7URBRO4.js";import{a as De,b as P}from"./chunk-6OCENNCI.js";import{a as Le,b as Pe,c as Ne}from"./chunk-NNJYPGJY.js";import{a as Oe,b as _e,c as ge}from"./chunk-LJJZ6HJN.js";import{C as c,E as k,a as W,ia as L,y as ue,z as Me}from"./chunk-BZOP7VOC.js";var Ue=Object.freeze({alert:'<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',weather:'<path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.95 12.65a4 4 0 0 0-5.93-4.13"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/>',tornado:'<path d="M21 4H3"/><path d="M18 8H6"/><path d="M19 12H9"/><path d="M16 16h-6"/><path d="M11 20H9"/>',storm:'<path d="M6 16.33A6 6 0 0 1 7 4.5h.79a7 7 0 0 1 12.95 4A4.5 4.5 0 0 1 18.5 16.4"/><path d="m13 11-4 6h6l-4 6"/>',hurricane:'<circle cx="12" cy="12" r="3"/><path d="M20 3c-3-1-9-1.5-12.5 2.5C4.5 9 4.7 14 8 17"/><path d="M4 21c3 1 9 1.5 12.5-2.5 3-3.5 2.8-8.5-.5-11.5"/>',flood:'<path d="M20 15.2A4.5 4.5 0 0 0 17.5 7h-1.8A7 7 0 1 0 4 13.9"/><path d="M8 15v3"/><path d="M12 13v5"/><path d="M16 15v3"/><path d="M5 22h14"/>',snowflake:'<path d="M12 2v20"/><path d="m4 7 16 10"/><path d="m20 7-16 10"/><path d="m9 4 3 3 3-3"/><path d="m9 20 3-3 3 3"/>',ice:'<path d="M3 4h18"/><path d="M5 4l2 9 2-9"/><path d="m10 4 2 16 2-16"/><path d="m15 4 2 11 2-11"/>',flame:'<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',wind:'<path d="M9.59 4.59A2 2 0 1 1 11 8H2"/><path d="M12.59 19.41A2 2 0 1 0 14 16H2"/><path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',fog:'<path d="M4 14.9A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.24"/><path d="M16 17H7"/><path d="M17 21H9"/>',waves:'<path d="M2 7c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 12c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 17c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/>',earthquake:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',air:'<circle cx="7" cy="8" r="3"/><circle cx="16" cy="6" r="2"/><circle cx="17" cy="15" r="4"/><circle cx="7" cy="17" r="2"/>',solar:'<circle cx="8" cy="12" r="4"/><path d="M8 3v2"/><path d="M8 19v2"/><path d="M15 6c2 4 2 8 0 12"/><path d="M19 4c3 5 3 11 0 16"/>',publicAlert:'<path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>'});function X(e,t=16){return`<svg class="s4-hazard-icon" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Ue[e]||Ue.alert}</svg>`}var ot=Object.freeze({nws:"weather",spc:"storm",wpc:"flood",nhc:"hurricane",usgs:"earthquake",tsunami:"waves",nifc:"flame",airnow:"air",space:"solar",ipaws:"publicAlert"}),ne=e=>ot[e]||"alert",ct=Object.freeze({nws_severe:"storm",nws_tropical:"hurricane",nws_flood:"flood",nws_winter:"snowflake",nws_fire_wind:"flame",nws_marine_other:"waves"}),fe=(e,t)=>ct[e.id]||ne(t),dt=Object.freeze({nws_tropical:[{label:"Hurricane",icon:"hurricane",events:["Hurricane Warning","Hurricane Watch"]},{label:"Tropical storm",icon:"storm",events:["Tropical Storm Warning","Tropical Storm Watch"]},{label:"Storm surge",icon:"waves",events:["Storm Surge Warning"]}],nws_flood:[{label:"Flash flood",icon:"flood",events:["Flash Flood Emergency","Flash Flood Warning","Flash Flood Watch"]},{label:"River & area flooding",icon:"waves",events:["Flood Warning","Flood Advisory"]}],nws_severe:[{label:"Tornado",icon:"tornado",events:["Tornado Emergency","Tornado Warning","Tornado Watch"]},{label:"Thunderstorm & wind",icon:"storm",events:["Severe Thunderstorm Warning","Severe Thunderstorm Watch","Extreme Wind Warning"]},{label:"Dust & other",icon:"alert",events:["Dust Storm Warning","Special Weather Statement"]}],nws_winter:[{label:"Snow & blizzard",icon:"snowflake",events:["Blizzard Warning","Winter Storm Warning","Winter Weather Advisory"]},{label:"Ice & freeze",icon:"ice",events:["Ice Storm Warning","Freeze Warning"]}],nws_fire_wind:[{label:"Fire",icon:"flame",events:["Red Flag Warning"]},{label:"Wind",icon:"wind",events:["High Wind Warning","Wind Advisory","Lake Wind Advisory"]},{label:"Heat",icon:"sun",events:["Excessive Heat Warning"]}],nws_marine_other:[{label:"Marine",icon:"waves",events:["Special Marine Warning"]},{label:"Fog",icon:"fog",events:["Dense Fog Advisory"]}]});function ve(e,t){let a=e.events||[],n=dt[e.id];if(!n)return[{label:e.label,icon:fe(e,t),events:a}];let i=new Set(a),r=n.map(({label:p,icon:o,events:d})=>{let l=a.filter(v=>d.includes(String(v.key).replace(/^nws:/,"")));for(let v of l)i.delete(v);return{label:p,icon:o,events:l}});return r.push({label:"Other",icon:"alert",events:[...i]}),r.filter(p=>p.events.length>0)}var _=Object.freeze({critical:{label:P.critical.label,color:P.critical.color,cls:P.critical.settingsCls},urgent:{label:P.urgent.label,color:P.urgent.color,cls:P.urgent.settingsCls},standard:{label:P.standard.label,color:P.standard.color,cls:P.standard.settingsCls},subtle:{label:P.subtle.label,color:P.subtle.color,cls:P.subtle.settingsCls},off:{label:"Off",color:"var(--level-off)",cls:"s4-lvl-off"}}),ee=[...De],pt=Object.freeze([{id:"eas_attention",label:"Attention Tone"},{id:"klaxon_pulse",label:"Pulsing Tone"},{id:"high_low_siren",label:"High-Low Tone"},{id:"classic_bell",label:"Classic Bell"},{id:"urgent_triad",label:"Ascending Triad"},{id:"double_ping",label:"Double Ping"},{id:"radar_blip",label:"Radar Ping"},{id:"soft_chime",label:"Soft Chime"},{id:"none",label:"Silent (No Sound)"}]);function N({id:e,title:t,description:a,helpText:n=""}){return!t||!a?"":`<button type="button" class="s4-help-trigger" data-action="s4-toggle-help" data-help-id="${c(e||t)}" data-help-title="${c(t)}" data-help-desc="${c(a)}" data-help-extra="${c(n)}" aria-expanded="false" aria-controls="s4-help-popover" aria-label="Help: ${c(t)}">i</button>`}function G(e,t){return`<section class="s4-section">${t&&e[t]!==void 0?e[t]:Object.values(e).join("")}</section>`}function ye(e){let t=`Polled every ${e.cadenceMinutes} minutes.`,a=String(e.helpText||"");return`${/polled every/i.test(a)?a:`${a} ${t}`.trim()} Feed ID: ${e.id}.`}var Ie='<svg class="s4-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',Re=[...ee,"off"];function ie(e){return Re.map(t=>`<option value="${t}" ${e===t?"selected":""}>${_[t].label}</option>`).join("")}var $e=Object.freeze({critical_24x7:{label:"High-Alert (24/7)",bypassLevels:["critical","urgent"],allClearDefault:"standard",categoryDefaults:{nws_severe:"critical",nws_tropical:"critical",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"urgent",nws_marine_other:"standard",spc:"standard",wpc:"standard",usgs:"urgent",nifc:"urgent",nhc:"critical",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical"}},balanced:{label:"Balanced",bypassLevels:["critical"],allClearDefault:"subtle",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"standard",nws_marine_other:"subtle",spc:"subtle",wpc:"subtle",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical"}},emergency_only:{label:"Critical Only",bypassLevels:["critical"],allClearDefault:"off",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"standard",nws_winter:"off",nws_fire_wind:"off",nws_marine_other:"off",spc:"off",wpc:"off",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"off",space:"off",ipaws:"critical"}}}),V=null;function Be(e="double_ping"){if(e==="none"){k("Notice level is silent (no audio preview).");return}try{let t=window.AudioContext||window.webkitAudioContext;if(!t)return;V||(V=new t);let a=V.createOscillator(),n=V.createGain();a.connect(n),n.connect(V.destination);let i={eas_attention:[853,"square",.35],klaxon_pulse:[660,"sawtooth",.3],high_low_siren:[740,"triangle",.3],classic_bell:[980,"sine",.25],urgent_triad:[660,"triangle",.25],double_ping:[523,"sine",.2],radar_blip:[784,"sine",.18],soft_chime:[440,"sine",.16]},[r,p,o]=i[e]||[523,"sine",.2];a.type=p,a.frequency.value=r,n.gain.setValueAtTime(.08,V.currentTime),n.gain.exponentialRampToValueAtTime(.001,V.currentTime+o),a.start(),a.stop(V.currentTime+o)}catch{k("Audio preview unavailable in this browser.")}}function ut(e={}){let t=(o,d)=>{let l=String(o||d).match(/^(\d{1,2}):(\d{2})$/);return l?Math.min(100,Math.max(0,(Number(l[1])*60+Number(l[2]))/1440*100)):0},a=e.enabled!==!1,n=t(e.startTime,"20:00"),i=t(e.endTime,"08:00");return`
    <div class="s4-qh-track" role="img" aria-label="24-hour quiet hours timeline">
      ${(a?n>i?[[n,100-n],[0,i]]:[[n,Math.max(0,i-n)]]:[]).map(([o,d])=>`<div class="s4-qh-band" style="left:${o.toFixed(2)}%;width:${d.toFixed(2)}%;"></div>`).join("")}
    </div>
    <div class="s4-qh-axis">
      <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span>
    </div>
  `}var me=Object.freeze([{value:"America/New_York",label:"America/New_York (ET)"},{value:"America/Chicago",label:"America/Chicago (CT)"},{value:"America/Denver",label:"America/Denver (MT)"},{value:"America/Phoenix",label:"America/Phoenix (MST)"},{value:"America/Los_Angeles",label:"America/Los_Angeles (PT)"},{value:"America/Anchorage",label:"America/Anchorage (AKT)"},{value:"America/Adak",label:"America/Adak (HST/HDT)"},{value:"Pacific/Honolulu",label:"Pacific/Honolulu (HST)"},{value:"America/Puerto_Rico",label:"America/Puerto_Rico (AST)"},{value:"UTC",label:"UTC"},{value:"Europe/London",label:"Europe/London (GMT/BST)"},{value:"Europe/Berlin",label:"Europe/Berlin (CET)"},{value:"Asia/Tokyo",label:"Asia/Tokyo (JST)"},{value:"Australia/Sydney",label:"Australia/Sydney (AET)"}]);function oe(e,t,a={}){let n=e?.id||t.id;return a?.[n]?a[n]:n==="wpc"&&a?.wpc_ero?a.wpc_ero:e?.defaultLevel||t.defaultLevel||"standard"}function ht(e,t={}){let a=Array.isArray(e.categories)&&e.categories.length>0?e.categories:null;if(!a){let r=t?.[e.id]||(e.id==="wpc"?t?.wpc_ero:null)||e.defaultLevel||"standard";return{level:r,isMixed:!1,categoryLevels:[r]}}let n=a.map(r=>oe(r,e,t));return new Set(n).size>1?{level:"mixed",isMixed:!0,categoryLevels:n}:{level:n[0],isMixed:!1,categoryLevels:n}}function gt(e){let t=new Set;for(let a of e.categories||[])for(let n of a.events||[])n?.key&&t.add(n.key);return t}function He(e,t={}){let a=gt(e),n=Object.entries(t||{});return a.size>0?n.filter(([i])=>a.has(i)?!0:e.id==="wpc"&&i.startsWith("wpc_ero:")?a.has(`wpc:${i.slice(8)}`):!1):n.filter(([i])=>i.startsWith(`${e.id}:`))}var be=e=>`${e} alert${e===1?"":"s"}`;function ft(e,t,a){let n=a;for(let o of e.path.split("."))n=n?.[o];n===void 0&&(n=e.default);let i=`s4-thresh-${t.id}-${e.key}`.replace(/[^a-zA-Z0-9_-]/g,"_"),r=N({id:`thresh:${t.id}:${e.key}`,title:e.plainLabel||e.label,description:e.description||`Configures ${e.label} for ${t.label}.`,helpText:e.helpText||""});if(e.type==="boolean")return`
      <div class="s4-param-row">
        <label class="s4-check" for="${i}">
          <input type="checkbox" id="${i}" ${n?"checked":""} data-action="s4-update-threshold-bool" data-threshold-path="${c(e.path)}">
          <span>${c(e.label)}</span>
        </label>
        ${r}
      </div>
    `;let p=e.type==="select"?`<select id="${i}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${c(e.path)}">
          ${(e.options||[]).map(o=>`<option value="${c(o.value)}" ${String(n)===String(o.value)?"selected":""}>${c(o.label)}</option>`).join("")}
        </select>`:`<input type="number" id="${i}" class="s4-mono-input" min="${e.min}" max="${e.max}" step="${e.step}" value="${c(n)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${c(e.path)}">`;return`
    <div class="s4-param-row s4-field">
      <div class="s4-field-label-row">
        <label for="${i}">${c(e.label)}${e.type!=="select"&&e.unit?` (${c(e.unit)})`:""}</label>
        ${r}
      </div>
      ${p}
    </div>
  `}function vt(e,t,a,n,i){let r=n.eventOverrides?.[e.key]||"",p=_[r||a]||_.standard,o=i?.notificationRules?.[e.key]||{},d=(l,v,g,w)=>`
    <label class="s4-check" title="${g}">
      <input type="checkbox" ${o[l]===void 0||o[l]?"checked":""} aria-label="${w} ${c(e.label)}" data-action="s4-update-lifecycle" data-event-key="${c(e.key)}" data-lifecycle-field="${l}"> ${v}
    </label>`;return`
    <div class="s4-event-row ${r==="off"?"is-muted":""}">
      <div class="s4-event-name-wrap">
        <span class="s4-event-name">${c(e.label)}</span>
        ${N({id:`event:${e.key}`,title:e.plainLabel||e.label,description:e.description||`${e.label} alerts from ${t.label}.`,helpText:e.helpText||""})}
      </div>
      <div class="s4-event-controls">
        ${d("extended","Updates","Notify when this alert is updated or extended","Notify on updates for")}
        ${d("ended","Ended","Notify when this alert ends (All-Clear)","Notify when ended for")}
        <select class="s4-level-select ${p.cls}" aria-label="Alert level for ${c(e.label)}" data-action="s4-set-event-override" data-event-key="${c(e.key)}">
          <option value="" ${r?"":"selected"}>Inherit (${_[a]?.label||"Standard"})</option>
          ${ie(r)}
        </select>
      </div>
    </div>
  `}function mt(e,{q:t,filterLevel:a,profile:n}){let i=(...g)=>g.some(w=>w&&String(w).toLowerCase().includes(t)),r=new Map(He(e,n.eventOverrides)),p=(g,w)=>a==="all"||(a==="customized"?w:g===a),o=(e.categories?.length?e.categories:[{id:e.id,label:e.label,events:[]}]).map(g=>{let w=oe(g,e,n.categoryDefaults),F=ve(g,e.id).flatMap(f=>f.events.map(h=>({ev:h,named:!!t&&i(h.label,h.plainLabel,f.label)}))),A=F.filter(({ev:f})=>{let h=r.get(f.key)||r.get(String(f.key).replace(/^wpc:/,"wpc_ero:"));return p(h||w,!!h)}),x=F.length>0?A.length>0:p(w,r.size>0);return{cat:g,passes:x,allowed:A,named:A.filter(f=>f.named),catNamed:!!t&&i(g.label)}}),d=(g,w)=>new Map(g.map(F=>[F.cat.id,new Set(w(F).map(({ev:A})=>A.key))])),l=o.filter(g=>g.passes);if(l.length===0)return null;if(!t)return{shown:d(l,g=>g.allowed),open:!0};let v=l.filter(g=>g.named.length>0||g.catNamed);return v.length>0?{shown:d(v,g=>g.named.length>0?g.named:g.allowed),open:!0}:i(e.label,e.plainLabel,e.id)?{shown:d(l,g=>g.allowed),open:!1}:null}function we({userAlerts:e,catalog:t,feedStatus:a,search:n="",filterLevel:i="all",expandedFeedIds:r=new Set,narrowToggledIds:p=new Set}){let o=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},d=n.trim().toLowerCase(),l=!!d||i!=="all",v=(h,S)=>l?S.open!==p.has(h):r.has(h),g=(t||[]).filter(h=>e?.feeds?.[h.id]?.enabled!==!1&&a?.[h.id]?.enabled!==!1).length,w=(h,S,$)=>{let m=oe(h,S,o.categoryDefaults);return ve(h,S.id).map(C=>{let u=$?C.events.filter(E=>$.has(E.key)):C.events;return u.length===0?"":`
          ${C.label?`<h3 class="s4-hazard-title">${X(C.icon)}<span>${c(C.label)}</span></h3>`:""}
          <div class="s4-event-list">${u.map(E=>vt(E,S,m,o,e)).join("")}</div>
        `}).join("")},F=(h,S,$)=>{let m=`cat:${h.id}`,C=v(m,$),u=(h.events||[]).length,E=$?.shown.get(h.id),U=oe(h,S,o.categoryDefaults),b=(h.events||[]).filter(M=>o.eventOverrides?.[M.key]).length,O=E&&E.size<u?`${E.size} of ${be(u)}`:be(u);return`
      <div class="s4-category ${C?"is-expanded":""}" data-category-id="${c(h.id)}">
        <div class="s4-category-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${c(m)}" aria-expanded="${C}">
            ${Ie}${X(fe(h,S.id))}
            <span class="s4-expand-text"><span class="s4-category-name">${c(h.label)}</span>
            <span class="s4-muted-inline">${O}${b>0?` \xB7 ${b} custom`:""}</span></span>
          </button>
          <select class="s4-level-select ${(_[U]||_.standard).cls}" aria-label="Default level for ${c(h.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${c(h.id)}">
            ${ie(U)}
          </select>
        </div>
        ${C?`<div class="s4-category-body">${w(h,S,E)}</div>`:""}
      </div>
    `},A=({feed:h,narrowed:S})=>{let $=a?.[h.id]?.enabled===!1,m=e?.feeds?.[h.id]?.enabled!==!1,{level:C,isMixed:u}=ht(h,o.categoryDefaults),E=u?{label:"Mixed",cls:"s4-lvl-mixed"}:_[C]||_.standard,U=v(h.id,S),b=He(h,o.eventOverrides).length,O=(h.categories||[]).filter(z=>!S||S.shown.has(z.id)),M=(h.categories||[]).reduce((z,J)=>z+(J.events||[]).length,0),K=[M>0?be(M):"",b>0?`${b} custom`:""].filter(Boolean),Z=h.thresholds||[],le="";if(U){let z=(h.categories||[]).length>1?O.map(H=>F(H,h,S)).join(""):O.map(H=>w(H,h,S?.shown.get(H.id))).join(""),J=Z.length>0?`
        <div class="s4-detection">
          <h3 class="s4-block-heading">Detection settings</h3>
          <div class="s4-param-grid">${Z.map(H=>ft(H,h,e)).join("")}</div>
        </div>`:"";le=`
        <div class="s4-feed-expand">
          ${z.trim()||J?z+J:`<div class="s4-muted-note">Every alert from this feed uses its ${E.label} level.</div>`}
        </div>`}return`
      <div class="s4-feed-row ${!m||$?"is-off":""} ${U?"is-expanded":""}" data-feed-id="${c(h.id)}">
        <div class="s4-feed-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${c(h.id)}" aria-expanded="${U}">
            ${Ie}${X(ne(h.id),18)}
            <span class="s4-expand-text"><span class="s4-feed-name">${c(h.label)}</span>
            ${K.length>0?`<span class="s4-muted-inline">${K.join(" \xB7 ")}</span>`:""}
            ${$?'<span class="s4-warn-pill">Feed off</span>':""}</span>
          </button>
          <div class="s4-feed-controls">
            ${N({id:`feed:${h.id}`,title:h.plainLabel||h.label,description:h.description||`${h.label} location alerts checked every ${h.cadenceMinutes} minutes.`,helpText:ye(h)})}
            <select class="s4-level-select ${E.cls}" aria-label="Default level for ${c(h.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${c(h.id)}">
              ${u?'<option value="mixed" selected disabled>Mixed</option>':""}
              ${ie(u?"":C)}
            </select>
            <label class="switch-toggle" title="Enable ${c(h.label)}">
              <input type="checkbox" aria-label="Enable ${c(h.label)}" ${m?"checked":""} data-change-action="s4ToggleUserFeed" data-action-arg="${c(h.id)}">
              <span class="switch-slider"></span>
            </label>
          </div>
        </div>
        ${le}
      </div>
    `},x=(t||[]).map(h=>({feed:h,narrowed:l?mt(h,{q:d,filterLevel:i,profile:o}):null})).filter(({narrowed:h})=>!l||h);return{html:x.map(A).join("")||'<div class="s4-muted-note">No alerts match. Clear the search or choose All.</div>',filteredCount:x.length,activeFeedCount:g}}function je({userAlerts:e,catalog:t,soundCatalog:a=null,feedStatus:n,search:i="",filterLevel:r="all",expandedFeedIds:p=new Set,narrowToggledIds:o=new Set,subPage:d=null}){let l=Array.isArray(a)&&a.length>0?a:pt,v=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},g=e?.quietHours||{enabled:!0,startTime:"20:00",endTime:"08:00",bypassLevels:["critical"]},w=e?.timeZone||"America/New_York",F=me.some(b=>b.value===w)?me:[{value:w,label:w},...me],A=e?.allClear||{mode:"uniform",defaultLevel:"subtle",perLevel:{}},x=e?.snooze||{untilIso:null,criticalBypass:!0},f=x.untilIso&&new Date(x.untilIso).getTime()>Date.now(),h=`
    <div class="s4-level-editor">
      ${ee.map(b=>{let O=_[b],M=v.tiers?.[b]||{};return`
          <div class="s4-tier-card" data-level="${b}">
            <div class="s4-tier-head">
              <span class="s4-summary-pill ${O.cls}">
                <span class="s4-level-dot ${O.cls}"></span>
                ${O.label}
              </span>
              <button type="button" class="s4-btn-ghost" data-action="s4-preview-tone" data-sound-id="${c(M.soundId||"double_ping")}">Preview Sound</button>
            </div>
            <div class="s4-tier-grid">
              <label class="s4-field">
                <span>Delivery Mode</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${b}" data-action-arg2="mode">
                  <option value="alarm" ${M.mode==="alarm"?"selected":""}>Full-Screen Alarm</option>
                  <option value="notification" ${M.mode==="notification"?"selected":""}>Notification Banner</option>
                  <option value="silent" ${M.mode==="silent"?"selected":""}>Silent Shade Only</option>
                </select>
              </label>
              <label class="s4-field">
                <span>Alert Sound</span>
                <select aria-label="${O.label} Alert Sound" data-change-action="s4UpdateTierFieldValue" data-action-arg="${b}" data-action-arg2="soundId">
                  ${l.map(K=>`
                    <option value="${c(K.id)}" ${(M.soundId||"double_ping")===K.id?"selected":""}>${c(K.label)}</option>
                  `).join("")}
                </select>
              </label>
              <label class="s4-field">
                <span>Vibration</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${b}" data-action-arg2="vibrate">
                  <option value="constant" ${M.vibrate==="constant"?"selected":""}>Constant</option>
                  <option value="once" ${M.vibrate==="once"?"selected":""}>Once</option>
                  <option value="none" ${M.vibrate==="none"?"selected":""}>None</option>
                </select>
              </label>
              <label class="s4-field">
                <span data-s4-volume-label="${b}">Volume (${Math.round((M.overrideVolume??.8)*100)}%)</span>
                <input type="range" min="0" max="1" step="0.05" value="${M.overrideVolume??.8}" data-input-action="s4UpdateTierFieldNumber" data-action-arg="${b}" data-action-arg2="overrideVolume">
              </label>
            </div>
            <div class="s4-tier-checks">
              <label class="s4-check"><input type="checkbox" ${M.overrideSilent?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${b}" data-action-arg2="overrideSilent"> Override Silent Mode</label>
              <label class="s4-check"><input type="checkbox" ${M.bypassDnd?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${b}" data-action-arg2="bypassDnd"> Bypass Do Not Disturb</label>
            </div>
          </div>
        `}).join("")}
    </div>
  `,{html:S,filteredCount:$,activeFeedCount:m}=we({userAlerts:e,catalog:t,feedStatus:n,search:i,filterLevel:r,expandedFeedIds:p,narrowToggledIds:o}),C=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-card-head-title">
            <h2>Alert Types (<span data-s4-feed-count>${$}</span>)</h2>
            <span class="s4-muted-inline">${m} active</span>
            ${N({id:"section:alert-feeds",title:"Alert Types",description:"Choose which data feeds monitor your tracked locations and set the notification level for each feed or specific alert type.",helpText:"Updates = notify when an active alert expands or changes. Ended = notify when an alert expires. Map-only layers live in the Map dock."})}
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds" data-s4-expand-all>${p.size>0?"Collapse All":"Expand All"}</button>
            <select class="s4-preset-select" aria-label="Apply alert preset" data-change-action="s4ApplyPosturePreset">
              <option value="">Apply Preset\u2026</option>
              ${Object.entries($e).map(([b,O])=>`<option value="${b}">${c(O.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types\u2026" value="${c(i)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all",...Re,"customized"].map(b=>`
              <button type="button" class="s4-chip ${r===b?"active":""}" aria-pressed="${r===b}" data-click-action="s4SetFilter" data-action-arg="${b}">${b==="all"?"All":b==="customized"?"Custom":_[b].label}</button>
            `).join("")}
          </div>
        </div>
        <div class="s4-feed-list">${S}</div>
      </div>
  `,u=`
      <div class="s4-card">
        <div class="s4-card-head">
          <h2>Levels &amp; Sounds</h2>
        </div>
        <p class="s4-muted">How each alert level reaches you on your signed-in devices.</p>
        ${h}
      </div>
  `,E=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h2>Quiet Hours &amp; Snooze</h2>
              ${N({id:"section:quiet-hours",title:"Quiet Hours & Snooze",description:"Reduce overnight or temporary notifications for your tracked locations while letting selected higher-priority levels break through.",helpText:"By default, Critical alerts bypass Quiet Hours."})}
            </div>
            <label class="switch-toggle" title="Enable Quiet Hours">
              <input type="checkbox" aria-label="Enable Quiet Hours" ${g.enabled!==!1?"checked":""} data-change-action="s4UpdateQuietHoursChecked" data-action-arg="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <div class="s4-mt-md">${ut(g)}</div>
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
                ${F.map(b=>`<option value="${c(b.value)}" ${w===b.value?"selected":""}>${c(b.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="s4-subhead">Levels Allowed to Bypass Quiet Hours</div>
          <div class="s4-tier-checks">
            ${ee.map(b=>`<label class="s4-check"><input type="checkbox" ${(g.bypassLevels||["critical"]).includes(b)?"checked":""} data-change-action="s4ToggleQuietBypass" data-action-arg="${b}"> ${_[b].label}</label>`).join("")}
          </div>
          <div class="s4-subhead">Quick Snooze</div>
          <div class="s4-chips">
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="1">1h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="4">4h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="0">${f?"Clear Snooze":"Off"}</button>
          </div>
          ${f?`<p class="s4-muted s4-mt-xs">Snoozed until ${c(new Date(x.untilIso).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}))}.</p>`:""}
        </div>
  `,U=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h2>All-Clear Notifications</h2>
              ${N({id:"section:all-clear",title:"All-Clear Notifications",description:"Choose how you are notified when an active alert affecting a tracked location ends or expires.",helpText:"Use Uniform for one shared level, or Customize per level to vary by original alert severity."})}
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
                ${ie(A.defaultLevel||"subtle")}
              </select>
            </label>
          `:`
            <div class="s4-event-list">
              ${ee.map(b=>`
                <div class="s4-event-row">
                  <span>When a <strong>${_[b].label}</strong> alert ends</span>
                  <select class="s4-level-select" aria-label="All-Clear level when ${_[b].label} alert ends" data-change-action="s4UpdateAllClearPerLevel" data-action-arg="${b}">
                    ${ie(A.perLevel?.[b]||A.defaultLevel||"subtle")}
                  </select>
                </div>
              `).join("")}
            </div>
          `}
        </div>
  `;return G({types:C,levels:u,quiet:E,allclear:U},d)}var bt='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',yt='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',$t='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="s4-test-spinner"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';function wt(e,t=Date.now()){if(!e)return"";let a=typeof e=="number"?e:Date.parse(e);if(!Number.isFinite(a))return"";let n=Math.max(0,Math.round((t-a)/1e3));if(n<45)return"Checked just now";let i=Math.round(n/60);if(i<60)return`Checked ${i}m ago`;let r=Math.round(i/60);return r<24?`Checked ${r}h ago`:`Checked ${Math.round(r/24)}d ago`}function Q(e,t={}){let{isTesting:a=!1,configureAction:n="",configureArg:i="",configureLabel:r="Configure"}=t;if(a)return`
      <div class="s4-test-strip is-testing" role="status" aria-live="polite">
        <span class="s4-test-strip-icon">${$t}</span>
        <div class="s4-test-strip-body">
          <span class="s4-test-strip-label">Testing\u2026</span>
          <span class="s4-test-strip-sep">\xB7</span>
          <span class="s4-test-strip-msg">Verifying live connectivity</span>
        </div>
      </div>
    `;if(!e||typeof e!="object")return"";let p=!!e.success,o=Number.isFinite(Number(e.latencyMs))?`${Math.max(0,Math.round(Number(e.latencyMs)))} ms`:"",d=String(e.message||e.error||(p?"Connection verified.":"Test failed.")),l=wt(e.checkedAt),v=[];o&&v.push(`<span class="s4-test-strip-latency">${c(o)}</span>`),v.push(`<span class="s4-test-strip-msg">${c(d)}</span>`),l&&v.push(`<span class="s4-test-strip-time">${c(l)}</span>`);let g=!p&&n&&i?`<button type="button" class="s4-test-strip-action" data-click-action="${c(n)}" data-action-arg="${c(i)}">${c(r)}</button>`:"";return`
    <div class="s4-test-strip ${p?"is-pass":"is-fail"}" role="${p?"status":"alert"}" aria-live="polite">
      <span class="s4-test-strip-icon">${p?bt:yt}</span>
      <div class="s4-test-strip-body">
        <span class="s4-test-strip-label">${p?"Passed":"Failed"}</span>
        <span class="s4-test-strip-sep">\xB7</span>
        ${v.join('<span class="s4-test-strip-sep">\xB7</span>')}
      </div>
      ${g}
    </div>
  `}var St=[{id:"email",label:"Email",placeholder:"you@company.com, ops@agency.gov"},{id:"telegram",label:"Telegram",placeholder:"-100123456789"},{id:"whatsapp",label:"WhatsApp",placeholder:"+15551234567"},{id:"signal",label:"Signal",placeholder:"+15559876543"}],At=[{tier:"critical",text:`${P.critical.label} \xB7 Attention Tone`},{tier:"urgent",text:`${P.urgent.label} \xB7 Heads-Up`},{tier:"standard",text:`${P.standard.label} \xB7 Double Ping`},{tier:"subtle",text:`${P.subtle.label} \xB7 Silent Shade`}],te=Object.freeze({pencil:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',smartphone:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',tune:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>',desktop:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',web:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'});function kt(e){let t=String(e||"").toLowerCase();return t.includes("win")||t.includes("mac")||t.includes("linux")||t.includes("desktop")?te.desktop:t.includes("web")||t.includes("browser")||t.includes("chrome")?te.web:te.smartphone}function Tt(e){let t=e?.lastSeen||e?.updatedAt||e?.lastSeenIso;if(!t)return e?.platform?`${e.platform} \xB7 registered`:"Active session";let a=typeof t=="number"?t:Date.parse(t);if(!Number.isFinite(a))return String(t);let n=Math.max(0,Math.round((Date.now()-a)/6e4));if(n<1)return"Last seen just now";if(n<60)return`Last seen ${n}m ago`;let i=Math.round(n/60);return i<24?`Last seen ${i}h ago`:`Last seen ${Math.round(i/24)}d ago`}function Ke({userContacts:e,dispatcherAvailability:t={},isAdmin:a=!1,displayRollup:n=!0,testResults:i={},testingKeys:r=new Set,subPage:p=null}){let o=Array.isArray(e?.devices)?e.devices:[],d=!!t?.push?.configured,l=f=>Q(i?.[`contact:${f}`]||null,{isTesting:!!r?.has?.(`contact:${f}`)}),v=f=>!!r?.has?.(`contact:${f}`),g=o.length>0?o.map((f,h)=>{let S=f.name||f.deviceName||"Connected Device",$=[f.name?f.deviceName:"",f.platform].filter(Boolean).join(" \xB7 ");return`
        <div class="s4-device-row">
          <div class="s4-device-info">
            <span class="s4-device-platform-icon">${kt(f.platform)}</span>
            <div class="s4-device-text">
              <span class="s4-device-title">
                <strong class="s4-device-name">${c(S)}</strong>
                <button type="button" class="s4-device-rename" data-click-action="s4RenameDevice" data-action-arg="${h}" title="Rename" aria-label="Rename ${c(S)}">${te.pencil}</button>
              </span>
              ${$?`<span class="s4-device-registered">${c($)}</span>`:""}
              <span class="s4-device-seen">${f.notReceiving?"Open FarWarn on this phone to reconnect it":c(Tt(f))}</span>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <span class="s4-status-pill ${d&&!f.notReceiving?"ok":"warn"}">${f.notReceiving?"Not receiving":d?"Ready":"Push Needs Setup"}</span>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push">Test</button>
          </div>
        </div>
      `}).join(""):'<div class="s4-device-empty">No mobile devices registered yet. Sign in on the Android, iOS, or Windows app to link a device automatically.</div>',w=St.map(f=>{let h=t?.[f.id]||{enabled:!1,configured:!1},S=e?.[f.id]||{enabled:!1,destination:"",levels:["critical","urgent"]};return h.enabled?`
      <article class="s4-list-row">
        <div class="s4-method-body">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${c(f.label)}</h3>
              <span class="s4-status-pill ${h.configured?"ok":"warn"}">${h.configured?"Ready":"Needs Config"}</span>
            </div>
            <label class="switch-toggle" title="Enable ${c(f.label)} notifications">
              <input type="checkbox" aria-label="Enable ${c(f.label)} notifications" ${S.enabled?"checked":""} data-change-action="s4UpdateContactFieldChecked" data-action-arg="${f.id}" data-action-arg2="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <label class="s4-field">
            <span>Destination</span>
            <input type="text" class="s4-input-mono" aria-label="${c(f.label)} destination" placeholder="${c(f.placeholder)}" value="${c(S.destination||"")}" data-change-action="s4UpdateContactFieldValue" data-action-arg="${f.id}" data-action-arg2="destination">
          </label>
          <div class="s4-subhead">Send these alert levels</div>
          <div class="s4-tier-checks">
            ${ee.map($=>`
                <label class="s4-check">
                  <input type="checkbox" ${Array.isArray(S.levels)&&S.levels.includes($)?"checked":""} data-change-action="s4ToggleContactLevel" data-action-arg="${f.id}" data-action-arg2="${$}">
                  <span class="s4-level-dot s4-dot-${$}"></span>
                  ${_[$].label}
                </label>
              `).join("")}
          </div>
        </div>
        ${l(f.id)}
        <footer class="s4-card-footer">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="${f.id}" ${v(f.id)?"disabled":""}>${v(f.id)?"Testing\u2026":"Send Test"}</button>
        </footer>
      </article>
    `:`
        <article class="s4-list-row is-off">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${c(f.label)}</h3>
              <span class="s4-subtle-pill">Disabled by admin</span>
            </div>
            ${a?'<button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4SwitchTab" data-action-arg="dispatchers" data-action-arg2="gateways">Configure in Dispatchers \u2192</button>':""}
          </div>
        </article>
      `}).join(""),F=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${te.smartphone}</span>
            <div>
              <div class="s4-inline-title">
                <h2>Connected App</h2>
                <span class="s4-always-on-pill">Always On</span>
                ${N({id:"section:connected-app",title:"Connected App",description:"Alerts matching your rules are always sent via Mobile Push to devices signed into your account.",helpText:"Use Device Notification Settings on your phone to customize sound and Do Not Disturb behavior."})}
              </div>
              <p class="s4-muted">Primary push delivery to your signed-in devices. Cannot be switched off.</p>
            </div>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-icon-text" data-click-action="s4SwitchTab" data-action-arg="alerts" data-action-arg2="levels">
            ${te.tune}
            <span>Device Notification Settings</span>
          </button>
        </div>

        <div class="s4-os-channels-strip">
          <span class="s4-os-channels-label">4 Local OS Channels:</span>
          <div class="s4-os-channels-pills">
            ${At.map(f=>`<span class="s4-tier-pill s4-tier-pill-${f.tier}">${c(f.text)}</span>`).join("")}
          </div>
        </div>

        <div class="s4-device-table">${g}</div>

        ${l("push")}

        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push" ${v("push")?"disabled":""}>${v("push")?"Testing\u2026":"Test Connected App"}</button>
        </div>
      </div>
  `,A=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h2>Monitored Places</h2>
              ${N({id:"section:monitored-places",title:"Monitored Places Display Rollup",description:"Controls whether notifications summarize a fully impacted location group under one group name instead of listing every site individually.",helpText:"Display grouping only \u2014 every tracked location continues to be monitored."})}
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
          ${N({id:"section:external-contacts",title:"Other Contact Methods",description:"Forward matching location alerts to Email, Telegram, WhatsApp, or Signal based on the alert levels you choose.",helpText:"Each method must be enabled by an administrator in Dispatchers before you can activate it."})}
        </div>
        <p class="s4-muted">Optional. Also send matching alerts by email or messaging app.</p>
        <div class="s4-row-list">${w}</div>
      </div>
  `;return G({app:F,places:A,methods:x},p)}var Ct='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';function re(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function Se(e,t){return t?.configured?t.source==="env"?`<span class="s4-secret-status is-ok">${c(e)}: Configured via environment</span>`:`<span class="s4-secret-status is-ok">${c(e)}: Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>`:`<span class="s4-secret-status is-missing">${c(e)}: Not configured</span>`}function ze({systemDispatchers:e,expandedDispatcherId:t=null,testResults:a={},testingKeys:n=new Set,pendingMutations:i=new Set,fieldErrors:r={},subPage:p=null}){let o=e||{},d=o.push||{configured:!1,serviceAccount:{}},l=o.email||{enabled:!1,provider:"ses",configured:!1},v=o.telegram||{enabled:!1,configured:!1},g=o.whatsapp||{enabled:!1,configured:!1},w=o.signal||{enabled:!1,configured:!1},F=u=>Q(a?.[`dispatcher:${u}`]||null,{isTesting:!!n?.has?.(`dispatcher:${u}`),configureAction:"s4ToggleDispatcherConfig",configureArg:u,configureLabel:"Configure"}),A=u=>!!n?.has?.(`dispatcher:${u}`),x=u=>!!i?.has?.(`save:dispatcher:${u}`),f=u=>!!i?.has?.(`clear:dispatcher:${u}`),h=u=>x(u)||f(u),S=l.provider==="ses"?l.sesSecret:l.provider==="smtp"?l.smtpPass:l[`${l.provider}Key`],$=`
      ${d.configured?"":'<div class="s4-banner-warn">Mobile Push credentials are not configured. Background mobile push notifications will not be delivered until configured below.</div>'}

      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${Ct}</span>
            <div>
              <div class="s4-inline-title">
                <h2>Connected App / Mobile Push</h2>
                <span class="s4-always-on-pill">Always On${d.configured?" \xB7 Ready":""}</span>
                ${d.configured?"":'<span class="s4-status-pill warn">Needs Config</span>'}
                ${N({id:"dispatcher:push",title:"Connected App / Mobile Push",description:"Delivers real-time location alerts directly to signed-in mobile devices using your write-only push service account credentials.",helpText:"Credentials are stored write-only and never displayed again after saving."})}
              </div>
              <p class="s4-muted">Mobile Push service account credentials (write-only).</p>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="push" ${A("push")?"disabled":""}>${A("push")?"Testing\u2026":"Send Test"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact ${t==="push"?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${t==="push"?"Close":"Configure"}</button>
          </div>
        </div>

        ${F("push")}

        <div class="s4-secret-inline-bar">
          ${Se("Service Account JSON",d.serviceAccount)}
          <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${d.serviceAccount?.configured?"Replace":"Add Key"}</button>
        </div>

        ${t==="push"?`
          <div class="s4-endpoint-drawer">
            <div class="s4-secret-row">
              <label for="s4-secret-fcm">Mobile Push Service Account JSON</label>
              ${re(d.serviceAccount)}
            </div>
            <textarea id="s4-secret-fcm" aria-label="Mobile Push Service Account JSON" rows="3" placeholder="Paste service account JSON to replace" class="s4-textarea ${r["s4-secret-fcm"]?"field-invalid":""}" ${I("s4-secret-fcm",r["s4-secret-fcm"])}></textarea>
            ${R("s4-secret-fcm",r["s4-secret-fcm"])}
            <div class="s4-row-actions">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" data-action-arg3="s4-secret-fcm" ${h("push.serviceAccount")?"disabled":""}>${x("push.serviceAccount")?"Saving\u2026":"Save Key"}</button>
              ${d.serviceAccount?.configured?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" ${h("push.serviceAccount")?"disabled":""}>${f("push.serviceAccount")?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
          </div>
        `:""}
      </div>

  `,m=`
      <div class="s4-card">
        <h2>Email &amp; Messaging Gateways</h2>
        <p class="s4-muted">Turn on a gateway here before anyone can choose it under Dispatch.</p>
        <div class="s4-row-list">
        <!-- Email Gateway -->
        <article class="s4-list-row ${l.enabled?"":"is-off"}">
          <div class="s4-method-body">
            <div class="s4-card-head">
              <div class="s4-inline-title">
                <h3>Email Gateway</h3>
                <span class="s4-status-pill ${l.enabled?l.configured?"ok":"warn":"off"}">${l.enabled?l.configured?"Ready":"Needs Config":"Disabled"}</span>
                ${N({id:"dispatcher:email",title:"Email Gateway",description:"Sends matching location alerts to user email addresses using your configured outbound email provider.",helpText:"Supports SES, SMTP, Resend, SendGrid, and Postmark."})}
              </div>
              <label class="switch-toggle" title="Toggle Email Gateway">
                <input type="checkbox" aria-label="Enable Email Gateway" ${l.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="email.enabled">
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="s4-inline-two-col">
              <select aria-label="Email Provider" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.provider">
                ${["ses","smtp","resend","sendgrid","postmark"].map(u=>`<option value="${u}" ${l.provider===u?"selected":""}>${u.toUpperCase()}</option>`).join("")}
              </select>
              <input type="email" class="s4-input-mono" aria-label="From address" value="${c(l.from||"")}" placeholder="alerts@yourdomain.com" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.from">
            </div>

            <div class="s4-secret-inline-bar">
              ${Se("Credentials",S)}
              <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${S?.configured?"Replace":"Set Key"}</button>
            </div>

            ${t==="email"?`
              <div class="s4-endpoint-drawer">
                ${l.provider==="ses"?`
                  <label class="s4-field s4-mb-sm">
                    <span>AWS SES Region</span>
                    <select class="s4-input-mono" aria-label="AWS SES Region" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.sesRegion">
                      ${Array.from(new Set([...l.sesRegion?[l.sesRegion]:[],"us-east-1","us-east-2","us-west-2","ca-central-1","eu-west-1","eu-west-2","eu-central-1","ap-south-1","ap-southeast-1","ap-southeast-2","ap-northeast-1"])).map(u=>`<option value="${c(u)}" ${(l.sesRegion||"us-east-1")===u?"selected":""}>${c(u)}</option>`).join("")}
                    </select>
                  </label>
                  <div class="s4-secret-row"><span>AWS Access Key / Secret</span>${re(l.sesSecret)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-ses-key" aria-label="AWS Access Key ID" class="s4-input-mono ${r["s4-secret-ses-key"]?"field-invalid":""}" ${I("s4-secret-ses-key",r["s4-secret-ses-key"])} placeholder="AWS Access Key ID">
                    <input type="password" id="s4-secret-ses-sec" aria-label="AWS Secret Access Key" class="s4-input-mono ${r["s4-secret-ses-sec"]?"field-invalid":""}" ${I("s4-secret-ses-sec",r["s4-secret-ses-sec"])} placeholder="AWS Secret Access Key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSesSecrets" ${x("email.ses")?"disabled":""}>${x("email.ses")?"Saving\u2026":"Save SES"}</button>
                  </div>
                  ${R("s4-secret-ses-key",r["s4-secret-ses-key"])}
                  ${r["s4-secret-ses-sec"]&&r["s4-secret-ses-sec"]!==r["s4-secret-ses-key"]?R("s4-secret-ses-sec",r["s4-secret-ses-sec"]):r["s4-secret-ses-sec"]?`<span id="s4-secret-ses-sec-error" class="sr-only" data-validation-managed="true">${c(r["s4-secret-ses-sec"])}</span>`:""}
                `:""}
                ${l.provider==="smtp"?`
                  <div class="s4-tier-grid">
                    <label class="s4-field"><span>SMTP Host</span><input type="text" class="s4-input-mono" value="${c(l.smtpHost||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpHost"></label>
                    <label class="s4-field"><span>Port</span><input type="number" class="s4-input-mono" value="${c(l.smtpPort||587)}" data-change-action="s4UpdateDispatcherFieldNumber" data-action-arg="email.smtpPort"></label>
                    <label class="s4-field"><span>Username</span><input type="text" class="s4-input-mono" value="${c(l.smtpUser||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpUser"></label>
                    <label class="s4-field"><span>Password ${re(l.smtpPass)}</span><input type="password" id="s4-secret-smtp" class="s4-input-mono ${r["s4-secret-smtp"]?"field-invalid":""}" ${I("s4-secret-smtp",r["s4-secret-smtp"])} placeholder="Replace password">${R("s4-secret-smtp",r["s4-secret-smtp"])}</label>
                  </div>
                  <div class="s4-row-actions">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.smtpPass" data-action-arg3="s4-secret-smtp" ${h("email.smtpPass")?"disabled":""}>${x("email.smtpPass")?"Saving\u2026":"Save Key"}</button>
                  </div>
                `:""}
                ${["resend","sendgrid","postmark"].includes(l.provider)?`
                  <div class="s4-secret-row"><label for="s4-secret-${l.provider}">${l.provider.toUpperCase()} API Key</label>${re(l[`${l.provider}Key`])}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${l.provider}" aria-label="${l.provider.toUpperCase()} API Key" class="s4-input-mono ${r[`s4-secret-${l.provider}`]?"field-invalid":""}" ${I(`s4-secret-${l.provider}`,r[`s4-secret-${l.provider}`])} placeholder="Paste new ${l.provider} key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.${l.provider}Key" data-action-arg3="s4-secret-${l.provider}" ${h(`email.${l.provider}Key`)?"disabled":""}>${x(`email.${l.provider}Key`)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="email.${l.provider}Key" ${h(`email.${l.provider}Key`)?"disabled":""}>${f(`email.${l.provider}Key`)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${R(`s4-secret-${l.provider}`,r[`s4-secret-${l.provider}`])}
                `:""}
              </div>
            `:""}
          </div>

          ${F("email")}

          <footer class="s4-card-footer">
            <button type="button" class="s4-btn-secondary s4-btn-compact ${t==="email"?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${t==="email"?"Close":"Configure"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="email" ${A("email")?"disabled":""}>${A("email")?"Testing\u2026":"Send Test"}</button>
          </footer>
        </article>

        ${[{id:"telegram",label:"Telegram Bot",credLabel:"Bot Token",obj:v,secretField:"telegram.botToken",secretObj:v.botToken,placeholder:"bot123456:ABC..."},{id:"whatsapp",label:"WhatsApp Cloud API",credLabel:"Cloud API Token",obj:g,secretField:"whatsapp.accessToken",secretObj:g.accessToken,placeholder:"Enter Meta Cloud API Token (write-only)\u2026"},{id:"signal",label:"Signal REST Gateway",credLabel:"API Token",obj:w,secretField:"signal.apiToken",secretObj:w.apiToken,placeholder:"Bearer token (optional)"}].map(u=>`
          <article class="s4-list-row ${u.obj.enabled?"":"is-off"}">
            <div class="s4-method-body">
              <div class="s4-card-head">
                <div class="s4-inline-title">
                  <h3>${c(u.label)}</h3>
                  <span class="s4-status-pill ${u.obj.enabled?u.obj.configured?"ok":"warn":"off"}">${u.obj.enabled?u.obj.configured?"Ready":"Needs Config":"Disabled"}</span>
                  ${N({id:`dispatcher:${u.id}`,title:u.label,description:`Enables outbound location alert delivery through ${u.label} when users opt in under Dispatch.`,helpText:"Credentials are stored write-only."})}
                </div>
                <label class="switch-toggle" title="Toggle ${c(u.label)}">
                  <input type="checkbox" aria-label="Enable ${c(u.label)}" ${u.obj.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="${u.id}.enabled">
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div class="s4-secret-inline-bar">
                ${Se(u.credLabel,u.secretObj)}
                <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${u.id}">${u.secretObj?.configured?"Replace":"Set Key"}</button>
              </div>

              ${t===u.id?`
                <div class="s4-endpoint-drawer">
                  ${u.id==="whatsapp"?`<label class="s4-field"><span>Phone Number ID</span><input type="text" class="s4-input-mono" value="${c(g.phoneNumberId||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="whatsapp.phoneNumberId"></label>`:""}
                  ${u.id==="signal"?`
                    <div class="s4-tier-grid">
                      <label class="s4-field"><span>Signal API URL (HTTPS)</span><input type="url" class="s4-input-mono" value="${c(w.apiUrl||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.apiUrl"></label>
                      <label class="s4-field"><span>Sender Number</span><input type="tel" class="s4-input-mono" value="${c(w.senderNumber||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.senderNumber"></label>
                    </div>
                  `:""}
                  <div class="s4-secret-row"><label for="s4-secret-${u.id}">${c(u.credLabel)}</label>${re(u.secretObj)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${u.id}" aria-label="${c(u.label)} ${c(u.credLabel)}" class="s4-input-mono ${r[`s4-secret-${u.id}`]?"field-invalid":""}" ${I(`s4-secret-${u.id}`,r[`s4-secret-${u.id}`])} placeholder="${c(u.placeholder)}" autocomplete="new-password">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="${u.secretField}" data-action-arg3="s4-secret-${u.id}" ${h(u.secretField)?"disabled":""}>${x(u.secretField)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="${u.secretField}" ${h(u.secretField)?"disabled":""}>${f(u.secretField)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${R(`s4-secret-${u.id}`,r[`s4-secret-${u.id}`])}
                </div>
              `:""}
            </div>

            ${F(u.id)}

            <footer class="s4-card-footer">
              <button type="button" class="s4-btn-secondary s4-btn-compact ${t===u.id?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${u.id}">${t===u.id?"Close":"Configure"}</button>
              <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="${u.id}" ${A(u.id)?"disabled":""}>${A(u.id)?"Testing\u2026":"Send Test"}</button>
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
              <h2>Simulated Alert Drills</h2>
              ${N({id:"section:simulated-drills",title:"Simulated Alert Drills",description:"Sends a clearly labeled test alert across active delivery channels so you can verify routing end-to-end.",helpText:"Simulated alerts do not represent real weather or public safety events."})}
            </div>
            <p class="s4-muted">Trigger a simulated multi-channel test alert across active gateways to verify delivery routing.</p>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="triggerEmergencyDrill">Launch Drill</button>
        </div>
      </div>
  `;return G({push:$,gateways:m,drills:C},p)}function xt(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function We({systemFeeds:e,catalog:t,expandedFeedConfigId:a=null,liveFeedStatus:n=null,testResults:i={},testingKeys:r=new Set,pendingMutations:p=new Set,fieldErrors:o={},subPage:d=null}){let l=e?.feeds||{},v=!!r?.has?.("feed:poll_all"),g=i?.["feed:poll_all"]||null,w=Q(g,{isTesting:v}),F=!!p?.has?.("save:feed:airnow.apiKey"),A=!!p?.has?.("clear:feed:airnow.apiKey"),x=F||A,f=m=>{let C=l[m.id]?.enabled!==!1,u=a===m.id,E=n?.[m.id],U=C&&m.id==="airnow"&&!e?.airnow?.apiKey?.configured,b=C&&E&&E.ok===!1,O=C?"Active":"Disabled",M=C?"ok":"off";if(U)O="Needs Config",M="warn";else if(b){let Ee=typeof E.unreachableMins=="number"?` (${E.unreachableMins}m ago)`:"";O=`Error \xB7 ${E.error?String(E.error).slice(0,28):"Upstream"}${Ee}`,M="error"}else C&&E?.lastCheck&&(O=`Active \xB7 ${Math.max(1,Math.round((Date.now()-Number(E.lastCheck))/6e4))}m ago`);let K=["s4-endpoint-card",C?"":"is-off",U?"is-needs-config":"",u?"is-expanded":""].filter(Boolean).join(" "),Z=!!e?.airnow?.apiKey?.configured,le=u?`
      <div class="s4-endpoint-drawer">
        ${m.id==="nws"?`
          <label class="s4-field">
            <span>NOAA Fair-Use Compliance Email (NWS User-Agent)</span>
            <input type="email" class="s4-input-mono" placeholder="alerts@yourdomain.com" value="${c(e?.nws?.contactEmail||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="nws.contactEmail">
          </label>
          ${e?.nws?.envContactEmailConfigured?'<p class="s4-muted">Also supplied via environment variable <code class="s4-code-inline">NWS_CONTACT_EMAIL</code>.</p>':""}
        `:""}
        ${m.id==="airnow"?`
          <div class="s4-secret-box">
            <div class="s4-secret-row">
              <label for="s4-secret-airnow">AirNow API Key (Write-Only)</label>
              ${xt(e?.airnow?.apiKey)}
            </div>
            <div class="s4-secret-controls">
              <input type="password" id="s4-secret-airnow" aria-label="AirNow API Key" class="s4-input-mono ${o["s4-secret-airnow"]?"field-invalid":""}" ${I("s4-secret-airnow",o["s4-secret-airnow"])} placeholder="${Z?"Paste new API key to replace\u2026":"Enter AirNow API Key (write-only)\u2026"}" autocomplete="new-password">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow" ${x?"disabled":""}>${F?"Saving\u2026":Z?"Replace":"Save Key"}</button>
              ${Z?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" ${x?"disabled":""}>${A?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
            ${R("s4-secret-airnow",o["s4-secret-airnow"])}
          </div>
        `:""}
        ${m.id==="ipaws"?`
          <label class="s4-field">
            <span>Custom Public Alert Feed URL (Optional)</span>
            <input type="url" class="s4-input-mono" placeholder="https://..." value="${c(e?.ipaws?.feedUrl||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="ipaws.feedUrl">
          </label>
          <label class="s4-check">
            <input type="checkbox" ${e?.ipaws?.includeOpenFema!==!1?"checked":""} data-change-action="s4UpdateAdminFeedFieldChecked" data-action-arg="ipaws.includeOpenFema">
            Include OpenFEMA Disaster Declarations
          </label>
        `:""}
        ${m.requiresAdminConfig?"":`<div class="s4-muted-note">No credentials required. Public endpoint polled every ${m.cadenceMinutes} minutes.</div>`}
      </div>
    `:"",z=!u&&U?`
        <div class="s4-inline-secret-prompt">
          <input type="password" id="s4-secret-airnow-inline" aria-label="AirNow API Key" class="s4-input-mono ${o["s4-secret-airnow-inline"]?"field-invalid":""}" ${I("s4-secret-airnow-inline",o["s4-secret-airnow-inline"])} placeholder="Enter AirNow API Key (write-only)\u2026" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow-inline" ${x?"disabled":""}>${F?"Saving\u2026":"Save Key"}</button>
        </div>
        ${R("s4-secret-airnow-inline",o["s4-secret-airnow-inline"])}
      `:"",J=`feed:${m.id}`,H=!!r?.has?.(J),rt=i?.[J]||null,lt=Q(rt,{isTesting:H,configureAction:m.requiresAdminConfig?"s4ToggleAdminFeedConfig":"",configureArg:m.id,configureLabel:"Configure"});return`
      <article class="${K}">
        <div class="s4-endpoint-head">
          <div class="s4-endpoint-head-left">
            <label class="switch-toggle" title="Toggle ${c(m.label)}">
              <input type="checkbox" aria-label="Enable ${c(m.label)} feed" ${C?"checked":""} data-change-action="s4ToggleAdminFeed" data-action-arg="${m.id}">
              <span class="switch-slider"></span>
            </label>
            ${X(ne(m.id),18)}
            <span class="s4-feed-name">${c(m.label)}</span>
            ${N({id:`admin-feed:${m.id}`,title:m.plainLabel||m.label,description:m.description||`${m.label} server-polled feed.`,helpText:ye(m)})}
            <span class="s4-status-pill ${M}">${c(O)}</span>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestAdminFeed" data-action-arg="${m.id}" ${H?"disabled":""}>${H?"Testing\u2026":"Test Connection"}</button>
            ${m.requiresAdminConfig?`<button type="button" class="s4-btn-secondary s4-btn-compact ${u?"s4-btn-active":""}" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="${m.id}">${u?"Configure \u25B4":"Configure \u25BE"}</button>`:""}
          </div>
        </div>
        ${lt}
        ${z}
        ${le}
      </article>
    `},h=(t||[]).map(f).join(""),S=`
      <div class="s4-card">
        <div class="s4-card-head">
          <h2>Feeds</h2>
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4ForcePollAllFeeds" ${v?"disabled":""}>${v?"Polling All Feeds\u2026":"Force Poll All Feeds"}</button>
        </div>
        <p class="s4-muted">
          Turning a feed off here stops it for everyone and marks it "Feed off" on their Alerts screen; their own rules are kept. Map-only layers (Rivers, NDBC, IEM, Flights) load in the browser when switched on.
        </p>
        ${w}
        <div class="s4-feed-list">${h}</div>
      </div>
  `,$=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-inline-title">
            <h2>Feed Outage &amp; Stale Threshold</h2>
            ${N({id:"section:system-policy",title:"Feed Outage & Stale Threshold",description:"Sets how long a feed can go without a successful check before it is flagged as stale.",helpText:"Stale feed threshold defaults to 20 minutes. User registration policy is managed in the Users tab."})}
          </div>
        </div>
        <div class="s4-tier-grid s4-mt-md">
          <label class="s4-field s4-field-short">
            <span>Feed Outage / Stale Alert Threshold</span>
            <select data-change-action="s4UpdateAdminFeedFieldNumber" data-action-arg="feedStaleThresholdMinutes">
              ${[5,10,15,20,30,45,60,90,120].map(m=>`<option value="${m}" ${Number(e?.feedStaleThresholdMinutes??20)===m?"selected":""}>${m} minutes</option>`).join("")}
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
  `;return G({feeds:S,policy:$},d)}var q="s4-secret-flyitaly",Ve={adsblol:[30,60],flyitaly:[10,15,30,60]},Ft=[["Weather data, radar, storm data, tornado surveys and outlooks","NOAA / National Weather Service","https://www.weather.gov/"],["Past warnings, watches and tornado reports","Iowa State University, Iowa Environmental Mesonet","https://mesonet.agron.iastate.edu/"],["Flood zones","FEMA National Flood Hazard Layer","https://www.fema.gov/flood-maps/national-flood-hazard-layer"],["Street and dark maps","OpenFreeMap \xA9 OpenMapTiles, data from OpenStreetMap","https://openfreemap.org"],["Satellite and terrain maps","U.S. Geological Survey","https://www.usgs.gov/programs/national-geospatial-program/national-map"],["Flights (default)","adsb.lol, Open Database License","https://www.adsb.lol/"],["Flights (with a key)","FlyItalyADSB, CC BY-SA 4.0","https://flyitalyadsb.com"]],Ae=(e,t)=>e.map(([a,n])=>`<option value="${a}" ${String(a)===String(t)?"selected":""}>${c(n)}</option>`).join("");function Et({flights:e,usage:t,isTesting:a,testMessage:n,busy:i,fieldErrors:r}){let p=!!e.apiKey?.configured,o=e.source==="flyitaly"?"flyitaly":"adsblol",d=Ve[o].includes(Number(e.refreshSeconds))?Number(e.refreshSeconds):o==="flyitaly"?15:30,l=g=>o==="flyitaly"?Ne(g):`${g} seconds`,v=(g,w,F)=>`
    <label class="s4-check">
      <input type="radio" name="s4-flight-source" value="${g}" ${o===g?"checked":""} data-change-action="s4SetFlightSource">
      <span><strong>${w}</strong><br><span class="s4-muted">${F}</span></span>
    </label>`;return`
    <div class="s4-card">
      <div class="s4-card-head">
        <h2>Flight source</h2>
        <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestFlights" ${a?"disabled":""}>${a?"Testing\u2026":"Test"}</button>
      </div>
      <p class="s4-muted">Used by everyone on this server. Only one source is on at a time.</p>
      ${v("adsblol","adsb.lol","No key. 500 requests a day, updated every 30 seconds or slower.")}
      ${v("flyitaly","FlyItalyADSB","Needs your free key. 300,000 requests a month, updated as often as every 10 seconds.")}
      ${o==="flyitaly"&&!p?'<p class="s4-muted-note" role="status">Add a key below. Until then, flights keep coming from adsb.lol.</p>':""}
      <label class="s4-field s4-mt-sm">
        <span>Refresh flights every</span>
        <select data-change-action="s4UpdateAdminFeedFieldNumber" data-action-arg="flights.refreshSeconds">
          ${Ae(Ve[o].map(g=>[g,l(g)]),d)}
        </select>
      </label>
      ${o==="flyitaly"?'<p class="s4-muted">Viewing hours are shared by everyone. The free plan also allows 30 requests a minute.</p>':""}
      ${t?`<p class="s4-muted" id="s4-flight-usage">${c(Pe(t,t.period==="day"?Math.max(30,d):d))}</p>`:""}
      ${n?`<p class="s4-muted-note" role="status">${c(n)}</p>`:""}
      <div class="s4-secret-box s4-mt-md">
        <div class="s4-secret-row">
          <label for="${q}">FlyItalyADSB key</label>
          <span class="${p?"s4-ok-pill":"s4-warn-pill"}">${p?"Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)":"Not added"}</span>
        </div>
        <div class="s4-secret-controls">
          <input type="password" id="${q}" class="s4-input-mono ${r[q]?"field-invalid":""}" ${I(q,r[q])} placeholder="${p?"Paste a new key to replace it":"Paste your key"}" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="flights.apiKey" data-action-arg3="${q}" ${i?"disabled":""}>${p?"Replace":"Save key"}</button>
          ${p?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="flights.apiKey" ${i?"disabled":""}>Remove</button>`:""}
        </div>
        ${R(q,r[q])}
        <p class="s4-muted">The key stays on the server and is never shown again. Get one at <a href="https://flyitalyadsb.com" target="_blank" rel="noopener">flyitalyadsb.com</a>.</p>
      </div>
    </div>`}function qe({systemFeeds:e,isAdmin:t,usage:a,testMessage:n="",testingKeys:i=new Set,pendingMutations:r=new Set,fieldErrors:p={}}){let o=r.has("save:feed:flights.apiKey")||r.has("clear:feed:flights.apiKey");return`
    <section class="s4-section">
      <div class="s4-card">
        <div class="s4-card-head"><h2>Tornado layers</h2></div>
        <p class="s4-muted">Saved in this browser.</p>
        <label class="s4-field">
          <span>Storms to show</span>
          <select data-change-action="setMapPreference" data-action-arg="stormStrength">${Ae(Oe,ge("stormStrength"))}</select>
        </label>
        <label class="s4-field s4-mt-sm">
          <span>History opens with</span>
          <select data-change-action="setMapPreference" data-action-arg="historyHours">${Ae(_e,ge("historyHours"))}</select>
        </label>
      </div>
      ${t&&e?Et({flights:e.flights||{},usage:a,testMessage:n,isTesting:i.has("flights"),busy:o,fieldErrors:p}):""}
      <div class="s4-card">
        <div class="s4-card-head"><h2>Where map data comes from</h2></div>
        <dl class="s4-credits">
          ${Ft.map(([d,l,v])=>`<div><dt>${c(d)}</dt><dd><a href="${v}" target="_blank" rel="noopener">${c(l)}</a></dd></div>`).join("")}
        </dl>
        <p class="s4-muted">NOAA, the National Weather Service, FEMA and the other sources don't endorse FarWarn. Flood zones are not for insurance decisions.</p>
      </div>
    </section>`}var s={loaded:!1,activeTab:"alerts",subPages:{alerts:"types",contacts:"app",feeds:"feeds",dispatchers:"push"},userAlerts:null,origUserAlerts:null,userContacts:null,origUserContacts:null,systemFeeds:null,origSystemFeeds:null,systemDispatchers:null,origSystemDispatchers:null,dispatcherAvailability:{},feedStatus:null,catalog:[],soundCatalog:[],search:"",filterLevel:"all",expandedFeedIds:new Set,narrowToggledIds:new Set,expandedFeedConfigId:null,expandedDispatcherId:null,dirtySlices:new Set,testResults:{},testingKeys:new Set,loadErrors:{feeds:null,dispatchers:null},retryingSlices:new Set,savingAll:!1,pendingMutations:new Set,fieldErrors:{},formError:"",flightUsage:null,flightTestMessage:""},Je=new WeakSet,Ze=Object.freeze({alerts:"Alerts",contacts:"Dispatch",feeds:"Feed Endpoints",dispatchers:"Dispatchers"});function ca(){return s.dirtySlices.size>0}function da(){return Array.from(s.dirtySlices)}function pa(){return Array.from(s.dirtySlices).map(e=>Ze[e]||e)}var ke=Object.freeze({map:[],alerts:[{id:"types",label:"Alert types"},{id:"levels",label:"Levels & sounds"},{id:"quiet",label:"Quiet hours & snooze"},{id:"allclear",label:"All-clear"}],contacts:[{id:"app",label:"Connected app"},{id:"places",label:"Monitored places"},{id:"methods",label:"Other contact methods"}],feeds:[{id:"feeds",label:"Feeds"},{id:"policy",label:"Outage limit & export"}],dispatchers:[{id:"push",label:"Mobile push"},{id:"gateways",label:"Email & messaging gateways"},{id:"drills",label:"Test drills"}]}),ce=Object.freeze({map:{scopeLabel:"Map settings",saveLabel:"Save Map data",railTitle:"Map data",railNote:"Free public sources. Most are loaded by your browser directly from the source."},alerts:{scopeLabel:"Personal settings",saveLabel:"Save Alerts",railTitle:"Independent Saving",railNote:"Changes to Alerts save on their own without affecting Dispatch or System settings."},contacts:{scopeLabel:"Personal settings",saveLabel:"Save Dispatch",railTitle:"Personal Routing",railNote:"Controls where matching alerts are delivered outside the app."},feeds:{scopeLabel:"System settings",saveLabel:"Save Feed Endpoints",railTitle:"Protected Credentials",railNote:"Saved credentials are hidden and never shown again after saving."},dispatchers:{scopeLabel:"System settings",saveLabel:"Save Dispatchers",railTitle:"Outbound Security",railNote:"Only verified secure web addresses are allowed; private network links and redirects are blocked."}}),se=Object.freeze({map:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14"/><path d="M15 6v14"/></svg>',radar:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="12" x2="18.5" y2="5.5"/></svg>',alerts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',contacts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',feeds:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5" fill="currentColor"/></svg>',dispatchers:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><line x1="6.7" y1="7.3" x2="9.8" y2="9.8"/><line x1="17.3" y1="7.3" x2="14.2" y2="9.8"/><line x1="6.7" y1="16.7" x2="9.8" y2="14.2"/><line x1="17.3" y1="16.7" x2="14.2" y2="14.2"/></svg>'});function Ce(){return String(W.currentUser?.role||"").toLowerCase()==="admin"||!!W.currentUser?.isSysAdmin||!W.currentUser?.uid||W.currentUser?.uid==="system_admin"}function Mt(e,t){let a=String(t).split("."),n=e;for(let i of a){if(!n||typeof n!="object")return;n=n[i]}return n}function T(e,t,a){let n=String(t).split("."),i=e;for(let r=0;r<n.length-1;r++)(!i[n[r]]||typeof i[n[r]]!="object")&&(i[n[r]]={}),i=i[n[r]];i[n[n.length-1]]=a}function B(e){return!!e&&typeof e=="object"&&!Array.isArray(e)}function j(e){return e===void 0?void 0:JSON.parse(JSON.stringify(e))}function Te(e,t,{omitKeys:a=[]}={}){let n=new Set(a),i={},r=B(e)?e:{},p=B(t)?t:{};for(let[o,d]of Object.entries(p)){if(n.has(o))continue;if(!Object.hasOwn(r,o)){i[o]=j(d);continue}let l=r[o];if(Array.isArray(d)&&Array.isArray(l))JSON.stringify(l)!==JSON.stringify(d)&&(i[o]=j(d));else if(B(d)&&B(l)){let v=Te(l,d);Object.keys(v).length>0&&(i[o]=v)}else l!==d&&(i[o]=j(d))}for(let o of Object.keys(r))n.has(o)||Object.hasOwn(p,o)||(i[o]=null);return i}function xe(e,t){if(!B(t))return Array.isArray(t)?j(t):t;let a=B(e)?j(e):{};for(let[n,i]of Object.entries(t))n==="__proto__"||n==="constructor"||n==="prototype"||(i===null?delete a[n]:B(i)?a[n]=xe(B(a[n])?a[n]:{},i):Array.isArray(i)?a[n]=j(i):a[n]=i);return a}function Dt(e){let t=Number(e?.status||0);return t===404||t===405||t===501}async function Xe({endpoint:e,wrapKey:t=null,sliceKey:a,patch:n,omitPutKeys:i=[]}){let r=t?{[t]:n}:n;try{return await L(e,{method:"PATCH",body:JSON.stringify(r)})}catch(p){if(!Dt(p))throw p;let o=await L(e,{method:"GET"}),d=a&&B(o?.[a])?o[a]:o||{},l=xe(d,n);for(let g of i)B(l)&&delete l[g];let v=t?{[t]:l}:l;return await L(e,{method:"PUT",body:JSON.stringify(v)})}}function et(){return s.feedStatus||s.systemFeeds?.feeds||{}}function tt(e){if(e<=0)return"";let t=s.savingAll?"disabled":"";return`
    <div class="s4-sticky-bar" role="status">
      <span><strong>${e}</strong> section${e>1?"s":""} modified</span>
      <div class="s4-row-actions-inline">
        <button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${t}>Discard</button>
        <button type="button" class="s4-btn-primary" data-click-action="s4SaveAll" ${t}>${s.savingAll?"Saving\u2026":"Save Changes"}</button>
      </div>
    </div>
  `}function st(e,t){let a=s.savingAll?"disabled":"";return`
    ${e>0?`<button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${a}>Discard</button>`:""}
    <button type="button" class="s4-btn-primary ${e>0?"is-dirty":""}" data-click-action="s4SaveAll" ${a}>
      ${e>0?'<span class="s4-dirty-dot" aria-hidden="true"></span>':""}${s.savingAll?"Saving\u2026":t.saveLabel}
    </button>
  `}function Lt(){let e=[{key:"feeds",label:"Feed Endpoints",err:s.loadErrors.feeds},{key:"dispatchers",label:"Dispatchers",err:s.loadErrors.dispatchers}].filter(t=>!!t.err);return e.length===0?"":e.map(t=>{let a=s.retryingSlices.has(t.key);return`
        <div class="s4-banner-warn s4-load-error-banner" role="alert" data-s4-load-error="${t.key}">
          <span class="s4-load-error-copy">Unable to load ${c(t.label)}: ${c(t.err)}</span>
          <button type="button" class="s4-btn-secondary s4-btn-compact s4-banner-retry-btn" data-click-action="s4RetryLoadSlice" data-action-arg="${t.key}" ${a?"disabled":""}>${a?"Retrying\u2026":"Retry"}</button>
        </div>
      `}).join("")}function Pt(){let e=document.getElementById("settings-4screen-root");if(!e)return!1;let t=s.dirtySlices.size,a=ce[s.activeTab]||ce.alerts,n=e.querySelector?.(".s4-header-actions");n&&(n.innerHTML=st(t,a));let i=e.querySelector?.(".s4-sticky-bar");if(t>0){let r=tt(t).trim();if(i){let p=i.querySelector?.("span");p&&(p.innerHTML=`<strong>${t}</strong> section${t>1?"s":""} modified`)}else typeof e.insertAdjacentHTML=="function"&&e.insertAdjacentHTML("beforeend",r)}else i&&typeof i.remove=="function"&&i.remove();return!0}var Nt=["clickAction","changeAction","action","actionArg","actionArg2"].concat(["eventKey","lifecycleField","helpId","soundId"]);function at(e,t){let a=r=>r.id||[r.tagName,...Nt.map(p=>r.dataset?.[p]||"")].join("|"),n=document.activeElement,i=n&&n!==e&&e.contains?.(n)?a(n):null;t(),!(!i||e.contains(document.activeElement))&&Array.from(e.querySelectorAll("button, input, select, textarea")).find(r=>a(r)===i)?.focus({preventScroll:!0})}function nt(){let e=document.getElementById("settings-4screen-root"),t=e?.querySelector?.(".s4-feed-list");if(!t)return!1;let{html:a,filteredCount:n}=we({userAlerts:s.userAlerts,catalog:s.catalog,feedStatus:et(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds});at(e,()=>{t.innerHTML=a});let i=e.querySelector?.("[data-s4-expand-all]");i&&(i.textContent=s.expandedFeedIds.size>0?"Collapse All":"Expand All");let r=e.querySelector?.("[data-s4-feed-count]");return r&&(r.textContent=String(n)),!0}function Ot(e,t){let n=document.getElementById("settings-4screen-root")?.querySelector?.(`[data-s4-volume-label="${e}"]`);return n?(n.textContent=`Volume (${Math.round(Number(t)*100)}%)`,Pt(),!0):!1}function pe(e,t,a){let n=e==="feed"?s.systemFeeds:s.systemDispatchers,i=e==="feed"?s.origSystemFeeds:s.origSystemDispatchers;if(!(!t||typeof t!="object"))for(let r of a){let p=Mt(t,r);if(p!==void 0&&(n&&T(n,r,JSON.parse(JSON.stringify(p))),i&&T(i,r,JSON.parse(JSON.stringify(p)))),e==="dispatcher"){let o=String(r).split(".")[0];o&&t[o]&&typeof t[o].configured=="boolean"&&(n&&T(n,`${o}.configured`,t[o].configured),i&&T(i,`${o}.configured`,t[o].configured))}}}function D(e){s.dirtySlices.add(e),y()}async function Fe({force:e=!1}={}){let t=document.getElementById("settings-4screen-root");if(t)try{let a=Ce(),n=async d=>{try{return{data:await L(d),error:null}}catch(l){return{data:null,error:String(l?.message||l||"Request failed")}}},[i,r,p,o]=await Promise.all([L("/api/me/alerts"),L("/api/me/contacts"),a?n("/api/admin/feeds"):Promise.resolve({data:null,error:null}),a?n("/api/admin/dispatchers"):Promise.resolve({data:null,error:null})]);(e||!s.dirtySlices.has("alerts")||!s.userAlerts)&&(s.userAlerts=i?.alerts||{},s.origUserAlerts=JSON.parse(JSON.stringify(s.userAlerts))),s.feedStatus=i?.feedStatus||null,s.catalog=Array.isArray(i?.feedCatalog)?i.feedCatalog:[],s.soundCatalog=Array.isArray(i?.soundCatalog)?i.soundCatalog:[],(e||!s.dirtySlices.has("contacts")||!s.userContacts)&&(s.userContacts=r?.contacts||{},s.origUserContacts=JSON.parse(JSON.stringify(s.userContacts))),s.dispatcherAvailability=r?.dispatcherAvailability||{},a?(s.loadErrors.feeds=p.error,p.data?.feeds&&(e||!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=p.data.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(p.data.feeds))),s.loadErrors.dispatchers=o.error,o.data?.dispatchers&&(e||!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=o.data.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(o.data.dispatchers)))):(s.loadErrors.feeds=null,s.loadErrors.dispatchers=null),e&&s.dirtySlices.clear(),s.loaded=!0,y()}catch(a){let n=document.createElement("div");n.className="s4-banner-warn",n.setAttribute?.("role","alert"),n.textContent=`Unable to load unified settings: ${String(a?.message||a)}`;let i=document.createElement("button");i.type="button",i.className="s4-btn-secondary s4-btn-compact s4-banner-retry-btn",i.textContent="Retry",i.addEventListener?.("click",()=>{i.disabled=!0,i.textContent="Retrying\u2026",Fe({force:e})}),n.appendChild(i),t.textContent="",t.appendChild(n)}}async function _t(e){if(e!=="feeds"&&e!=="dispatchers")return Fe();if(!s.retryingSlices.has(e)){s.retryingSlices.add(e),y();try{if(e==="feeds"){let t=await L("/api/admin/feeds");s.loadErrors.feeds=null,t?.feeds&&(!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=t.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(t.feeds))),k("Feed Endpoints loaded.")}else{let t=await L("/api/admin/dispatchers");s.loadErrors.dispatchers=null,t?.dispatchers&&(!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=t.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(t.dispatchers))),k("Dispatchers loaded.")}}catch(t){s.loadErrors[e]=String(t?.message||t||"Request failed"),k(`Failed to reload ${Ze[e]||e}: ${s.loadErrors[e]}`)}finally{s.retryingSlices.delete(e),y()}}}var Ge=new WeakSet,de=new WeakMap;function ae(e,{restoreFocus:t=!1}={}){if(!e)return;let a=e.querySelector?.("#s4-help-popover"),n=de.get(e)||null;a&&(a.hidden=!0,a.innerHTML=""),n&&(n.setAttribute("aria-expanded","false"),n.classList?.remove?.("is-active"),de.delete(e),t&&typeof n.focus=="function"&&n.focus())}function Qe(e,t){if(!e||!t)return;let a=t.querySelector?.("#s4-help-popover");if(!a)return;if((de.get(t)||null)===e&&!a.hidden){ae(t,{restoreFocus:!0});return}ae(t,{restoreFocus:!1});let i=e.dataset?.helpTitle||"Alert Guide",r=e.dataset?.helpDesc||"",p=e.dataset?.helpExtra||"";a.innerHTML=`
    <div class="s4-help-popover-head">
      <span class="s4-help-popover-badge">Catalog Plain-Language Guide</span>
      <button type="button" class="s4-help-popover-close" data-action="s4-close-help" aria-label="Close guide">&times;</button>
    </div>
    <h4 class="s4-help-popover-title" id="s4-help-popover-title">${c(i)}</h4>
    <p class="s4-help-popover-desc">${c(r)}</p>
    ${p?`<div class="s4-help-popover-threshold"><span class="s4-help-popover-threshold-label">Threshold &amp; Details</span><span class="s4-help-popover-threshold-text">${c(p)}</span></div>`:""}
    <div class="s4-help-popover-footer">
      <span>Press Esc to close</span>
    </div>
  `,a.hidden=!1,e.setAttribute("aria-expanded","true"),e.classList?.add?.("is-active"),de.set(t,e)}function Ut(e){!e||Ge.has(e)||typeof e.addEventListener!="function"||(Ge.add(e),e.addEventListener("click",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a)){let i=e.querySelector?.("#s4-help-popover");i&&!i.hidden&&!i.contains(t.target)&&ae(e,{restoreFocus:!1});return}let n=a.dataset.action;n==="s4-preview-tone"?typeof window.s4PreviewTone=="function"&&window.s4PreviewTone(a.dataset.soundId):n==="s4-toggle-help"?(t.stopPropagation?.(),Qe(a,e)):n==="s4-close-help"&&(t.stopPropagation?.(),ae(e,{restoreFocus:!0}))}),e.addEventListener("keydown",t=>{if(t.key==="Escape"){let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),ae(e,{restoreFocus:!0}));return}if(t.key==="Enter"||t.key===" "){let a=t.target?.closest?.('[data-action="s4-toggle-help"]');a&&e.contains(a)&&(t.preventDefault?.(),Qe(a,e))}}),typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("keydown",t=>{if(t.key!=="Escape")return;let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),ae(e,{restoreFocus:!0}))}),e.addEventListener("change",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a))return;let n=a.dataset.action;n==="s4-update-threshold-bool"?it(a.dataset.thresholdPath,a.checked):n==="s4-update-lifecycle"?Qt(a.dataset.eventKey,a.dataset.lifecycleField,a.checked):n==="s4-set-event-override"&&Gt(a.dataset.eventKey,a.value)}))}var Ye=null;function y(){let e=document.getElementById("settings-4screen-root");if(!e)return;if(Ut(e),!s.loaded){e.innerHTML='<div class="s4-muted-note">Loading settings\u2026</div>';return}let t=Ce();!t&&(s.activeTab==="feeds"||s.activeTab==="dispatchers")&&(s.activeTab="alerts");let a=ce[s.activeTab]||ce.alerts,n=ke[s.activeTab]||ke.alerts,i=s.subPages[s.activeTab],r=[{id:"alerts",label:"Alerts",shortLabel:"Alerts",icon:se.alerts},{id:"contacts",label:"Dispatch",shortLabel:"Dispatch",icon:se.contacts},{id:"map",label:"Map data",shortLabel:"Map",icon:se.map}],p=t?[{id:"feeds",label:"Feed Endpoints",shortLabel:"Feeds",icon:se.feeds},{id:"dispatchers",label:"Dispatchers",shortLabel:"Dispatchers",icon:se.dispatchers}]:[],o=[...r,...p],d="";s.activeTab==="alerts"?d=je({userAlerts:s.userAlerts,catalog:s.catalog,soundCatalog:s.soundCatalog,feedStatus:et(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds,subPage:i}):s.activeTab==="contacts"?d=Ke({userContacts:s.userContacts,dispatcherAvailability:s.dispatcherAvailability,isAdmin:t,displayRollup:s.userAlerts?.displayRollup!==!1,testResults:s.testResults,testingKeys:s.testingKeys,subPage:i}):s.activeTab==="map"?d=qe({systemFeeds:s.systemFeeds,isAdmin:t,usage:s.flightUsage,testMessage:s.flightTestMessage,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors}):s.activeTab==="feeds"?d=We({systemFeeds:s.systemFeeds,catalog:s.catalog,expandedFeedConfigId:s.expandedFeedConfigId,liveFeedStatus:W.currentFeedStatus?.feeds||null,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:i}):s.activeTab==="dispatchers"&&(d=ze({systemDispatchers:s.systemDispatchers,expandedDispatcherId:s.expandedDispatcherId,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:i}));let l=t?Lt():"",v=s.formError?`<div id="s4-save-error-summary" class="form-error-summary" role="alert"><div class="form-error-summary-title">Unable to save settings</div><div>${c(s.formError)}</div></div>`:"",g=s.dirtySlices.size,w=tt(g),F=$=>`
    <div class="${$}">
      ${n.map(m=>`<button type="button" class="s4-subnav-item ${m.id===i?"active":""}" ${m.id===i?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${s.activeTab}" data-action-arg2="${m.id}">${c(m.label)}</button>`).join("")}
    </div>
  `,A=$=>`
    <button type="button" class="s4-nav-item ${s.activeTab===$.id?"active":""}" ${s.activeTab===$.id?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${$.id}">
      <span class="s4-nav-icon">${$.icon}</span>
      <span class="s4-nav-label">${$.label}</span>
    </button>
    ${s.activeTab===$.id?F("s4-subnav"):""}
  `,x=`${s.activeTab}/${i}`,f=e.closest?.(".view-panel"),h=x===Ye?f?.scrollTop:0;Ye=x;let S=`
    <div class="s4-workspace">
      <header class="s4-header">
        <div class="s4-header-brand">
          <span class="s4-brand-icon">${se.radar}</span>
          <h1 class="s4-header-title">Settings</h1>
          <span class="s4-scope-label">${a.scopeLabel}</span>
        </div>
        <div class="s4-header-actions">
          ${st(g,a)}
        </div>
      </header>

      <div class="s4-mobile-switcher" role="tablist" aria-label="Settings sections" data-tab-count="${o.length}">
        ${o.map($=>`
          <button type="button" role="tab" aria-selected="${s.activeTab===$.id?"true":"false"}" class="s4-mobile-seg ${s.activeTab===$.id?"active":""}" data-click-action="s4SwitchTab" data-action-arg="${$.id}">
            ${$.shortLabel}
          </button>
        `).join("")}
      </div>
      ${F("s4-mobile-subnav")}

      <div class="s4-shell">
        <aside class="s4-nav" aria-label="Settings sections">
          <div class="s4-nav-group">
            <div class="s4-nav-group-title">Your Settings</div>
            ${r.map(A).join("")}
          </div>
          ${p.length>0?`
            <div class="s4-nav-group">
              <div class="s4-nav-group-title">Admin / System</div>
              ${p.map(A).join("")}
            </div>
          `:""}
          <div class="s4-rail-info">
            <div class="s4-rail-info-title">${a.railTitle}</div>
            <p class="s4-rail-info-note">${a.railNote}</p>
          </div>
        </aside>
        <div class="s4-main">${l}${v}${d}</div>
      </div>
      <div id="s4-help-popover" class="s4-help-popover" role="dialog" aria-labelledby="s4-help-popover-title" aria-modal="false" hidden></div>
    </div>
    ${w}
  `;at(e,()=>{e.innerHTML=S}),!Je.has(e)&&typeof e.addEventListener=="function"&&(Je.add(e),e.addEventListener("input",$=>{let m=$?.target;if(m?.id&&s.fieldErrors[m.id]&&(delete s.fieldErrors[m.id],he(m)),s.formError){s.formError="";let C=document.getElementById("s4-save-error-summary");C&&typeof C.remove=="function"&&C.remove()}})),f&&(f.scrollTop=h)}function ua(e){e&&(delete s.fieldErrors[e],he(document.getElementById(e)))}function It(e,t=null){s.activeTab=e,ke[e]?.some(a=>a.id===t)&&(s.subPages[e]=t),s.fieldErrors={},s.formError="",y(),e==="map"&&Ce()&&Rt()}async function Rt(){try{let e=await L("/api/map/settings",{logErrors:!1});s.flightUsage=e?.flights?.usage||null,s.activeTab==="map"&&y()}catch{}}function Bt(e){T(s.systemFeeds,"flights.source",e),T(s.systemFeeds,"flights.refreshSeconds",e==="flyitaly"?15:30),s.flightUsage=null,s.flightTestMessage="",D("feeds")}async function Ht(){if(!s.testingKeys.has("flights")){s.testingKeys.add("flights"),s.flightTestMessage="",y();try{let e=await L("/api/admin/flights/test",{method:"POST"}),t=Le[e.source]||"The flight source";s.flightUsage=e.usage||null,s.flightTestMessage=e.success?`${t} is working.`:`${t} didn't answer: ${e.message}`}catch(e){s.flightTestMessage=`The test didn't finish: ${e.message}`}finally{s.testingKeys.delete("flights"),y()}}}function jt(e){s.search=String(e||""),s.narrowToggledIds.clear(),nt()||y()}function Kt(e){s.filterLevel=String(e||"all"),s.narrowToggledIds.clear(),y()}function zt(e){if(!e)return;let t=s.search.trim()||s.filterLevel!=="all"?s.narrowToggledIds:s.expandedFeedIds;t.delete(e)||t.add(e),nt()||y()}function Wt(){if(s.expandedFeedIds.size>0)s.expandedFeedIds.clear();else for(let e of s.catalog||[]){s.expandedFeedIds.add(e.id);for(let t of e.categories||[])s.expandedFeedIds.add(`cat:${t.id}`)}y()}function Vt(e,t){T(s.userAlerts,`feeds.${e}.enabled`,!!t),D("alerts")}function qt(e,t){if(!t||t==="mixed")return;let a=(s.catalog||[]).find(i=>i.id===e),n=Array.isArray(a?.categories)&&a.categories.length>0?a.categories:null;if(n){for(let i of n)i?.id&&T(s.userAlerts,`mobileAlertProfile.categoryDefaults.${i.id}`,t);n.length>1&&s.userAlerts?.mobileAlertProfile?.categoryDefaults?.[e]!==void 0&&delete s.userAlerts.mobileAlertProfile.categoryDefaults[e]}else T(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t);D("alerts")}function Jt(e,t){!e||!t||(T(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t),D("alerts"))}function Gt(e,t){s.userAlerts.mobileAlertProfile||(s.userAlerts.mobileAlertProfile={}),s.userAlerts.mobileAlertProfile.eventOverrides||(s.userAlerts.mobileAlertProfile.eventOverrides={}),t?s.userAlerts.mobileAlertProfile.eventOverrides[e]=t:delete s.userAlerts.mobileAlertProfile.eventOverrides[e],D("alerts")}function it(e,t){T(s.userAlerts,e,t),D("alerts")}function Qt(e,t,a){T(s.userAlerts,`notificationRules.${e}.${t}`,!!a),D("alerts")}function Yt(e,t,a){if(T(s.userAlerts,`mobileAlertProfile.tiers.${e}.${t}`,a),t==="overrideVolume"){s.dirtySlices.add("alerts"),Ot(e,a)||y();return}D("alerts")}function Zt(e,t){s.userAlerts[e]=t,D("alerts")}function Xt(e,t){T(s.userAlerts,`quietHours.${e}`,t),D("alerts")}function es(e,t){let a=new Set(s.userAlerts?.quietHours?.bypassLevels||["critical"]);t?a.add(e):a.delete(e),T(s.userAlerts,"quietHours.bypassLevels",Array.from(a)),D("alerts")}function ts(e){let t=Number(e||0);T(s.userAlerts,"snooze.untilIso",t>0?new Date(Date.now()+t*36e5).toISOString():null),D("alerts")}function ss(e,t){T(s.userAlerts,`allClear.${e}`,t),D("alerts")}function as(e,t){T(s.userAlerts,`allClear.perLevel.${e}`,t),D("alerts")}function ns(e){let t=$e[e];t&&(T(s.userAlerts,"quietHours.bypassLevels",[...t.bypassLevels]),T(s.userAlerts,"allClear.defaultLevel",t.allClearDefault),T(s.userAlerts,"mobileAlertProfile.categoryDefaults",{...t.categoryDefaults}),k(`Applied "${t.label}" preset (unsaved).`),D("alerts"))}function is(e,t,a){T(s.userContacts,`${e}.${t}`,a),D("contacts")}function rs(e,t,a){let n=new Set(s.userContacts?.[e]?.levels||[]);a?n.add(t):n.delete(t),T(s.userContacts,`${e}.levels`,Array.from(n)),D("contacts")}function Y(e,t=null,a=Date.now()){let n=t?.details&&typeof t.details=="object"?t.details:null,i=e&&typeof e=="object"?e:n||{},r=t?!1:i.success!==!1,p=Number.isFinite(Number(i.latencyMs))?Math.max(0,Math.round(Number(i.latencyMs))):Math.max(0,Date.now()-a);return{success:r,status:i.status||(r?"ok":"error"),latencyMs:p,checkedAt:i.checkedAt||new Date().toISOString(),message:i.message||(t?t.message:"")||(r?"Verified.":"Test failed."),error:i.error||(t?t.message:null)}}async function ls(e){let t=`contact:${e}`,a=Date.now();s.testingKeys.add(t),y();try{let n=await L(`/api/me/contacts/${e}/test`,{method:"POST"}),i=Y(n,null,a);s.testResults[t]=i,k(i.message||`Test triggered for ${e}.`)}catch(n){let i=Y(null,n,a);s.testResults[t]=i,k(`Test failed: ${i.message}`)}finally{s.testingKeys.delete(t),y()}}async function os(e){let t=s.userContacts?.devices?.[Number(e)];if(!t?.token)return;let a=t.deviceName||"Connected Device",n=await Me({title:"Rename Device",message:`Registered as "${a}". Leave the name empty to show that instead.`,defaultValue:t.name||"",placeholder:a,inputLabel:"Device name",confirmLabel:"Rename",validate:i=>String(i||"").trim().length>64?"Use 64 characters or fewer.":null});if(!(typeof n!="string"||n.trim()===(t.name||"")))try{let i=await L(`/api/devices/${encodeURIComponent(t.token)}`,{method:"PATCH",body:JSON.stringify({name:n})});for(let r of[s.userContacts,s.origUserContacts]){let p=r?.devices?.find(o=>o.token===t.token);p&&(i?.device?.name?p.name=i.device.name:delete p.name)}k(`Device renamed to "${i?.device?.name||a}".`),y()}catch(i){k(`Could not rename the device: ${i.message}`)}}function cs(e,t){T(s.systemFeeds,`feeds.${e}.enabled`,!!t),D("feeds")}function ds(e){s.expandedFeedConfigId=s.expandedFeedConfigId===e?null:e,y()}function ps(e,t){T(s.systemFeeds,e,t),D("feeds")}async function us(e){let t=`feed:${e}`,a=Date.now();s.testingKeys.add(t),y();try{let n=await L(`/api/admin/feeds/${e}/test`,{method:"POST"}),i=Y(n,null,a);s.testResults[t]=i,k(i.message||`${e.toUpperCase()} verified.`)}catch(n){let i=Y(null,n,a);s.testResults[t]=i,k(`Feed test failed: ${i.message}`)}finally{s.testingKeys.delete(t),y()}}async function hs(){let e="feed:poll_all";if(s.testingKeys.has(e))return!1;let t=Date.now();s.testingKeys.add(e),y();try{let a=await L("/api/admin/feeds/poll",{method:"POST"});a?.feedStatus&&(W.currentFeedStatus=a.feedStatus,window.renderFeedStatusBar?.(W.currentFeedStatus));let n=a?.feedStatus?.activeFeeds,i=a?.feedStatus?.totalFeeds,r=typeof n=="number"&&typeof i=="number"?`All feeds polled (${n}/${i} operational).`:"All feeds polled.";return s.testResults[e]={success:!0,status:"ok",latencyMs:Date.now()-t,checkedAt:a?.polledAt||new Date().toISOString(),message:r,error:null},k(r),typeof window<"u"&&typeof window.loadActiveAlerts=="function"&&Promise.resolve(window.loadActiveAlerts()).catch(()=>{}),!0}catch(a){let n=Number(a?.details?.retryAfter),i=a?.status===429&&Number.isFinite(n)&&n>0,r=Y(null,a,t);return i&&(r.message=a?.details?.error==="sweep_in_progress"?`A feed check is running or about to start. Try again in ${n}s.`:`Rate limited \u2014 wait ${n}s before forcing another poll.`),s.testResults[e]=r,k(`Force poll failed: ${r.message}`,"error"),!1}finally{s.testingKeys.delete(e),y()}}function gs(e){s.expandedDispatcherId=s.expandedDispatcherId===e?null:e,y()}function fs(e,t){T(s.systemDispatchers,e,t),D("dispatchers")}async function vs(e){let t=`dispatcher:${e}`,a=Date.now();s.testingKeys.add(t),y();try{let n=await L(`/api/admin/dispatchers/${e}/test`,{method:"POST"}),i=Y(n,null,a);s.testResults[t]=i,k(i.message||`${e} gateway ready.`)}catch(n){let i=Y(null,n,a);s.testResults[t]=i,k(`Dispatcher test failed: ${i.message}`)}finally{s.testingKeys.delete(t),y()}}async function ms(e,t,a){let n=`save:${e}:${t}`,i=`clear:${e}:${t}`;if(s.pendingMutations.has(n)||s.pendingMutations.has(i))return;let r=document.getElementById(a),p=r?.value?.trim();if(!p){s.fieldErrors[a]="Enter or paste a credential value before saving.",y(),document.getElementById(a)?.focus?.();return}delete s.fieldErrors[a];let o={};T(o,t,{value:p}),s.pendingMutations.add(n),y();let d=!1;try{let v=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(o)}),g=e==="feed"?v?.feeds:v?.dispatchers;pe(e,g,[t]),r&&(r.value=""),k("Credential saved securely (write-only).")}catch(l){d=!0;let v=`Failed to save credential: ${l.message}. Check the value and try again.`;s.fieldErrors[a]=v,k(`Failed to save credential: ${l.message}`)}finally{s.pendingMutations.delete(n),y(),d&&document.getElementById(a)?.focus?.()}}var bs=Object.freeze({"push.serviceAccount":"Mobile Push Service Account JSON","email.resendKey":"Resend API Key","email.sendgridKey":"SendGrid API Key","email.postmarkKey":"Postmark API Key","telegram.botToken":"Telegram Bot Token","whatsapp.accessToken":"WhatsApp Cloud API Token","signal.apiToken":"Signal API Token","airnow.apiKey":"AirNow API Key","flights.apiKey":"FlyItalyADSB key"});async function ys(){let e="save:dispatcher:email.ses";if(s.pendingMutations.has(e))return;let t=document.getElementById("s4-secret-ses-key"),a=document.getElementById("s4-secret-ses-sec"),n=t?.value?.trim(),i=a?.value?.trim();if(!n&&!i){let d="Enter an AWS Access Key ID or Secret Access Key before saving.";s.fieldErrors["s4-secret-ses-key"]=d,s.fieldErrors["s4-secret-ses-sec"]=d,y(),document.getElementById("s4-secret-ses-key")?.focus?.();return}delete s.fieldErrors["s4-secret-ses-key"],delete s.fieldErrors["s4-secret-ses-sec"];let r={},p=[];n&&(r.sesKeyId={value:n},p.push("email.sesKeyId")),i&&(r.sesSecret={value:i},p.push("email.sesSecret")),s.pendingMutations.add(e),y();let o="";try{let d=await Xe({endpoint:"/api/admin/dispatchers",sliceKey:"dispatchers",patch:{email:r}});pe("dispatcher",d?.dispatchers,p),t&&n&&(t.value=""),a&&i&&(a.value=""),k("SES credentials saved securely (write-only).")}catch(d){let l=`Failed to save SES credentials: ${d.message}. Check the AWS credentials and try again.`;n&&(s.fieldErrors["s4-secret-ses-key"]=l,o="s4-secret-ses-key"),i&&(s.fieldErrors["s4-secret-ses-sec"]=l,o||(o="s4-secret-ses-sec")),k(`Failed to save SES credentials: ${d.message}`)}finally{s.pendingMutations.delete(e),y(),o&&document.getElementById(o)?.focus?.()}}async function ha(e,t=[]){let a={},n=[],i=[],r=[];for(let d of t||[]){if(!d?.fieldPath||!d?.inputId)continue;let l=document.getElementById(d.inputId),v=l?.value?.trim();v&&(T(a,d.fieldPath,{value:v}),n.push(l),i.push(d.inputId),r.push(d.fieldPath))}if(r.length===0){let d=(t||[]).map(l=>l?.inputId).filter(Boolean);for(let l of d)s.fieldErrors[l]="Enter or paste a credential value before saving.";y(),d[0]&&document.getElementById(d[0])?.focus?.();return}let p=r.map(d=>`save:${e}:${d}`);if(p.some(d=>s.pendingMutations.has(d))||r.some(d=>s.pendingMutations.has(`clear:${e}:${d}`)))return;for(let d of t||[])d?.inputId&&delete s.fieldErrors[d.inputId];for(let d of p)s.pendingMutations.add(d);y();let o=!1;try{let l=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(a)}),v=e==="feed"?l?.feeds:l?.dispatchers;pe(e,v,r);for(let g of n)g&&(g.value="");k("Credentials saved securely (write-only).")}catch(d){o=!0;let l=`Failed to save credentials: ${d.message}. Check the values and try again.`;for(let v of i)s.fieldErrors[v]=l;k(`Failed to save credentials: ${d.message}`)}finally{for(let d of p)s.pendingMutations.delete(d);y(),o&&i[0]&&document.getElementById(i[0])?.focus?.()}}async function $s(e,t){let a=`save:${e}:${t}`,n=`clear:${e}:${t}`;if(s.pendingMutations.has(a)||s.pendingMutations.has(n))return!1;let i=bs[t]||"Saved Credential",r=e==="feed"?"feed polling":"live alert delivery";if(!await ue({title:`Clear ${i}`,message:`Remove the saved ${i}? Write-only credentials cannot be recovered after clearing, and ${r} may stop until a new key is saved.`,confirmLabel:"Clear Credential",cancelLabel:"Cancel",danger:!0})||s.pendingMutations.has(a)||s.pendingMutations.has(n))return!1;let o={};T(o,t,{clear:!0}),s.pendingMutations.add(n),y();try{let l=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(o)}),v=e==="feed"?l?.feeds:l?.dispatchers;return pe(e,v,[t]),k("Saved credential cleared."),!0}catch(d){return k(`Failed to clear credential: ${d.message}`),!1}finally{s.pendingMutations.delete(n),y()}}function ws(){s.savingAll||(s.origUserAlerts&&(s.userAlerts=JSON.parse(JSON.stringify(s.origUserAlerts))),s.origUserContacts&&(s.userContacts=JSON.parse(JSON.stringify(s.origUserContacts))),s.origSystemFeeds&&(s.systemFeeds=JSON.parse(JSON.stringify(s.origSystemFeeds))),s.origSystemDispatchers&&(s.systemDispatchers=JSON.parse(JSON.stringify(s.origSystemDispatchers))),s.dirtySlices.clear(),s.fieldErrors={},s.formError="",k("Discarded unsaved changes."),y())}async function Ss(){if(s.savingAll)return!1;s.savingAll=!0,s.formError="",y();try{let e=[{slice:"alerts",key:"userAlerts",origKey:"origUserAlerts",endpoint:"/api/me/alerts",wrapKey:"alerts",sliceKey:"alerts"},{slice:"contacts",key:"userContacts",origKey:"origUserContacts",endpoint:"/api/me/contacts",wrapKey:"contacts",sliceKey:"contacts",omitKeys:["devices"]},{slice:"feeds",key:"systemFeeds",origKey:"origSystemFeeds",endpoint:"/api/admin/feeds",sliceKey:"feeds",omitKeys:["auth"]},{slice:"dispatchers",key:"systemDispatchers",origKey:"origSystemDispatchers",endpoint:"/api/admin/dispatchers",sliceKey:"dispatchers"}].filter(n=>s.dirtySlices.has(n.slice)),a=(await Promise.allSettled(e.map(async n=>{let i=n.omitKeys||[],r=j(s[n.key]||{}),p=Te(s[n.origKey]||{},r,{omitKeys:i});if(Object.keys(p).length>0){let o=await Xe({...n,patch:p,omitPutKeys:i}),d=Te(r,s[n.key]||{},{omitKeys:i}),l=B(o?.[n.sliceKey])?o[n.sliceKey]:r;if(s[n.origKey]=j(l),s[n.key]=xe(l,d),o?.dispatcherAvailability&&(s.dispatcherAvailability=j(o.dispatcherAvailability)),Object.keys(d).length>0)return}s.dirtySlices.delete(n.slice)}))).find(n=>n.status==="rejected");if(a)throw a.reason;return s.savingAll=!1,e.some(n=>n.slice==="feeds"||n.slice==="dispatchers")?await Fe():y(),k("Settings saved."),!0}catch(e){return s.formError=`Save failed: ${e.message}. Review your settings and try again.`,k(`Save failed: ${e.message}`,"error"),!1}finally{s.savingAll&&(s.savingAll=!1,y())}}async function As(){return s.dirtySlices.size>0&&!await ue({title:"Unsaved Settings Changes",message:"You have unsaved changes in Settings. Leave without saving and open the Users tab?",confirmLabel:"Leave Without Saving",cancelLabel:"Stay Here",danger:!0})?!1:(window.activateTab?.("view-users",!0),!0)}typeof window<"u"&&typeof window.addEventListener=="function"&&window.addEventListener("beforeunload",e=>{s.dirtySlices.size>0&&(e.preventDefault(),e.returnValue="")});typeof window<"u"&&(window.s4SwitchTab=It,window.s4SetSearch=jt,window.s4SetFilter=Kt,window.s4ToggleExpandFeed=zt,window.s4ToggleAllFeeds=Wt,window.s4ToggleUserFeed=Vt,window.s4SetFeedDefaultLevel=qt,window.s4SetCategoryDefaultLevel=Jt,window.s4UpdateThreshold=it,window.s4UpdateTierField=Yt,window.s4UpdateSimpleField=Zt,window.s4UpdateQuietHours=Xt,window.s4ToggleQuietBypass=es,window.s4SetSnooze=ts,window.s4UpdateAllClear=ss,window.s4UpdateAllClearPerLevel=as,window.s4ApplyPosturePreset=ns,window.s4PreviewTone=Be,window.s4UpdateContactField=is,window.s4ToggleContactLevel=rs,window.s4TestContactMethod=ls,window.s4RenameDevice=os,window.s4ToggleAdminFeed=cs,window.s4ToggleAdminFeedConfig=ds,window.s4UpdateAdminFeedField=ps,window.s4TestAdminFeed=us,window.s4SetFlightSource=Bt,window.s4TestFlights=Ht,window.s4ForcePollAllFeeds=hs,window.s4ToggleDispatcherConfig=gs,window.s4UpdateDispatcherField=fs,window.s4TestDispatcher=vs,window.s4SaveSecret=ms,window.s4SaveSesSecrets=ys,window.s4ClearSecret=$s,window.s4DiscardAll=ws,window.s4SaveAll=Ss,window.s4RetryLoadSlice=_t,window.s4OpenUsersAccessPolicy=As);export{xe as applyJsonMergePatch,Ut as bindSettings4ScreenDelegation,ae as closeSettingsHelpPopover,Te as computeSparseDiff,pa as getDirtySettingsLabels,da as getDirtySettingsSlices,ca as hasUnsavedSettingsChanges,Fe as load4ScreenSettings,Qe as openSettingsHelpPopover,y as render4ScreenSettings,ns as s4ApplyPosturePreset,ua as s4ClearFieldError,$s as s4ClearSecret,ws as s4DiscardAll,hs as s4ForcePollAllFeeds,As as s4OpenUsersAccessPolicy,os as s4RenameDevice,_t as s4RetryLoadSlice,Ss as s4SaveAll,ms as s4SaveSecret,ha as s4SaveSecretBatch,ys as s4SaveSesSecrets,Jt as s4SetCategoryDefaultLevel,Gt as s4SetEventOverride,qt as s4SetFeedDefaultLevel,Kt as s4SetFilter,Bt as s4SetFlightSource,jt as s4SetSearch,ts as s4SetSnooze,It as s4SwitchTab,us as s4TestAdminFeed,ls as s4TestContactMethod,vs as s4TestDispatcher,Ht as s4TestFlights,cs as s4ToggleAdminFeed,ds as s4ToggleAdminFeedConfig,Wt as s4ToggleAllFeeds,rs as s4ToggleContactLevel,gs as s4ToggleDispatcherConfig,zt as s4ToggleExpandFeed,es as s4ToggleQuietBypass,Vt as s4ToggleUserFeed,ps as s4UpdateAdminFeedField,ss as s4UpdateAllClear,as as s4UpdateAllClearPerLevel,is as s4UpdateContactField,fs as s4UpdateDispatcherField,Qt as s4UpdateLifecycleRule,Xt as s4UpdateQuietHours,Zt as s4UpdateSimpleField,it as s4UpdateThreshold,Yt as s4UpdateTierField};
