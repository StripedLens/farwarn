// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{b as pe,e as B,f as R}from"./chunk-LZNXUVHC.js";import{a as Ae,b as N}from"./chunk-6OCENNCI.js";import{D as de,E as Se,H as r,J as k,a as K,d as G,f as ie,g as we,h as ce,na as P}from"./chunk-4U7VSM6Y.js";var U=Object.freeze({critical:{label:N.critical.label,color:N.critical.color,cls:N.critical.settingsCls},urgent:{label:N.urgent.label,color:N.urgent.color,cls:N.urgent.settingsCls},standard:{label:N.standard.label,color:N.standard.color,cls:N.standard.settingsCls},subtle:{label:N.subtle.label,color:N.subtle.color,cls:N.subtle.settingsCls},off:{label:"Off",color:"var(--level-off)",cls:"s4-lvl-off"}}),Y=[...Ae],Je=Object.freeze([{id:"eas_attention",label:"Attention Tone"},{id:"klaxon_pulse",label:"Pulsing Tone"},{id:"high_low_siren",label:"High-Low Tone"},{id:"classic_bell",label:"Classic Bell"},{id:"urgent_triad",label:"Ascending Triad"},{id:"double_ping",label:"Double Ping"},{id:"radar_blip",label:"Radar Ping"},{id:"soft_chime",label:"Soft Chime"},{id:"none",label:"Silent (No Sound)"}]);function M({id:e,title:t,description:a,helpText:i=""}){return!t||!a?"":`<button type="button" class="s4-help-trigger" data-action="s4-toggle-help" data-help-id="${r(e||t)}" data-help-title="${r(t)}" data-help-desc="${r(a)}" data-help-extra="${r(i)}" aria-expanded="false" aria-controls="s4-help-popover" aria-label="Help: ${r(t)}">i</button>`}function J(e,t){return`<section class="s4-section">${t&&e[t]!==void 0?e[t]:Object.values(e).join("")}</section>`}function he(e){let t=`Polled every ${e.cadenceMinutes} minutes.`,a=String(e.helpText||"");return`${/polled every/i.test(a)?a:`${a} ${t}`.trim()} Feed ID: ${e.id}.`}var ke='<svg class="s4-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',Te=[...Y,"off"];function ee(e){return Te.map(t=>`<option value="${t}" ${e===t?"selected":""}>${U[t].label}</option>`).join("")}var fe=Object.freeze({critical_24x7:{label:"High-Alert (24/7)",bypassLevels:["critical","urgent"],allClearDefault:"standard",categoryDefaults:{nws_severe:"critical",nws_tropical:"critical",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"urgent",nws_marine_other:"standard",spc:"standard",wpc:"standard",usgs:"urgent",nifc:"urgent",nhc:"critical",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical"}},balanced:{label:"Balanced",bypassLevels:["critical"],allClearDefault:"subtle",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"standard",nws_marine_other:"subtle",spc:"subtle",wpc:"subtle",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical"}},emergency_only:{label:"Critical Only",bypassLevels:["critical"],allClearDefault:"off",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"standard",nws_winter:"off",nws_fire_wind:"off",nws_marine_other:"off",spc:"off",wpc:"off",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"off",space:"off",ipaws:"critical"}}}),z=null;function Ce(e="double_ping"){if(e==="none"){k("Notice level is silent (no audio preview).");return}try{let t=window.AudioContext||window.webkitAudioContext;if(!t)return;z||(z=new t);let a=z.createOscillator(),i=z.createGain();a.connect(i),i.connect(z.destination);let n={eas_attention:[853,"square",.35],klaxon_pulse:[660,"sawtooth",.3],high_low_siren:[740,"triangle",.3],classic_bell:[980,"sine",.25],urgent_triad:[660,"triangle",.25],double_ping:[523,"sine",.2],radar_blip:[784,"sine",.18],soft_chime:[440,"sine",.16]},[l,g,u]=n[e]||[523,"sine",.2];a.type=g,a.frequency.value=l,i.gain.setValueAtTime(.08,z.currentTime),i.gain.exponentialRampToValueAtTime(.001,z.currentTime+u),a.start(),a.stop(z.currentTime+u)}catch{k("Audio preview unavailable in this browser.")}}function qe(e={}){let t=(u,p)=>{let o=String(u||p).match(/^(\d{1,2}):(\d{2})$/);return o?Math.min(100,Math.max(0,(Number(o[1])*60+Number(o[2]))/1440*100)):0},a=e.enabled!==!1,i=t(e.startTime,"20:00"),n=t(e.endTime,"08:00");return`
    <div class="s4-qh-track" role="img" aria-label="24-hour quiet hours timeline">
      ${(a?i>n?[[i,100-i],[0,n]]:[[i,Math.max(0,n-i)]]:[]).map(([u,p])=>`<div class="s4-qh-band" style="left:${u.toFixed(2)}%;width:${p.toFixed(2)}%;"></div>`).join("")}
    </div>
    <div class="s4-qh-axis">
      <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span>
    </div>
  `}var ue=Object.freeze([{value:"America/New_York",label:"America/New_York (ET)"},{value:"America/Chicago",label:"America/Chicago (CT)"},{value:"America/Denver",label:"America/Denver (MT)"},{value:"America/Phoenix",label:"America/Phoenix (MST)"},{value:"America/Los_Angeles",label:"America/Los_Angeles (PT)"},{value:"America/Anchorage",label:"America/Anchorage (AKT)"},{value:"America/Adak",label:"America/Adak (HST/HDT)"},{value:"Pacific/Honolulu",label:"Pacific/Honolulu (HST)"},{value:"America/Puerto_Rico",label:"America/Puerto_Rico (AST)"},{value:"UTC",label:"UTC"},{value:"Europe/London",label:"Europe/London (GMT/BST)"},{value:"Europe/Berlin",label:"Europe/Berlin (CET)"},{value:"Asia/Tokyo",label:"Asia/Tokyo (JST)"},{value:"Australia/Sydney",label:"Australia/Sydney (AET)"}]);function ne(e,t,a={}){let i=e?.id||t.id;return a?.[i]?a[i]:i==="wpc"&&a?.wpc_ero?a.wpc_ero:e?.defaultLevel||t.defaultLevel||"standard"}function We(e,t={}){let a=Array.isArray(e.categories)&&e.categories.length>0?e.categories:null;if(!a){let l=t?.[e.id]||(e.id==="wpc"?t?.wpc_ero:null)||e.defaultLevel||"standard";return{level:l,isMixed:!1,categoryLevels:[l]}}let i=a.map(l=>ne(l,e,t));return new Set(i).size>1?{level:"mixed",isMixed:!0,categoryLevels:i}:{level:i[0],isMixed:!1,categoryLevels:i}}function Qe(e){let t=new Set;for(let a of e.categories||[])for(let i of a.events||[])i?.key&&t.add(i.key);return t}function xe(e,t={}){let a=Qe(e),i=Object.entries(t||{});return a.size>0?i.filter(([n])=>a.has(n)?!0:e.id==="wpc"&&n.startsWith("wpc_ero:")?a.has(`wpc:${n.slice(8)}`):!1):i.filter(([n])=>n.startsWith(`${e.id}:`))}var ge=e=>`${e} alert${e===1?"":"s"}`;function Ge(e,t,a){let i=a;for(let u of e.path.split("."))i=i?.[u];i===void 0&&(i=e.default);let n=`s4-thresh-${t.id}-${e.key}`.replace(/[^a-zA-Z0-9_-]/g,"_"),l=M({id:`thresh:${t.id}:${e.key}`,title:e.plainLabel||e.label,description:e.description||`Configures ${e.label} for ${t.label}.`,helpText:e.helpText||""});if(e.type==="boolean")return`
      <div class="s4-param-row">
        <label class="s4-check" for="${n}">
          <input type="checkbox" id="${n}" ${i?"checked":""} data-action="s4-update-threshold-bool" data-threshold-path="${r(e.path)}">
          <span>${r(e.label)}</span>
        </label>
        ${l}
      </div>
    `;let g=e.type==="select"?`<select id="${n}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${r(e.path)}">
          ${(e.options||[]).map(u=>`<option value="${r(u.value)}" ${String(i)===String(u.value)?"selected":""}>${r(u.label)}</option>`).join("")}
        </select>`:`<input type="number" id="${n}" class="s4-mono-input" min="${e.min}" max="${e.max}" step="${e.step}" value="${r(i)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${r(e.path)}">`;return`
    <div class="s4-param-row s4-field">
      <div class="s4-field-label-row">
        <label for="${n}">${r(e.label)}${e.type!=="select"&&e.unit?` (${r(e.unit)})`:""}</label>
        ${l}
      </div>
      ${g}
    </div>
  `}function Ye(e,t,a,i,n){let l=i.eventOverrides?.[e.key]||"",g=U[l||a]||U.standard,u=n?.notificationRules?.[e.key]||{},p=(o,b,v,S)=>`
    <label class="s4-check" title="${v}">
      <input type="checkbox" ${u[o]===void 0||u[o]?"checked":""} aria-label="${S} ${r(e.label)}" data-action="s4-update-lifecycle" data-event-key="${r(e.key)}" data-lifecycle-field="${o}"> ${b}
    </label>`;return`
    <div class="s4-event-row ${l==="off"?"is-muted":""}">
      <div class="s4-event-name-wrap">
        <span class="s4-event-name">${r(e.label)}</span>
        ${M({id:`event:${e.key}`,title:e.plainLabel||e.label,description:e.description||`${e.label} alerts from ${t.label}.`,helpText:e.helpText||""})}
      </div>
      <div class="s4-event-controls">
        ${p("extended","Updates","Notify when this alert is updated or extended","Notify on updates for")}
        ${p("ended","Ended","Notify when this alert ends (All-Clear)","Notify when ended for")}
        <select class="s4-level-select ${g.cls}" aria-label="Alert level for ${r(e.label)}" data-action="s4-set-event-override" data-event-key="${r(e.key)}">
          <option value="" ${l?"":"selected"}>Inherit (${U[a]?.label||"Standard"})</option>
          ${ee(l)}
        </select>
      </div>
    </div>
  `}function Ze(e,{q:t,filterLevel:a,profile:i}){let n=(...v)=>v.some(S=>S&&String(S).toLowerCase().includes(t)),l=new Map(xe(e,i.eventOverrides)),g=(v,S)=>a==="all"||(a==="customized"?S:v===a),u=(e.categories?.length?e.categories:[{id:e.id,label:e.label,events:[]}]).map(v=>{let S=ne(v,e,i.categoryDefaults),E=ce(v,e.id).flatMap(h=>h.events.map(d=>({ev:d,named:!!t&&n(d.label,d.plainLabel,h.label)}))),A=E.filter(({ev:h})=>{let d=l.get(h.key)||l.get(String(h.key).replace(/^wpc:/,"wpc_ero:"));return g(d||S,!!d)}),x=E.length>0?A.length>0:g(S,l.size>0);return{cat:v,passes:x,allowed:A,named:A.filter(h=>h.named),catNamed:!!t&&n(v.label)}}),p=(v,S)=>new Map(v.map(E=>[E.cat.id,new Set(S(E).map(({ev:A})=>A.key))])),o=u.filter(v=>v.passes);if(o.length===0)return null;if(!t)return{shown:p(o,v=>v.allowed),open:!0};let b=o.filter(v=>v.named.length>0||v.catNamed);return b.length>0?{shown:p(b,v=>v.named.length>0?v.named:v.allowed),open:!0}:n(e.label,e.plainLabel,e.id)?{shown:p(o,v=>v.allowed),open:!1}:null}function ve({userAlerts:e,catalog:t,feedStatus:a,search:i="",filterLevel:n="all",expandedFeedIds:l=new Set,narrowToggledIds:g=new Set}){let u=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},p=i.trim().toLowerCase(),o=!!p||n!=="all",b=(d,w)=>o?w.open!==g.has(d):l.has(d),v=(t||[]).filter(d=>e?.feeds?.[d.id]?.enabled!==!1&&a?.[d.id]?.enabled!==!1).length,S=(d,w,y)=>{let f=ne(d,w,u.categoryDefaults);return ce(d,w.id).map(T=>{let c=y?T.events.filter(F=>y.has(F.key)):T.events;return c.length===0?"":`
          ${T.label?`<h3 class="s4-hazard-title">${G(T.icon)}<span>${r(T.label)}</span></h3>`:""}
          <div class="s4-event-list">${c.map(F=>Ye(F,w,f,u,e)).join("")}</div>
        `}).join("")},E=(d,w,y)=>{let f=`cat:${d.id}`,T=b(f,y),c=(d.events||[]).length,F=y?.shown.get(d.id),I=ne(d,w,u.categoryDefaults),m=(d.events||[]).filter(D=>u.eventOverrides?.[D.key]).length,O=F&&F.size<c?`${F.size} of ${ge(c)}`:ge(c);return`
      <div class="s4-category ${T?"is-expanded":""}" data-category-id="${r(d.id)}">
        <div class="s4-category-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${r(f)}" aria-expanded="${T}">
            ${ke}${G(we(d,w.id))}
            <span class="s4-expand-text"><span class="s4-category-name">${r(d.label)}</span>
            <span class="s4-muted-inline">${O}${m>0?` \xB7 ${m} custom`:""}</span></span>
          </button>
          <select class="s4-level-select ${(U[I]||U.standard).cls}" aria-label="Default level for ${r(d.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${r(d.id)}">
            ${ee(I)}
          </select>
        </div>
        ${T?`<div class="s4-category-body">${S(d,w,F)}</div>`:""}
      </div>
    `},A=({feed:d,narrowed:w})=>{let y=a?.[d.id]?.enabled===!1,f=e?.feeds?.[d.id]?.enabled!==!1,{level:T,isMixed:c}=We(d,u.categoryDefaults),F=c?{label:"Mixed",cls:"s4-lvl-mixed"}:U[T]||U.standard,I=b(d.id,w),m=xe(d,u.eventOverrides).length,O=(d.categories||[]).filter(H=>!w||w.shown.has(H.id)),D=(d.categories||[]).reduce((H,V)=>H+(V.events||[]).length,0),j=[D>0?ge(D):"",m>0?`${m} custom`:""].filter(Boolean),Q=d.thresholds||[],ae="";if(I){let H=(d.categories||[]).length>1?O.map(_=>E(_,d,w)).join(""):O.map(_=>S(_,d,w?.shown.get(_.id))).join(""),V=Q.length>0?`
        <div class="s4-detection">
          <h3 class="s4-block-heading">Detection settings</h3>
          <div class="s4-param-grid">${Q.map(_=>Ge(_,d,e)).join("")}</div>
        </div>`:"";ae=`
        <div class="s4-feed-expand">
          ${H.trim()||V?H+V:`<div class="s4-muted-note">Every alert from this feed uses its ${F.label} level.</div>`}
        </div>`}return`
      <div class="s4-feed-row ${!f||y?"is-off":""} ${I?"is-expanded":""}" data-feed-id="${r(d.id)}">
        <div class="s4-feed-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${r(d.id)}" aria-expanded="${I}">
            ${ke}${G(ie(d.id),18)}
            <span class="s4-expand-text"><span class="s4-feed-name">${r(d.label)}</span>
            ${j.length>0?`<span class="s4-muted-inline">${j.join(" \xB7 ")}</span>`:""}
            ${y?'<span class="s4-warn-pill">Feed off</span>':""}</span>
          </button>
          <div class="s4-feed-controls">
            ${M({id:`feed:${d.id}`,title:d.plainLabel||d.label,description:d.description||`${d.label} location alerts checked every ${d.cadenceMinutes} minutes.`,helpText:he(d)})}
            <select class="s4-level-select ${F.cls}" aria-label="Default level for ${r(d.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${r(d.id)}">
              ${c?'<option value="mixed" selected disabled>Mixed</option>':""}
              ${ee(c?"":T)}
            </select>
            <label class="switch-toggle" title="Enable ${r(d.label)}">
              <input type="checkbox" aria-label="Enable ${r(d.label)}" ${f?"checked":""} data-change-action="s4ToggleUserFeed" data-action-arg="${r(d.id)}">
              <span class="switch-slider"></span>
            </label>
          </div>
        </div>
        ${ae}
      </div>
    `},x=(t||[]).map(d=>({feed:d,narrowed:o?Ze(d,{q:p,filterLevel:n,profile:u}):null})).filter(({narrowed:d})=>!o||d);return{html:x.map(A).join("")||'<div class="s4-muted-note">No alerts match. Clear the search or choose All.</div>',filteredCount:x.length,activeFeedCount:v}}function Ee({userAlerts:e,catalog:t,soundCatalog:a=null,feedStatus:i,search:n="",filterLevel:l="all",expandedFeedIds:g=new Set,narrowToggledIds:u=new Set,subPage:p=null}){let o=Array.isArray(a)&&a.length>0?a:Je,b=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},v=e?.quietHours||{enabled:!0,startTime:"20:00",endTime:"08:00",bypassLevels:["critical"]},S=e?.timeZone||"America/New_York",E=ue.some(m=>m.value===S)?ue:[{value:S,label:S},...ue],A=e?.allClear||{mode:"uniform",defaultLevel:"subtle",perLevel:{}},x=e?.snooze||{untilIso:null,criticalBypass:!0},h=x.untilIso&&new Date(x.untilIso).getTime()>Date.now(),d=`
    <div class="s4-level-editor">
      ${Y.map(m=>{let O=U[m],D=b.tiers?.[m]||{};return`
          <div class="s4-tier-card" data-level="${m}">
            <div class="s4-tier-head">
              <span class="s4-summary-pill ${O.cls}">
                <span class="s4-level-dot ${O.cls}"></span>
                ${O.label}
              </span>
              <button type="button" class="s4-btn-ghost" data-action="s4-preview-tone" data-sound-id="${r(D.soundId||"double_ping")}">Preview Sound</button>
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
                  ${o.map(j=>`
                    <option value="${r(j.id)}" ${(D.soundId||"double_ping")===j.id?"selected":""}>${r(j.label)}</option>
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
  `,{html:w,filteredCount:y,activeFeedCount:f}=ve({userAlerts:e,catalog:t,feedStatus:i,search:n,filterLevel:l,expandedFeedIds:g,narrowToggledIds:u}),T=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-card-head-title">
            <h2>Alert Types (<span data-s4-feed-count>${y}</span>)</h2>
            <span class="s4-muted-inline">${f} active</span>
            ${M({id:"section:alert-feeds",title:"Alert Types",description:"Choose which data feeds monitor your tracked locations and set the notification level for each feed or specific alert type.",helpText:"Updates = notify when an active alert expands or changes. Ended = notify when an alert expires. Map-only layers live in the Map dock."})}
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds" data-s4-expand-all>${g.size>0?"Collapse All":"Expand All"}</button>
            <select class="s4-preset-select" aria-label="Apply alert preset" data-change-action="s4ApplyPosturePreset">
              <option value="">Apply Preset\u2026</option>
              ${Object.entries(fe).map(([m,O])=>`<option value="${m}">${r(O.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types\u2026" value="${r(n)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all",...Te,"customized"].map(m=>`
              <button type="button" class="s4-chip ${l===m?"active":""}" aria-pressed="${l===m}" data-click-action="s4SetFilter" data-action-arg="${m}">${m==="all"?"All":m==="customized"?"Custom":U[m].label}</button>
            `).join("")}
          </div>
        </div>
        <div class="s4-feed-list">${w}</div>
      </div>
  `,c=`
      <div class="s4-card">
        <div class="s4-card-head">
          <h2>Levels &amp; Sounds</h2>
        </div>
        <p class="s4-muted">How each alert level reaches you on your signed-in devices.</p>
        ${d}
      </div>
  `,F=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h2>Quiet Hours &amp; Snooze</h2>
              ${M({id:"section:quiet-hours",title:"Quiet Hours & Snooze",description:"Reduce overnight or temporary notifications for your tracked locations while letting selected higher-priority levels break through.",helpText:"By default, Critical alerts bypass Quiet Hours."})}
            </div>
            <label class="switch-toggle" title="Enable Quiet Hours">
              <input type="checkbox" aria-label="Enable Quiet Hours" ${v.enabled!==!1?"checked":""} data-change-action="s4UpdateQuietHoursChecked" data-action-arg="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <div class="s4-mt-md">${qe(v)}</div>
          <div class="s4-qh-grid s4-mt-md">
            <label class="s4-field">
              <span>Start</span>
              <input type="time" value="${r(v.startTime||"20:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="startTime">
            </label>
            <label class="s4-field">
              <span>End</span>
              <input type="time" value="${r(v.endTime||"08:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="endTime">
            </label>
            <label class="s4-field">
              <span>Timezone</span>
              <select aria-label="Quiet Hours Timezone" data-change-action="s4UpdateSimpleFieldValue" data-action-arg="timeZone">
                ${E.map(m=>`<option value="${r(m.value)}" ${S===m.value?"selected":""}>${r(m.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="s4-subhead">Levels Allowed to Bypass Quiet Hours</div>
          <div class="s4-tier-checks">
            ${Y.map(m=>`<label class="s4-check"><input type="checkbox" ${(v.bypassLevels||["critical"]).includes(m)?"checked":""} data-change-action="s4ToggleQuietBypass" data-action-arg="${m}"> ${U[m].label}</label>`).join("")}
          </div>
          <div class="s4-subhead">Quick Snooze</div>
          <div class="s4-chips">
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="1">1h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="4">4h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="0">${h?"Clear Snooze":"Off"}</button>
          </div>
          ${h?`<p class="s4-muted s4-mt-xs">Snoozed until ${r(new Date(x.untilIso).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}))}.</p>`:""}
        </div>
  `,I=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h2>All-Clear Notifications</h2>
              ${M({id:"section:all-clear",title:"All-Clear Notifications",description:"Choose how you are notified when an active alert affecting a tracked location ends or expires.",helpText:"Use Uniform for one shared level, or Customize per level to vary by original alert severity."})}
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
                ${ee(A.defaultLevel||"subtle")}
              </select>
            </label>
          `:`
            <div class="s4-event-list">
              ${Y.map(m=>`
                <div class="s4-event-row">
                  <span>When a <strong>${U[m].label}</strong> alert ends</span>
                  <select class="s4-level-select" aria-label="All-Clear level when ${U[m].label} alert ends" data-change-action="s4UpdateAllClearPerLevel" data-action-arg="${m}">
                    ${ee(A.perLevel?.[m]||A.defaultLevel||"subtle")}
                  </select>
                </div>
              `).join("")}
            </div>
          `}
        </div>
  `;return J({types:T,levels:c,quiet:F,allclear:I},p)}var Xe='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',et='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',tt='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="s4-test-spinner"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';function st(e,t=Date.now()){if(!e)return"";let a=typeof e=="number"?e:Date.parse(e);if(!Number.isFinite(a))return"";let i=Math.max(0,Math.round((t-a)/1e3));if(i<45)return"Checked just now";let n=Math.round(i/60);if(n<60)return`Checked ${n}m ago`;let l=Math.round(n/60);return l<24?`Checked ${l}h ago`:`Checked ${Math.round(l/24)}d ago`}function q(e,t={}){let{isTesting:a=!1,configureAction:i="",configureArg:n="",configureLabel:l="Configure"}=t;if(a)return`
      <div class="s4-test-strip is-testing" role="status" aria-live="polite">
        <span class="s4-test-strip-icon">${tt}</span>
        <div class="s4-test-strip-body">
          <span class="s4-test-strip-label">Testing\u2026</span>
          <span class="s4-test-strip-sep">\xB7</span>
          <span class="s4-test-strip-msg">Verifying live connectivity</span>
        </div>
      </div>
    `;if(!e||typeof e!="object")return"";let g=!!e.success,u=Number.isFinite(Number(e.latencyMs))?`${Math.max(0,Math.round(Number(e.latencyMs)))} ms`:"",p=String(e.message||e.error||(g?"Connection verified.":"Test failed.")),o=st(e.checkedAt),b=[];u&&b.push(`<span class="s4-test-strip-latency">${r(u)}</span>`),b.push(`<span class="s4-test-strip-msg">${r(p)}</span>`),o&&b.push(`<span class="s4-test-strip-time">${r(o)}</span>`);let v=!g&&i&&n?`<button type="button" class="s4-test-strip-action" data-click-action="${r(i)}" data-action-arg="${r(n)}">${r(l)}</button>`:"";return`
    <div class="s4-test-strip ${g?"is-pass":"is-fail"}" role="${g?"status":"alert"}" aria-live="polite">
      <span class="s4-test-strip-icon">${g?Xe:et}</span>
      <div class="s4-test-strip-body">
        <span class="s4-test-strip-label">${g?"Passed":"Failed"}</span>
        <span class="s4-test-strip-sep">\xB7</span>
        ${b.join('<span class="s4-test-strip-sep">\xB7</span>')}
      </div>
      ${v}
    </div>
  `}var at=[{id:"email",label:"Email",placeholder:"you@company.com, ops@agency.gov"},{id:"telegram",label:"Telegram",placeholder:"-100123456789"},{id:"whatsapp",label:"WhatsApp",placeholder:"+15551234567"},{id:"signal",label:"Signal",placeholder:"+15559876543"}],it=[{tier:"critical",text:`${N.critical.label} \xB7 Attention Tone`},{tier:"urgent",text:`${N.urgent.label} \xB7 Heads-Up`},{tier:"standard",text:`${N.standard.label} \xB7 Double Ping`},{tier:"subtle",text:`${N.subtle.label} \xB7 Silent Shade`}],Z=Object.freeze({pencil:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',smartphone:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',tune:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>',desktop:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',web:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'});function nt(e){let t=String(e||"").toLowerCase();return t.includes("win")||t.includes("mac")||t.includes("linux")||t.includes("desktop")?Z.desktop:t.includes("web")||t.includes("browser")||t.includes("chrome")?Z.web:Z.smartphone}function lt(e){let t=e?.lastSeen||e?.updatedAt||e?.lastSeenIso;if(!t)return e?.platform?`${e.platform} \xB7 registered`:"Active session";let a=typeof t=="number"?t:Date.parse(t);if(!Number.isFinite(a))return String(t);let i=Math.max(0,Math.round((Date.now()-a)/6e4));if(i<1)return"Last seen just now";if(i<60)return`Last seen ${i}m ago`;let n=Math.round(i/60);return n<24?`Last seen ${n}h ago`:`Last seen ${Math.round(n/24)}d ago`}function Fe({userContacts:e,dispatcherAvailability:t={},isAdmin:a=!1,displayRollup:i=!0,testResults:n={},testingKeys:l=new Set,subPage:g=null}){let u=Array.isArray(e?.devices)?e.devices:[],p=!!t?.push?.configured,o=h=>q(n?.[`contact:${h}`]||null,{isTesting:!!l?.has?.(`contact:${h}`)}),b=h=>!!l?.has?.(`contact:${h}`),v=u.length>0?u.map((h,d)=>{let w=h.name||h.deviceName||"Connected Device",y=[h.name?h.deviceName:"",h.platform].filter(Boolean).join(" \xB7 ");return`
        <div class="s4-device-row">
          <div class="s4-device-info">
            <span class="s4-device-platform-icon">${nt(h.platform)}</span>
            <div class="s4-device-text">
              <span class="s4-device-title">
                <strong class="s4-device-name">${r(w)}</strong>
                <button type="button" class="s4-device-rename" data-click-action="s4RenameDevice" data-action-arg="${d}" title="Rename" aria-label="Rename ${r(w)}">${Z.pencil}</button>
              </span>
              ${y?`<span class="s4-device-registered">${r(y)}</span>`:""}
              <span class="s4-device-seen">${h.notReceiving?"Open FarWarn on this phone to reconnect it":r(lt(h))}</span>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <span class="s4-status-pill ${p&&!h.notReceiving?"ok":"warn"}">${h.notReceiving?"Not receiving":p?"Ready":"Push Needs Setup"}</span>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push">Test</button>
          </div>
        </div>
      `}).join(""):'<div class="s4-device-empty">No mobile devices registered yet. Sign in on the Android, iOS, or Windows app to link a device automatically.</div>',S=at.map(h=>{let d=t?.[h.id]||{enabled:!1,configured:!1},w=e?.[h.id]||{enabled:!1,destination:"",levels:["critical","urgent"]};return d.enabled?`
      <article class="s4-list-row">
        <div class="s4-method-body">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${r(h.label)}</h3>
              <span class="s4-status-pill ${d.configured?"ok":"warn"}">${d.configured?"Ready":"Needs Config"}</span>
            </div>
            <label class="switch-toggle" title="Enable ${r(h.label)} notifications">
              <input type="checkbox" aria-label="Enable ${r(h.label)} notifications" ${w.enabled?"checked":""} data-change-action="s4UpdateContactFieldChecked" data-action-arg="${h.id}" data-action-arg2="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <label class="s4-field">
            <span>Destination</span>
            <input type="text" class="s4-input-mono" aria-label="${r(h.label)} destination" placeholder="${r(h.placeholder)}" value="${r(w.destination||"")}" data-change-action="s4UpdateContactFieldValue" data-action-arg="${h.id}" data-action-arg2="destination">
          </label>
          <div class="s4-subhead">Send these alert levels</div>
          <div class="s4-tier-checks">
            ${Y.map(y=>`
                <label class="s4-check">
                  <input type="checkbox" ${Array.isArray(w.levels)&&w.levels.includes(y)?"checked":""} data-change-action="s4ToggleContactLevel" data-action-arg="${h.id}" data-action-arg2="${y}">
                  <span class="s4-level-dot s4-dot-${y}"></span>
                  ${U[y].label}
                </label>
              `).join("")}
          </div>
        </div>
        ${o(h.id)}
        <footer class="s4-card-footer">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="${h.id}" ${b(h.id)?"disabled":""}>${b(h.id)?"Testing\u2026":"Send Test"}</button>
        </footer>
      </article>
    `:`
        <article class="s4-list-row is-off">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${r(h.label)}</h3>
              <span class="s4-subtle-pill">Disabled by admin</span>
            </div>
            ${a?'<button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4SwitchTab" data-action-arg="dispatchers" data-action-arg2="gateways">Configure in Dispatchers \u2192</button>':""}
          </div>
        </article>
      `}).join(""),E=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${Z.smartphone}</span>
            <div>
              <div class="s4-inline-title">
                <h2>Connected App</h2>
                <span class="s4-always-on-pill">Always On</span>
                ${M({id:"section:connected-app",title:"Connected App",description:"Alerts matching your rules are always sent via Mobile Push to devices signed into your account.",helpText:"Use Device Notification Settings on your phone to customize sound and Do Not Disturb behavior."})}
              </div>
              <p class="s4-muted">Primary push delivery to your signed-in devices. Cannot be switched off.</p>
            </div>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-icon-text" data-click-action="s4SwitchTab" data-action-arg="alerts" data-action-arg2="levels">
            ${Z.tune}
            <span>Device Notification Settings</span>
          </button>
        </div>

        <div class="s4-os-channels-strip">
          <span class="s4-os-channels-label">4 Local OS Channels:</span>
          <div class="s4-os-channels-pills">
            ${it.map(h=>`<span class="s4-tier-pill s4-tier-pill-${h.tier}">${r(h.text)}</span>`).join("")}
          </div>
        </div>

        <div class="s4-device-table">${v}</div>

        ${o("push")}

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
              ${M({id:"section:monitored-places",title:"Monitored Places Display Rollup",description:"Controls whether notifications summarize a fully impacted location group under one group name instead of listing every site individually.",helpText:"Display grouping only \u2014 every tracked location continues to be monitored."})}
            </div>
            <p class="s4-muted">Any impacted site triggers an alert. Manage your site hierarchy in the <strong>Locations</strong> tab; this toggle controls display grouping only.</p>
          </div>
          <label class="s4-check">
            <input type="checkbox" ${i!==!1?"checked":""} data-change-action="s4UpdateSimpleFieldChecked" data-action-arg="displayRollup">
            Collapse 100%-impacted groups into group name
          </label>
        </div>
      </div>

  `,x=`
      <div class="s4-card">
        <div class="s4-inline-title">
          <h2>Other Contact Methods</h2>
          ${M({id:"section:external-contacts",title:"Other Contact Methods",description:"Forward matching location alerts to Email, Telegram, WhatsApp, or Signal based on the alert levels you choose.",helpText:"Each method must be enabled by an administrator in Dispatchers before you can activate it."})}
        </div>
        <p class="s4-muted">Optional. Also send matching alerts by email or messaging app.</p>
        <div class="s4-row-list">${S}</div>
      </div>
  `;return J({app:E,places:A,methods:x},g)}var rt='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';function te(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function be(e,t){return t?.configured?t.source==="env"?`<span class="s4-secret-status is-ok">${r(e)}: Configured via environment</span>`:`<span class="s4-secret-status is-ok">${r(e)}: Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>`:`<span class="s4-secret-status is-missing">${r(e)}: Not configured</span>`}function De({systemDispatchers:e,expandedDispatcherId:t=null,testResults:a={},testingKeys:i=new Set,pendingMutations:n=new Set,fieldErrors:l={},subPage:g=null}){let u=e||{},p=u.push||{configured:!1,serviceAccount:{}},o=u.email||{enabled:!1,provider:"ses",configured:!1},b=u.telegram||{enabled:!1,configured:!1},v=u.whatsapp||{enabled:!1,configured:!1},S=u.signal||{enabled:!1,configured:!1},E=c=>q(a?.[`dispatcher:${c}`]||null,{isTesting:!!i?.has?.(`dispatcher:${c}`),configureAction:"s4ToggleDispatcherConfig",configureArg:c,configureLabel:"Configure"}),A=c=>!!i?.has?.(`dispatcher:${c}`),x=c=>!!n?.has?.(`save:dispatcher:${c}`),h=c=>!!n?.has?.(`clear:dispatcher:${c}`),d=c=>x(c)||h(c),w=o.provider==="ses"?o.sesSecret:o.provider==="smtp"?o.smtpPass:o[`${o.provider}Key`],y=`
      ${p.configured?"":'<div class="s4-banner-warn">Mobile Push credentials are not configured. Background mobile push notifications will not be delivered until configured below.</div>'}

      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${rt}</span>
            <div>
              <div class="s4-inline-title">
                <h2>Connected App / Mobile Push</h2>
                <span class="s4-always-on-pill">Always On${p.configured?" \xB7 Ready":""}</span>
                ${p.configured?"":'<span class="s4-status-pill warn">Needs Config</span>'}
                ${M({id:"dispatcher:push",title:"Connected App / Mobile Push",description:"Delivers real-time location alerts directly to signed-in mobile devices using your write-only push service account credentials.",helpText:"Credentials are stored write-only and never displayed again after saving."})}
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
          ${be("Service Account JSON",p.serviceAccount)}
          <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${p.serviceAccount?.configured?"Replace":"Add Key"}</button>
        </div>

        ${t==="push"?`
          <div class="s4-endpoint-drawer">
            <div class="s4-secret-row">
              <label for="s4-secret-fcm">Mobile Push Service Account JSON</label>
              ${te(p.serviceAccount)}
            </div>
            <textarea id="s4-secret-fcm" aria-label="Mobile Push Service Account JSON" rows="3" placeholder="Paste service account JSON to replace" class="s4-textarea ${l["s4-secret-fcm"]?"field-invalid":""}" ${B("s4-secret-fcm",l["s4-secret-fcm"])}></textarea>
            ${R("s4-secret-fcm",l["s4-secret-fcm"])}
            <div class="s4-row-actions">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" data-action-arg3="s4-secret-fcm" ${d("push.serviceAccount")?"disabled":""}>${x("push.serviceAccount")?"Saving\u2026":"Save Key"}</button>
              ${p.serviceAccount?.configured?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" ${d("push.serviceAccount")?"disabled":""}>${h("push.serviceAccount")?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
          </div>
        `:""}
      </div>

  `,f=`
      <div class="s4-card">
        <h2>Email &amp; Messaging Gateways</h2>
        <p class="s4-muted">Turn on a gateway here before anyone can choose it under Dispatch.</p>
        <div class="s4-row-list">
        <!-- Email Gateway -->
        <article class="s4-list-row ${o.enabled?"":"is-off"}">
          <div class="s4-method-body">
            <div class="s4-card-head">
              <div class="s4-inline-title">
                <h3>Email Gateway</h3>
                <span class="s4-status-pill ${o.enabled?o.configured?"ok":"warn":"off"}">${o.enabled?o.configured?"Ready":"Needs Config":"Disabled"}</span>
                ${M({id:"dispatcher:email",title:"Email Gateway",description:"Sends matching location alerts to user email addresses using your configured outbound email provider.",helpText:"Supports SES, SMTP, Resend, SendGrid, and Postmark."})}
              </div>
              <label class="switch-toggle" title="Toggle Email Gateway">
                <input type="checkbox" aria-label="Enable Email Gateway" ${o.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="email.enabled">
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="s4-inline-two-col">
              <select aria-label="Email Provider" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.provider">
                ${["ses","smtp","resend","sendgrid","postmark"].map(c=>`<option value="${c}" ${o.provider===c?"selected":""}>${c.toUpperCase()}</option>`).join("")}
              </select>
              <input type="email" class="s4-input-mono" aria-label="From address" value="${r(o.from||"")}" placeholder="alerts@yourdomain.com" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.from">
            </div>

            <div class="s4-secret-inline-bar">
              ${be("Credentials",w)}
              <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${w?.configured?"Replace":"Set Key"}</button>
            </div>

            ${t==="email"?`
              <div class="s4-endpoint-drawer">
                ${o.provider==="ses"?`
                  <label class="s4-field s4-mb-sm">
                    <span>AWS SES Region</span>
                    <select class="s4-input-mono" aria-label="AWS SES Region" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.sesRegion">
                      ${Array.from(new Set([...o.sesRegion?[o.sesRegion]:[],"us-east-1","us-east-2","us-west-2","ca-central-1","eu-west-1","eu-west-2","eu-central-1","ap-south-1","ap-southeast-1","ap-southeast-2","ap-northeast-1"])).map(c=>`<option value="${r(c)}" ${(o.sesRegion||"us-east-1")===c?"selected":""}>${r(c)}</option>`).join("")}
                    </select>
                  </label>
                  <div class="s4-secret-row"><span>AWS Access Key / Secret</span>${te(o.sesSecret)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-ses-key" aria-label="AWS Access Key ID" class="s4-input-mono ${l["s4-secret-ses-key"]?"field-invalid":""}" ${B("s4-secret-ses-key",l["s4-secret-ses-key"])} placeholder="AWS Access Key ID">
                    <input type="password" id="s4-secret-ses-sec" aria-label="AWS Secret Access Key" class="s4-input-mono ${l["s4-secret-ses-sec"]?"field-invalid":""}" ${B("s4-secret-ses-sec",l["s4-secret-ses-sec"])} placeholder="AWS Secret Access Key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSesSecrets" ${x("email.ses")?"disabled":""}>${x("email.ses")?"Saving\u2026":"Save SES"}</button>
                  </div>
                  ${R("s4-secret-ses-key",l["s4-secret-ses-key"])}
                  ${l["s4-secret-ses-sec"]&&l["s4-secret-ses-sec"]!==l["s4-secret-ses-key"]?R("s4-secret-ses-sec",l["s4-secret-ses-sec"]):l["s4-secret-ses-sec"]?`<span id="s4-secret-ses-sec-error" class="sr-only" data-validation-managed="true">${r(l["s4-secret-ses-sec"])}</span>`:""}
                `:""}
                ${o.provider==="smtp"?`
                  <div class="s4-tier-grid">
                    <label class="s4-field"><span>SMTP Host</span><input type="text" class="s4-input-mono" value="${r(o.smtpHost||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpHost"></label>
                    <label class="s4-field"><span>Port</span><input type="number" class="s4-input-mono" value="${r(o.smtpPort||587)}" data-change-action="s4UpdateDispatcherFieldNumber" data-action-arg="email.smtpPort"></label>
                    <label class="s4-field"><span>Username</span><input type="text" class="s4-input-mono" value="${r(o.smtpUser||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpUser"></label>
                    <label class="s4-field"><span>Password ${te(o.smtpPass)}</span><input type="password" id="s4-secret-smtp" class="s4-input-mono ${l["s4-secret-smtp"]?"field-invalid":""}" ${B("s4-secret-smtp",l["s4-secret-smtp"])} placeholder="Replace password">${R("s4-secret-smtp",l["s4-secret-smtp"])}</label>
                  </div>
                  <div class="s4-row-actions">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.smtpPass" data-action-arg3="s4-secret-smtp" ${d("email.smtpPass")?"disabled":""}>${x("email.smtpPass")?"Saving\u2026":"Save Key"}</button>
                  </div>
                `:""}
                ${["resend","sendgrid","postmark"].includes(o.provider)?`
                  <div class="s4-secret-row"><label for="s4-secret-${o.provider}">${o.provider.toUpperCase()} API Key</label>${te(o[`${o.provider}Key`])}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${o.provider}" aria-label="${o.provider.toUpperCase()} API Key" class="s4-input-mono ${l[`s4-secret-${o.provider}`]?"field-invalid":""}" ${B(`s4-secret-${o.provider}`,l[`s4-secret-${o.provider}`])} placeholder="Paste new ${o.provider} key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.${o.provider}Key" data-action-arg3="s4-secret-${o.provider}" ${d(`email.${o.provider}Key`)?"disabled":""}>${x(`email.${o.provider}Key`)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="email.${o.provider}Key" ${d(`email.${o.provider}Key`)?"disabled":""}>${h(`email.${o.provider}Key`)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${R(`s4-secret-${o.provider}`,l[`s4-secret-${o.provider}`])}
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

        ${[{id:"telegram",label:"Telegram Bot",credLabel:"Bot Token",obj:b,secretField:"telegram.botToken",secretObj:b.botToken,placeholder:"bot123456:ABC..."},{id:"whatsapp",label:"WhatsApp Cloud API",credLabel:"Cloud API Token",obj:v,secretField:"whatsapp.accessToken",secretObj:v.accessToken,placeholder:"Enter Meta Cloud API Token (write-only)\u2026"},{id:"signal",label:"Signal REST Gateway",credLabel:"API Token",obj:S,secretField:"signal.apiToken",secretObj:S.apiToken,placeholder:"Bearer token (optional)"}].map(c=>`
          <article class="s4-list-row ${c.obj.enabled?"":"is-off"}">
            <div class="s4-method-body">
              <div class="s4-card-head">
                <div class="s4-inline-title">
                  <h3>${r(c.label)}</h3>
                  <span class="s4-status-pill ${c.obj.enabled?c.obj.configured?"ok":"warn":"off"}">${c.obj.enabled?c.obj.configured?"Ready":"Needs Config":"Disabled"}</span>
                  ${M({id:`dispatcher:${c.id}`,title:c.label,description:`Enables outbound location alert delivery through ${c.label} when users opt in under Dispatch.`,helpText:"Credentials are stored write-only."})}
                </div>
                <label class="switch-toggle" title="Toggle ${r(c.label)}">
                  <input type="checkbox" aria-label="Enable ${r(c.label)}" ${c.obj.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="${c.id}.enabled">
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div class="s4-secret-inline-bar">
                ${be(c.credLabel,c.secretObj)}
                <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${c.id}">${c.secretObj?.configured?"Replace":"Set Key"}</button>
              </div>

              ${t===c.id?`
                <div class="s4-endpoint-drawer">
                  ${c.id==="whatsapp"?`<label class="s4-field"><span>Phone Number ID</span><input type="text" class="s4-input-mono" value="${r(v.phoneNumberId||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="whatsapp.phoneNumberId"></label>`:""}
                  ${c.id==="signal"?`
                    <div class="s4-tier-grid">
                      <label class="s4-field"><span>Signal API URL (HTTPS)</span><input type="url" class="s4-input-mono" value="${r(S.apiUrl||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.apiUrl"></label>
                      <label class="s4-field"><span>Sender Number</span><input type="tel" class="s4-input-mono" value="${r(S.senderNumber||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.senderNumber"></label>
                    </div>
                  `:""}
                  <div class="s4-secret-row"><label for="s4-secret-${c.id}">${r(c.credLabel)}</label>${te(c.secretObj)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${c.id}" aria-label="${r(c.label)} ${r(c.credLabel)}" class="s4-input-mono ${l[`s4-secret-${c.id}`]?"field-invalid":""}" ${B(`s4-secret-${c.id}`,l[`s4-secret-${c.id}`])} placeholder="${r(c.placeholder)}" autocomplete="new-password">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="${c.secretField}" data-action-arg3="s4-secret-${c.id}" ${d(c.secretField)?"disabled":""}>${x(c.secretField)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="${c.secretField}" ${d(c.secretField)?"disabled":""}>${h(c.secretField)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${R(`s4-secret-${c.id}`,l[`s4-secret-${c.id}`])}
                </div>
              `:""}
            </div>

            ${E(c.id)}

            <footer class="s4-card-footer">
              <button type="button" class="s4-btn-secondary s4-btn-compact ${t===c.id?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${c.id}">${t===c.id?"Close":"Configure"}</button>
              <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="${c.id}" ${A(c.id)?"disabled":""}>${A(c.id)?"Testing\u2026":"Send Test"}</button>
            </footer>
          </article>
        `).join("")}
        </div>
      </div>
  `,T=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h2>Simulated Alert Drills</h2>
              ${M({id:"section:simulated-drills",title:"Simulated Alert Drills",description:"Sends a clearly labeled test alert across active delivery channels so you can verify routing end-to-end.",helpText:"Simulated alerts do not represent real weather or public safety events."})}
            </div>
            <p class="s4-muted">Trigger a simulated multi-channel test alert across active gateways to verify delivery routing.</p>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="triggerEmergencyDrill">Launch Drill</button>
        </div>
      </div>
  `;return J({push:y,gateways:f,drills:T},g)}function ot(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function Pe({systemFeeds:e,catalog:t,expandedFeedConfigId:a=null,liveFeedStatus:i=null,testResults:n={},testingKeys:l=new Set,pendingMutations:g=new Set,fieldErrors:u={},subPage:p=null}){let o=e?.feeds||{},b=!!l?.has?.("feed:poll_all"),v=n?.["feed:poll_all"]||null,S=q(v,{isTesting:b}),E=!!g?.has?.("save:feed:airnow.apiKey"),A=!!g?.has?.("clear:feed:airnow.apiKey"),x=E||A,h=f=>{let T=o[f.id]?.enabled!==!1,c=a===f.id,F=i?.[f.id],I=T&&f.id==="airnow"&&!e?.airnow?.apiKey?.configured,m=T&&F&&F.ok===!1,O=T?"Active":"Disabled",D=T?"ok":"off";if(I)O="Needs Config",D="warn";else if(m){let $e=typeof F.unreachableMins=="number"?` (${F.unreachableMins}m ago)`:"";O=`Error \xB7 ${F.error?String(F.error).slice(0,28):"Upstream"}${$e}`,D="error"}else T&&F?.lastCheck&&(O=`Active \xB7 ${Math.max(1,Math.round((Date.now()-Number(F.lastCheck))/6e4))}m ago`);let j=["s4-endpoint-card",T?"":"is-off",I?"is-needs-config":"",c?"is-expanded":""].filter(Boolean).join(" "),Q=!!e?.airnow?.apiKey?.configured,ae=c?`
      <div class="s4-endpoint-drawer">
        ${f.id==="nws"?`
          <label class="s4-field">
            <span>NOAA Fair-Use Compliance Email (NWS User-Agent)</span>
            <input type="email" class="s4-input-mono" placeholder="alerts@yourdomain.com" value="${r(e?.nws?.contactEmail||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="nws.contactEmail">
          </label>
          ${e?.nws?.envContactEmailConfigured?'<p class="s4-muted">Also supplied via environment variable <code class="s4-code-inline">NWS_CONTACT_EMAIL</code>.</p>':""}
        `:""}
        ${f.id==="airnow"?`
          <div class="s4-secret-box">
            <div class="s4-secret-row">
              <label for="s4-secret-airnow">AirNow API Key (Write-Only)</label>
              ${ot(e?.airnow?.apiKey)}
            </div>
            <div class="s4-secret-controls">
              <input type="password" id="s4-secret-airnow" aria-label="AirNow API Key" class="s4-input-mono ${u["s4-secret-airnow"]?"field-invalid":""}" ${B("s4-secret-airnow",u["s4-secret-airnow"])} placeholder="${Q?"Paste new API key to replace\u2026":"Enter AirNow API Key (write-only)\u2026"}" autocomplete="new-password">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow" ${x?"disabled":""}>${E?"Saving\u2026":Q?"Replace":"Save Key"}</button>
              ${Q?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" ${x?"disabled":""}>${A?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
            ${R("s4-secret-airnow",u["s4-secret-airnow"])}
          </div>
        `:""}
        ${f.id==="ipaws"?`
          <label class="s4-field">
            <span>Custom Public Alert Feed URL (Optional)</span>
            <input type="url" class="s4-input-mono" placeholder="https://..." value="${r(e?.ipaws?.feedUrl||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="ipaws.feedUrl">
          </label>
          <label class="s4-check">
            <input type="checkbox" ${e?.ipaws?.includeOpenFema!==!1?"checked":""} data-change-action="s4UpdateAdminFeedFieldChecked" data-action-arg="ipaws.includeOpenFema">
            Include OpenFEMA Disaster Declarations
          </label>
        `:""}
        ${f.requiresAdminConfig?"":`<div class="s4-muted-note">No credentials required. Public endpoint polled every ${f.cadenceMinutes} minutes.</div>`}
      </div>
    `:"",H=!c&&I?`
        <div class="s4-inline-secret-prompt">
          <input type="password" id="s4-secret-airnow-inline" aria-label="AirNow API Key" class="s4-input-mono ${u["s4-secret-airnow-inline"]?"field-invalid":""}" ${B("s4-secret-airnow-inline",u["s4-secret-airnow-inline"])} placeholder="Enter AirNow API Key (write-only)\u2026" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow-inline" ${x?"disabled":""}>${E?"Saving\u2026":"Save Key"}</button>
        </div>
        ${R("s4-secret-airnow-inline",u["s4-secret-airnow-inline"])}
      `:"",V=`feed:${f.id}`,_=!!l?.has?.(V),ze=n?.[V]||null,Ve=q(ze,{isTesting:_,configureAction:f.requiresAdminConfig?"s4ToggleAdminFeedConfig":"",configureArg:f.id,configureLabel:"Configure"});return`
      <article class="${j}">
        <div class="s4-endpoint-head">
          <div class="s4-endpoint-head-left">
            <label class="switch-toggle" title="Toggle ${r(f.label)}">
              <input type="checkbox" aria-label="Enable ${r(f.label)} feed" ${T?"checked":""} data-change-action="s4ToggleAdminFeed" data-action-arg="${f.id}">
              <span class="switch-slider"></span>
            </label>
            ${G(ie(f.id),18)}
            <span class="s4-feed-name">${r(f.label)}</span>
            ${M({id:`admin-feed:${f.id}`,title:f.plainLabel||f.label,description:f.description||`${f.label} server-polled feed.`,helpText:he(f)})}
            <span class="s4-status-pill ${D}">${r(O)}</span>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestAdminFeed" data-action-arg="${f.id}" ${_?"disabled":""}>${_?"Testing\u2026":"Test Connection"}</button>
            ${f.requiresAdminConfig?`<button type="button" class="s4-btn-secondary s4-btn-compact ${c?"s4-btn-active":""}" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="${f.id}">${c?"Configure \u25B4":"Configure \u25BE"}</button>`:""}
          </div>
        </div>
        ${Ve}
        ${H}
        ${ae}
      </article>
    `},d=(t||[]).map(h).join(""),w=`
      <div class="s4-card">
        <div class="s4-card-head">
          <h2>Feeds</h2>
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4ForcePollAllFeeds" ${b?"disabled":""}>${b?"Polling All Feeds\u2026":"Force Poll All Feeds"}</button>
        </div>
        <p class="s4-muted">
          Turning a feed off here stops it for everyone and marks it "Feed off" on their Alerts screen; their own rules are kept. Map-only layers (Rivers, NDBC, IEM, Flights) load in the browser when switched on.
        </p>
        ${S}
        <div class="s4-feed-list">${d}</div>
      </div>
  `,y=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-inline-title">
            <h2>Feed Outage &amp; Stale Threshold</h2>
            ${M({id:"section:system-policy",title:"Feed Outage & Stale Threshold",description:"Sets how long a feed can go without a successful check before it is flagged as stale.",helpText:"Stale feed threshold defaults to 20 minutes. User registration policy is managed in the Users tab."})}
          </div>
        </div>
        <div class="s4-tier-grid s4-mt-md">
          <label class="s4-field s4-field-short">
            <span>Feed Outage / Stale Alert Threshold</span>
            <select data-change-action="s4UpdateAdminFeedFieldNumber" data-action-arg="feedStaleThresholdMinutes">
              ${[5,10,15,20,30,45,60,90,120].map(f=>`<option value="${f}" ${Number(e?.feedStaleThresholdMinutes??20)===f?"selected":""}>${f} minutes</option>`).join("")}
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
  `;return J({feeds:w,policy:y},p)}var s={loaded:!1,activeTab:"alerts",subPages:{alerts:"types",contacts:"app",feeds:"feeds",dispatchers:"push"},userAlerts:null,origUserAlerts:null,userContacts:null,origUserContacts:null,systemFeeds:null,origSystemFeeds:null,systemDispatchers:null,origSystemDispatchers:null,dispatcherAvailability:{},feedStatus:null,catalog:[],soundCatalog:[],search:"",filterLevel:"all",expandedFeedIds:new Set,narrowToggledIds:new Set,expandedFeedConfigId:null,expandedDispatcherId:null,dirtySlices:new Set,testResults:{},testingKeys:new Set,loadErrors:{feeds:null,dispatchers:null},retryingSlices:new Set,savingAll:!1,pendingMutations:new Set,fieldErrors:{},formError:""},Le=new WeakSet,Ue=Object.freeze({alerts:"Alerts",contacts:"Dispatch",feeds:"Feed Endpoints",dispatchers:"Dispatchers"});function Ds(){return s.dirtySlices.size>0}function Ps(){return Array.from(s.dirtySlices)}function Ls(){return Array.from(s.dirtySlices).map(e=>Ue[e]||e)}var me=Object.freeze({alerts:[{id:"types",label:"Alert types"},{id:"levels",label:"Levels & sounds"},{id:"quiet",label:"Quiet hours & snooze"},{id:"allclear",label:"All-clear"}],contacts:[{id:"app",label:"Connected app"},{id:"places",label:"Monitored places"},{id:"methods",label:"Other contact methods"}],feeds:[{id:"feeds",label:"Feeds"},{id:"policy",label:"Outage limit & export"}],dispatchers:[{id:"push",label:"Mobile push"},{id:"gateways",label:"Email & messaging gateways"},{id:"drills",label:"Test drills"}]}),le=Object.freeze({alerts:{scopeLabel:"Personal settings",saveLabel:"Save Alerts",railTitle:"Independent Saving",railNote:"Changes to Alerts save on their own without affecting Dispatch or System settings."},contacts:{scopeLabel:"Personal settings",saveLabel:"Save Dispatch",railTitle:"Personal Routing",railNote:"Controls where matching alerts are delivered outside the app."},feeds:{scopeLabel:"System settings",saveLabel:"Save Feed Endpoints",railTitle:"Protected Credentials",railNote:"Saved credentials are hidden and never shown again after saving."},dispatchers:{scopeLabel:"System settings",saveLabel:"Save Dispatchers",railTitle:"Outbound Security",railNote:"Only verified secure web addresses are allowed; private network links and redirects are blocked."}}),se=Object.freeze({radar:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="12" x2="18.5" y2="5.5"/></svg>',alerts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',contacts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',feeds:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5" fill="currentColor"/></svg>',dispatchers:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><line x1="6.7" y1="7.3" x2="9.8" y2="9.8"/><line x1="17.3" y1="7.3" x2="14.2" y2="9.8"/><line x1="6.7" y1="16.7" x2="9.8" y2="14.2"/><line x1="17.3" y1="16.7" x2="14.2" y2="14.2"/></svg>'});function Ie(){return String(K.currentUser?.role||"").toLowerCase()==="admin"||!!K.currentUser?.isSysAdmin||!K.currentUser?.uid||K.currentUser?.uid==="system_admin"}function ct(e,t){let a=String(t).split("."),i=e;for(let n of a){if(!i||typeof i!="object")return;i=i[n]}return i}function C(e,t,a){let i=String(t).split("."),n=e;for(let l=0;l<i.length-1;l++)(!n[i[l]]||typeof n[i[l]]!="object")&&(n[i[l]]={}),n=n[i[l]];n[i[i.length-1]]=a}function _e(){return s.feedStatus||s.systemFeeds?.feeds||{}}function Be(e){if(e<=0)return"";let t=s.savingAll?"disabled":"";return`
    <div class="s4-sticky-bar" role="status">
      <span><strong>${e}</strong> section${e>1?"s":""} modified</span>
      <div class="s4-row-actions-inline">
        <button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${t}>Discard</button>
        <button type="button" class="s4-btn-primary" data-click-action="s4SaveAll" ${t}>${s.savingAll?"Saving\u2026":"Save Changes"}</button>
      </div>
    </div>
  `}function Re(e,t){let a=s.savingAll?"disabled":"";return`
    ${e>0?`<button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${a}>Discard</button>`:""}
    <button type="button" class="s4-btn-primary ${e>0?"is-dirty":""}" data-click-action="s4SaveAll" ${a}>
      ${e>0?'<span class="s4-dirty-dot" aria-hidden="true"></span>':""}${s.savingAll?"Saving\u2026":t.saveLabel}
    </button>
  `}function dt(){let e=[{key:"feeds",label:"Feed Endpoints",err:s.loadErrors.feeds},{key:"dispatchers",label:"Dispatchers",err:s.loadErrors.dispatchers}].filter(t=>!!t.err);return e.length===0?"":e.map(t=>{let a=s.retryingSlices.has(t.key);return`
        <div class="s4-banner-warn s4-load-error-banner" role="alert" data-s4-load-error="${t.key}">
          <span class="s4-load-error-copy">Unable to load ${r(t.label)}: ${r(t.err)}</span>
          <button type="button" class="s4-btn-secondary s4-btn-compact s4-banner-retry-btn" data-click-action="s4RetryLoadSlice" data-action-arg="${t.key}" ${a?"disabled":""}>${a?"Retrying\u2026":"Retry"}</button>
        </div>
      `}).join("")}function pt(){let e=document.getElementById("settings-4screen-root");if(!e)return!1;let t=s.dirtySlices.size,a=le[s.activeTab]||le.alerts,i=e.querySelector?.(".s4-header-actions");i&&(i.innerHTML=Re(t,a));let n=e.querySelector?.(".s4-sticky-bar");if(t>0){let l=Be(t).trim();if(n){let g=n.querySelector?.("span");g&&(g.innerHTML=`<strong>${t}</strong> section${t>1?"s":""} modified`)}else typeof e.insertAdjacentHTML=="function"&&e.insertAdjacentHTML("beforeend",l)}else n&&typeof n.remove=="function"&&n.remove();return!0}var ut=["clickAction","changeAction","action","actionArg","actionArg2"].concat(["eventKey","lifecycleField","helpId","soundId"]);function je(e,t){let a=l=>l.id||[l.tagName,...ut.map(g=>l.dataset?.[g]||"")].join("|"),i=document.activeElement,n=i&&i!==e&&e.contains?.(i)?a(i):null;t(),!(!n||e.contains(document.activeElement))&&Array.from(e.querySelectorAll("button, input, select, textarea")).find(l=>a(l)===n)?.focus({preventScroll:!0})}function He(){let e=document.getElementById("settings-4screen-root"),t=e?.querySelector?.(".s4-feed-list");if(!t)return!1;let{html:a,filteredCount:i}=ve({userAlerts:s.userAlerts,catalog:s.catalog,feedStatus:_e(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds});je(e,()=>{t.innerHTML=a});let n=e.querySelector?.("[data-s4-expand-all]");n&&(n.textContent=s.expandedFeedIds.size>0?"Collapse All":"Expand All");let l=e.querySelector?.("[data-s4-feed-count]");return l&&(l.textContent=String(i)),!0}function gt(e,t){let i=document.getElementById("settings-4screen-root")?.querySelector?.(`[data-s4-volume-label="${e}"]`);return i?(i.textContent=`Volume (${Math.round(Number(t)*100)}%)`,pt(),!0):!1}function oe(e,t,a){let i=e==="feed"?s.systemFeeds:s.systemDispatchers,n=e==="feed"?s.origSystemFeeds:s.origSystemDispatchers;if(!(!t||typeof t!="object"))for(let l of a){let g=ct(t,l);if(g!==void 0&&(i&&C(i,l,JSON.parse(JSON.stringify(g))),n&&C(n,l,JSON.parse(JSON.stringify(g)))),e==="dispatcher"){let u=String(l).split(".")[0];u&&t[u]&&typeof t[u].configured=="boolean"&&(i&&C(i,`${u}.configured`,t[u].configured),n&&C(n,`${u}.configured`,t[u].configured))}}}function L(e){s.dirtySlices.add(e),$()}async function ye({force:e=!1}={}){let t=document.getElementById("settings-4screen-root");if(t)try{let a=Ie(),i=async p=>{try{return{data:await P(p),error:null}}catch(o){return{data:null,error:String(o?.message||o||"Request failed")}}},[n,l,g,u]=await Promise.all([P("/api/me/alerts"),P("/api/me/contacts"),a?i("/api/admin/feeds"):Promise.resolve({data:null,error:null}),a?i("/api/admin/dispatchers"):Promise.resolve({data:null,error:null})]);(e||!s.dirtySlices.has("alerts")||!s.userAlerts)&&(s.userAlerts=n?.alerts||{},s.origUserAlerts=JSON.parse(JSON.stringify(s.userAlerts))),s.feedStatus=n?.feedStatus||null,s.catalog=Array.isArray(n?.feedCatalog)?n.feedCatalog:[],s.soundCatalog=Array.isArray(n?.soundCatalog)?n.soundCatalog:[],(e||!s.dirtySlices.has("contacts")||!s.userContacts)&&(s.userContacts=l?.contacts||{},s.origUserContacts=JSON.parse(JSON.stringify(s.userContacts))),s.dispatcherAvailability=l?.dispatcherAvailability||{},a?(s.loadErrors.feeds=g.error,g.data?.feeds&&(e||!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=g.data.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(g.data.feeds))),s.loadErrors.dispatchers=u.error,u.data?.dispatchers&&(e||!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=u.data.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(u.data.dispatchers)))):(s.loadErrors.feeds=null,s.loadErrors.dispatchers=null),e&&s.dirtySlices.clear(),s.loaded=!0,$()}catch(a){let i=document.createElement("div");i.className="s4-banner-warn",i.setAttribute?.("role","alert"),i.textContent=`Unable to load unified settings: ${String(a?.message||a)}`;let n=document.createElement("button");n.type="button",n.className="s4-btn-secondary s4-btn-compact s4-banner-retry-btn",n.textContent="Retry",n.addEventListener?.("click",()=>{n.disabled=!0,n.textContent="Retrying\u2026",ye({force:e})}),i.appendChild(n),t.textContent="",t.appendChild(i)}}async function ht(e){if(e!=="feeds"&&e!=="dispatchers")return ye();if(!s.retryingSlices.has(e)){s.retryingSlices.add(e),$();try{if(e==="feeds"){let t=await P("/api/admin/feeds");s.loadErrors.feeds=null,t?.feeds&&(!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=t.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(t.feeds))),k("Feed Endpoints loaded.")}else{let t=await P("/api/admin/dispatchers");s.loadErrors.dispatchers=null,t?.dispatchers&&(!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=t.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(t.dispatchers))),k("Dispatchers loaded.")}}catch(t){s.loadErrors[e]=String(t?.message||t||"Request failed"),k(`Failed to reload ${Ue[e]||e}: ${s.loadErrors[e]}`)}finally{s.retryingSlices.delete(e),$()}}}var Ne=new WeakSet,re=new WeakMap;function X(e,{restoreFocus:t=!1}={}){if(!e)return;let a=e.querySelector?.("#s4-help-popover"),i=re.get(e)||null;a&&(a.hidden=!0,a.innerHTML=""),i&&(i.setAttribute("aria-expanded","false"),i.classList?.remove?.("is-active"),re.delete(e),t&&typeof i.focus=="function"&&i.focus())}function Me(e,t){if(!e||!t)return;let a=t.querySelector?.("#s4-help-popover");if(!a)return;if((re.get(t)||null)===e&&!a.hidden){X(t,{restoreFocus:!0});return}X(t,{restoreFocus:!1});let n=e.dataset?.helpTitle||"Alert Guide",l=e.dataset?.helpDesc||"",g=e.dataset?.helpExtra||"";a.innerHTML=`
    <div class="s4-help-popover-head">
      <span class="s4-help-popover-badge">Catalog Plain-Language Guide</span>
      <button type="button" class="s4-help-popover-close" data-action="s4-close-help" aria-label="Close guide">&times;</button>
    </div>
    <h4 class="s4-help-popover-title" id="s4-help-popover-title">${r(n)}</h4>
    <p class="s4-help-popover-desc">${r(l)}</p>
    ${g?`<div class="s4-help-popover-threshold"><span class="s4-help-popover-threshold-label">Threshold &amp; Details</span><span class="s4-help-popover-threshold-text">${r(g)}</span></div>`:""}
    <div class="s4-help-popover-footer">
      <span>Press Esc to close</span>
    </div>
  `,a.hidden=!1,e.setAttribute("aria-expanded","true"),e.classList?.add?.("is-active"),re.set(t,e)}function ft(e){!e||Ne.has(e)||typeof e.addEventListener!="function"||(Ne.add(e),e.addEventListener("click",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a)){let n=e.querySelector?.("#s4-help-popover");n&&!n.hidden&&!n.contains(t.target)&&X(e,{restoreFocus:!1});return}let i=a.dataset.action;i==="s4-preview-tone"?typeof window.s4PreviewTone=="function"&&window.s4PreviewTone(a.dataset.soundId):i==="s4-toggle-help"?(t.stopPropagation?.(),Me(a,e)):i==="s4-close-help"&&(t.stopPropagation?.(),X(e,{restoreFocus:!0}))}),e.addEventListener("keydown",t=>{if(t.key==="Escape"){let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),X(e,{restoreFocus:!0}));return}if(t.key==="Enter"||t.key===" "){let a=t.target?.closest?.('[data-action="s4-toggle-help"]');a&&e.contains(a)&&(t.preventDefault?.(),Me(a,e))}}),typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("keydown",t=>{if(t.key!=="Escape")return;let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),X(e,{restoreFocus:!0}))}),e.addEventListener("change",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a))return;let i=a.dataset.action;i==="s4-update-threshold-bool"?Ke(a.dataset.thresholdPath,a.checked):i==="s4-update-lifecycle"?Tt(a.dataset.eventKey,a.dataset.lifecycleField,a.checked):i==="s4-set-event-override"&&kt(a.dataset.eventKey,a.value)}))}var Oe=null;function $(){let e=document.getElementById("settings-4screen-root");if(!e)return;if(ft(e),!s.loaded){e.innerHTML='<div class="s4-muted-note">Loading settings\u2026</div>';return}let t=Ie();!t&&(s.activeTab==="feeds"||s.activeTab==="dispatchers")&&(s.activeTab="alerts");let a=le[s.activeTab]||le.alerts,i=me[s.activeTab]||me.alerts,n=s.subPages[s.activeTab],l=[{id:"alerts",label:"Alerts",shortLabel:"Alerts",icon:se.alerts},{id:"contacts",label:"Dispatch",shortLabel:"Dispatch",icon:se.contacts}],g=t?[{id:"feeds",label:"Feed Endpoints",shortLabel:"Feeds",icon:se.feeds},{id:"dispatchers",label:"Dispatchers",shortLabel:"Dispatchers",icon:se.dispatchers}]:[],u=[...l,...g],p="";s.activeTab==="alerts"?p=Ee({userAlerts:s.userAlerts,catalog:s.catalog,soundCatalog:s.soundCatalog,feedStatus:_e(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds,subPage:n}):s.activeTab==="contacts"?p=Fe({userContacts:s.userContacts,dispatcherAvailability:s.dispatcherAvailability,isAdmin:t,displayRollup:s.userAlerts?.displayRollup!==!1,testResults:s.testResults,testingKeys:s.testingKeys,subPage:n}):s.activeTab==="feeds"?p=Pe({systemFeeds:s.systemFeeds,catalog:s.catalog,expandedFeedConfigId:s.expandedFeedConfigId,liveFeedStatus:K.currentFeedStatus?.feeds||null,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:n}):s.activeTab==="dispatchers"&&(p=De({systemDispatchers:s.systemDispatchers,expandedDispatcherId:s.expandedDispatcherId,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:n}));let o=t?dt():"",b=s.formError?`<div id="s4-save-error-summary" class="form-error-summary" role="alert"><div class="form-error-summary-title">Unable to save settings</div><div>${r(s.formError)}</div></div>`:"",v=s.dirtySlices.size,S=Be(v),E=y=>`
    <div class="${y}">
      ${i.map(f=>`<button type="button" class="s4-subnav-item ${f.id===n?"active":""}" ${f.id===n?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${s.activeTab}" data-action-arg2="${f.id}">${r(f.label)}</button>`).join("")}
    </div>
  `,A=y=>`
    <button type="button" class="s4-nav-item ${s.activeTab===y.id?"active":""}" ${s.activeTab===y.id?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${y.id}">
      <span class="s4-nav-icon">${y.icon}</span>
      <span class="s4-nav-label">${y.label}</span>
    </button>
    ${s.activeTab===y.id?E("s4-subnav"):""}
  `,x=`${s.activeTab}/${n}`,h=e.closest?.(".view-panel"),d=x===Oe?h?.scrollTop:0;Oe=x;let w=`
    <div class="s4-workspace">
      <header class="s4-header">
        <div class="s4-header-brand">
          <span class="s4-brand-icon">${se.radar}</span>
          <h1 class="s4-header-title">Settings</h1>
          <span class="s4-scope-label">${a.scopeLabel}</span>
        </div>
        <div class="s4-header-actions">
          ${Re(v,a)}
        </div>
      </header>

      <div class="s4-mobile-switcher" role="tablist" aria-label="Settings sections" data-tab-count="${u.length}">
        ${u.map(y=>`
          <button type="button" role="tab" aria-selected="${s.activeTab===y.id?"true":"false"}" class="s4-mobile-seg ${s.activeTab===y.id?"active":""}" data-click-action="s4SwitchTab" data-action-arg="${y.id}">
            ${y.shortLabel}
          </button>
        `).join("")}
      </div>
      ${E("s4-mobile-subnav")}

      <div class="s4-shell">
        <aside class="s4-nav" aria-label="Settings sections">
          <div class="s4-nav-group">
            <div class="s4-nav-group-title">Your Settings</div>
            ${l.map(A).join("")}
          </div>
          ${g.length>0?`
            <div class="s4-nav-group">
              <div class="s4-nav-group-title">Admin / System</div>
              ${g.map(A).join("")}
            </div>
          `:""}
          <div class="s4-rail-info">
            <div class="s4-rail-info-title">${a.railTitle}</div>
            <p class="s4-rail-info-note">${a.railNote}</p>
          </div>
        </aside>
        <div class="s4-main">${o}${b}${p}</div>
      </div>
      <div id="s4-help-popover" class="s4-help-popover" role="dialog" aria-labelledby="s4-help-popover-title" aria-modal="false" hidden></div>
    </div>
    ${S}
  `;je(e,()=>{e.innerHTML=w}),!Le.has(e)&&typeof e.addEventListener=="function"&&(Le.add(e),e.addEventListener("input",y=>{let f=y?.target;if(f?.id&&s.fieldErrors[f.id]&&(delete s.fieldErrors[f.id],pe(f)),s.formError){s.formError="";let T=document.getElementById("s4-save-error-summary");T&&typeof T.remove=="function"&&T.remove()}})),h&&(h.scrollTop=d)}function Ns(e){e&&(delete s.fieldErrors[e],pe(document.getElementById(e)))}function vt(e,t=null){s.activeTab=e,me[e]?.some(a=>a.id===t)&&(s.subPages[e]=t),s.fieldErrors={},s.formError="",$()}function bt(e){s.search=String(e||""),s.narrowToggledIds.clear(),He()||$()}function mt(e){s.filterLevel=String(e||"all"),s.narrowToggledIds.clear(),$()}function yt(e){if(!e)return;let t=s.search.trim()||s.filterLevel!=="all"?s.narrowToggledIds:s.expandedFeedIds;t.delete(e)||t.add(e),He()||$()}function $t(){if(s.expandedFeedIds.size>0)s.expandedFeedIds.clear();else for(let e of s.catalog||[]){s.expandedFeedIds.add(e.id);for(let t of e.categories||[])s.expandedFeedIds.add(`cat:${t.id}`)}$()}function wt(e,t){C(s.userAlerts,`feeds.${e}.enabled`,!!t),L("alerts")}function St(e,t){if(!t||t==="mixed")return;let a=(s.catalog||[]).find(n=>n.id===e),i=Array.isArray(a?.categories)&&a.categories.length>0?a.categories:null;if(i){for(let n of i)n?.id&&C(s.userAlerts,`mobileAlertProfile.categoryDefaults.${n.id}`,t);i.length>1&&s.userAlerts?.mobileAlertProfile?.categoryDefaults?.[e]!==void 0&&delete s.userAlerts.mobileAlertProfile.categoryDefaults[e]}else C(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t);L("alerts")}function At(e,t){!e||!t||(C(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t),L("alerts"))}function kt(e,t){s.userAlerts.mobileAlertProfile||(s.userAlerts.mobileAlertProfile={}),s.userAlerts.mobileAlertProfile.eventOverrides||(s.userAlerts.mobileAlertProfile.eventOverrides={}),t?s.userAlerts.mobileAlertProfile.eventOverrides[e]=t:delete s.userAlerts.mobileAlertProfile.eventOverrides[e],L("alerts")}function Ke(e,t){C(s.userAlerts,e,t),L("alerts")}function Tt(e,t,a){C(s.userAlerts,`notificationRules.${e}.${t}`,!!a),L("alerts")}function Ct(e,t,a){if(C(s.userAlerts,`mobileAlertProfile.tiers.${e}.${t}`,a),t==="overrideVolume"){s.dirtySlices.add("alerts"),gt(e,a)||$();return}L("alerts")}function xt(e,t){s.userAlerts[e]=t,L("alerts")}function Et(e,t){C(s.userAlerts,`quietHours.${e}`,t),L("alerts")}function Ft(e,t){let a=new Set(s.userAlerts?.quietHours?.bypassLevels||["critical"]);t?a.add(e):a.delete(e),C(s.userAlerts,"quietHours.bypassLevels",Array.from(a)),L("alerts")}function Dt(e){let t=Number(e||0);C(s.userAlerts,"snooze.untilIso",t>0?new Date(Date.now()+t*36e5).toISOString():null),L("alerts")}function Pt(e,t){C(s.userAlerts,`allClear.${e}`,t),L("alerts")}function Lt(e,t){C(s.userAlerts,`allClear.perLevel.${e}`,t),L("alerts")}function Nt(e){let t=fe[e];t&&(C(s.userAlerts,"quietHours.bypassLevels",[...t.bypassLevels]),C(s.userAlerts,"allClear.defaultLevel",t.allClearDefault),C(s.userAlerts,"mobileAlertProfile.categoryDefaults",{...t.categoryDefaults}),k(`Applied "${t.label}" preset (unsaved).`),L("alerts"))}function Mt(e,t,a){C(s.userContacts,`${e}.${t}`,a),L("contacts")}function Ot(e,t,a){let i=new Set(s.userContacts?.[e]?.levels||[]);a?i.add(t):i.delete(t),C(s.userContacts,`${e}.levels`,Array.from(i)),L("contacts")}function W(e,t=null,a=Date.now()){let i=t?.details&&typeof t.details=="object"?t.details:null,n=e&&typeof e=="object"?e:i||{},l=t?!1:n.success!==!1,g=Number.isFinite(Number(n.latencyMs))?Math.max(0,Math.round(Number(n.latencyMs))):Math.max(0,Date.now()-a);return{success:l,status:n.status||(l?"ok":"error"),latencyMs:g,checkedAt:n.checkedAt||new Date().toISOString(),message:n.message||(t?t.message:"")||(l?"Verified.":"Test failed."),error:n.error||(t?t.message:null)}}async function Ut(e){let t=`contact:${e}`,a=Date.now();s.testingKeys.add(t),$();try{let i=await P(`/api/me/contacts/${e}/test`,{method:"POST"}),n=W(i,null,a);s.testResults[t]=n,k(n.message||`Test triggered for ${e}.`)}catch(i){let n=W(null,i,a);s.testResults[t]=n,k(`Test failed: ${n.message}`)}finally{s.testingKeys.delete(t),$()}}async function It(e){let t=s.userContacts?.devices?.[Number(e)];if(!t?.token)return;let a=t.deviceName||"Connected Device",i=await Se({title:"Rename Device",message:`Registered as "${a}". Leave the name empty to show that instead.`,defaultValue:t.name||"",placeholder:a,inputLabel:"Device name",confirmLabel:"Rename",validate:n=>String(n||"").trim().length>64?"Use 64 characters or fewer.":null});if(!(typeof i!="string"||i.trim()===(t.name||"")))try{let n=await P(`/api/devices/${encodeURIComponent(t.token)}`,{method:"PATCH",body:JSON.stringify({name:i})});for(let l of[s.userContacts,s.origUserContacts]){let g=l?.devices?.find(u=>u.token===t.token);g&&(n?.device?.name?g.name=n.device.name:delete g.name)}k(`Device renamed to "${n?.device?.name||a}".`),$()}catch(n){k(`Could not rename the device: ${n.message}`)}}function _t(e,t){C(s.systemFeeds,`feeds.${e}.enabled`,!!t),L("feeds")}function Bt(e){s.expandedFeedConfigId=s.expandedFeedConfigId===e?null:e,$()}function Rt(e,t){C(s.systemFeeds,e,t),L("feeds")}async function jt(e){let t=`feed:${e}`,a=Date.now();s.testingKeys.add(t),$();try{let i=await P(`/api/admin/feeds/${e}/test`,{method:"POST"}),n=W(i,null,a);s.testResults[t]=n,k(n.message||`${e.toUpperCase()} verified.`)}catch(i){let n=W(null,i,a);s.testResults[t]=n,k(`Feed test failed: ${n.message}`)}finally{s.testingKeys.delete(t),$()}}async function Ht(){let e="feed:poll_all";if(s.testingKeys.has(e))return!1;let t=Date.now();s.testingKeys.add(e),$();try{let a=await P("/api/admin/feeds/poll",{method:"POST"});a?.feedStatus&&(K.currentFeedStatus=a.feedStatus,window.renderFeedStatusBar?.(K.currentFeedStatus));let i=a?.feedStatus?.activeFeeds,n=a?.feedStatus?.totalFeeds,l=typeof i=="number"&&typeof n=="number"?`All feeds polled (${i}/${n} operational).`:"All feeds polled.";return s.testResults[e]={success:!0,status:"ok",latencyMs:Date.now()-t,checkedAt:a?.polledAt||new Date().toISOString(),message:l,error:null},k(l),typeof window<"u"&&typeof window.loadActiveAlerts=="function"&&Promise.resolve(window.loadActiveAlerts()).catch(()=>{}),!0}catch(a){let i=Number(a?.details?.retryAfter),n=a?.status===429&&Number.isFinite(i)&&i>0,l=W(null,a,t);return n&&(l.message=a?.details?.error==="sweep_in_progress"?`A feed check is running or about to start. Try again in ${i}s.`:`Rate limited \u2014 wait ${i}s before forcing another poll.`),s.testResults[e]=l,k(`Force poll failed: ${l.message}`,"error"),!1}finally{s.testingKeys.delete(e),$()}}function Kt(e){s.expandedDispatcherId=s.expandedDispatcherId===e?null:e,$()}function zt(e,t){C(s.systemDispatchers,e,t),L("dispatchers")}async function Vt(e){let t=`dispatcher:${e}`,a=Date.now();s.testingKeys.add(t),$();try{let i=await P(`/api/admin/dispatchers/${e}/test`,{method:"POST"}),n=W(i,null,a);s.testResults[t]=n,k(n.message||`${e} gateway ready.`)}catch(i){let n=W(null,i,a);s.testResults[t]=n,k(`Dispatcher test failed: ${n.message}`)}finally{s.testingKeys.delete(t),$()}}async function Jt(e,t,a){let i=`save:${e}:${t}`,n=`clear:${e}:${t}`;if(s.pendingMutations.has(i)||s.pendingMutations.has(n))return;let l=document.getElementById(a),g=l?.value?.trim();if(!g){s.fieldErrors[a]="Enter or paste a credential value before saving.",$(),document.getElementById(a)?.focus?.();return}delete s.fieldErrors[a];let u={};C(u,t,{value:g}),s.pendingMutations.add(i),$();let p=!1;try{let b=await P(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(u)}),v=e==="feed"?b?.feeds:b?.dispatchers;oe(e,v,[t]),l&&(l.value=""),k("Credential saved securely (write-only).")}catch(o){p=!0;let b=`Failed to save credential: ${o.message}. Check the value and try again.`;s.fieldErrors[a]=b,k(`Failed to save credential: ${o.message}`)}finally{s.pendingMutations.delete(i),$(),p&&document.getElementById(a)?.focus?.()}}var qt=Object.freeze({"push.serviceAccount":"Mobile Push Service Account JSON","email.resendKey":"Resend API Key","email.sendgridKey":"SendGrid API Key","email.postmarkKey":"Postmark API Key","telegram.botToken":"Telegram Bot Token","whatsapp.accessToken":"WhatsApp Cloud API Token","signal.apiToken":"Signal API Token","airnow.apiKey":"AirNow API Key"});async function Wt(){let e="save:dispatcher:email.ses";if(s.pendingMutations.has(e))return;let t=document.getElementById("s4-secret-ses-key"),a=document.getElementById("s4-secret-ses-sec"),i=t?.value?.trim(),n=a?.value?.trim();if(!i&&!n){let p="Enter an AWS Access Key ID or Secret Access Key before saving.";s.fieldErrors["s4-secret-ses-key"]=p,s.fieldErrors["s4-secret-ses-sec"]=p,$(),document.getElementById("s4-secret-ses-key")?.focus?.();return}delete s.fieldErrors["s4-secret-ses-key"],delete s.fieldErrors["s4-secret-ses-sec"];let l={},g=[];i&&(l.sesKeyId={value:i},g.push("email.sesKeyId")),n&&(l.sesSecret={value:n},g.push("email.sesSecret")),s.pendingMutations.add(e),$();let u="";try{let p=await P("/api/admin/dispatchers",{method:"PUT",body:JSON.stringify({email:l})});oe("dispatcher",p?.dispatchers,g),t&&i&&(t.value=""),a&&n&&(a.value=""),k("SES credentials saved securely (write-only).")}catch(p){let o=`Failed to save SES credentials: ${p.message}. Check the AWS credentials and try again.`;i&&(s.fieldErrors["s4-secret-ses-key"]=o,u="s4-secret-ses-key"),n&&(s.fieldErrors["s4-secret-ses-sec"]=o,u||(u="s4-secret-ses-sec")),k(`Failed to save SES credentials: ${p.message}`)}finally{s.pendingMutations.delete(e),$(),u&&document.getElementById(u)?.focus?.()}}async function Ms(e,t=[]){let a={},i=[],n=[],l=[];for(let p of t||[]){if(!p?.fieldPath||!p?.inputId)continue;let o=document.getElementById(p.inputId),b=o?.value?.trim();b&&(C(a,p.fieldPath,{value:b}),i.push(o),n.push(p.inputId),l.push(p.fieldPath))}if(l.length===0){let p=(t||[]).map(o=>o?.inputId).filter(Boolean);for(let o of p)s.fieldErrors[o]="Enter or paste a credential value before saving.";$(),p[0]&&document.getElementById(p[0])?.focus?.();return}let g=l.map(p=>`save:${e}:${p}`);if(g.some(p=>s.pendingMutations.has(p))||l.some(p=>s.pendingMutations.has(`clear:${e}:${p}`)))return;for(let p of t||[])p?.inputId&&delete s.fieldErrors[p.inputId];for(let p of g)s.pendingMutations.add(p);$();let u=!1;try{let o=await P(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(a)}),b=e==="feed"?o?.feeds:o?.dispatchers;oe(e,b,l);for(let v of i)v&&(v.value="");k("Credentials saved securely (write-only).")}catch(p){u=!0;let o=`Failed to save credentials: ${p.message}. Check the values and try again.`;for(let b of n)s.fieldErrors[b]=o;k(`Failed to save credentials: ${p.message}`)}finally{for(let p of g)s.pendingMutations.delete(p);$(),u&&n[0]&&document.getElementById(n[0])?.focus?.()}}async function Qt(e,t){let a=`save:${e}:${t}`,i=`clear:${e}:${t}`;if(s.pendingMutations.has(a)||s.pendingMutations.has(i))return!1;let n=qt[t]||"Saved Credential",l=e==="feed"?"feed polling":"live alert delivery";if(!await de({title:`Clear ${n}`,message:`Remove the saved ${n}? Write-only credentials cannot be recovered after clearing, and ${l} may stop until a new key is saved.`,confirmLabel:"Clear Credential",cancelLabel:"Cancel",danger:!0})||s.pendingMutations.has(a)||s.pendingMutations.has(i))return!1;let u={};C(u,t,{clear:!0}),s.pendingMutations.add(i),$();try{let o=await P(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(u)}),b=e==="feed"?o?.feeds:o?.dispatchers;return oe(e,b,[t]),k("Saved credential cleared."),!0}catch(p){return k(`Failed to clear credential: ${p.message}`),!1}finally{s.pendingMutations.delete(i),$()}}function Gt(){s.savingAll||(s.origUserAlerts&&(s.userAlerts=JSON.parse(JSON.stringify(s.origUserAlerts))),s.origUserContacts&&(s.userContacts=JSON.parse(JSON.stringify(s.origUserContacts))),s.origSystemFeeds&&(s.systemFeeds=JSON.parse(JSON.stringify(s.origSystemFeeds))),s.origSystemDispatchers&&(s.systemDispatchers=JSON.parse(JSON.stringify(s.origSystemDispatchers))),s.dirtySlices.clear(),s.fieldErrors={},s.formError="",k("Discarded unsaved changes."),$())}async function Yt(){if(s.savingAll)return!1;s.savingAll=!0,s.formError="",$();try{let e=[];if(s.dirtySlices.has("alerts")&&e.push(P("/api/me/alerts",{method:"PUT",body:JSON.stringify({alerts:s.userAlerts})})),s.dirtySlices.has("contacts")&&e.push(P("/api/me/contacts",{method:"PUT",body:JSON.stringify({contacts:s.userContacts})})),s.dirtySlices.has("feeds")){let{auth:t,...a}=s.systemFeeds||{};e.push(P("/api/admin/feeds",{method:"PUT",body:JSON.stringify(a)}))}return s.dirtySlices.has("dispatchers")&&e.push(P("/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(s.systemDispatchers)})),await Promise.all(e),s.savingAll=!1,await ye({force:!0}),k("Settings saved."),!0}catch(e){return s.formError=`Save failed: ${e.message}. Review your settings and try again.`,k(`Save failed: ${e.message}`,"error"),!1}finally{s.savingAll&&(s.savingAll=!1,$())}}async function Zt(){return s.dirtySlices.size>0&&!await de({title:"Unsaved Settings Changes",message:"You have unsaved changes in Settings. Leave without saving and open the Users tab?",confirmLabel:"Leave Without Saving",cancelLabel:"Stay Here",danger:!0})?!1:(window.activateTab?.("view-users",!0),!0)}typeof window<"u"&&typeof window.addEventListener=="function"&&window.addEventListener("beforeunload",e=>{s.dirtySlices.size>0&&(e.preventDefault(),e.returnValue="")});typeof window<"u"&&(window.s4SwitchTab=vt,window.s4SetSearch=bt,window.s4SetFilter=mt,window.s4ToggleExpandFeed=yt,window.s4ToggleAllFeeds=$t,window.s4ToggleUserFeed=wt,window.s4SetFeedDefaultLevel=St,window.s4SetCategoryDefaultLevel=At,window.s4UpdateThreshold=Ke,window.s4UpdateTierField=Ct,window.s4UpdateSimpleField=xt,window.s4UpdateQuietHours=Et,window.s4ToggleQuietBypass=Ft,window.s4SetSnooze=Dt,window.s4UpdateAllClear=Pt,window.s4UpdateAllClearPerLevel=Lt,window.s4ApplyPosturePreset=Nt,window.s4PreviewTone=Ce,window.s4UpdateContactField=Mt,window.s4ToggleContactLevel=Ot,window.s4TestContactMethod=Ut,window.s4RenameDevice=It,window.s4ToggleAdminFeed=_t,window.s4ToggleAdminFeedConfig=Bt,window.s4UpdateAdminFeedField=Rt,window.s4TestAdminFeed=jt,window.s4ForcePollAllFeeds=Ht,window.s4ToggleDispatcherConfig=Kt,window.s4UpdateDispatcherField=zt,window.s4TestDispatcher=Vt,window.s4SaveSecret=Jt,window.s4SaveSesSecrets=Wt,window.s4ClearSecret=Qt,window.s4DiscardAll=Gt,window.s4SaveAll=Yt,window.s4RetryLoadSlice=ht,window.s4OpenUsersAccessPolicy=Zt);export{ft as bindSettings4ScreenDelegation,X as closeSettingsHelpPopover,Ls as getDirtySettingsLabels,Ps as getDirtySettingsSlices,Ds as hasUnsavedSettingsChanges,ye as load4ScreenSettings,Me as openSettingsHelpPopover,$ as render4ScreenSettings,Nt as s4ApplyPosturePreset,Ns as s4ClearFieldError,Qt as s4ClearSecret,Gt as s4DiscardAll,Ht as s4ForcePollAllFeeds,Zt as s4OpenUsersAccessPolicy,It as s4RenameDevice,ht as s4RetryLoadSlice,Yt as s4SaveAll,Jt as s4SaveSecret,Ms as s4SaveSecretBatch,Wt as s4SaveSesSecrets,At as s4SetCategoryDefaultLevel,kt as s4SetEventOverride,St as s4SetFeedDefaultLevel,mt as s4SetFilter,bt as s4SetSearch,Dt as s4SetSnooze,vt as s4SwitchTab,jt as s4TestAdminFeed,Ut as s4TestContactMethod,Vt as s4TestDispatcher,_t as s4ToggleAdminFeed,Bt as s4ToggleAdminFeedConfig,$t as s4ToggleAllFeeds,Ot as s4ToggleContactLevel,Kt as s4ToggleDispatcherConfig,yt as s4ToggleExpandFeed,Ft as s4ToggleQuietBypass,wt as s4ToggleUserFeed,Rt as s4UpdateAdminFeedField,Pt as s4UpdateAllClear,Lt as s4UpdateAllClearPerLevel,Mt as s4UpdateContactField,zt as s4UpdateDispatcherField,Tt as s4UpdateLifecycleRule,Et as s4UpdateQuietHours,xt as s4UpdateSimpleField,Ke as s4UpdateThreshold,Ct as s4UpdateTierField};
