// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{b as he,e as R,f as _}from"./chunk-JSU6ENB6.js";import{a as Pe,b as M}from"./chunk-6OCENNCI.js";import{a as Le,b as Me,c as Ne}from"./chunk-NNJYPGJY.js";import{a as Oe,b as Ue,c as fe}from"./chunk-LJJZ6HJN.js";import{D as ge,E as De,H as c,J as k,a as V,d as X,f as re,g as Ee,h as ue,na as L}from"./chunk-LVMS2AAU.js";var U=Object.freeze({critical:{label:M.critical.label,color:M.critical.color,cls:M.critical.settingsCls},urgent:{label:M.urgent.label,color:M.urgent.color,cls:M.urgent.settingsCls},standard:{label:M.standard.label,color:M.standard.color,cls:M.standard.settingsCls},subtle:{label:M.subtle.label,color:M.subtle.color,cls:M.subtle.settingsCls},off:{label:"Off",color:"var(--level-off)",cls:"s4-lvl-off"}}),ee=[...Pe],rt=Object.freeze([{id:"eas_attention",label:"Attention Tone"},{id:"klaxon_pulse",label:"Pulsing Tone"},{id:"high_low_siren",label:"High-Low Tone"},{id:"classic_bell",label:"Classic Bell"},{id:"urgent_triad",label:"Ascending Triad"},{id:"double_ping",label:"Double Ping"},{id:"radar_blip",label:"Radar Ping"},{id:"soft_chime",label:"Soft Chime"},{id:"none",label:"Silent (No Sound)"}]);function N({id:e,title:t,description:i,helpText:a=""}){return!t||!i?"":`<button type="button" class="s4-help-trigger" data-action="s4-toggle-help" data-help-id="${c(e||t)}" data-help-title="${c(t)}" data-help-desc="${c(i)}" data-help-extra="${c(a)}" aria-expanded="false" aria-controls="s4-help-popover" aria-label="Help: ${c(t)}">i</button>`}function G(e,t){return`<section class="s4-section">${t&&e[t]!==void 0?e[t]:Object.values(e).join("")}</section>`}function me(e){let t=`Polled every ${e.cadenceMinutes} minutes.`,i=String(e.helpText||"");return`${/polled every/i.test(i)?i:`${i} ${t}`.trim()} Feed ID: ${e.id}.`}var Ie='<svg class="s4-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',Re=[...ee,"off"];function ie(e){return Re.map(t=>`<option value="${t}" ${e===t?"selected":""}>${U[t].label}</option>`).join("")}var ye=Object.freeze({critical_24x7:{label:"High-Alert (24/7)",bypassLevels:["critical","urgent"],allClearDefault:"standard",categoryDefaults:{nws_severe:"critical",nws_tropical:"critical",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"urgent",nws_marine_other:"standard",spc:"standard",wpc:"standard",usgs:"urgent",nifc:"urgent",nhc:"critical",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical"}},balanced:{label:"Balanced",bypassLevels:["critical"],allClearDefault:"subtle",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"standard",nws_marine_other:"subtle",spc:"subtle",wpc:"subtle",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical"}},emergency_only:{label:"Critical Only",bypassLevels:["critical"],allClearDefault:"off",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"standard",nws_winter:"off",nws_fire_wind:"off",nws_marine_other:"off",spc:"off",wpc:"off",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"off",space:"off",ipaws:"critical"}}}),J=null;function _e(e="double_ping"){if(e==="none"){k("Notice level is silent (no audio preview).");return}try{let t=window.AudioContext||window.webkitAudioContext;if(!t)return;J||(J=new t);let i=J.createOscillator(),a=J.createGain();i.connect(a),a.connect(J.destination);let n={eas_attention:[853,"square",.35],klaxon_pulse:[660,"sawtooth",.3],high_low_siren:[740,"triangle",.3],classic_bell:[980,"sine",.25],urgent_triad:[660,"triangle",.25],double_ping:[523,"sine",.2],radar_blip:[784,"sine",.18],soft_chime:[440,"sine",.16]},[l,u,o]=n[e]||[523,"sine",.2];i.type=u,i.frequency.value=l,a.gain.setValueAtTime(.08,J.currentTime),a.gain.exponentialRampToValueAtTime(.001,J.currentTime+o),i.start(),i.stop(J.currentTime+o)}catch{k("Audio preview unavailable in this browser.")}}function ot(e={}){let t=(o,d)=>{let r=String(o||d).match(/^(\d{1,2}):(\d{2})$/);return r?Math.min(100,Math.max(0,(Number(r[1])*60+Number(r[2]))/1440*100)):0},i=e.enabled!==!1,a=t(e.startTime,"20:00"),n=t(e.endTime,"08:00");return`
    <div class="s4-qh-track" role="img" aria-label="24-hour quiet hours timeline">
      ${(i?a>n?[[a,100-a],[0,n]]:[[a,Math.max(0,n-a)]]:[]).map(([o,d])=>`<div class="s4-qh-band" style="left:${o.toFixed(2)}%;width:${d.toFixed(2)}%;"></div>`).join("")}
    </div>
    <div class="s4-qh-axis">
      <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span>
    </div>
  `}var ve=Object.freeze([{value:"America/New_York",label:"America/New_York (ET)"},{value:"America/Chicago",label:"America/Chicago (CT)"},{value:"America/Denver",label:"America/Denver (MT)"},{value:"America/Phoenix",label:"America/Phoenix (MST)"},{value:"America/Los_Angeles",label:"America/Los_Angeles (PT)"},{value:"America/Anchorage",label:"America/Anchorage (AKT)"},{value:"America/Adak",label:"America/Adak (HST/HDT)"},{value:"Pacific/Honolulu",label:"Pacific/Honolulu (HST)"},{value:"America/Puerto_Rico",label:"America/Puerto_Rico (AST)"},{value:"UTC",label:"UTC"},{value:"Europe/London",label:"Europe/London (GMT/BST)"},{value:"Europe/Berlin",label:"Europe/Berlin (CET)"},{value:"Asia/Tokyo",label:"Asia/Tokyo (JST)"},{value:"Australia/Sydney",label:"Australia/Sydney (AET)"}]);function oe(e,t,i={}){let a=e?.id||t.id;return i?.[a]?i[a]:a==="wpc"&&i?.wpc_ero?i.wpc_ero:e?.defaultLevel||t.defaultLevel||"standard"}function ct(e,t={}){let i=Array.isArray(e.categories)&&e.categories.length>0?e.categories:null;if(!i){let l=t?.[e.id]||(e.id==="wpc"?t?.wpc_ero:null)||e.defaultLevel||"standard";return{level:l,isMixed:!1,categoryLevels:[l]}}let a=i.map(l=>oe(l,e,t));return new Set(a).size>1?{level:"mixed",isMixed:!0,categoryLevels:a}:{level:a[0],isMixed:!1,categoryLevels:a}}function dt(e){let t=new Set;for(let i of e.categories||[])for(let a of i.events||[])a?.key&&t.add(a.key);return t}function Be(e,t={}){let i=dt(e),a=Object.entries(t||{});return i.size>0?a.filter(([n])=>i.has(n)?!0:e.id==="wpc"&&n.startsWith("wpc_ero:")?i.has(`wpc:${n.slice(8)}`):!1):a.filter(([n])=>n.startsWith(`${e.id}:`))}var be=e=>`${e} alert${e===1?"":"s"}`;function pt(e,t,i){let a=i;for(let o of e.path.split("."))a=a?.[o];a===void 0&&(a=e.default);let n=`s4-thresh-${t.id}-${e.key}`.replace(/[^a-zA-Z0-9_-]/g,"_"),l=N({id:`thresh:${t.id}:${e.key}`,title:e.plainLabel||e.label,description:e.description||`Configures ${e.label} for ${t.label}.`,helpText:e.helpText||""});if(e.type==="boolean")return`
      <div class="s4-param-row">
        <label class="s4-check" for="${n}">
          <input type="checkbox" id="${n}" ${a?"checked":""} data-action="s4-update-threshold-bool" data-threshold-path="${c(e.path)}">
          <span>${c(e.label)}</span>
        </label>
        ${l}
      </div>
    `;let u=e.type==="select"?`<select id="${n}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${c(e.path)}">
          ${(e.options||[]).map(o=>`<option value="${c(o.value)}" ${String(a)===String(o.value)?"selected":""}>${c(o.label)}</option>`).join("")}
        </select>`:`<input type="number" id="${n}" class="s4-mono-input" min="${e.min}" max="${e.max}" step="${e.step}" value="${c(a)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${c(e.path)}">`;return`
    <div class="s4-param-row s4-field">
      <div class="s4-field-label-row">
        <label for="${n}">${c(e.label)}${e.type!=="select"&&e.unit?` (${c(e.unit)})`:""}</label>
        ${l}
      </div>
      ${u}
    </div>
  `}function ut(e,t,i,a,n){let l=a.eventOverrides?.[e.key]||"",u=U[l||i]||U.standard,o=n?.notificationRules?.[e.key]||{},d=(r,b,h,w)=>`
    <label class="s4-check" title="${h}">
      <input type="checkbox" ${o[r]===void 0||o[r]?"checked":""} aria-label="${w} ${c(e.label)}" data-action="s4-update-lifecycle" data-event-key="${c(e.key)}" data-lifecycle-field="${r}"> ${b}
    </label>`;return`
    <div class="s4-event-row ${l==="off"?"is-muted":""}">
      <div class="s4-event-name-wrap">
        <span class="s4-event-name">${c(e.label)}</span>
        ${N({id:`event:${e.key}`,title:e.plainLabel||e.label,description:e.description||`${e.label} alerts from ${t.label}.`,helpText:e.helpText||""})}
      </div>
      <div class="s4-event-controls">
        ${d("extended","Updates","Notify when this alert is updated or extended","Notify on updates for")}
        ${d("ended","Ended","Notify when this alert ends (All-Clear)","Notify when ended for")}
        <select class="s4-level-select ${u.cls}" aria-label="Alert level for ${c(e.label)}" data-action="s4-set-event-override" data-event-key="${c(e.key)}">
          <option value="" ${l?"":"selected"}>Inherit (${U[i]?.label||"Standard"})</option>
          ${ie(l)}
        </select>
      </div>
    </div>
  `}function gt(e,{q:t,filterLevel:i,profile:a}){let n=(...h)=>h.some(w=>w&&String(w).toLowerCase().includes(t)),l=new Map(Be(e,a.eventOverrides)),u=(h,w)=>i==="all"||(i==="customized"?w:h===i),o=(e.categories?.length?e.categories:[{id:e.id,label:e.label,events:[]}]).map(h=>{let w=oe(h,e,a.categoryDefaults),F=ue(h,e.id).flatMap(f=>f.events.map(g=>({ev:g,named:!!t&&n(g.label,g.plainLabel,f.label)}))),A=F.filter(({ev:f})=>{let g=l.get(f.key)||l.get(String(f.key).replace(/^wpc:/,"wpc_ero:"));return u(g||w,!!g)}),x=F.length>0?A.length>0:u(w,l.size>0);return{cat:h,passes:x,allowed:A,named:A.filter(f=>f.named),catNamed:!!t&&n(h.label)}}),d=(h,w)=>new Map(h.map(F=>[F.cat.id,new Set(w(F).map(({ev:A})=>A.key))])),r=o.filter(h=>h.passes);if(r.length===0)return null;if(!t)return{shown:d(r,h=>h.allowed),open:!0};let b=r.filter(h=>h.named.length>0||h.catNamed);return b.length>0?{shown:d(b,h=>h.named.length>0?h.named:h.allowed),open:!0}:n(e.label,e.plainLabel,e.id)?{shown:d(r,h=>h.allowed),open:!1}:null}function $e({userAlerts:e,catalog:t,feedStatus:i,search:a="",filterLevel:n="all",expandedFeedIds:l=new Set,narrowToggledIds:u=new Set}){let o=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},d=a.trim().toLowerCase(),r=!!d||n!=="all",b=(g,S)=>r?S.open!==u.has(g):l.has(g),h=(t||[]).filter(g=>e?.feeds?.[g.id]?.enabled!==!1&&i?.[g.id]?.enabled!==!1).length,w=(g,S,$)=>{let v=oe(g,S,o.categoryDefaults);return ue(g,S.id).map(C=>{let p=$?C.events.filter(E=>$.has(E.key)):C.events;return p.length===0?"":`
          ${C.label?`<h3 class="s4-hazard-title">${X(C.icon)}<span>${c(C.label)}</span></h3>`:""}
          <div class="s4-event-list">${p.map(E=>ut(E,S,v,o,e)).join("")}</div>
        `}).join("")},F=(g,S,$)=>{let v=`cat:${g.id}`,C=b(v,$),p=(g.events||[]).length,E=$?.shown.get(g.id),I=oe(g,S,o.categoryDefaults),m=(g.events||[]).filter(D=>o.eventOverrides?.[D.key]).length,O=E&&E.size<p?`${E.size} of ${be(p)}`:be(p);return`
      <div class="s4-category ${C?"is-expanded":""}" data-category-id="${c(g.id)}">
        <div class="s4-category-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${c(v)}" aria-expanded="${C}">
            ${Ie}${X(Ee(g,S.id))}
            <span class="s4-expand-text"><span class="s4-category-name">${c(g.label)}</span>
            <span class="s4-muted-inline">${O}${m>0?` \xB7 ${m} custom`:""}</span></span>
          </button>
          <select class="s4-level-select ${(U[I]||U.standard).cls}" aria-label="Default level for ${c(g.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${c(g.id)}">
            ${ie(I)}
          </select>
        </div>
        ${C?`<div class="s4-category-body">${w(g,S,E)}</div>`:""}
      </div>
    `},A=({feed:g,narrowed:S})=>{let $=i?.[g.id]?.enabled===!1,v=e?.feeds?.[g.id]?.enabled!==!1,{level:C,isMixed:p}=ct(g,o.categoryDefaults),E=p?{label:"Mixed",cls:"s4-lvl-mixed"}:U[C]||U.standard,I=b(g.id,S),m=Be(g,o.eventOverrides).length,O=(g.categories||[]).filter(z=>!S||S.shown.has(z.id)),D=(g.categories||[]).reduce((z,W)=>z+(W.events||[]).length,0),H=[D>0?be(D):"",m>0?`${m} custom`:""].filter(Boolean),Z=g.thresholds||[],le="";if(I){let z=(g.categories||[]).length>1?O.map(j=>F(j,g,S)).join(""):O.map(j=>w(j,g,S?.shown.get(j.id))).join(""),W=Z.length>0?`
        <div class="s4-detection">
          <h3 class="s4-block-heading">Detection settings</h3>
          <div class="s4-param-grid">${Z.map(j=>pt(j,g,e)).join("")}</div>
        </div>`:"";le=`
        <div class="s4-feed-expand">
          ${z.trim()||W?z+W:`<div class="s4-muted-note">Every alert from this feed uses its ${E.label} level.</div>`}
        </div>`}return`
      <div class="s4-feed-row ${!v||$?"is-off":""} ${I?"is-expanded":""}" data-feed-id="${c(g.id)}">
        <div class="s4-feed-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${c(g.id)}" aria-expanded="${I}">
            ${Ie}${X(re(g.id),18)}
            <span class="s4-expand-text"><span class="s4-feed-name">${c(g.label)}</span>
            ${H.length>0?`<span class="s4-muted-inline">${H.join(" \xB7 ")}</span>`:""}
            ${$?'<span class="s4-warn-pill">Feed off</span>':""}</span>
          </button>
          <div class="s4-feed-controls">
            ${N({id:`feed:${g.id}`,title:g.plainLabel||g.label,description:g.description||`${g.label} location alerts checked every ${g.cadenceMinutes} minutes.`,helpText:me(g)})}
            <select class="s4-level-select ${E.cls}" aria-label="Default level for ${c(g.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${c(g.id)}">
              ${p?'<option value="mixed" selected disabled>Mixed</option>':""}
              ${ie(p?"":C)}
            </select>
            <label class="switch-toggle" title="Enable ${c(g.label)}">
              <input type="checkbox" aria-label="Enable ${c(g.label)}" ${v?"checked":""} data-change-action="s4ToggleUserFeed" data-action-arg="${c(g.id)}">
              <span class="switch-slider"></span>
            </label>
          </div>
        </div>
        ${le}
      </div>
    `},x=(t||[]).map(g=>({feed:g,narrowed:r?gt(g,{q:d,filterLevel:n,profile:o}):null})).filter(({narrowed:g})=>!r||g);return{html:x.map(A).join("")||'<div class="s4-muted-note">No alerts match. Clear the search or choose All.</div>',filteredCount:x.length,activeFeedCount:h}}function je({userAlerts:e,catalog:t,soundCatalog:i=null,feedStatus:a,search:n="",filterLevel:l="all",expandedFeedIds:u=new Set,narrowToggledIds:o=new Set,subPage:d=null}){let r=Array.isArray(i)&&i.length>0?i:rt,b=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},h=e?.quietHours||{enabled:!0,startTime:"20:00",endTime:"08:00",bypassLevels:["critical"]},w=e?.timeZone||"America/New_York",F=ve.some(m=>m.value===w)?ve:[{value:w,label:w},...ve],A=e?.allClear||{mode:"uniform",defaultLevel:"subtle",perLevel:{}},x=e?.snooze||{untilIso:null,criticalBypass:!0},f=x.untilIso&&new Date(x.untilIso).getTime()>Date.now(),g=`
    <div class="s4-level-editor">
      ${ee.map(m=>{let O=U[m],D=b.tiers?.[m]||{};return`
          <div class="s4-tier-card" data-level="${m}">
            <div class="s4-tier-head">
              <span class="s4-summary-pill ${O.cls}">
                <span class="s4-level-dot ${O.cls}"></span>
                ${O.label}
              </span>
              <button type="button" class="s4-btn-ghost" data-action="s4-preview-tone" data-sound-id="${c(D.soundId||"double_ping")}">Preview Sound</button>
            </div>
            <div class="s4-tier-grid">
              <label class="s4-field">
                <span>Delivery Mode</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${m}" data-action-arg2="mode">
                  <option value="alarm" ${D.mode==="alarm"?"selected":""}>Full-Screen Alarm</option>
                  <option value="notification" ${D.mode==="notification"?"selected":""}>Notification Banner</option>
                  <option value="silent" ${D.mode==="silent"?"selected":""}>Silent Shade Only</option>
                </select>
              </label>
              <label class="s4-field">
                <span>Alert Sound</span>
                <select aria-label="${O.label} Alert Sound" data-change-action="s4UpdateTierFieldValue" data-action-arg="${m}" data-action-arg2="soundId">
                  ${r.map(H=>`
                    <option value="${c(H.id)}" ${(D.soundId||"double_ping")===H.id?"selected":""}>${c(H.label)}</option>
                  `).join("")}
                </select>
              </label>
              <label class="s4-field">
                <span>Vibration</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${m}" data-action-arg2="vibrate">
                  <option value="constant" ${D.vibrate==="constant"?"selected":""}>Constant</option>
                  <option value="once" ${D.vibrate==="once"?"selected":""}>Once</option>
                  <option value="none" ${D.vibrate==="none"?"selected":""}>None</option>
                </select>
              </label>
              <label class="s4-field">
                <span data-s4-volume-label="${m}">Volume (${Math.round((D.overrideVolume??.8)*100)}%)</span>
                <input type="range" min="0" max="1" step="0.05" value="${D.overrideVolume??.8}" data-input-action="s4UpdateTierFieldNumber" data-action-arg="${m}" data-action-arg2="overrideVolume">
              </label>
            </div>
            <div class="s4-tier-checks">
              <label class="s4-check"><input type="checkbox" ${D.overrideSilent?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${m}" data-action-arg2="overrideSilent"> Override Silent Mode</label>
              <label class="s4-check"><input type="checkbox" ${D.bypassDnd?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${m}" data-action-arg2="bypassDnd"> Bypass Do Not Disturb</label>
            </div>
          </div>
        `}).join("")}
    </div>
  `,{html:S,filteredCount:$,activeFeedCount:v}=$e({userAlerts:e,catalog:t,feedStatus:a,search:n,filterLevel:l,expandedFeedIds:u,narrowToggledIds:o}),C=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-card-head-title">
            <h2>Alert Types (<span data-s4-feed-count>${$}</span>)</h2>
            <span class="s4-muted-inline">${v} active</span>
            ${N({id:"section:alert-feeds",title:"Alert Types",description:"Choose which data feeds monitor your tracked locations and set the notification level for each feed or specific alert type.",helpText:"Updates = notify when an active alert expands or changes. Ended = notify when an alert expires. Map-only layers live in the Map dock."})}
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds" data-s4-expand-all>${u.size>0?"Collapse All":"Expand All"}</button>
            <select class="s4-preset-select" aria-label="Apply alert preset" data-change-action="s4ApplyPosturePreset">
              <option value="">Apply Preset\u2026</option>
              ${Object.entries(ye).map(([m,O])=>`<option value="${m}">${c(O.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types\u2026" value="${c(n)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all",...Re,"customized"].map(m=>`
              <button type="button" class="s4-chip ${l===m?"active":""}" aria-pressed="${l===m}" data-click-action="s4SetFilter" data-action-arg="${m}">${m==="all"?"All":m==="customized"?"Custom":U[m].label}</button>
            `).join("")}
          </div>
        </div>
        <div class="s4-feed-list">${S}</div>
      </div>
  `,p=`
      <div class="s4-card">
        <div class="s4-card-head">
          <h2>Levels &amp; Sounds</h2>
        </div>
        <p class="s4-muted">How each alert level reaches you on your signed-in devices.</p>
        ${g}
      </div>
  `,E=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h2>Quiet Hours &amp; Snooze</h2>
              ${N({id:"section:quiet-hours",title:"Quiet Hours & Snooze",description:"Reduce overnight or temporary notifications for your tracked locations while letting selected higher-priority levels break through.",helpText:"By default, Critical alerts bypass Quiet Hours."})}
            </div>
            <label class="switch-toggle" title="Enable Quiet Hours">
              <input type="checkbox" aria-label="Enable Quiet Hours" ${h.enabled!==!1?"checked":""} data-change-action="s4UpdateQuietHoursChecked" data-action-arg="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <div class="s4-mt-md">${ot(h)}</div>
          <div class="s4-qh-grid s4-mt-md">
            <label class="s4-field">
              <span>Start</span>
              <input type="time" value="${c(h.startTime||"20:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="startTime">
            </label>
            <label class="s4-field">
              <span>End</span>
              <input type="time" value="${c(h.endTime||"08:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="endTime">
            </label>
            <label class="s4-field">
              <span>Timezone</span>
              <select aria-label="Quiet Hours Timezone" data-change-action="s4UpdateSimpleFieldValue" data-action-arg="timeZone">
                ${F.map(m=>`<option value="${c(m.value)}" ${w===m.value?"selected":""}>${c(m.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="s4-subhead">Levels Allowed to Bypass Quiet Hours</div>
          <div class="s4-tier-checks">
            ${ee.map(m=>`<label class="s4-check"><input type="checkbox" ${(h.bypassLevels||["critical"]).includes(m)?"checked":""} data-change-action="s4ToggleQuietBypass" data-action-arg="${m}"> ${U[m].label}</label>`).join("")}
          </div>
          <div class="s4-subhead">Quick Snooze</div>
          <div class="s4-chips">
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="1">1h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="4">4h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="0">${f?"Clear Snooze":"Off"}</button>
          </div>
          ${f?`<p class="s4-muted s4-mt-xs">Snoozed until ${c(new Date(x.untilIso).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}))}.</p>`:""}
        </div>
  `,I=`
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
              ${ee.map(m=>`
                <div class="s4-event-row">
                  <span>When a <strong>${U[m].label}</strong> alert ends</span>
                  <select class="s4-level-select" aria-label="All-Clear level when ${U[m].label} alert ends" data-change-action="s4UpdateAllClearPerLevel" data-action-arg="${m}">
                    ${ie(A.perLevel?.[m]||A.defaultLevel||"subtle")}
                  </select>
                </div>
              `).join("")}
            </div>
          `}
        </div>
  `;return G({types:C,levels:p,quiet:E,allclear:I},d)}var ht='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',ft='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',vt='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="s4-test-spinner"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';function bt(e,t=Date.now()){if(!e)return"";let i=typeof e=="number"?e:Date.parse(e);if(!Number.isFinite(i))return"";let a=Math.max(0,Math.round((t-i)/1e3));if(a<45)return"Checked just now";let n=Math.round(a/60);if(n<60)return`Checked ${n}m ago`;let l=Math.round(n/60);return l<24?`Checked ${l}h ago`:`Checked ${Math.round(l/24)}d ago`}function Q(e,t={}){let{isTesting:i=!1,configureAction:a="",configureArg:n="",configureLabel:l="Configure"}=t;if(i)return`
      <div class="s4-test-strip is-testing" role="status" aria-live="polite">
        <span class="s4-test-strip-icon">${vt}</span>
        <div class="s4-test-strip-body">
          <span class="s4-test-strip-label">Testing\u2026</span>
          <span class="s4-test-strip-sep">\xB7</span>
          <span class="s4-test-strip-msg">Verifying live connectivity</span>
        </div>
      </div>
    `;if(!e||typeof e!="object")return"";let u=!!e.success,o=Number.isFinite(Number(e.latencyMs))?`${Math.max(0,Math.round(Number(e.latencyMs)))} ms`:"",d=String(e.message||e.error||(u?"Connection verified.":"Test failed.")),r=bt(e.checkedAt),b=[];o&&b.push(`<span class="s4-test-strip-latency">${c(o)}</span>`),b.push(`<span class="s4-test-strip-msg">${c(d)}</span>`),r&&b.push(`<span class="s4-test-strip-time">${c(r)}</span>`);let h=!u&&a&&n?`<button type="button" class="s4-test-strip-action" data-click-action="${c(a)}" data-action-arg="${c(n)}">${c(l)}</button>`:"";return`
    <div class="s4-test-strip ${u?"is-pass":"is-fail"}" role="${u?"status":"alert"}" aria-live="polite">
      <span class="s4-test-strip-icon">${u?ht:ft}</span>
      <div class="s4-test-strip-body">
        <span class="s4-test-strip-label">${u?"Passed":"Failed"}</span>
        <span class="s4-test-strip-sep">\xB7</span>
        ${b.join('<span class="s4-test-strip-sep">\xB7</span>')}
      </div>
      ${h}
    </div>
  `}var mt=[{id:"email",label:"Email",placeholder:"you@company.com, ops@agency.gov"},{id:"telegram",label:"Telegram",placeholder:"-100123456789"},{id:"whatsapp",label:"WhatsApp",placeholder:"+15551234567"},{id:"signal",label:"Signal",placeholder:"+15559876543"}],yt=[{tier:"critical",text:`${M.critical.label} \xB7 Attention Tone`},{tier:"urgent",text:`${M.urgent.label} \xB7 Heads-Up`},{tier:"standard",text:`${M.standard.label} \xB7 Double Ping`},{tier:"subtle",text:`${M.subtle.label} \xB7 Silent Shade`}],te=Object.freeze({pencil:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',smartphone:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',tune:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>',desktop:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',web:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'});function $t(e){let t=String(e||"").toLowerCase();return t.includes("win")||t.includes("mac")||t.includes("linux")||t.includes("desktop")?te.desktop:t.includes("web")||t.includes("browser")||t.includes("chrome")?te.web:te.smartphone}function wt(e){let t=e?.lastSeen||e?.updatedAt||e?.lastSeenIso;if(!t)return e?.platform?`${e.platform} \xB7 registered`:"Active session";let i=typeof t=="number"?t:Date.parse(t);if(!Number.isFinite(i))return String(t);let a=Math.max(0,Math.round((Date.now()-i)/6e4));if(a<1)return"Last seen just now";if(a<60)return`Last seen ${a}m ago`;let n=Math.round(a/60);return n<24?`Last seen ${n}h ago`:`Last seen ${Math.round(n/24)}d ago`}function Ke({userContacts:e,dispatcherAvailability:t={},isAdmin:i=!1,displayRollup:a=!0,testResults:n={},testingKeys:l=new Set,subPage:u=null}){let o=Array.isArray(e?.devices)?e.devices:[],d=!!t?.push?.configured,r=f=>Q(n?.[`contact:${f}`]||null,{isTesting:!!l?.has?.(`contact:${f}`)}),b=f=>!!l?.has?.(`contact:${f}`),h=o.length>0?o.map((f,g)=>{let S=f.name||f.deviceName||"Connected Device",$=[f.name?f.deviceName:"",f.platform].filter(Boolean).join(" \xB7 ");return`
        <div class="s4-device-row">
          <div class="s4-device-info">
            <span class="s4-device-platform-icon">${$t(f.platform)}</span>
            <div class="s4-device-text">
              <span class="s4-device-title">
                <strong class="s4-device-name">${c(S)}</strong>
                <button type="button" class="s4-device-rename" data-click-action="s4RenameDevice" data-action-arg="${g}" title="Rename" aria-label="Rename ${c(S)}">${te.pencil}</button>
              </span>
              ${$?`<span class="s4-device-registered">${c($)}</span>`:""}
              <span class="s4-device-seen">${f.notReceiving?"Open FarWarn on this phone to reconnect it":c(wt(f))}</span>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <span class="s4-status-pill ${d&&!f.notReceiving?"ok":"warn"}">${f.notReceiving?"Not receiving":d?"Ready":"Push Needs Setup"}</span>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push">Test</button>
          </div>
        </div>
      `}).join(""):'<div class="s4-device-empty">No mobile devices registered yet. Sign in on the Android, iOS, or Windows app to link a device automatically.</div>',w=mt.map(f=>{let g=t?.[f.id]||{enabled:!1,configured:!1},S=e?.[f.id]||{enabled:!1,destination:"",levels:["critical","urgent"]};return g.enabled?`
      <article class="s4-list-row">
        <div class="s4-method-body">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${c(f.label)}</h3>
              <span class="s4-status-pill ${g.configured?"ok":"warn"}">${g.configured?"Ready":"Needs Config"}</span>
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
                  ${U[$].label}
                </label>
              `).join("")}
          </div>
        </div>
        ${r(f.id)}
        <footer class="s4-card-footer">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="${f.id}" ${b(f.id)?"disabled":""}>${b(f.id)?"Testing\u2026":"Send Test"}</button>
        </footer>
      </article>
    `:`
        <article class="s4-list-row is-off">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${c(f.label)}</h3>
              <span class="s4-subtle-pill">Disabled by admin</span>
            </div>
            ${i?'<button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4SwitchTab" data-action-arg="dispatchers" data-action-arg2="gateways">Configure in Dispatchers \u2192</button>':""}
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
            ${yt.map(f=>`<span class="s4-tier-pill s4-tier-pill-${f.tier}">${c(f.text)}</span>`).join("")}
          </div>
        </div>

        <div class="s4-device-table">${h}</div>

        ${r("push")}

        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push" ${b("push")?"disabled":""}>${b("push")?"Testing\u2026":"Test Connected App"}</button>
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
            <input type="checkbox" ${a!==!1?"checked":""} data-change-action="s4UpdateSimpleFieldChecked" data-action-arg="displayRollup">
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
  `;return G({app:F,places:A,methods:x},u)}var St='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';function ne(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function we(e,t){return t?.configured?t.source==="env"?`<span class="s4-secret-status is-ok">${c(e)}: Configured via environment</span>`:`<span class="s4-secret-status is-ok">${c(e)}: Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>`:`<span class="s4-secret-status is-missing">${c(e)}: Not configured</span>`}function He({systemDispatchers:e,expandedDispatcherId:t=null,testResults:i={},testingKeys:a=new Set,pendingMutations:n=new Set,fieldErrors:l={},subPage:u=null}){let o=e||{},d=o.push||{configured:!1,serviceAccount:{}},r=o.email||{enabled:!1,provider:"ses",configured:!1},b=o.telegram||{enabled:!1,configured:!1},h=o.whatsapp||{enabled:!1,configured:!1},w=o.signal||{enabled:!1,configured:!1},F=p=>Q(i?.[`dispatcher:${p}`]||null,{isTesting:!!a?.has?.(`dispatcher:${p}`),configureAction:"s4ToggleDispatcherConfig",configureArg:p,configureLabel:"Configure"}),A=p=>!!a?.has?.(`dispatcher:${p}`),x=p=>!!n?.has?.(`save:dispatcher:${p}`),f=p=>!!n?.has?.(`clear:dispatcher:${p}`),g=p=>x(p)||f(p),S=r.provider==="ses"?r.sesSecret:r.provider==="smtp"?r.smtpPass:r[`${r.provider}Key`],$=`
      ${d.configured?"":'<div class="s4-banner-warn">Mobile Push credentials are not configured. Background mobile push notifications will not be delivered until configured below.</div>'}

      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${St}</span>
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
          ${we("Service Account JSON",d.serviceAccount)}
          <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${d.serviceAccount?.configured?"Replace":"Add Key"}</button>
        </div>

        ${t==="push"?`
          <div class="s4-endpoint-drawer">
            <div class="s4-secret-row">
              <label for="s4-secret-fcm">Mobile Push Service Account JSON</label>
              ${ne(d.serviceAccount)}
            </div>
            <textarea id="s4-secret-fcm" aria-label="Mobile Push Service Account JSON" rows="3" placeholder="Paste service account JSON to replace" class="s4-textarea ${l["s4-secret-fcm"]?"field-invalid":""}" ${R("s4-secret-fcm",l["s4-secret-fcm"])}></textarea>
            ${_("s4-secret-fcm",l["s4-secret-fcm"])}
            <div class="s4-row-actions">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" data-action-arg3="s4-secret-fcm" ${g("push.serviceAccount")?"disabled":""}>${x("push.serviceAccount")?"Saving\u2026":"Save Key"}</button>
              ${d.serviceAccount?.configured?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" ${g("push.serviceAccount")?"disabled":""}>${f("push.serviceAccount")?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
          </div>
        `:""}
      </div>

  `,v=`
      <div class="s4-card">
        <h2>Email &amp; Messaging Gateways</h2>
        <p class="s4-muted">Turn on a gateway here before anyone can choose it under Dispatch.</p>
        <div class="s4-row-list">
        <!-- Email Gateway -->
        <article class="s4-list-row ${r.enabled?"":"is-off"}">
          <div class="s4-method-body">
            <div class="s4-card-head">
              <div class="s4-inline-title">
                <h3>Email Gateway</h3>
                <span class="s4-status-pill ${r.enabled?r.configured?"ok":"warn":"off"}">${r.enabled?r.configured?"Ready":"Needs Config":"Disabled"}</span>
                ${N({id:"dispatcher:email",title:"Email Gateway",description:"Sends matching location alerts to user email addresses using your configured outbound email provider.",helpText:"Supports SES, SMTP, Resend, SendGrid, and Postmark."})}
              </div>
              <label class="switch-toggle" title="Toggle Email Gateway">
                <input type="checkbox" aria-label="Enable Email Gateway" ${r.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="email.enabled">
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="s4-inline-two-col">
              <select aria-label="Email Provider" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.provider">
                ${["ses","smtp","resend","sendgrid","postmark"].map(p=>`<option value="${p}" ${r.provider===p?"selected":""}>${p.toUpperCase()}</option>`).join("")}
              </select>
              <input type="email" class="s4-input-mono" aria-label="From address" value="${c(r.from||"")}" placeholder="alerts@yourdomain.com" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.from">
            </div>

            <div class="s4-secret-inline-bar">
              ${we("Credentials",S)}
              <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${S?.configured?"Replace":"Set Key"}</button>
            </div>

            ${t==="email"?`
              <div class="s4-endpoint-drawer">
                ${r.provider==="ses"?`
                  <label class="s4-field s4-mb-sm">
                    <span>AWS SES Region</span>
                    <select class="s4-input-mono" aria-label="AWS SES Region" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.sesRegion">
                      ${Array.from(new Set([...r.sesRegion?[r.sesRegion]:[],"us-east-1","us-east-2","us-west-2","ca-central-1","eu-west-1","eu-west-2","eu-central-1","ap-south-1","ap-southeast-1","ap-southeast-2","ap-northeast-1"])).map(p=>`<option value="${c(p)}" ${(r.sesRegion||"us-east-1")===p?"selected":""}>${c(p)}</option>`).join("")}
                    </select>
                  </label>
                  <div class="s4-secret-row"><span>AWS Access Key / Secret</span>${ne(r.sesSecret)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-ses-key" aria-label="AWS Access Key ID" class="s4-input-mono ${l["s4-secret-ses-key"]?"field-invalid":""}" ${R("s4-secret-ses-key",l["s4-secret-ses-key"])} placeholder="AWS Access Key ID">
                    <input type="password" id="s4-secret-ses-sec" aria-label="AWS Secret Access Key" class="s4-input-mono ${l["s4-secret-ses-sec"]?"field-invalid":""}" ${R("s4-secret-ses-sec",l["s4-secret-ses-sec"])} placeholder="AWS Secret Access Key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSesSecrets" ${x("email.ses")?"disabled":""}>${x("email.ses")?"Saving\u2026":"Save SES"}</button>
                  </div>
                  ${_("s4-secret-ses-key",l["s4-secret-ses-key"])}
                  ${l["s4-secret-ses-sec"]&&l["s4-secret-ses-sec"]!==l["s4-secret-ses-key"]?_("s4-secret-ses-sec",l["s4-secret-ses-sec"]):l["s4-secret-ses-sec"]?`<span id="s4-secret-ses-sec-error" class="sr-only" data-validation-managed="true">${c(l["s4-secret-ses-sec"])}</span>`:""}
                `:""}
                ${r.provider==="smtp"?`
                  <div class="s4-tier-grid">
                    <label class="s4-field"><span>SMTP Host</span><input type="text" class="s4-input-mono" value="${c(r.smtpHost||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpHost"></label>
                    <label class="s4-field"><span>Port</span><input type="number" class="s4-input-mono" value="${c(r.smtpPort||587)}" data-change-action="s4UpdateDispatcherFieldNumber" data-action-arg="email.smtpPort"></label>
                    <label class="s4-field"><span>Username</span><input type="text" class="s4-input-mono" value="${c(r.smtpUser||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpUser"></label>
                    <label class="s4-field"><span>Password ${ne(r.smtpPass)}</span><input type="password" id="s4-secret-smtp" class="s4-input-mono ${l["s4-secret-smtp"]?"field-invalid":""}" ${R("s4-secret-smtp",l["s4-secret-smtp"])} placeholder="Replace password">${_("s4-secret-smtp",l["s4-secret-smtp"])}</label>
                  </div>
                  <div class="s4-row-actions">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.smtpPass" data-action-arg3="s4-secret-smtp" ${g("email.smtpPass")?"disabled":""}>${x("email.smtpPass")?"Saving\u2026":"Save Key"}</button>
                  </div>
                `:""}
                ${["resend","sendgrid","postmark"].includes(r.provider)?`
                  <div class="s4-secret-row"><label for="s4-secret-${r.provider}">${r.provider.toUpperCase()} API Key</label>${ne(r[`${r.provider}Key`])}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${r.provider}" aria-label="${r.provider.toUpperCase()} API Key" class="s4-input-mono ${l[`s4-secret-${r.provider}`]?"field-invalid":""}" ${R(`s4-secret-${r.provider}`,l[`s4-secret-${r.provider}`])} placeholder="Paste new ${r.provider} key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.${r.provider}Key" data-action-arg3="s4-secret-${r.provider}" ${g(`email.${r.provider}Key`)?"disabled":""}>${x(`email.${r.provider}Key`)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="email.${r.provider}Key" ${g(`email.${r.provider}Key`)?"disabled":""}>${f(`email.${r.provider}Key`)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${_(`s4-secret-${r.provider}`,l[`s4-secret-${r.provider}`])}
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

        ${[{id:"telegram",label:"Telegram Bot",credLabel:"Bot Token",obj:b,secretField:"telegram.botToken",secretObj:b.botToken,placeholder:"bot123456:ABC..."},{id:"whatsapp",label:"WhatsApp Cloud API",credLabel:"Cloud API Token",obj:h,secretField:"whatsapp.accessToken",secretObj:h.accessToken,placeholder:"Enter Meta Cloud API Token (write-only)\u2026"},{id:"signal",label:"Signal REST Gateway",credLabel:"API Token",obj:w,secretField:"signal.apiToken",secretObj:w.apiToken,placeholder:"Bearer token (optional)"}].map(p=>`
          <article class="s4-list-row ${p.obj.enabled?"":"is-off"}">
            <div class="s4-method-body">
              <div class="s4-card-head">
                <div class="s4-inline-title">
                  <h3>${c(p.label)}</h3>
                  <span class="s4-status-pill ${p.obj.enabled?p.obj.configured?"ok":"warn":"off"}">${p.obj.enabled?p.obj.configured?"Ready":"Needs Config":"Disabled"}</span>
                  ${N({id:`dispatcher:${p.id}`,title:p.label,description:`Enables outbound location alert delivery through ${p.label} when users opt in under Dispatch.`,helpText:"Credentials are stored write-only."})}
                </div>
                <label class="switch-toggle" title="Toggle ${c(p.label)}">
                  <input type="checkbox" aria-label="Enable ${c(p.label)}" ${p.obj.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="${p.id}.enabled">
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div class="s4-secret-inline-bar">
                ${we(p.credLabel,p.secretObj)}
                <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${p.id}">${p.secretObj?.configured?"Replace":"Set Key"}</button>
              </div>

              ${t===p.id?`
                <div class="s4-endpoint-drawer">
                  ${p.id==="whatsapp"?`<label class="s4-field"><span>Phone Number ID</span><input type="text" class="s4-input-mono" value="${c(h.phoneNumberId||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="whatsapp.phoneNumberId"></label>`:""}
                  ${p.id==="signal"?`
                    <div class="s4-tier-grid">
                      <label class="s4-field"><span>Signal API URL (HTTPS)</span><input type="url" class="s4-input-mono" value="${c(w.apiUrl||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.apiUrl"></label>
                      <label class="s4-field"><span>Sender Number</span><input type="tel" class="s4-input-mono" value="${c(w.senderNumber||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.senderNumber"></label>
                    </div>
                  `:""}
                  <div class="s4-secret-row"><label for="s4-secret-${p.id}">${c(p.credLabel)}</label>${ne(p.secretObj)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${p.id}" aria-label="${c(p.label)} ${c(p.credLabel)}" class="s4-input-mono ${l[`s4-secret-${p.id}`]?"field-invalid":""}" ${R(`s4-secret-${p.id}`,l[`s4-secret-${p.id}`])} placeholder="${c(p.placeholder)}" autocomplete="new-password">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="${p.secretField}" data-action-arg3="s4-secret-${p.id}" ${g(p.secretField)?"disabled":""}>${x(p.secretField)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="${p.secretField}" ${g(p.secretField)?"disabled":""}>${f(p.secretField)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${_(`s4-secret-${p.id}`,l[`s4-secret-${p.id}`])}
                </div>
              `:""}
            </div>

            ${F(p.id)}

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
              <h2>Simulated Alert Drills</h2>
              ${N({id:"section:simulated-drills",title:"Simulated Alert Drills",description:"Sends a clearly labeled test alert across active delivery channels so you can verify routing end-to-end.",helpText:"Simulated alerts do not represent real weather or public safety events."})}
            </div>
            <p class="s4-muted">Trigger a simulated multi-channel test alert across active gateways to verify delivery routing.</p>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="triggerEmergencyDrill">Launch Drill</button>
        </div>
      </div>
  `;return G({push:$,gateways:v,drills:C},u)}function At(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function ze({systemFeeds:e,catalog:t,expandedFeedConfigId:i=null,liveFeedStatus:a=null,testResults:n={},testingKeys:l=new Set,pendingMutations:u=new Set,fieldErrors:o={},subPage:d=null}){let r=e?.feeds||{},b=!!l?.has?.("feed:poll_all"),h=n?.["feed:poll_all"]||null,w=Q(h,{isTesting:b}),F=!!u?.has?.("save:feed:airnow.apiKey"),A=!!u?.has?.("clear:feed:airnow.apiKey"),x=F||A,f=v=>{let C=r[v.id]?.enabled!==!1,p=i===v.id,E=a?.[v.id],I=C&&v.id==="airnow"&&!e?.airnow?.apiKey?.configured,m=C&&E&&E.ok===!1,O=C?"Active":"Disabled",D=C?"ok":"off";if(I)O="Needs Config",D="warn";else if(m){let Fe=typeof E.unreachableMins=="number"?` (${E.unreachableMins}m ago)`:"";O=`Error \xB7 ${E.error?String(E.error).slice(0,28):"Upstream"}${Fe}`,D="error"}else C&&E?.lastCheck&&(O=`Active \xB7 ${Math.max(1,Math.round((Date.now()-Number(E.lastCheck))/6e4))}m ago`);let H=["s4-endpoint-card",C?"":"is-off",I?"is-needs-config":"",p?"is-expanded":""].filter(Boolean).join(" "),Z=!!e?.airnow?.apiKey?.configured,le=p?`
      <div class="s4-endpoint-drawer">
        ${v.id==="nws"?`
          <label class="s4-field">
            <span>NOAA Fair-Use Compliance Email (NWS User-Agent)</span>
            <input type="email" class="s4-input-mono" placeholder="alerts@yourdomain.com" value="${c(e?.nws?.contactEmail||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="nws.contactEmail">
          </label>
          ${e?.nws?.envContactEmailConfigured?'<p class="s4-muted">Also supplied via environment variable <code class="s4-code-inline">NWS_CONTACT_EMAIL</code>.</p>':""}
        `:""}
        ${v.id==="airnow"?`
          <div class="s4-secret-box">
            <div class="s4-secret-row">
              <label for="s4-secret-airnow">AirNow API Key (Write-Only)</label>
              ${At(e?.airnow?.apiKey)}
            </div>
            <div class="s4-secret-controls">
              <input type="password" id="s4-secret-airnow" aria-label="AirNow API Key" class="s4-input-mono ${o["s4-secret-airnow"]?"field-invalid":""}" ${R("s4-secret-airnow",o["s4-secret-airnow"])} placeholder="${Z?"Paste new API key to replace\u2026":"Enter AirNow API Key (write-only)\u2026"}" autocomplete="new-password">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow" ${x?"disabled":""}>${F?"Saving\u2026":Z?"Replace":"Save Key"}</button>
              ${Z?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" ${x?"disabled":""}>${A?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
            ${_("s4-secret-airnow",o["s4-secret-airnow"])}
          </div>
        `:""}
        ${v.id==="ipaws"?`
          <label class="s4-field">
            <span>Custom Public Alert Feed URL (Optional)</span>
            <input type="url" class="s4-input-mono" placeholder="https://..." value="${c(e?.ipaws?.feedUrl||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="ipaws.feedUrl">
          </label>
          <label class="s4-check">
            <input type="checkbox" ${e?.ipaws?.includeOpenFema!==!1?"checked":""} data-change-action="s4UpdateAdminFeedFieldChecked" data-action-arg="ipaws.includeOpenFema">
            Include OpenFEMA Disaster Declarations
          </label>
        `:""}
        ${v.requiresAdminConfig?"":`<div class="s4-muted-note">No credentials required. Public endpoint polled every ${v.cadenceMinutes} minutes.</div>`}
      </div>
    `:"",z=!p&&I?`
        <div class="s4-inline-secret-prompt">
          <input type="password" id="s4-secret-airnow-inline" aria-label="AirNow API Key" class="s4-input-mono ${o["s4-secret-airnow-inline"]?"field-invalid":""}" ${R("s4-secret-airnow-inline",o["s4-secret-airnow-inline"])} placeholder="Enter AirNow API Key (write-only)\u2026" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow-inline" ${x?"disabled":""}>${F?"Saving\u2026":"Save Key"}</button>
        </div>
        ${_("s4-secret-airnow-inline",o["s4-secret-airnow-inline"])}
      `:"",W=`feed:${v.id}`,j=!!l?.has?.(W),nt=n?.[W]||null,lt=Q(nt,{isTesting:j,configureAction:v.requiresAdminConfig?"s4ToggleAdminFeedConfig":"",configureArg:v.id,configureLabel:"Configure"});return`
      <article class="${H}">
        <div class="s4-endpoint-head">
          <div class="s4-endpoint-head-left">
            <label class="switch-toggle" title="Toggle ${c(v.label)}">
              <input type="checkbox" aria-label="Enable ${c(v.label)} feed" ${C?"checked":""} data-change-action="s4ToggleAdminFeed" data-action-arg="${v.id}">
              <span class="switch-slider"></span>
            </label>
            ${X(re(v.id),18)}
            <span class="s4-feed-name">${c(v.label)}</span>
            ${N({id:`admin-feed:${v.id}`,title:v.plainLabel||v.label,description:v.description||`${v.label} server-polled feed.`,helpText:me(v)})}
            <span class="s4-status-pill ${D}">${c(O)}</span>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestAdminFeed" data-action-arg="${v.id}" ${j?"disabled":""}>${j?"Testing\u2026":"Test Connection"}</button>
            ${v.requiresAdminConfig?`<button type="button" class="s4-btn-secondary s4-btn-compact ${p?"s4-btn-active":""}" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="${v.id}">${p?"Configure \u25B4":"Configure \u25BE"}</button>`:""}
          </div>
        </div>
        ${lt}
        ${z}
        ${le}
      </article>
    `},g=(t||[]).map(f).join(""),S=`
      <div class="s4-card">
        <div class="s4-card-head">
          <h2>Feeds</h2>
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4ForcePollAllFeeds" ${b?"disabled":""}>${b?"Polling All Feeds\u2026":"Force Poll All Feeds"}</button>
        </div>
        <p class="s4-muted">
          Turning a feed off here stops it for everyone and marks it "Feed off" on their Alerts screen; their own rules are kept. Map-only layers (Rivers, NDBC, IEM, Flights) load in the browser when switched on.
        </p>
        ${w}
        <div class="s4-feed-list">${g}</div>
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
              ${[5,10,15,20,30,45,60,90,120].map(v=>`<option value="${v}" ${Number(e?.feedStaleThresholdMinutes??20)===v?"selected":""}>${v} minutes</option>`).join("")}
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
  `;return G({feeds:S,policy:$},d)}var q="s4-secret-flyitaly",Ve={adsblol:[30,60],flyitaly:[10,15,30,60]},kt=[["Weather data, radar, storm data, tornado surveys and outlooks","NOAA / National Weather Service","https://www.weather.gov/"],["Past warnings, watches and tornado reports","Iowa State University, Iowa Environmental Mesonet","https://mesonet.agron.iastate.edu/"],["Flood zones","FEMA National Flood Hazard Layer","https://www.fema.gov/flood-maps/national-flood-hazard-layer"],["Street and dark maps","OpenFreeMap \xA9 OpenMapTiles, data from OpenStreetMap","https://openfreemap.org"],["Satellite and terrain maps","U.S. Geological Survey","https://www.usgs.gov/programs/national-geospatial-program/national-map"],["Flights (default)","adsb.lol, Open Database License","https://www.adsb.lol/"],["Flights (with a key)","FlyItalyADSB, CC BY-SA 4.0","https://flyitalyadsb.com"]],Se=(e,t)=>e.map(([i,a])=>`<option value="${i}" ${String(i)===String(t)?"selected":""}>${c(a)}</option>`).join("");function Tt({flights:e,usage:t,isTesting:i,testMessage:a,busy:n,fieldErrors:l}){let u=!!e.apiKey?.configured,o=e.source==="flyitaly"?"flyitaly":"adsblol",d=Ve[o].includes(Number(e.refreshSeconds))?Number(e.refreshSeconds):o==="flyitaly"?15:30,r=h=>o==="flyitaly"?Ne(h):`${h} seconds`,b=(h,w,F)=>`
    <label class="s4-check">
      <input type="radio" name="s4-flight-source" value="${h}" ${o===h?"checked":""} data-change-action="s4SetFlightSource">
      <span><strong>${w}</strong><br><span class="s4-muted">${F}</span></span>
    </label>`;return`
    <div class="s4-card">
      <div class="s4-card-head">
        <h2>Flight source</h2>
        <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestFlights" ${i?"disabled":""}>${i?"Testing\u2026":"Test"}</button>
      </div>
      <p class="s4-muted">Used by everyone on this server. Only one source is on at a time.</p>
      ${b("adsblol","adsb.lol","No key. 500 requests a day, updated every 30 seconds or slower.")}
      ${b("flyitaly","FlyItalyADSB","Needs your free key. 300,000 requests a month, updated as often as every 10 seconds.")}
      ${o==="flyitaly"&&!u?'<p class="s4-muted-note" role="status">Add a key below. Until then, flights keep coming from adsb.lol.</p>':""}
      <label class="s4-field s4-mt-sm">
        <span>Refresh flights every</span>
        <select data-change-action="s4UpdateAdminFeedFieldNumber" data-action-arg="flights.refreshSeconds">
          ${Se(Ve[o].map(h=>[h,r(h)]),d)}
        </select>
      </label>
      ${o==="flyitaly"?'<p class="s4-muted">Viewing hours are shared by everyone. The free plan also allows 30 requests a minute.</p>':""}
      ${t?`<p class="s4-muted" id="s4-flight-usage">${c(Me(t,t.period==="day"?Math.max(30,d):d))}</p>`:""}
      ${a?`<p class="s4-muted-note" role="status">${c(a)}</p>`:""}
      <div class="s4-secret-box s4-mt-md">
        <div class="s4-secret-row">
          <label for="${q}">FlyItalyADSB key</label>
          <span class="${u?"s4-ok-pill":"s4-warn-pill"}">${u?"Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)":"Not added"}</span>
        </div>
        <div class="s4-secret-controls">
          <input type="password" id="${q}" class="s4-input-mono ${l[q]?"field-invalid":""}" ${R(q,l[q])} placeholder="${u?"Paste a new key to replace it":"Paste your key"}" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="flights.apiKey" data-action-arg3="${q}" ${n?"disabled":""}>${u?"Replace":"Save key"}</button>
          ${u?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="flights.apiKey" ${n?"disabled":""}>Remove</button>`:""}
        </div>
        ${_(q,l[q])}
        <p class="s4-muted">The key stays on the server and is never shown again. Get one at <a href="https://flyitalyadsb.com" target="_blank" rel="noopener">flyitalyadsb.com</a>.</p>
      </div>
    </div>`}function Je({systemFeeds:e,isAdmin:t,usage:i,testMessage:a="",testingKeys:n=new Set,pendingMutations:l=new Set,fieldErrors:u={}}){let o=l.has("save:feed:flights.apiKey")||l.has("clear:feed:flights.apiKey");return`
    <section class="s4-section">
      <div class="s4-card">
        <div class="s4-card-head"><h2>Tornado layers</h2></div>
        <p class="s4-muted">Saved in this browser.</p>
        <label class="s4-field">
          <span>Storms to show</span>
          <select data-change-action="setMapPreference" data-action-arg="stormStrength">${Se(Oe,fe("stormStrength"))}</select>
        </label>
        <label class="s4-field s4-mt-sm">
          <span>History opens with</span>
          <select data-change-action="setMapPreference" data-action-arg="historyHours">${Se(Ue,fe("historyHours"))}</select>
        </label>
      </div>
      ${t&&e?Tt({flights:e.flights||{},usage:i,testMessage:a,isTesting:n.has("flights"),busy:o,fieldErrors:u}):""}
      <div class="s4-card">
        <div class="s4-card-head"><h2>Where map data comes from</h2></div>
        <dl class="s4-credits">
          ${kt.map(([d,r,b])=>`<div><dt>${c(d)}</dt><dd><a href="${b}" target="_blank" rel="noopener">${c(r)}</a></dd></div>`).join("")}
        </dl>
        <p class="s4-muted">NOAA, the National Weather Service, FEMA and the other sources don't endorse FarWarn. Flood zones are not for insurance decisions.</p>
      </div>
    </section>`}var s={loaded:!1,activeTab:"alerts",subPages:{alerts:"types",contacts:"app",feeds:"feeds",dispatchers:"push"},userAlerts:null,origUserAlerts:null,userContacts:null,origUserContacts:null,systemFeeds:null,origSystemFeeds:null,systemDispatchers:null,origSystemDispatchers:null,dispatcherAvailability:{},feedStatus:null,catalog:[],soundCatalog:[],search:"",filterLevel:"all",expandedFeedIds:new Set,narrowToggledIds:new Set,expandedFeedConfigId:null,expandedDispatcherId:null,dirtySlices:new Set,testResults:{},testingKeys:new Set,loadErrors:{feeds:null,dispatchers:null},retryingSlices:new Set,savingAll:!1,pendingMutations:new Set,fieldErrors:{},formError:"",flightUsage:null,flightTestMessage:""},qe=new WeakSet,Ye=Object.freeze({alerts:"Alerts",contacts:"Dispatch",feeds:"Feed Endpoints",dispatchers:"Dispatchers"});function ia(){return s.dirtySlices.size>0}function na(){return Array.from(s.dirtySlices)}function la(){return Array.from(s.dirtySlices).map(e=>Ye[e]||e)}var Ae=Object.freeze({map:[],alerts:[{id:"types",label:"Alert types"},{id:"levels",label:"Levels & sounds"},{id:"quiet",label:"Quiet hours & snooze"},{id:"allclear",label:"All-clear"}],contacts:[{id:"app",label:"Connected app"},{id:"places",label:"Monitored places"},{id:"methods",label:"Other contact methods"}],feeds:[{id:"feeds",label:"Feeds"},{id:"policy",label:"Outage limit & export"}],dispatchers:[{id:"push",label:"Mobile push"},{id:"gateways",label:"Email & messaging gateways"},{id:"drills",label:"Test drills"}]}),ce=Object.freeze({map:{scopeLabel:"Map settings",saveLabel:"Save Map data",railTitle:"Map data",railNote:"Free public sources. Most are loaded by your browser directly from the source."},alerts:{scopeLabel:"Personal settings",saveLabel:"Save Alerts",railTitle:"Independent Saving",railNote:"Changes to Alerts save on their own without affecting Dispatch or System settings."},contacts:{scopeLabel:"Personal settings",saveLabel:"Save Dispatch",railTitle:"Personal Routing",railNote:"Controls where matching alerts are delivered outside the app."},feeds:{scopeLabel:"System settings",saveLabel:"Save Feed Endpoints",railTitle:"Protected Credentials",railNote:"Saved credentials are hidden and never shown again after saving."},dispatchers:{scopeLabel:"System settings",saveLabel:"Save Dispatchers",railTitle:"Outbound Security",railNote:"Only verified secure web addresses are allowed; private network links and redirects are blocked."}}),se=Object.freeze({map:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14"/><path d="M15 6v14"/></svg>',radar:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="12" x2="18.5" y2="5.5"/></svg>',alerts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',contacts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',feeds:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5" fill="currentColor"/></svg>',dispatchers:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><line x1="6.7" y1="7.3" x2="9.8" y2="9.8"/><line x1="17.3" y1="7.3" x2="14.2" y2="9.8"/><line x1="6.7" y1="16.7" x2="9.8" y2="14.2"/><line x1="17.3" y1="16.7" x2="14.2" y2="14.2"/></svg>'});function Te(){return String(V.currentUser?.role||"").toLowerCase()==="admin"||!!V.currentUser?.isSysAdmin||!V.currentUser?.uid||V.currentUser?.uid==="system_admin"}function Ct(e,t){let i=String(t).split("."),a=e;for(let n of i){if(!a||typeof a!="object")return;a=a[n]}return a}function T(e,t,i){let a=String(t).split("."),n=e;for(let l=0;l<a.length-1;l++)(!n[a[l]]||typeof n[a[l]]!="object")&&(n[a[l]]={}),n=n[a[l]];n[a[a.length-1]]=i}function B(e){return!!e&&typeof e=="object"&&!Array.isArray(e)}function K(e){return e===void 0?void 0:JSON.parse(JSON.stringify(e))}function ke(e,t,{omitKeys:i=[]}={}){let a=new Set(i),n={},l=B(e)?e:{},u=B(t)?t:{};for(let[o,d]of Object.entries(u)){if(a.has(o))continue;if(!Object.hasOwn(l,o)){n[o]=K(d);continue}let r=l[o];if(Array.isArray(d)&&Array.isArray(r))JSON.stringify(r)!==JSON.stringify(d)&&(n[o]=K(d));else if(B(d)&&B(r)){let b=ke(r,d);Object.keys(b).length>0&&(n[o]=b)}else r!==d&&(n[o]=K(d))}for(let o of Object.keys(l))a.has(o)||Object.hasOwn(u,o)||(n[o]=null);return n}function Ce(e,t){if(!B(t))return Array.isArray(t)?K(t):t;let i=B(e)?K(e):{};for(let[a,n]of Object.entries(t))a==="__proto__"||a==="constructor"||a==="prototype"||(n===null?delete i[a]:B(n)?i[a]=Ce(B(i[a])?i[a]:{},n):Array.isArray(n)?i[a]=K(n):i[a]=n);return i}function xt(e){let t=Number(e?.status||0);return t===404||t===405||t===501}async function Ze({endpoint:e,wrapKey:t=null,sliceKey:i,patch:a,omitPutKeys:n=[]}){let l=t?{[t]:a}:a;try{return await L(e,{method:"PATCH",body:JSON.stringify(l)})}catch(u){if(!xt(u))throw u;let o=await L(e,{method:"GET"}),d=i&&B(o?.[i])?o[i]:o||{},r=Ce(d,a);for(let h of n)B(r)&&delete r[h];let b=t?{[t]:r}:r;return await L(e,{method:"PUT",body:JSON.stringify(b)})}}function Xe(){return s.feedStatus||s.systemFeeds?.feeds||{}}function et(e){if(e<=0)return"";let t=s.savingAll?"disabled":"";return`
    <div class="s4-sticky-bar" role="status">
      <span><strong>${e}</strong> section${e>1?"s":""} modified</span>
      <div class="s4-row-actions-inline">
        <button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${t}>Discard</button>
        <button type="button" class="s4-btn-primary" data-click-action="s4SaveAll" ${t}>${s.savingAll?"Saving\u2026":"Save Changes"}</button>
      </div>
    </div>
  `}function tt(e,t){let i=s.savingAll?"disabled":"";return`
    ${e>0?`<button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${i}>Discard</button>`:""}
    <button type="button" class="s4-btn-primary ${e>0?"is-dirty":""}" data-click-action="s4SaveAll" ${i}>
      ${e>0?'<span class="s4-dirty-dot" aria-hidden="true"></span>':""}${s.savingAll?"Saving\u2026":t.saveLabel}
    </button>
  `}function Ft(){let e=[{key:"feeds",label:"Feed Endpoints",err:s.loadErrors.feeds},{key:"dispatchers",label:"Dispatchers",err:s.loadErrors.dispatchers}].filter(t=>!!t.err);return e.length===0?"":e.map(t=>{let i=s.retryingSlices.has(t.key);return`
        <div class="s4-banner-warn s4-load-error-banner" role="alert" data-s4-load-error="${t.key}">
          <span class="s4-load-error-copy">Unable to load ${c(t.label)}: ${c(t.err)}</span>
          <button type="button" class="s4-btn-secondary s4-btn-compact s4-banner-retry-btn" data-click-action="s4RetryLoadSlice" data-action-arg="${t.key}" ${i?"disabled":""}>${i?"Retrying\u2026":"Retry"}</button>
        </div>
      `}).join("")}function Et(){let e=document.getElementById("settings-4screen-root");if(!e)return!1;let t=s.dirtySlices.size,i=ce[s.activeTab]||ce.alerts,a=e.querySelector?.(".s4-header-actions");a&&(a.innerHTML=tt(t,i));let n=e.querySelector?.(".s4-sticky-bar");if(t>0){let l=et(t).trim();if(n){let u=n.querySelector?.("span");u&&(u.innerHTML=`<strong>${t}</strong> section${t>1?"s":""} modified`)}else typeof e.insertAdjacentHTML=="function"&&e.insertAdjacentHTML("beforeend",l)}else n&&typeof n.remove=="function"&&n.remove();return!0}var Dt=["clickAction","changeAction","action","actionArg","actionArg2"].concat(["eventKey","lifecycleField","helpId","soundId"]);function st(e,t){let i=l=>l.id||[l.tagName,...Dt.map(u=>l.dataset?.[u]||"")].join("|"),a=document.activeElement,n=a&&a!==e&&e.contains?.(a)?i(a):null;t(),!(!n||e.contains(document.activeElement))&&Array.from(e.querySelectorAll("button, input, select, textarea")).find(l=>i(l)===n)?.focus({preventScroll:!0})}function at(){let e=document.getElementById("settings-4screen-root"),t=e?.querySelector?.(".s4-feed-list");if(!t)return!1;let{html:i,filteredCount:a}=$e({userAlerts:s.userAlerts,catalog:s.catalog,feedStatus:Xe(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds});st(e,()=>{t.innerHTML=i});let n=e.querySelector?.("[data-s4-expand-all]");n&&(n.textContent=s.expandedFeedIds.size>0?"Collapse All":"Expand All");let l=e.querySelector?.("[data-s4-feed-count]");return l&&(l.textContent=String(a)),!0}function Pt(e,t){let a=document.getElementById("settings-4screen-root")?.querySelector?.(`[data-s4-volume-label="${e}"]`);return a?(a.textContent=`Volume (${Math.round(Number(t)*100)}%)`,Et(),!0):!1}function pe(e,t,i){let a=e==="feed"?s.systemFeeds:s.systemDispatchers,n=e==="feed"?s.origSystemFeeds:s.origSystemDispatchers;if(!(!t||typeof t!="object"))for(let l of i){let u=Ct(t,l);if(u!==void 0&&(a&&T(a,l,JSON.parse(JSON.stringify(u))),n&&T(n,l,JSON.parse(JSON.stringify(u)))),e==="dispatcher"){let o=String(l).split(".")[0];o&&t[o]&&typeof t[o].configured=="boolean"&&(a&&T(a,`${o}.configured`,t[o].configured),n&&T(n,`${o}.configured`,t[o].configured))}}}function P(e){s.dirtySlices.add(e),y()}async function xe({force:e=!1}={}){let t=document.getElementById("settings-4screen-root");if(t)try{let i=Te(),a=async d=>{try{return{data:await L(d),error:null}}catch(r){return{data:null,error:String(r?.message||r||"Request failed")}}},[n,l,u,o]=await Promise.all([L("/api/me/alerts"),L("/api/me/contacts"),i?a("/api/admin/feeds"):Promise.resolve({data:null,error:null}),i?a("/api/admin/dispatchers"):Promise.resolve({data:null,error:null})]);(e||!s.dirtySlices.has("alerts")||!s.userAlerts)&&(s.userAlerts=n?.alerts||{},s.origUserAlerts=JSON.parse(JSON.stringify(s.userAlerts))),s.feedStatus=n?.feedStatus||null,s.catalog=Array.isArray(n?.feedCatalog)?n.feedCatalog:[],s.soundCatalog=Array.isArray(n?.soundCatalog)?n.soundCatalog:[],(e||!s.dirtySlices.has("contacts")||!s.userContacts)&&(s.userContacts=l?.contacts||{},s.origUserContacts=JSON.parse(JSON.stringify(s.userContacts))),s.dispatcherAvailability=l?.dispatcherAvailability||{},i?(s.loadErrors.feeds=u.error,u.data?.feeds&&(e||!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=u.data.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(u.data.feeds))),s.loadErrors.dispatchers=o.error,o.data?.dispatchers&&(e||!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=o.data.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(o.data.dispatchers)))):(s.loadErrors.feeds=null,s.loadErrors.dispatchers=null),e&&s.dirtySlices.clear(),s.loaded=!0,y()}catch(i){let a=document.createElement("div");a.className="s4-banner-warn",a.setAttribute?.("role","alert"),a.textContent=`Unable to load unified settings: ${String(i?.message||i)}`;let n=document.createElement("button");n.type="button",n.className="s4-btn-secondary s4-btn-compact s4-banner-retry-btn",n.textContent="Retry",n.addEventListener?.("click",()=>{n.disabled=!0,n.textContent="Retrying\u2026",xe({force:e})}),a.appendChild(n),t.textContent="",t.appendChild(a)}}async function Lt(e){if(e!=="feeds"&&e!=="dispatchers")return xe();if(!s.retryingSlices.has(e)){s.retryingSlices.add(e),y();try{if(e==="feeds"){let t=await L("/api/admin/feeds");s.loadErrors.feeds=null,t?.feeds&&(!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=t.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(t.feeds))),k("Feed Endpoints loaded.")}else{let t=await L("/api/admin/dispatchers");s.loadErrors.dispatchers=null,t?.dispatchers&&(!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=t.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(t.dispatchers))),k("Dispatchers loaded.")}}catch(t){s.loadErrors[e]=String(t?.message||t||"Request failed"),k(`Failed to reload ${Ye[e]||e}: ${s.loadErrors[e]}`)}finally{s.retryingSlices.delete(e),y()}}}var We=new WeakSet,de=new WeakMap;function ae(e,{restoreFocus:t=!1}={}){if(!e)return;let i=e.querySelector?.("#s4-help-popover"),a=de.get(e)||null;i&&(i.hidden=!0,i.innerHTML=""),a&&(a.setAttribute("aria-expanded","false"),a.classList?.remove?.("is-active"),de.delete(e),t&&typeof a.focus=="function"&&a.focus())}function Ge(e,t){if(!e||!t)return;let i=t.querySelector?.("#s4-help-popover");if(!i)return;if((de.get(t)||null)===e&&!i.hidden){ae(t,{restoreFocus:!0});return}ae(t,{restoreFocus:!1});let n=e.dataset?.helpTitle||"Alert Guide",l=e.dataset?.helpDesc||"",u=e.dataset?.helpExtra||"";i.innerHTML=`
    <div class="s4-help-popover-head">
      <span class="s4-help-popover-badge">Catalog Plain-Language Guide</span>
      <button type="button" class="s4-help-popover-close" data-action="s4-close-help" aria-label="Close guide">&times;</button>
    </div>
    <h4 class="s4-help-popover-title" id="s4-help-popover-title">${c(n)}</h4>
    <p class="s4-help-popover-desc">${c(l)}</p>
    ${u?`<div class="s4-help-popover-threshold"><span class="s4-help-popover-threshold-label">Threshold &amp; Details</span><span class="s4-help-popover-threshold-text">${c(u)}</span></div>`:""}
    <div class="s4-help-popover-footer">
      <span>Press Esc to close</span>
    </div>
  `,i.hidden=!1,e.setAttribute("aria-expanded","true"),e.classList?.add?.("is-active"),de.set(t,e)}function Mt(e){!e||We.has(e)||typeof e.addEventListener!="function"||(We.add(e),e.addEventListener("click",t=>{let i=t.target?.closest?.("[data-action]");if(!i||!e.contains(i)){let n=e.querySelector?.("#s4-help-popover");n&&!n.hidden&&!n.contains(t.target)&&ae(e,{restoreFocus:!1});return}let a=i.dataset.action;a==="s4-preview-tone"?typeof window.s4PreviewTone=="function"&&window.s4PreviewTone(i.dataset.soundId):a==="s4-toggle-help"?(t.stopPropagation?.(),Ge(i,e)):a==="s4-close-help"&&(t.stopPropagation?.(),ae(e,{restoreFocus:!0}))}),e.addEventListener("keydown",t=>{if(t.key==="Escape"){let i=e.querySelector?.("#s4-help-popover");i&&!i.hidden&&(t.preventDefault?.(),ae(e,{restoreFocus:!0}));return}if(t.key==="Enter"||t.key===" "){let i=t.target?.closest?.('[data-action="s4-toggle-help"]');i&&e.contains(i)&&(t.preventDefault?.(),Ge(i,e))}}),typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("keydown",t=>{if(t.key!=="Escape")return;let i=e.querySelector?.("#s4-help-popover");i&&!i.hidden&&(t.preventDefault?.(),ae(e,{restoreFocus:!0}))}),e.addEventListener("change",t=>{let i=t.target?.closest?.("[data-action]");if(!i||!e.contains(i))return;let a=i.dataset.action;a==="s4-update-threshold-bool"?it(i.dataset.thresholdPath,i.checked):a==="s4-update-lifecycle"?Jt(i.dataset.eventKey,i.dataset.lifecycleField,i.checked):a==="s4-set-event-override"&&Vt(i.dataset.eventKey,i.value)}))}var Qe=null;function y(){let e=document.getElementById("settings-4screen-root");if(!e)return;if(Mt(e),!s.loaded){e.innerHTML='<div class="s4-muted-note">Loading settings\u2026</div>';return}let t=Te();!t&&(s.activeTab==="feeds"||s.activeTab==="dispatchers")&&(s.activeTab="alerts");let i=ce[s.activeTab]||ce.alerts,a=Ae[s.activeTab]||Ae.alerts,n=s.subPages[s.activeTab],l=[{id:"alerts",label:"Alerts",shortLabel:"Alerts",icon:se.alerts},{id:"contacts",label:"Dispatch",shortLabel:"Dispatch",icon:se.contacts},{id:"map",label:"Map data",shortLabel:"Map",icon:se.map}],u=t?[{id:"feeds",label:"Feed Endpoints",shortLabel:"Feeds",icon:se.feeds},{id:"dispatchers",label:"Dispatchers",shortLabel:"Dispatchers",icon:se.dispatchers}]:[],o=[...l,...u],d="";s.activeTab==="alerts"?d=je({userAlerts:s.userAlerts,catalog:s.catalog,soundCatalog:s.soundCatalog,feedStatus:Xe(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds,subPage:n}):s.activeTab==="contacts"?d=Ke({userContacts:s.userContacts,dispatcherAvailability:s.dispatcherAvailability,isAdmin:t,displayRollup:s.userAlerts?.displayRollup!==!1,testResults:s.testResults,testingKeys:s.testingKeys,subPage:n}):s.activeTab==="map"?d=Je({systemFeeds:s.systemFeeds,isAdmin:t,usage:s.flightUsage,testMessage:s.flightTestMessage,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors}):s.activeTab==="feeds"?d=ze({systemFeeds:s.systemFeeds,catalog:s.catalog,expandedFeedConfigId:s.expandedFeedConfigId,liveFeedStatus:V.currentFeedStatus?.feeds||null,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:n}):s.activeTab==="dispatchers"&&(d=He({systemDispatchers:s.systemDispatchers,expandedDispatcherId:s.expandedDispatcherId,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:n}));let r=t?Ft():"",b=s.formError?`<div id="s4-save-error-summary" class="form-error-summary" role="alert"><div class="form-error-summary-title">Unable to save settings</div><div>${c(s.formError)}</div></div>`:"",h=s.dirtySlices.size,w=et(h),F=$=>`
    <div class="${$}">
      ${a.map(v=>`<button type="button" class="s4-subnav-item ${v.id===n?"active":""}" ${v.id===n?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${s.activeTab}" data-action-arg2="${v.id}">${c(v.label)}</button>`).join("")}
    </div>
  `,A=$=>`
    <button type="button" class="s4-nav-item ${s.activeTab===$.id?"active":""}" ${s.activeTab===$.id?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${$.id}">
      <span class="s4-nav-icon">${$.icon}</span>
      <span class="s4-nav-label">${$.label}</span>
    </button>
    ${s.activeTab===$.id?F("s4-subnav"):""}
  `,x=`${s.activeTab}/${n}`,f=e.closest?.(".view-panel"),g=x===Qe?f?.scrollTop:0;Qe=x;let S=`
    <div class="s4-workspace">
      <header class="s4-header">
        <div class="s4-header-brand">
          <span class="s4-brand-icon">${se.radar}</span>
          <h1 class="s4-header-title">Settings</h1>
          <span class="s4-scope-label">${i.scopeLabel}</span>
        </div>
        <div class="s4-header-actions">
          ${tt(h,i)}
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
            ${l.map(A).join("")}
          </div>
          ${u.length>0?`
            <div class="s4-nav-group">
              <div class="s4-nav-group-title">Admin / System</div>
              ${u.map(A).join("")}
            </div>
          `:""}
          <div class="s4-rail-info">
            <div class="s4-rail-info-title">${i.railTitle}</div>
            <p class="s4-rail-info-note">${i.railNote}</p>
          </div>
        </aside>
        <div class="s4-main">${r}${b}${d}</div>
      </div>
      <div id="s4-help-popover" class="s4-help-popover" role="dialog" aria-labelledby="s4-help-popover-title" aria-modal="false" hidden></div>
    </div>
    ${w}
  `;st(e,()=>{e.innerHTML=S}),!qe.has(e)&&typeof e.addEventListener=="function"&&(qe.add(e),e.addEventListener("input",$=>{let v=$?.target;if(v?.id&&s.fieldErrors[v.id]&&(delete s.fieldErrors[v.id],he(v)),s.formError){s.formError="";let C=document.getElementById("s4-save-error-summary");C&&typeof C.remove=="function"&&C.remove()}})),f&&(f.scrollTop=g)}function ra(e){e&&(delete s.fieldErrors[e],he(document.getElementById(e)))}function Nt(e,t=null){s.activeTab=e,Ae[e]?.some(i=>i.id===t)&&(s.subPages[e]=t),s.fieldErrors={},s.formError="",y(),e==="map"&&Te()&&Ot()}async function Ot(){try{let e=await L("/api/map/settings",{logErrors:!1});s.flightUsage=e?.flights?.usage||null,s.activeTab==="map"&&y()}catch{}}function Ut(e){T(s.systemFeeds,"flights.source",e),T(s.systemFeeds,"flights.refreshSeconds",e==="flyitaly"?15:30),s.flightUsage=null,s.flightTestMessage="",P("feeds")}async function It(){if(!s.testingKeys.has("flights")){s.testingKeys.add("flights"),s.flightTestMessage="",y();try{let e=await L("/api/admin/flights/test",{method:"POST"}),t=Le[e.source]||"The flight source";s.flightUsage=e.usage||null,s.flightTestMessage=e.success?`${t} is working.`:`${t} didn't answer: ${e.message}`}catch(e){s.flightTestMessage=`The test didn't finish: ${e.message}`}finally{s.testingKeys.delete("flights"),y()}}}function Rt(e){s.search=String(e||""),s.narrowToggledIds.clear(),at()||y()}function _t(e){s.filterLevel=String(e||"all"),s.narrowToggledIds.clear(),y()}function Bt(e){if(!e)return;let t=s.search.trim()||s.filterLevel!=="all"?s.narrowToggledIds:s.expandedFeedIds;t.delete(e)||t.add(e),at()||y()}function jt(){if(s.expandedFeedIds.size>0)s.expandedFeedIds.clear();else for(let e of s.catalog||[]){s.expandedFeedIds.add(e.id);for(let t of e.categories||[])s.expandedFeedIds.add(`cat:${t.id}`)}y()}function Kt(e,t){T(s.userAlerts,`feeds.${e}.enabled`,!!t),P("alerts")}function Ht(e,t){if(!t||t==="mixed")return;let i=(s.catalog||[]).find(n=>n.id===e),a=Array.isArray(i?.categories)&&i.categories.length>0?i.categories:null;if(a){for(let n of a)n?.id&&T(s.userAlerts,`mobileAlertProfile.categoryDefaults.${n.id}`,t);a.length>1&&s.userAlerts?.mobileAlertProfile?.categoryDefaults?.[e]!==void 0&&delete s.userAlerts.mobileAlertProfile.categoryDefaults[e]}else T(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t);P("alerts")}function zt(e,t){!e||!t||(T(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t),P("alerts"))}function Vt(e,t){s.userAlerts.mobileAlertProfile||(s.userAlerts.mobileAlertProfile={}),s.userAlerts.mobileAlertProfile.eventOverrides||(s.userAlerts.mobileAlertProfile.eventOverrides={}),t?s.userAlerts.mobileAlertProfile.eventOverrides[e]=t:delete s.userAlerts.mobileAlertProfile.eventOverrides[e],P("alerts")}function it(e,t){T(s.userAlerts,e,t),P("alerts")}function Jt(e,t,i){T(s.userAlerts,`notificationRules.${e}.${t}`,!!i),P("alerts")}function qt(e,t,i){if(T(s.userAlerts,`mobileAlertProfile.tiers.${e}.${t}`,i),t==="overrideVolume"){s.dirtySlices.add("alerts"),Pt(e,i)||y();return}P("alerts")}function Wt(e,t){s.userAlerts[e]=t,P("alerts")}function Gt(e,t){T(s.userAlerts,`quietHours.${e}`,t),P("alerts")}function Qt(e,t){let i=new Set(s.userAlerts?.quietHours?.bypassLevels||["critical"]);t?i.add(e):i.delete(e),T(s.userAlerts,"quietHours.bypassLevels",Array.from(i)),P("alerts")}function Yt(e){let t=Number(e||0);T(s.userAlerts,"snooze.untilIso",t>0?new Date(Date.now()+t*36e5).toISOString():null),P("alerts")}function Zt(e,t){T(s.userAlerts,`allClear.${e}`,t),P("alerts")}function Xt(e,t){T(s.userAlerts,`allClear.perLevel.${e}`,t),P("alerts")}function es(e){let t=ye[e];t&&(T(s.userAlerts,"quietHours.bypassLevels",[...t.bypassLevels]),T(s.userAlerts,"allClear.defaultLevel",t.allClearDefault),T(s.userAlerts,"mobileAlertProfile.categoryDefaults",{...t.categoryDefaults}),k(`Applied "${t.label}" preset (unsaved).`),P("alerts"))}function ts(e,t,i){T(s.userContacts,`${e}.${t}`,i),P("contacts")}function ss(e,t,i){let a=new Set(s.userContacts?.[e]?.levels||[]);i?a.add(t):a.delete(t),T(s.userContacts,`${e}.levels`,Array.from(a)),P("contacts")}function Y(e,t=null,i=Date.now()){let a=t?.details&&typeof t.details=="object"?t.details:null,n=e&&typeof e=="object"?e:a||{},l=t?!1:n.success!==!1,u=Number.isFinite(Number(n.latencyMs))?Math.max(0,Math.round(Number(n.latencyMs))):Math.max(0,Date.now()-i);return{success:l,status:n.status||(l?"ok":"error"),latencyMs:u,checkedAt:n.checkedAt||new Date().toISOString(),message:n.message||(t?t.message:"")||(l?"Verified.":"Test failed."),error:n.error||(t?t.message:null)}}async function as(e){let t=`contact:${e}`,i=Date.now();s.testingKeys.add(t),y();try{let a=await L(`/api/me/contacts/${e}/test`,{method:"POST"}),n=Y(a,null,i);s.testResults[t]=n,k(n.message||`Test triggered for ${e}.`)}catch(a){let n=Y(null,a,i);s.testResults[t]=n,k(`Test failed: ${n.message}`)}finally{s.testingKeys.delete(t),y()}}async function is(e){let t=s.userContacts?.devices?.[Number(e)];if(!t?.token)return;let i=t.deviceName||"Connected Device",a=await De({title:"Rename Device",message:`Registered as "${i}". Leave the name empty to show that instead.`,defaultValue:t.name||"",placeholder:i,inputLabel:"Device name",confirmLabel:"Rename",validate:n=>String(n||"").trim().length>64?"Use 64 characters or fewer.":null});if(!(typeof a!="string"||a.trim()===(t.name||"")))try{let n=await L(`/api/devices/${encodeURIComponent(t.token)}`,{method:"PATCH",body:JSON.stringify({name:a})});for(let l of[s.userContacts,s.origUserContacts]){let u=l?.devices?.find(o=>o.token===t.token);u&&(n?.device?.name?u.name=n.device.name:delete u.name)}k(`Device renamed to "${n?.device?.name||i}".`),y()}catch(n){k(`Could not rename the device: ${n.message}`)}}function ns(e,t){T(s.systemFeeds,`feeds.${e}.enabled`,!!t),P("feeds")}function ls(e){s.expandedFeedConfigId=s.expandedFeedConfigId===e?null:e,y()}function rs(e,t){T(s.systemFeeds,e,t),P("feeds")}async function os(e){let t=`feed:${e}`,i=Date.now();s.testingKeys.add(t),y();try{let a=await L(`/api/admin/feeds/${e}/test`,{method:"POST"}),n=Y(a,null,i);s.testResults[t]=n,k(n.message||`${e.toUpperCase()} verified.`)}catch(a){let n=Y(null,a,i);s.testResults[t]=n,k(`Feed test failed: ${n.message}`)}finally{s.testingKeys.delete(t),y()}}async function cs(){let e="feed:poll_all";if(s.testingKeys.has(e))return!1;let t=Date.now();s.testingKeys.add(e),y();try{let i=await L("/api/admin/feeds/poll",{method:"POST"});i?.feedStatus&&(V.currentFeedStatus=i.feedStatus,window.renderFeedStatusBar?.(V.currentFeedStatus));let a=i?.feedStatus?.activeFeeds,n=i?.feedStatus?.totalFeeds,l=typeof a=="number"&&typeof n=="number"?`All feeds polled (${a}/${n} operational).`:"All feeds polled.";return s.testResults[e]={success:!0,status:"ok",latencyMs:Date.now()-t,checkedAt:i?.polledAt||new Date().toISOString(),message:l,error:null},k(l),typeof window<"u"&&typeof window.loadActiveAlerts=="function"&&Promise.resolve(window.loadActiveAlerts()).catch(()=>{}),!0}catch(i){let a=Number(i?.details?.retryAfter),n=i?.status===429&&Number.isFinite(a)&&a>0,l=Y(null,i,t);return n&&(l.message=i?.details?.error==="sweep_in_progress"?`A feed check is running or about to start. Try again in ${a}s.`:`Rate limited \u2014 wait ${a}s before forcing another poll.`),s.testResults[e]=l,k(`Force poll failed: ${l.message}`,"error"),!1}finally{s.testingKeys.delete(e),y()}}function ds(e){s.expandedDispatcherId=s.expandedDispatcherId===e?null:e,y()}function ps(e,t){T(s.systemDispatchers,e,t),P("dispatchers")}async function us(e){let t=`dispatcher:${e}`,i=Date.now();s.testingKeys.add(t),y();try{let a=await L(`/api/admin/dispatchers/${e}/test`,{method:"POST"}),n=Y(a,null,i);s.testResults[t]=n,k(n.message||`${e} gateway ready.`)}catch(a){let n=Y(null,a,i);s.testResults[t]=n,k(`Dispatcher test failed: ${n.message}`)}finally{s.testingKeys.delete(t),y()}}async function gs(e,t,i){let a=`save:${e}:${t}`,n=`clear:${e}:${t}`;if(s.pendingMutations.has(a)||s.pendingMutations.has(n))return;let l=document.getElementById(i),u=l?.value?.trim();if(!u){s.fieldErrors[i]="Enter or paste a credential value before saving.",y(),document.getElementById(i)?.focus?.();return}delete s.fieldErrors[i];let o={};T(o,t,{value:u}),s.pendingMutations.add(a),y();let d=!1;try{let b=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(o)}),h=e==="feed"?b?.feeds:b?.dispatchers;pe(e,h,[t]),l&&(l.value=""),k("Credential saved securely (write-only).")}catch(r){d=!0;let b=`Failed to save credential: ${r.message}. Check the value and try again.`;s.fieldErrors[i]=b,k(`Failed to save credential: ${r.message}`)}finally{s.pendingMutations.delete(a),y(),d&&document.getElementById(i)?.focus?.()}}var hs=Object.freeze({"push.serviceAccount":"Mobile Push Service Account JSON","email.resendKey":"Resend API Key","email.sendgridKey":"SendGrid API Key","email.postmarkKey":"Postmark API Key","telegram.botToken":"Telegram Bot Token","whatsapp.accessToken":"WhatsApp Cloud API Token","signal.apiToken":"Signal API Token","airnow.apiKey":"AirNow API Key","flights.apiKey":"FlyItalyADSB key"});async function fs(){let e="save:dispatcher:email.ses";if(s.pendingMutations.has(e))return;let t=document.getElementById("s4-secret-ses-key"),i=document.getElementById("s4-secret-ses-sec"),a=t?.value?.trim(),n=i?.value?.trim();if(!a&&!n){let d="Enter an AWS Access Key ID or Secret Access Key before saving.";s.fieldErrors["s4-secret-ses-key"]=d,s.fieldErrors["s4-secret-ses-sec"]=d,y(),document.getElementById("s4-secret-ses-key")?.focus?.();return}delete s.fieldErrors["s4-secret-ses-key"],delete s.fieldErrors["s4-secret-ses-sec"];let l={},u=[];a&&(l.sesKeyId={value:a},u.push("email.sesKeyId")),n&&(l.sesSecret={value:n},u.push("email.sesSecret")),s.pendingMutations.add(e),y();let o="";try{let d=await Ze({endpoint:"/api/admin/dispatchers",sliceKey:"dispatchers",patch:{email:l}});pe("dispatcher",d?.dispatchers,u),t&&a&&(t.value=""),i&&n&&(i.value=""),k("SES credentials saved securely (write-only).")}catch(d){let r=`Failed to save SES credentials: ${d.message}. Check the AWS credentials and try again.`;a&&(s.fieldErrors["s4-secret-ses-key"]=r,o="s4-secret-ses-key"),n&&(s.fieldErrors["s4-secret-ses-sec"]=r,o||(o="s4-secret-ses-sec")),k(`Failed to save SES credentials: ${d.message}`)}finally{s.pendingMutations.delete(e),y(),o&&document.getElementById(o)?.focus?.()}}async function oa(e,t=[]){let i={},a=[],n=[],l=[];for(let d of t||[]){if(!d?.fieldPath||!d?.inputId)continue;let r=document.getElementById(d.inputId),b=r?.value?.trim();b&&(T(i,d.fieldPath,{value:b}),a.push(r),n.push(d.inputId),l.push(d.fieldPath))}if(l.length===0){let d=(t||[]).map(r=>r?.inputId).filter(Boolean);for(let r of d)s.fieldErrors[r]="Enter or paste a credential value before saving.";y(),d[0]&&document.getElementById(d[0])?.focus?.();return}let u=l.map(d=>`save:${e}:${d}`);if(u.some(d=>s.pendingMutations.has(d))||l.some(d=>s.pendingMutations.has(`clear:${e}:${d}`)))return;for(let d of t||[])d?.inputId&&delete s.fieldErrors[d.inputId];for(let d of u)s.pendingMutations.add(d);y();let o=!1;try{let r=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(i)}),b=e==="feed"?r?.feeds:r?.dispatchers;pe(e,b,l);for(let h of a)h&&(h.value="");k("Credentials saved securely (write-only).")}catch(d){o=!0;let r=`Failed to save credentials: ${d.message}. Check the values and try again.`;for(let b of n)s.fieldErrors[b]=r;k(`Failed to save credentials: ${d.message}`)}finally{for(let d of u)s.pendingMutations.delete(d);y(),o&&n[0]&&document.getElementById(n[0])?.focus?.()}}async function vs(e,t){let i=`save:${e}:${t}`,a=`clear:${e}:${t}`;if(s.pendingMutations.has(i)||s.pendingMutations.has(a))return!1;let n=hs[t]||"Saved Credential",l=e==="feed"?"feed polling":"live alert delivery";if(!await ge({title:`Clear ${n}`,message:`Remove the saved ${n}? Write-only credentials cannot be recovered after clearing, and ${l} may stop until a new key is saved.`,confirmLabel:"Clear Credential",cancelLabel:"Cancel",danger:!0})||s.pendingMutations.has(i)||s.pendingMutations.has(a))return!1;let o={};T(o,t,{clear:!0}),s.pendingMutations.add(a),y();try{let r=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(o)}),b=e==="feed"?r?.feeds:r?.dispatchers;return pe(e,b,[t]),k("Saved credential cleared."),!0}catch(d){return k(`Failed to clear credential: ${d.message}`),!1}finally{s.pendingMutations.delete(a),y()}}function bs(){s.savingAll||(s.origUserAlerts&&(s.userAlerts=JSON.parse(JSON.stringify(s.origUserAlerts))),s.origUserContacts&&(s.userContacts=JSON.parse(JSON.stringify(s.origUserContacts))),s.origSystemFeeds&&(s.systemFeeds=JSON.parse(JSON.stringify(s.origSystemFeeds))),s.origSystemDispatchers&&(s.systemDispatchers=JSON.parse(JSON.stringify(s.origSystemDispatchers))),s.dirtySlices.clear(),s.fieldErrors={},s.formError="",k("Discarded unsaved changes."),y())}async function ms(){if(s.savingAll)return!1;s.savingAll=!0,s.formError="",y();try{let e=[{slice:"alerts",key:"userAlerts",origKey:"origUserAlerts",endpoint:"/api/me/alerts",wrapKey:"alerts",sliceKey:"alerts"},{slice:"contacts",key:"userContacts",origKey:"origUserContacts",endpoint:"/api/me/contacts",wrapKey:"contacts",sliceKey:"contacts",omitKeys:["devices"]},{slice:"feeds",key:"systemFeeds",origKey:"origSystemFeeds",endpoint:"/api/admin/feeds",sliceKey:"feeds",omitKeys:["auth"]},{slice:"dispatchers",key:"systemDispatchers",origKey:"origSystemDispatchers",endpoint:"/api/admin/dispatchers",sliceKey:"dispatchers"}].filter(a=>s.dirtySlices.has(a.slice)),i=(await Promise.allSettled(e.map(async a=>{let n=a.omitKeys||[],l=K(s[a.key]||{}),u=ke(s[a.origKey]||{},l,{omitKeys:n});if(Object.keys(u).length>0){let o=await Ze({...a,patch:u,omitPutKeys:n}),d=ke(l,s[a.key]||{},{omitKeys:n}),r=B(o?.[a.sliceKey])?o[a.sliceKey]:l;if(s[a.origKey]=K(r),s[a.key]=Ce(r,d),o?.dispatcherAvailability&&(s.dispatcherAvailability=K(o.dispatcherAvailability)),Object.keys(d).length>0)return}s.dirtySlices.delete(a.slice)}))).find(a=>a.status==="rejected");if(i)throw i.reason;return s.savingAll=!1,e.some(a=>a.slice==="feeds"||a.slice==="dispatchers")?await xe():y(),k("Settings saved."),!0}catch(e){return s.formError=`Save failed: ${e.message}. Review your settings and try again.`,k(`Save failed: ${e.message}`,"error"),!1}finally{s.savingAll&&(s.savingAll=!1,y())}}async function ys(){return s.dirtySlices.size>0&&!await ge({title:"Unsaved Settings Changes",message:"You have unsaved changes in Settings. Leave without saving and open the Users tab?",confirmLabel:"Leave Without Saving",cancelLabel:"Stay Here",danger:!0})?!1:(window.activateTab?.("view-users",!0),!0)}typeof window<"u"&&typeof window.addEventListener=="function"&&window.addEventListener("beforeunload",e=>{s.dirtySlices.size>0&&(e.preventDefault(),e.returnValue="")});typeof window<"u"&&(window.s4SwitchTab=Nt,window.s4SetSearch=Rt,window.s4SetFilter=_t,window.s4ToggleExpandFeed=Bt,window.s4ToggleAllFeeds=jt,window.s4ToggleUserFeed=Kt,window.s4SetFeedDefaultLevel=Ht,window.s4SetCategoryDefaultLevel=zt,window.s4UpdateThreshold=it,window.s4UpdateTierField=qt,window.s4UpdateSimpleField=Wt,window.s4UpdateQuietHours=Gt,window.s4ToggleQuietBypass=Qt,window.s4SetSnooze=Yt,window.s4UpdateAllClear=Zt,window.s4UpdateAllClearPerLevel=Xt,window.s4ApplyPosturePreset=es,window.s4PreviewTone=_e,window.s4UpdateContactField=ts,window.s4ToggleContactLevel=ss,window.s4TestContactMethod=as,window.s4RenameDevice=is,window.s4ToggleAdminFeed=ns,window.s4ToggleAdminFeedConfig=ls,window.s4UpdateAdminFeedField=rs,window.s4TestAdminFeed=os,window.s4SetFlightSource=Ut,window.s4TestFlights=It,window.s4ForcePollAllFeeds=cs,window.s4ToggleDispatcherConfig=ds,window.s4UpdateDispatcherField=ps,window.s4TestDispatcher=us,window.s4SaveSecret=gs,window.s4SaveSesSecrets=fs,window.s4ClearSecret=vs,window.s4DiscardAll=bs,window.s4SaveAll=ms,window.s4RetryLoadSlice=Lt,window.s4OpenUsersAccessPolicy=ys);export{Ce as applyJsonMergePatch,Mt as bindSettings4ScreenDelegation,ae as closeSettingsHelpPopover,ke as computeSparseDiff,la as getDirtySettingsLabels,na as getDirtySettingsSlices,ia as hasUnsavedSettingsChanges,xe as load4ScreenSettings,Ge as openSettingsHelpPopover,y as render4ScreenSettings,es as s4ApplyPosturePreset,ra as s4ClearFieldError,vs as s4ClearSecret,bs as s4DiscardAll,cs as s4ForcePollAllFeeds,ys as s4OpenUsersAccessPolicy,is as s4RenameDevice,Lt as s4RetryLoadSlice,ms as s4SaveAll,gs as s4SaveSecret,oa as s4SaveSecretBatch,fs as s4SaveSesSecrets,zt as s4SetCategoryDefaultLevel,Vt as s4SetEventOverride,Ht as s4SetFeedDefaultLevel,_t as s4SetFilter,Ut as s4SetFlightSource,Rt as s4SetSearch,Yt as s4SetSnooze,Nt as s4SwitchTab,os as s4TestAdminFeed,as as s4TestContactMethod,us as s4TestDispatcher,It as s4TestFlights,ns as s4ToggleAdminFeed,ls as s4ToggleAdminFeedConfig,jt as s4ToggleAllFeeds,ss as s4ToggleContactLevel,ds as s4ToggleDispatcherConfig,Bt as s4ToggleExpandFeed,Qt as s4ToggleQuietBypass,Kt as s4ToggleUserFeed,rs as s4UpdateAdminFeedField,Zt as s4UpdateAllClear,Xt as s4UpdateAllClearPerLevel,ts as s4UpdateContactField,ps as s4UpdateDispatcherField,Jt as s4UpdateLifecycleRule,Gt as s4UpdateQuietHours,Wt as s4UpdateSimpleField,it as s4UpdateThreshold,qt as s4UpdateTierField};
