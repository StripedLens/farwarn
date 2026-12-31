// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{b as ge,e as R,f as j}from"./chunk-7BNQ5FIP.js";import{a as xe,b as L}from"./chunk-6OCENNCI.js";import{D as ue,E as Ce,H as c,J as k,a as V,d as Z,f as re,g as Te,h as pe,na as M}from"./chunk-XWZ34NUK.js";var U=Object.freeze({critical:{label:L.critical.label,color:L.critical.color,cls:L.critical.settingsCls},urgent:{label:L.urgent.label,color:L.urgent.color,cls:L.urgent.settingsCls},standard:{label:L.standard.label,color:L.standard.color,cls:L.standard.settingsCls},subtle:{label:L.subtle.label,color:L.subtle.color,cls:L.subtle.settingsCls},off:{label:"Off",color:"var(--level-off)",cls:"s4-lvl-off"}}),X=[...xe],Ye=Object.freeze([{id:"eas_attention",label:"Attention Tone"},{id:"klaxon_pulse",label:"Pulsing Tone"},{id:"high_low_siren",label:"High-Low Tone"},{id:"classic_bell",label:"Classic Bell"},{id:"urgent_triad",label:"Ascending Triad"},{id:"double_ping",label:"Double Ping"},{id:"radar_blip",label:"Radar Ping"},{id:"soft_chime",label:"Soft Chime"},{id:"none",label:"Silent (No Sound)"}]);function N({id:e,title:t,description:i,helpText:a=""}){return!t||!i?"":`<button type="button" class="s4-help-trigger" data-action="s4-toggle-help" data-help-id="${c(e||t)}" data-help-title="${c(t)}" data-help-desc="${c(i)}" data-help-extra="${c(a)}" aria-expanded="false" aria-controls="s4-help-popover" aria-label="Help: ${c(t)}">i</button>`}function W(e,t){return`<section class="s4-section">${t&&e[t]!==void 0?e[t]:Object.values(e).join("")}</section>`}function ve(e){let t=`Polled every ${e.cadenceMinutes} minutes.`,i=String(e.helpText||"");return`${/polled every/i.test(i)?i:`${i} ${t}`.trim()} Feed ID: ${e.id}.`}var Ee='<svg class="s4-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',Fe=[...X,"off"];function se(e){return Fe.map(t=>`<option value="${t}" ${e===t?"selected":""}>${U[t].label}</option>`).join("")}var be=Object.freeze({critical_24x7:{label:"High-Alert (24/7)",bypassLevels:["critical","urgent"],allClearDefault:"standard",categoryDefaults:{nws_severe:"critical",nws_tropical:"critical",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"urgent",nws_marine_other:"standard",spc:"standard",wpc:"standard",usgs:"urgent",nifc:"urgent",nhc:"critical",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical"}},balanced:{label:"Balanced",bypassLevels:["critical"],allClearDefault:"subtle",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"standard",nws_marine_other:"subtle",spc:"subtle",wpc:"subtle",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical"}},emergency_only:{label:"Critical Only",bypassLevels:["critical"],allClearDefault:"off",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"standard",nws_winter:"off",nws_fire_wind:"off",nws_marine_other:"off",spc:"off",wpc:"off",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"off",space:"off",ipaws:"critical"}}}),J=null;function De(e="double_ping"){if(e==="none"){k("Notice level is silent (no audio preview).");return}try{let t=window.AudioContext||window.webkitAudioContext;if(!t)return;J||(J=new t);let i=J.createOscillator(),a=J.createGain();i.connect(a),a.connect(J.destination);let n={eas_attention:[853,"square",.35],klaxon_pulse:[660,"sawtooth",.3],high_low_siren:[740,"triangle",.3],classic_bell:[980,"sine",.25],urgent_triad:[660,"triangle",.25],double_ping:[523,"sine",.2],radar_blip:[784,"sine",.18],soft_chime:[440,"sine",.16]},[r,g,o]=n[e]||[523,"sine",.2];i.type=g,i.frequency.value=r,a.gain.setValueAtTime(.08,J.currentTime),a.gain.exponentialRampToValueAtTime(.001,J.currentTime+o),i.start(),i.stop(J.currentTime+o)}catch{k("Audio preview unavailable in this browser.")}}function Ze(e={}){let t=(o,d)=>{let l=String(o||d).match(/^(\d{1,2}):(\d{2})$/);return l?Math.min(100,Math.max(0,(Number(l[1])*60+Number(l[2]))/1440*100)):0},i=e.enabled!==!1,a=t(e.startTime,"20:00"),n=t(e.endTime,"08:00");return`
    <div class="s4-qh-track" role="img" aria-label="24-hour quiet hours timeline">
      ${(i?a>n?[[a,100-a],[0,n]]:[[a,Math.max(0,n-a)]]:[]).map(([o,d])=>`<div class="s4-qh-band" style="left:${o.toFixed(2)}%;width:${d.toFixed(2)}%;"></div>`).join("")}
    </div>
    <div class="s4-qh-axis">
      <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span>
    </div>
  `}var fe=Object.freeze([{value:"America/New_York",label:"America/New_York (ET)"},{value:"America/Chicago",label:"America/Chicago (CT)"},{value:"America/Denver",label:"America/Denver (MT)"},{value:"America/Phoenix",label:"America/Phoenix (MST)"},{value:"America/Los_Angeles",label:"America/Los_Angeles (PT)"},{value:"America/Anchorage",label:"America/Anchorage (AKT)"},{value:"America/Adak",label:"America/Adak (HST/HDT)"},{value:"Pacific/Honolulu",label:"Pacific/Honolulu (HST)"},{value:"America/Puerto_Rico",label:"America/Puerto_Rico (AST)"},{value:"UTC",label:"UTC"},{value:"Europe/London",label:"Europe/London (GMT/BST)"},{value:"Europe/Berlin",label:"Europe/Berlin (CET)"},{value:"Asia/Tokyo",label:"Asia/Tokyo (JST)"},{value:"Australia/Sydney",label:"Australia/Sydney (AET)"}]);function le(e,t,i={}){let a=e?.id||t.id;return i?.[a]?i[a]:a==="wpc"&&i?.wpc_ero?i.wpc_ero:e?.defaultLevel||t.defaultLevel||"standard"}function Xe(e,t={}){let i=Array.isArray(e.categories)&&e.categories.length>0?e.categories:null;if(!i){let r=t?.[e.id]||(e.id==="wpc"?t?.wpc_ero:null)||e.defaultLevel||"standard";return{level:r,isMixed:!1,categoryLevels:[r]}}let a=i.map(r=>le(r,e,t));return new Set(a).size>1?{level:"mixed",isMixed:!0,categoryLevels:a}:{level:a[0],isMixed:!1,categoryLevels:a}}function et(e){let t=new Set;for(let i of e.categories||[])for(let a of i.events||[])a?.key&&t.add(a.key);return t}function Pe(e,t={}){let i=et(e),a=Object.entries(t||{});return i.size>0?a.filter(([n])=>i.has(n)?!0:e.id==="wpc"&&n.startsWith("wpc_ero:")?i.has(`wpc:${n.slice(8)}`):!1):a.filter(([n])=>n.startsWith(`${e.id}:`))}var he=e=>`${e} alert${e===1?"":"s"}`;function tt(e,t,i){let a=i;for(let o of e.path.split("."))a=a?.[o];a===void 0&&(a=e.default);let n=`s4-thresh-${t.id}-${e.key}`.replace(/[^a-zA-Z0-9_-]/g,"_"),r=N({id:`thresh:${t.id}:${e.key}`,title:e.plainLabel||e.label,description:e.description||`Configures ${e.label} for ${t.label}.`,helpText:e.helpText||""});if(e.type==="boolean")return`
      <div class="s4-param-row">
        <label class="s4-check" for="${n}">
          <input type="checkbox" id="${n}" ${a?"checked":""} data-action="s4-update-threshold-bool" data-threshold-path="${c(e.path)}">
          <span>${c(e.label)}</span>
        </label>
        ${r}
      </div>
    `;let g=e.type==="select"?`<select id="${n}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${c(e.path)}">
          ${(e.options||[]).map(o=>`<option value="${c(o.value)}" ${String(a)===String(o.value)?"selected":""}>${c(o.label)}</option>`).join("")}
        </select>`:`<input type="number" id="${n}" class="s4-mono-input" min="${e.min}" max="${e.max}" step="${e.step}" value="${c(a)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${c(e.path)}">`;return`
    <div class="s4-param-row s4-field">
      <div class="s4-field-label-row">
        <label for="${n}">${c(e.label)}${e.type!=="select"&&e.unit?` (${c(e.unit)})`:""}</label>
        ${r}
      </div>
      ${g}
    </div>
  `}function st(e,t,i,a,n){let r=a.eventOverrides?.[e.key]||"",g=U[r||i]||U.standard,o=n?.notificationRules?.[e.key]||{},d=(l,b,h,S)=>`
    <label class="s4-check" title="${h}">
      <input type="checkbox" ${o[l]===void 0||o[l]?"checked":""} aria-label="${S} ${c(e.label)}" data-action="s4-update-lifecycle" data-event-key="${c(e.key)}" data-lifecycle-field="${l}"> ${b}
    </label>`;return`
    <div class="s4-event-row ${r==="off"?"is-muted":""}">
      <div class="s4-event-name-wrap">
        <span class="s4-event-name">${c(e.label)}</span>
        ${N({id:`event:${e.key}`,title:e.plainLabel||e.label,description:e.description||`${e.label} alerts from ${t.label}.`,helpText:e.helpText||""})}
      </div>
      <div class="s4-event-controls">
        ${d("extended","Updates","Notify when this alert is updated or extended","Notify on updates for")}
        ${d("ended","Ended","Notify when this alert ends (All-Clear)","Notify when ended for")}
        <select class="s4-level-select ${g.cls}" aria-label="Alert level for ${c(e.label)}" data-action="s4-set-event-override" data-event-key="${c(e.key)}">
          <option value="" ${r?"":"selected"}>Inherit (${U[i]?.label||"Standard"})</option>
          ${se(r)}
        </select>
      </div>
    </div>
  `}function at(e,{q:t,filterLevel:i,profile:a}){let n=(...h)=>h.some(S=>S&&String(S).toLowerCase().includes(t)),r=new Map(Pe(e,a.eventOverrides)),g=(h,S)=>i==="all"||(i==="customized"?S:h===i),o=(e.categories?.length?e.categories:[{id:e.id,label:e.label,events:[]}]).map(h=>{let S=le(h,e,a.categoryDefaults),E=pe(h,e.id).flatMap(f=>f.events.map(u=>({ev:u,named:!!t&&n(u.label,u.plainLabel,f.label)}))),A=E.filter(({ev:f})=>{let u=r.get(f.key)||r.get(String(f.key).replace(/^wpc:/,"wpc_ero:"));return g(u||S,!!u)}),x=E.length>0?A.length>0:g(S,r.size>0);return{cat:h,passes:x,allowed:A,named:A.filter(f=>f.named),catNamed:!!t&&n(h.label)}}),d=(h,S)=>new Map(h.map(E=>[E.cat.id,new Set(S(E).map(({ev:A})=>A.key))])),l=o.filter(h=>h.passes);if(l.length===0)return null;if(!t)return{shown:d(l,h=>h.allowed),open:!0};let b=l.filter(h=>h.named.length>0||h.catNamed);return b.length>0?{shown:d(b,h=>h.named.length>0?h.named:h.allowed),open:!0}:n(e.label,e.plainLabel,e.id)?{shown:d(l,h=>h.allowed),open:!1}:null}function me({userAlerts:e,catalog:t,feedStatus:i,search:a="",filterLevel:n="all",expandedFeedIds:r=new Set,narrowToggledIds:g=new Set}){let o=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},d=a.trim().toLowerCase(),l=!!d||n!=="all",b=(u,w)=>l?w.open!==g.has(u):r.has(u),h=(t||[]).filter(u=>e?.feeds?.[u.id]?.enabled!==!1&&i?.[u.id]?.enabled!==!1).length,S=(u,w,y)=>{let v=le(u,w,o.categoryDefaults);return pe(u,w.id).map(T=>{let p=y?T.events.filter(F=>y.has(F.key)):T.events;return p.length===0?"":`
          ${T.label?`<h3 class="s4-hazard-title">${Z(T.icon)}<span>${c(T.label)}</span></h3>`:""}
          <div class="s4-event-list">${p.map(F=>st(F,w,v,o,e)).join("")}</div>
        `}).join("")},E=(u,w,y)=>{let v=`cat:${u.id}`,T=b(v,y),p=(u.events||[]).length,F=y?.shown.get(u.id),I=le(u,w,o.categoryDefaults),m=(u.events||[]).filter(D=>o.eventOverrides?.[D.key]).length,O=F&&F.size<p?`${F.size} of ${he(p)}`:he(p);return`
      <div class="s4-category ${T?"is-expanded":""}" data-category-id="${c(u.id)}">
        <div class="s4-category-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${c(v)}" aria-expanded="${T}">
            ${Ee}${Z(Te(u,w.id))}
            <span class="s4-expand-text"><span class="s4-category-name">${c(u.label)}</span>
            <span class="s4-muted-inline">${O}${m>0?` \xB7 ${m} custom`:""}</span></span>
          </button>
          <select class="s4-level-select ${(U[I]||U.standard).cls}" aria-label="Default level for ${c(u.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${c(u.id)}">
            ${se(I)}
          </select>
        </div>
        ${T?`<div class="s4-category-body">${S(u,w,F)}</div>`:""}
      </div>
    `},A=({feed:u,narrowed:w})=>{let y=i?.[u.id]?.enabled===!1,v=e?.feeds?.[u.id]?.enabled!==!1,{level:T,isMixed:p}=Xe(u,o.categoryDefaults),F=p?{label:"Mixed",cls:"s4-lvl-mixed"}:U[T]||U.standard,I=b(u.id,w),m=Pe(u,o.eventOverrides).length,O=(u.categories||[]).filter(z=>!w||w.shown.has(z.id)),D=(u.categories||[]).reduce((z,q)=>z+(q.events||[]).length,0),H=[D>0?he(D):"",m>0?`${m} custom`:""].filter(Boolean),Y=u.thresholds||[],ne="";if(I){let z=(u.categories||[]).length>1?O.map(B=>E(B,u,w)).join(""):O.map(B=>S(B,u,w?.shown.get(B.id))).join(""),q=Y.length>0?`
        <div class="s4-detection">
          <h3 class="s4-block-heading">Detection settings</h3>
          <div class="s4-param-grid">${Y.map(B=>tt(B,u,e)).join("")}</div>
        </div>`:"";ne=`
        <div class="s4-feed-expand">
          ${z.trim()||q?z+q:`<div class="s4-muted-note">Every alert from this feed uses its ${F.label} level.</div>`}
        </div>`}return`
      <div class="s4-feed-row ${!v||y?"is-off":""} ${I?"is-expanded":""}" data-feed-id="${c(u.id)}">
        <div class="s4-feed-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${c(u.id)}" aria-expanded="${I}">
            ${Ee}${Z(re(u.id),18)}
            <span class="s4-expand-text"><span class="s4-feed-name">${c(u.label)}</span>
            ${H.length>0?`<span class="s4-muted-inline">${H.join(" \xB7 ")}</span>`:""}
            ${y?'<span class="s4-warn-pill">Feed off</span>':""}</span>
          </button>
          <div class="s4-feed-controls">
            ${N({id:`feed:${u.id}`,title:u.plainLabel||u.label,description:u.description||`${u.label} location alerts checked every ${u.cadenceMinutes} minutes.`,helpText:ve(u)})}
            <select class="s4-level-select ${F.cls}" aria-label="Default level for ${c(u.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${c(u.id)}">
              ${p?'<option value="mixed" selected disabled>Mixed</option>':""}
              ${se(p?"":T)}
            </select>
            <label class="switch-toggle" title="Enable ${c(u.label)}">
              <input type="checkbox" aria-label="Enable ${c(u.label)}" ${v?"checked":""} data-change-action="s4ToggleUserFeed" data-action-arg="${c(u.id)}">
              <span class="switch-slider"></span>
            </label>
          </div>
        </div>
        ${ne}
      </div>
    `},x=(t||[]).map(u=>({feed:u,narrowed:l?at(u,{q:d,filterLevel:n,profile:o}):null})).filter(({narrowed:u})=>!l||u);return{html:x.map(A).join("")||'<div class="s4-muted-note">No alerts match. Clear the search or choose All.</div>',filteredCount:x.length,activeFeedCount:h}}function Le({userAlerts:e,catalog:t,soundCatalog:i=null,feedStatus:a,search:n="",filterLevel:r="all",expandedFeedIds:g=new Set,narrowToggledIds:o=new Set,subPage:d=null}){let l=Array.isArray(i)&&i.length>0?i:Ye,b=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},h=e?.quietHours||{enabled:!0,startTime:"20:00",endTime:"08:00",bypassLevels:["critical"]},S=e?.timeZone||"America/New_York",E=fe.some(m=>m.value===S)?fe:[{value:S,label:S},...fe],A=e?.allClear||{mode:"uniform",defaultLevel:"subtle",perLevel:{}},x=e?.snooze||{untilIso:null,criticalBypass:!0},f=x.untilIso&&new Date(x.untilIso).getTime()>Date.now(),u=`
    <div class="s4-level-editor">
      ${X.map(m=>{let O=U[m],D=b.tiers?.[m]||{};return`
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
                  ${l.map(H=>`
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
  `,{html:w,filteredCount:y,activeFeedCount:v}=me({userAlerts:e,catalog:t,feedStatus:a,search:n,filterLevel:r,expandedFeedIds:g,narrowToggledIds:o}),T=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-card-head-title">
            <h2>Alert Types (<span data-s4-feed-count>${y}</span>)</h2>
            <span class="s4-muted-inline">${v} active</span>
            ${N({id:"section:alert-feeds",title:"Alert Types",description:"Choose which data feeds monitor your tracked locations and set the notification level for each feed or specific alert type.",helpText:"Updates = notify when an active alert expands or changes. Ended = notify when an alert expires. Map-only layers live in the Map dock."})}
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds" data-s4-expand-all>${g.size>0?"Collapse All":"Expand All"}</button>
            <select class="s4-preset-select" aria-label="Apply alert preset" data-change-action="s4ApplyPosturePreset">
              <option value="">Apply Preset\u2026</option>
              ${Object.entries(be).map(([m,O])=>`<option value="${m}">${c(O.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types\u2026" value="${c(n)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all",...Fe,"customized"].map(m=>`
              <button type="button" class="s4-chip ${r===m?"active":""}" aria-pressed="${r===m}" data-click-action="s4SetFilter" data-action-arg="${m}">${m==="all"?"All":m==="customized"?"Custom":U[m].label}</button>
            `).join("")}
          </div>
        </div>
        <div class="s4-feed-list">${w}</div>
      </div>
  `,p=`
      <div class="s4-card">
        <div class="s4-card-head">
          <h2>Levels &amp; Sounds</h2>
        </div>
        <p class="s4-muted">How each alert level reaches you on your signed-in devices.</p>
        ${u}
      </div>
  `,F=`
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
          <div class="s4-mt-md">${Ze(h)}</div>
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
                ${E.map(m=>`<option value="${c(m.value)}" ${S===m.value?"selected":""}>${c(m.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="s4-subhead">Levels Allowed to Bypass Quiet Hours</div>
          <div class="s4-tier-checks">
            ${X.map(m=>`<label class="s4-check"><input type="checkbox" ${(h.bypassLevels||["critical"]).includes(m)?"checked":""} data-change-action="s4ToggleQuietBypass" data-action-arg="${m}"> ${U[m].label}</label>`).join("")}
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
                ${se(A.defaultLevel||"subtle")}
              </select>
            </label>
          `:`
            <div class="s4-event-list">
              ${X.map(m=>`
                <div class="s4-event-row">
                  <span>When a <strong>${U[m].label}</strong> alert ends</span>
                  <select class="s4-level-select" aria-label="All-Clear level when ${U[m].label} alert ends" data-change-action="s4UpdateAllClearPerLevel" data-action-arg="${m}">
                    ${se(A.perLevel?.[m]||A.defaultLevel||"subtle")}
                  </select>
                </div>
              `).join("")}
            </div>
          `}
        </div>
  `;return W({types:T,levels:p,quiet:F,allclear:I},d)}var it='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',nt='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',rt='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="s4-test-spinner"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';function lt(e,t=Date.now()){if(!e)return"";let i=typeof e=="number"?e:Date.parse(e);if(!Number.isFinite(i))return"";let a=Math.max(0,Math.round((t-i)/1e3));if(a<45)return"Checked just now";let n=Math.round(a/60);if(n<60)return`Checked ${n}m ago`;let r=Math.round(n/60);return r<24?`Checked ${r}h ago`:`Checked ${Math.round(r/24)}d ago`}function Q(e,t={}){let{isTesting:i=!1,configureAction:a="",configureArg:n="",configureLabel:r="Configure"}=t;if(i)return`
      <div class="s4-test-strip is-testing" role="status" aria-live="polite">
        <span class="s4-test-strip-icon">${rt}</span>
        <div class="s4-test-strip-body">
          <span class="s4-test-strip-label">Testing\u2026</span>
          <span class="s4-test-strip-sep">\xB7</span>
          <span class="s4-test-strip-msg">Verifying live connectivity</span>
        </div>
      </div>
    `;if(!e||typeof e!="object")return"";let g=!!e.success,o=Number.isFinite(Number(e.latencyMs))?`${Math.max(0,Math.round(Number(e.latencyMs)))} ms`:"",d=String(e.message||e.error||(g?"Connection verified.":"Test failed.")),l=lt(e.checkedAt),b=[];o&&b.push(`<span class="s4-test-strip-latency">${c(o)}</span>`),b.push(`<span class="s4-test-strip-msg">${c(d)}</span>`),l&&b.push(`<span class="s4-test-strip-time">${c(l)}</span>`);let h=!g&&a&&n?`<button type="button" class="s4-test-strip-action" data-click-action="${c(a)}" data-action-arg="${c(n)}">${c(r)}</button>`:"";return`
    <div class="s4-test-strip ${g?"is-pass":"is-fail"}" role="${g?"status":"alert"}" aria-live="polite">
      <span class="s4-test-strip-icon">${g?it:nt}</span>
      <div class="s4-test-strip-body">
        <span class="s4-test-strip-label">${g?"Passed":"Failed"}</span>
        <span class="s4-test-strip-sep">\xB7</span>
        ${b.join('<span class="s4-test-strip-sep">\xB7</span>')}
      </div>
      ${h}
    </div>
  `}var ot=[{id:"email",label:"Email",placeholder:"you@company.com, ops@agency.gov"},{id:"telegram",label:"Telegram",placeholder:"-100123456789"},{id:"whatsapp",label:"WhatsApp",placeholder:"+15551234567"},{id:"signal",label:"Signal",placeholder:"+15559876543"}],ct=[{tier:"critical",text:`${L.critical.label} \xB7 Attention Tone`},{tier:"urgent",text:`${L.urgent.label} \xB7 Heads-Up`},{tier:"standard",text:`${L.standard.label} \xB7 Double Ping`},{tier:"subtle",text:`${L.subtle.label} \xB7 Silent Shade`}],ee=Object.freeze({pencil:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',smartphone:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',tune:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>',desktop:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',web:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'});function dt(e){let t=String(e||"").toLowerCase();return t.includes("win")||t.includes("mac")||t.includes("linux")||t.includes("desktop")?ee.desktop:t.includes("web")||t.includes("browser")||t.includes("chrome")?ee.web:ee.smartphone}function pt(e){let t=e?.lastSeen||e?.updatedAt||e?.lastSeenIso;if(!t)return e?.platform?`${e.platform} \xB7 registered`:"Active session";let i=typeof t=="number"?t:Date.parse(t);if(!Number.isFinite(i))return String(t);let a=Math.max(0,Math.round((Date.now()-i)/6e4));if(a<1)return"Last seen just now";if(a<60)return`Last seen ${a}m ago`;let n=Math.round(a/60);return n<24?`Last seen ${n}h ago`:`Last seen ${Math.round(n/24)}d ago`}function Ne({userContacts:e,dispatcherAvailability:t={},isAdmin:i=!1,displayRollup:a=!0,testResults:n={},testingKeys:r=new Set,subPage:g=null}){let o=Array.isArray(e?.devices)?e.devices:[],d=!!t?.push?.configured,l=f=>Q(n?.[`contact:${f}`]||null,{isTesting:!!r?.has?.(`contact:${f}`)}),b=f=>!!r?.has?.(`contact:${f}`),h=o.length>0?o.map((f,u)=>{let w=f.name||f.deviceName||"Connected Device",y=[f.name?f.deviceName:"",f.platform].filter(Boolean).join(" \xB7 ");return`
        <div class="s4-device-row">
          <div class="s4-device-info">
            <span class="s4-device-platform-icon">${dt(f.platform)}</span>
            <div class="s4-device-text">
              <span class="s4-device-title">
                <strong class="s4-device-name">${c(w)}</strong>
                <button type="button" class="s4-device-rename" data-click-action="s4RenameDevice" data-action-arg="${u}" title="Rename" aria-label="Rename ${c(w)}">${ee.pencil}</button>
              </span>
              ${y?`<span class="s4-device-registered">${c(y)}</span>`:""}
              <span class="s4-device-seen">${f.notReceiving?"Open FarWarn on this phone to reconnect it":c(pt(f))}</span>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <span class="s4-status-pill ${d&&!f.notReceiving?"ok":"warn"}">${f.notReceiving?"Not receiving":d?"Ready":"Push Needs Setup"}</span>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push">Test</button>
          </div>
        </div>
      `}).join(""):'<div class="s4-device-empty">No mobile devices registered yet. Sign in on the Android, iOS, or Windows app to link a device automatically.</div>',S=ot.map(f=>{let u=t?.[f.id]||{enabled:!1,configured:!1},w=e?.[f.id]||{enabled:!1,destination:"",levels:["critical","urgent"]};return u.enabled?`
      <article class="s4-list-row">
        <div class="s4-method-body">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${c(f.label)}</h3>
              <span class="s4-status-pill ${u.configured?"ok":"warn"}">${u.configured?"Ready":"Needs Config"}</span>
            </div>
            <label class="switch-toggle" title="Enable ${c(f.label)} notifications">
              <input type="checkbox" aria-label="Enable ${c(f.label)} notifications" ${w.enabled?"checked":""} data-change-action="s4UpdateContactFieldChecked" data-action-arg="${f.id}" data-action-arg2="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <label class="s4-field">
            <span>Destination</span>
            <input type="text" class="s4-input-mono" aria-label="${c(f.label)} destination" placeholder="${c(f.placeholder)}" value="${c(w.destination||"")}" data-change-action="s4UpdateContactFieldValue" data-action-arg="${f.id}" data-action-arg2="destination">
          </label>
          <div class="s4-subhead">Send these alert levels</div>
          <div class="s4-tier-checks">
            ${X.map(y=>`
                <label class="s4-check">
                  <input type="checkbox" ${Array.isArray(w.levels)&&w.levels.includes(y)?"checked":""} data-change-action="s4ToggleContactLevel" data-action-arg="${f.id}" data-action-arg2="${y}">
                  <span class="s4-level-dot s4-dot-${y}"></span>
                  ${U[y].label}
                </label>
              `).join("")}
          </div>
        </div>
        ${l(f.id)}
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
      `}).join(""),E=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${ee.smartphone}</span>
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
            ${ee.tune}
            <span>Device Notification Settings</span>
          </button>
        </div>

        <div class="s4-os-channels-strip">
          <span class="s4-os-channels-label">4 Local OS Channels:</span>
          <div class="s4-os-channels-pills">
            ${ct.map(f=>`<span class="s4-tier-pill s4-tier-pill-${f.tier}">${c(f.text)}</span>`).join("")}
          </div>
        </div>

        <div class="s4-device-table">${h}</div>

        ${l("push")}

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
        <div class="s4-row-list">${S}</div>
      </div>
  `;return W({app:E,places:A,methods:x},g)}var ut='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';function ae(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function ye(e,t){return t?.configured?t.source==="env"?`<span class="s4-secret-status is-ok">${c(e)}: Configured via environment</span>`:`<span class="s4-secret-status is-ok">${c(e)}: Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>`:`<span class="s4-secret-status is-missing">${c(e)}: Not configured</span>`}function Oe({systemDispatchers:e,expandedDispatcherId:t=null,testResults:i={},testingKeys:a=new Set,pendingMutations:n=new Set,fieldErrors:r={},subPage:g=null}){let o=e||{},d=o.push||{configured:!1,serviceAccount:{}},l=o.email||{enabled:!1,provider:"ses",configured:!1},b=o.telegram||{enabled:!1,configured:!1},h=o.whatsapp||{enabled:!1,configured:!1},S=o.signal||{enabled:!1,configured:!1},E=p=>Q(i?.[`dispatcher:${p}`]||null,{isTesting:!!a?.has?.(`dispatcher:${p}`),configureAction:"s4ToggleDispatcherConfig",configureArg:p,configureLabel:"Configure"}),A=p=>!!a?.has?.(`dispatcher:${p}`),x=p=>!!n?.has?.(`save:dispatcher:${p}`),f=p=>!!n?.has?.(`clear:dispatcher:${p}`),u=p=>x(p)||f(p),w=l.provider==="ses"?l.sesSecret:l.provider==="smtp"?l.smtpPass:l[`${l.provider}Key`],y=`
      ${d.configured?"":'<div class="s4-banner-warn">Mobile Push credentials are not configured. Background mobile push notifications will not be delivered until configured below.</div>'}

      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${ut}</span>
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

        ${E("push")}

        <div class="s4-secret-inline-bar">
          ${ye("Service Account JSON",d.serviceAccount)}
          <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${d.serviceAccount?.configured?"Replace":"Add Key"}</button>
        </div>

        ${t==="push"?`
          <div class="s4-endpoint-drawer">
            <div class="s4-secret-row">
              <label for="s4-secret-fcm">Mobile Push Service Account JSON</label>
              ${ae(d.serviceAccount)}
            </div>
            <textarea id="s4-secret-fcm" aria-label="Mobile Push Service Account JSON" rows="3" placeholder="Paste service account JSON to replace" class="s4-textarea ${r["s4-secret-fcm"]?"field-invalid":""}" ${R("s4-secret-fcm",r["s4-secret-fcm"])}></textarea>
            ${j("s4-secret-fcm",r["s4-secret-fcm"])}
            <div class="s4-row-actions">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" data-action-arg3="s4-secret-fcm" ${u("push.serviceAccount")?"disabled":""}>${x("push.serviceAccount")?"Saving\u2026":"Save Key"}</button>
              ${d.serviceAccount?.configured?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" ${u("push.serviceAccount")?"disabled":""}>${f("push.serviceAccount")?"Clearing\u2026":"Clear"}</button>`:""}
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
                ${["ses","smtp","resend","sendgrid","postmark"].map(p=>`<option value="${p}" ${l.provider===p?"selected":""}>${p.toUpperCase()}</option>`).join("")}
              </select>
              <input type="email" class="s4-input-mono" aria-label="From address" value="${c(l.from||"")}" placeholder="alerts@yourdomain.com" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.from">
            </div>

            <div class="s4-secret-inline-bar">
              ${ye("Credentials",w)}
              <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${w?.configured?"Replace":"Set Key"}</button>
            </div>

            ${t==="email"?`
              <div class="s4-endpoint-drawer">
                ${l.provider==="ses"?`
                  <label class="s4-field s4-mb-sm">
                    <span>AWS SES Region</span>
                    <select class="s4-input-mono" aria-label="AWS SES Region" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.sesRegion">
                      ${Array.from(new Set([...l.sesRegion?[l.sesRegion]:[],"us-east-1","us-east-2","us-west-2","ca-central-1","eu-west-1","eu-west-2","eu-central-1","ap-south-1","ap-southeast-1","ap-southeast-2","ap-northeast-1"])).map(p=>`<option value="${c(p)}" ${(l.sesRegion||"us-east-1")===p?"selected":""}>${c(p)}</option>`).join("")}
                    </select>
                  </label>
                  <div class="s4-secret-row"><span>AWS Access Key / Secret</span>${ae(l.sesSecret)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-ses-key" aria-label="AWS Access Key ID" class="s4-input-mono ${r["s4-secret-ses-key"]?"field-invalid":""}" ${R("s4-secret-ses-key",r["s4-secret-ses-key"])} placeholder="AWS Access Key ID">
                    <input type="password" id="s4-secret-ses-sec" aria-label="AWS Secret Access Key" class="s4-input-mono ${r["s4-secret-ses-sec"]?"field-invalid":""}" ${R("s4-secret-ses-sec",r["s4-secret-ses-sec"])} placeholder="AWS Secret Access Key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSesSecrets" ${x("email.ses")?"disabled":""}>${x("email.ses")?"Saving\u2026":"Save SES"}</button>
                  </div>
                  ${j("s4-secret-ses-key",r["s4-secret-ses-key"])}
                  ${r["s4-secret-ses-sec"]&&r["s4-secret-ses-sec"]!==r["s4-secret-ses-key"]?j("s4-secret-ses-sec",r["s4-secret-ses-sec"]):r["s4-secret-ses-sec"]?`<span id="s4-secret-ses-sec-error" class="sr-only" data-validation-managed="true">${c(r["s4-secret-ses-sec"])}</span>`:""}
                `:""}
                ${l.provider==="smtp"?`
                  <div class="s4-tier-grid">
                    <label class="s4-field"><span>SMTP Host</span><input type="text" class="s4-input-mono" value="${c(l.smtpHost||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpHost"></label>
                    <label class="s4-field"><span>Port</span><input type="number" class="s4-input-mono" value="${c(l.smtpPort||587)}" data-change-action="s4UpdateDispatcherFieldNumber" data-action-arg="email.smtpPort"></label>
                    <label class="s4-field"><span>Username</span><input type="text" class="s4-input-mono" value="${c(l.smtpUser||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpUser"></label>
                    <label class="s4-field"><span>Password ${ae(l.smtpPass)}</span><input type="password" id="s4-secret-smtp" class="s4-input-mono ${r["s4-secret-smtp"]?"field-invalid":""}" ${R("s4-secret-smtp",r["s4-secret-smtp"])} placeholder="Replace password">${j("s4-secret-smtp",r["s4-secret-smtp"])}</label>
                  </div>
                  <div class="s4-row-actions">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.smtpPass" data-action-arg3="s4-secret-smtp" ${u("email.smtpPass")?"disabled":""}>${x("email.smtpPass")?"Saving\u2026":"Save Key"}</button>
                  </div>
                `:""}
                ${["resend","sendgrid","postmark"].includes(l.provider)?`
                  <div class="s4-secret-row"><label for="s4-secret-${l.provider}">${l.provider.toUpperCase()} API Key</label>${ae(l[`${l.provider}Key`])}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${l.provider}" aria-label="${l.provider.toUpperCase()} API Key" class="s4-input-mono ${r[`s4-secret-${l.provider}`]?"field-invalid":""}" ${R(`s4-secret-${l.provider}`,r[`s4-secret-${l.provider}`])} placeholder="Paste new ${l.provider} key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.${l.provider}Key" data-action-arg3="s4-secret-${l.provider}" ${u(`email.${l.provider}Key`)?"disabled":""}>${x(`email.${l.provider}Key`)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="email.${l.provider}Key" ${u(`email.${l.provider}Key`)?"disabled":""}>${f(`email.${l.provider}Key`)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${j(`s4-secret-${l.provider}`,r[`s4-secret-${l.provider}`])}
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

        ${[{id:"telegram",label:"Telegram Bot",credLabel:"Bot Token",obj:b,secretField:"telegram.botToken",secretObj:b.botToken,placeholder:"bot123456:ABC..."},{id:"whatsapp",label:"WhatsApp Cloud API",credLabel:"Cloud API Token",obj:h,secretField:"whatsapp.accessToken",secretObj:h.accessToken,placeholder:"Enter Meta Cloud API Token (write-only)\u2026"},{id:"signal",label:"Signal REST Gateway",credLabel:"API Token",obj:S,secretField:"signal.apiToken",secretObj:S.apiToken,placeholder:"Bearer token (optional)"}].map(p=>`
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
                ${ye(p.credLabel,p.secretObj)}
                <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${p.id}">${p.secretObj?.configured?"Replace":"Set Key"}</button>
              </div>

              ${t===p.id?`
                <div class="s4-endpoint-drawer">
                  ${p.id==="whatsapp"?`<label class="s4-field"><span>Phone Number ID</span><input type="text" class="s4-input-mono" value="${c(h.phoneNumberId||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="whatsapp.phoneNumberId"></label>`:""}
                  ${p.id==="signal"?`
                    <div class="s4-tier-grid">
                      <label class="s4-field"><span>Signal API URL (HTTPS)</span><input type="url" class="s4-input-mono" value="${c(S.apiUrl||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.apiUrl"></label>
                      <label class="s4-field"><span>Sender Number</span><input type="tel" class="s4-input-mono" value="${c(S.senderNumber||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.senderNumber"></label>
                    </div>
                  `:""}
                  <div class="s4-secret-row"><label for="s4-secret-${p.id}">${c(p.credLabel)}</label>${ae(p.secretObj)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${p.id}" aria-label="${c(p.label)} ${c(p.credLabel)}" class="s4-input-mono ${r[`s4-secret-${p.id}`]?"field-invalid":""}" ${R(`s4-secret-${p.id}`,r[`s4-secret-${p.id}`])} placeholder="${c(p.placeholder)}" autocomplete="new-password">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="${p.secretField}" data-action-arg3="s4-secret-${p.id}" ${u(p.secretField)?"disabled":""}>${x(p.secretField)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="${p.secretField}" ${u(p.secretField)?"disabled":""}>${f(p.secretField)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${j(`s4-secret-${p.id}`,r[`s4-secret-${p.id}`])}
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
  `,T=`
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
  `;return W({push:y,gateways:v,drills:T},g)}function gt(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function Me({systemFeeds:e,catalog:t,expandedFeedConfigId:i=null,liveFeedStatus:a=null,testResults:n={},testingKeys:r=new Set,pendingMutations:g=new Set,fieldErrors:o={},subPage:d=null}){let l=e?.feeds||{},b=!!r?.has?.("feed:poll_all"),h=n?.["feed:poll_all"]||null,S=Q(h,{isTesting:b}),E=!!g?.has?.("save:feed:airnow.apiKey"),A=!!g?.has?.("clear:feed:airnow.apiKey"),x=E||A,f=v=>{let T=l[v.id]?.enabled!==!1,p=i===v.id,F=a?.[v.id],I=T&&v.id==="airnow"&&!e?.airnow?.apiKey?.configured,m=T&&F&&F.ok===!1,O=T?"Active":"Disabled",D=T?"ok":"off";if(I)O="Needs Config",D="warn";else if(m){let ke=typeof F.unreachableMins=="number"?` (${F.unreachableMins}m ago)`:"";O=`Error \xB7 ${F.error?String(F.error).slice(0,28):"Upstream"}${ke}`,D="error"}else T&&F?.lastCheck&&(O=`Active \xB7 ${Math.max(1,Math.round((Date.now()-Number(F.lastCheck))/6e4))}m ago`);let H=["s4-endpoint-card",T?"":"is-off",I?"is-needs-config":"",p?"is-expanded":""].filter(Boolean).join(" "),Y=!!e?.airnow?.apiKey?.configured,ne=p?`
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
              ${gt(e?.airnow?.apiKey)}
            </div>
            <div class="s4-secret-controls">
              <input type="password" id="s4-secret-airnow" aria-label="AirNow API Key" class="s4-input-mono ${o["s4-secret-airnow"]?"field-invalid":""}" ${R("s4-secret-airnow",o["s4-secret-airnow"])} placeholder="${Y?"Paste new API key to replace\u2026":"Enter AirNow API Key (write-only)\u2026"}" autocomplete="new-password">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow" ${x?"disabled":""}>${E?"Saving\u2026":Y?"Replace":"Save Key"}</button>
              ${Y?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" ${x?"disabled":""}>${A?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
            ${j("s4-secret-airnow",o["s4-secret-airnow"])}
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
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow-inline" ${x?"disabled":""}>${E?"Saving\u2026":"Save Key"}</button>
        </div>
        ${j("s4-secret-airnow-inline",o["s4-secret-airnow-inline"])}
      `:"",q=`feed:${v.id}`,B=!!r?.has?.(q),Qe=n?.[q]||null,Ge=Q(Qe,{isTesting:B,configureAction:v.requiresAdminConfig?"s4ToggleAdminFeedConfig":"",configureArg:v.id,configureLabel:"Configure"});return`
      <article class="${H}">
        <div class="s4-endpoint-head">
          <div class="s4-endpoint-head-left">
            <label class="switch-toggle" title="Toggle ${c(v.label)}">
              <input type="checkbox" aria-label="Enable ${c(v.label)} feed" ${T?"checked":""} data-change-action="s4ToggleAdminFeed" data-action-arg="${v.id}">
              <span class="switch-slider"></span>
            </label>
            ${Z(re(v.id),18)}
            <span class="s4-feed-name">${c(v.label)}</span>
            ${N({id:`admin-feed:${v.id}`,title:v.plainLabel||v.label,description:v.description||`${v.label} server-polled feed.`,helpText:ve(v)})}
            <span class="s4-status-pill ${D}">${c(O)}</span>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestAdminFeed" data-action-arg="${v.id}" ${B?"disabled":""}>${B?"Testing\u2026":"Test Connection"}</button>
            ${v.requiresAdminConfig?`<button type="button" class="s4-btn-secondary s4-btn-compact ${p?"s4-btn-active":""}" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="${v.id}">${p?"Configure \u25B4":"Configure \u25BE"}</button>`:""}
          </div>
        </div>
        ${Ge}
        ${z}
        ${ne}
      </article>
    `},u=(t||[]).map(f).join(""),w=`
      <div class="s4-card">
        <div class="s4-card-head">
          <h2>Feeds</h2>
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4ForcePollAllFeeds" ${b?"disabled":""}>${b?"Polling All Feeds\u2026":"Force Poll All Feeds"}</button>
        </div>
        <p class="s4-muted">
          Turning a feed off here stops it for everyone and marks it "Feed off" on their Alerts screen; their own rules are kept. Map-only layers (Rivers, NDBC, IEM, Flights) load in the browser when switched on.
        </p>
        ${S}
        <div class="s4-feed-list">${u}</div>
      </div>
  `,y=`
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
  `;return W({feeds:w,policy:y},d)}var s={loaded:!1,activeTab:"alerts",subPages:{alerts:"types",contacts:"app",feeds:"feeds",dispatchers:"push"},userAlerts:null,origUserAlerts:null,userContacts:null,origUserContacts:null,systemFeeds:null,origSystemFeeds:null,systemDispatchers:null,origSystemDispatchers:null,dispatcherAvailability:{},feedStatus:null,catalog:[],soundCatalog:[],search:"",filterLevel:"all",expandedFeedIds:new Set,narrowToggledIds:new Set,expandedFeedConfigId:null,expandedDispatcherId:null,dirtySlices:new Set,testResults:{},testingKeys:new Set,loadErrors:{feeds:null,dispatchers:null},retryingSlices:new Set,savingAll:!1,pendingMutations:new Set,fieldErrors:{},formError:""},Ue=new WeakSet,Re=Object.freeze({alerts:"Alerts",contacts:"Dispatch",feeds:"Feed Endpoints",dispatchers:"Dispatchers"});function Us(){return s.dirtySlices.size>0}function Is(){return Array.from(s.dirtySlices)}function _s(){return Array.from(s.dirtySlices).map(e=>Re[e]||e)}var $e=Object.freeze({alerts:[{id:"types",label:"Alert types"},{id:"levels",label:"Levels & sounds"},{id:"quiet",label:"Quiet hours & snooze"},{id:"allclear",label:"All-clear"}],contacts:[{id:"app",label:"Connected app"},{id:"places",label:"Monitored places"},{id:"methods",label:"Other contact methods"}],feeds:[{id:"feeds",label:"Feeds"},{id:"policy",label:"Outage limit & export"}],dispatchers:[{id:"push",label:"Mobile push"},{id:"gateways",label:"Email & messaging gateways"},{id:"drills",label:"Test drills"}]}),oe=Object.freeze({alerts:{scopeLabel:"Personal settings",saveLabel:"Save Alerts",railTitle:"Independent Saving",railNote:"Changes to Alerts save on their own without affecting Dispatch or System settings."},contacts:{scopeLabel:"Personal settings",saveLabel:"Save Dispatch",railTitle:"Personal Routing",railNote:"Controls where matching alerts are delivered outside the app."},feeds:{scopeLabel:"System settings",saveLabel:"Save Feed Endpoints",railTitle:"Protected Credentials",railNote:"Saved credentials are hidden and never shown again after saving."},dispatchers:{scopeLabel:"System settings",saveLabel:"Save Dispatchers",railTitle:"Outbound Security",railNote:"Only verified secure web addresses are allowed; private network links and redirects are blocked."}}),ie=Object.freeze({radar:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="12" x2="18.5" y2="5.5"/></svg>',alerts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',contacts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',feeds:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5" fill="currentColor"/></svg>',dispatchers:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><line x1="6.7" y1="7.3" x2="9.8" y2="9.8"/><line x1="17.3" y1="7.3" x2="14.2" y2="9.8"/><line x1="6.7" y1="16.7" x2="9.8" y2="14.2"/><line x1="17.3" y1="16.7" x2="14.2" y2="14.2"/></svg>'});function je(){return String(V.currentUser?.role||"").toLowerCase()==="admin"||!!V.currentUser?.isSysAdmin||!V.currentUser?.uid||V.currentUser?.uid==="system_admin"}function ft(e,t){let i=String(t).split("."),a=e;for(let n of i){if(!a||typeof a!="object")return;a=a[n]}return a}function C(e,t,i){let a=String(t).split("."),n=e;for(let r=0;r<a.length-1;r++)(!n[a[r]]||typeof n[a[r]]!="object")&&(n[a[r]]={}),n=n[a[r]];n[a[a.length-1]]=i}function _(e){return!!e&&typeof e=="object"&&!Array.isArray(e)}function K(e){return e===void 0?void 0:JSON.parse(JSON.stringify(e))}function we(e,t,{omitKeys:i=[]}={}){let a=new Set(i),n={},r=_(e)?e:{},g=_(t)?t:{};for(let[o,d]of Object.entries(g)){if(a.has(o))continue;if(!Object.hasOwn(r,o)){n[o]=K(d);continue}let l=r[o];if(Array.isArray(d)&&Array.isArray(l))JSON.stringify(l)!==JSON.stringify(d)&&(n[o]=K(d));else if(_(d)&&_(l)){let b=we(l,d);Object.keys(b).length>0&&(n[o]=b)}else l!==d&&(n[o]=K(d))}for(let o of Object.keys(r))a.has(o)||Object.hasOwn(g,o)||(n[o]=null);return n}function Se(e,t){if(!_(t))return Array.isArray(t)?K(t):t;let i=_(e)?K(e):{};for(let[a,n]of Object.entries(t))a==="__proto__"||a==="constructor"||a==="prototype"||(n===null?delete i[a]:_(n)?i[a]=Se(_(i[a])?i[a]:{},n):Array.isArray(n)?i[a]=K(n):i[a]=n);return i}function ht(e){let t=Number(e?.status||0);return t===404||t===405||t===501}async function Ke({endpoint:e,wrapKey:t=null,sliceKey:i,patch:a,omitPutKeys:n=[]}){let r=t?{[t]:a}:a;try{return await M(e,{method:"PATCH",body:JSON.stringify(r)})}catch(g){if(!ht(g))throw g;let o=await M(e,{method:"GET"}),d=i&&_(o?.[i])?o[i]:o||{},l=Se(d,a);for(let h of n)_(l)&&delete l[h];let b=t?{[t]:l}:l;return await M(e,{method:"PUT",body:JSON.stringify(b)})}}function He(){return s.feedStatus||s.systemFeeds?.feeds||{}}function ze(e){if(e<=0)return"";let t=s.savingAll?"disabled":"";return`
    <div class="s4-sticky-bar" role="status">
      <span><strong>${e}</strong> section${e>1?"s":""} modified</span>
      <div class="s4-row-actions-inline">
        <button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${t}>Discard</button>
        <button type="button" class="s4-btn-primary" data-click-action="s4SaveAll" ${t}>${s.savingAll?"Saving\u2026":"Save Changes"}</button>
      </div>
    </div>
  `}function Ve(e,t){let i=s.savingAll?"disabled":"";return`
    ${e>0?`<button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${i}>Discard</button>`:""}
    <button type="button" class="s4-btn-primary ${e>0?"is-dirty":""}" data-click-action="s4SaveAll" ${i}>
      ${e>0?'<span class="s4-dirty-dot" aria-hidden="true"></span>':""}${s.savingAll?"Saving\u2026":t.saveLabel}
    </button>
  `}function vt(){let e=[{key:"feeds",label:"Feed Endpoints",err:s.loadErrors.feeds},{key:"dispatchers",label:"Dispatchers",err:s.loadErrors.dispatchers}].filter(t=>!!t.err);return e.length===0?"":e.map(t=>{let i=s.retryingSlices.has(t.key);return`
        <div class="s4-banner-warn s4-load-error-banner" role="alert" data-s4-load-error="${t.key}">
          <span class="s4-load-error-copy">Unable to load ${c(t.label)}: ${c(t.err)}</span>
          <button type="button" class="s4-btn-secondary s4-btn-compact s4-banner-retry-btn" data-click-action="s4RetryLoadSlice" data-action-arg="${t.key}" ${i?"disabled":""}>${i?"Retrying\u2026":"Retry"}</button>
        </div>
      `}).join("")}function bt(){let e=document.getElementById("settings-4screen-root");if(!e)return!1;let t=s.dirtySlices.size,i=oe[s.activeTab]||oe.alerts,a=e.querySelector?.(".s4-header-actions");a&&(a.innerHTML=Ve(t,i));let n=e.querySelector?.(".s4-sticky-bar");if(t>0){let r=ze(t).trim();if(n){let g=n.querySelector?.("span");g&&(g.innerHTML=`<strong>${t}</strong> section${t>1?"s":""} modified`)}else typeof e.insertAdjacentHTML=="function"&&e.insertAdjacentHTML("beforeend",r)}else n&&typeof n.remove=="function"&&n.remove();return!0}var mt=["clickAction","changeAction","action","actionArg","actionArg2"].concat(["eventKey","lifecycleField","helpId","soundId"]);function Je(e,t){let i=r=>r.id||[r.tagName,...mt.map(g=>r.dataset?.[g]||"")].join("|"),a=document.activeElement,n=a&&a!==e&&e.contains?.(a)?i(a):null;t(),!(!n||e.contains(document.activeElement))&&Array.from(e.querySelectorAll("button, input, select, textarea")).find(r=>i(r)===n)?.focus({preventScroll:!0})}function qe(){let e=document.getElementById("settings-4screen-root"),t=e?.querySelector?.(".s4-feed-list");if(!t)return!1;let{html:i,filteredCount:a}=me({userAlerts:s.userAlerts,catalog:s.catalog,feedStatus:He(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds});Je(e,()=>{t.innerHTML=i});let n=e.querySelector?.("[data-s4-expand-all]");n&&(n.textContent=s.expandedFeedIds.size>0?"Collapse All":"Expand All");let r=e.querySelector?.("[data-s4-feed-count]");return r&&(r.textContent=String(a)),!0}function yt(e,t){let a=document.getElementById("settings-4screen-root")?.querySelector?.(`[data-s4-volume-label="${e}"]`);return a?(a.textContent=`Volume (${Math.round(Number(t)*100)}%)`,bt(),!0):!1}function de(e,t,i){let a=e==="feed"?s.systemFeeds:s.systemDispatchers,n=e==="feed"?s.origSystemFeeds:s.origSystemDispatchers;if(!(!t||typeof t!="object"))for(let r of i){let g=ft(t,r);if(g!==void 0&&(a&&C(a,r,JSON.parse(JSON.stringify(g))),n&&C(n,r,JSON.parse(JSON.stringify(g)))),e==="dispatcher"){let o=String(r).split(".")[0];o&&t[o]&&typeof t[o].configured=="boolean"&&(a&&C(a,`${o}.configured`,t[o].configured),n&&C(n,`${o}.configured`,t[o].configured))}}}function P(e){s.dirtySlices.add(e),$()}async function Ae({force:e=!1}={}){let t=document.getElementById("settings-4screen-root");if(t)try{let i=je(),a=async d=>{try{return{data:await M(d),error:null}}catch(l){return{data:null,error:String(l?.message||l||"Request failed")}}},[n,r,g,o]=await Promise.all([M("/api/me/alerts"),M("/api/me/contacts"),i?a("/api/admin/feeds"):Promise.resolve({data:null,error:null}),i?a("/api/admin/dispatchers"):Promise.resolve({data:null,error:null})]);(e||!s.dirtySlices.has("alerts")||!s.userAlerts)&&(s.userAlerts=n?.alerts||{},s.origUserAlerts=JSON.parse(JSON.stringify(s.userAlerts))),s.feedStatus=n?.feedStatus||null,s.catalog=Array.isArray(n?.feedCatalog)?n.feedCatalog:[],s.soundCatalog=Array.isArray(n?.soundCatalog)?n.soundCatalog:[],(e||!s.dirtySlices.has("contacts")||!s.userContacts)&&(s.userContacts=r?.contacts||{},s.origUserContacts=JSON.parse(JSON.stringify(s.userContacts))),s.dispatcherAvailability=r?.dispatcherAvailability||{},i?(s.loadErrors.feeds=g.error,g.data?.feeds&&(e||!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=g.data.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(g.data.feeds))),s.loadErrors.dispatchers=o.error,o.data?.dispatchers&&(e||!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=o.data.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(o.data.dispatchers)))):(s.loadErrors.feeds=null,s.loadErrors.dispatchers=null),e&&s.dirtySlices.clear(),s.loaded=!0,$()}catch(i){let a=document.createElement("div");a.className="s4-banner-warn",a.setAttribute?.("role","alert"),a.textContent=`Unable to load unified settings: ${String(i?.message||i)}`;let n=document.createElement("button");n.type="button",n.className="s4-btn-secondary s4-btn-compact s4-banner-retry-btn",n.textContent="Retry",n.addEventListener?.("click",()=>{n.disabled=!0,n.textContent="Retrying\u2026",Ae({force:e})}),a.appendChild(n),t.textContent="",t.appendChild(a)}}async function $t(e){if(e!=="feeds"&&e!=="dispatchers")return Ae();if(!s.retryingSlices.has(e)){s.retryingSlices.add(e),$();try{if(e==="feeds"){let t=await M("/api/admin/feeds");s.loadErrors.feeds=null,t?.feeds&&(!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=t.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(t.feeds))),k("Feed Endpoints loaded.")}else{let t=await M("/api/admin/dispatchers");s.loadErrors.dispatchers=null,t?.dispatchers&&(!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=t.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(t.dispatchers))),k("Dispatchers loaded.")}}catch(t){s.loadErrors[e]=String(t?.message||t||"Request failed"),k(`Failed to reload ${Re[e]||e}: ${s.loadErrors[e]}`)}finally{s.retryingSlices.delete(e),$()}}}var Ie=new WeakSet,ce=new WeakMap;function te(e,{restoreFocus:t=!1}={}){if(!e)return;let i=e.querySelector?.("#s4-help-popover"),a=ce.get(e)||null;i&&(i.hidden=!0,i.innerHTML=""),a&&(a.setAttribute("aria-expanded","false"),a.classList?.remove?.("is-active"),ce.delete(e),t&&typeof a.focus=="function"&&a.focus())}function _e(e,t){if(!e||!t)return;let i=t.querySelector?.("#s4-help-popover");if(!i)return;if((ce.get(t)||null)===e&&!i.hidden){te(t,{restoreFocus:!0});return}te(t,{restoreFocus:!1});let n=e.dataset?.helpTitle||"Alert Guide",r=e.dataset?.helpDesc||"",g=e.dataset?.helpExtra||"";i.innerHTML=`
    <div class="s4-help-popover-head">
      <span class="s4-help-popover-badge">Catalog Plain-Language Guide</span>
      <button type="button" class="s4-help-popover-close" data-action="s4-close-help" aria-label="Close guide">&times;</button>
    </div>
    <h4 class="s4-help-popover-title" id="s4-help-popover-title">${c(n)}</h4>
    <p class="s4-help-popover-desc">${c(r)}</p>
    ${g?`<div class="s4-help-popover-threshold"><span class="s4-help-popover-threshold-label">Threshold &amp; Details</span><span class="s4-help-popover-threshold-text">${c(g)}</span></div>`:""}
    <div class="s4-help-popover-footer">
      <span>Press Esc to close</span>
    </div>
  `,i.hidden=!1,e.setAttribute("aria-expanded","true"),e.classList?.add?.("is-active"),ce.set(t,e)}function wt(e){!e||Ie.has(e)||typeof e.addEventListener!="function"||(Ie.add(e),e.addEventListener("click",t=>{let i=t.target?.closest?.("[data-action]");if(!i||!e.contains(i)){let n=e.querySelector?.("#s4-help-popover");n&&!n.hidden&&!n.contains(t.target)&&te(e,{restoreFocus:!1});return}let a=i.dataset.action;a==="s4-preview-tone"?typeof window.s4PreviewTone=="function"&&window.s4PreviewTone(i.dataset.soundId):a==="s4-toggle-help"?(t.stopPropagation?.(),_e(i,e)):a==="s4-close-help"&&(t.stopPropagation?.(),te(e,{restoreFocus:!0}))}),e.addEventListener("keydown",t=>{if(t.key==="Escape"){let i=e.querySelector?.("#s4-help-popover");i&&!i.hidden&&(t.preventDefault?.(),te(e,{restoreFocus:!0}));return}if(t.key==="Enter"||t.key===" "){let i=t.target?.closest?.('[data-action="s4-toggle-help"]');i&&e.contains(i)&&(t.preventDefault?.(),_e(i,e))}}),typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("keydown",t=>{if(t.key!=="Escape")return;let i=e.querySelector?.("#s4-help-popover");i&&!i.hidden&&(t.preventDefault?.(),te(e,{restoreFocus:!0}))}),e.addEventListener("change",t=>{let i=t.target?.closest?.("[data-action]");if(!i||!e.contains(i))return;let a=i.dataset.action;a==="s4-update-threshold-bool"?We(i.dataset.thresholdPath,i.checked):a==="s4-update-lifecycle"?Pt(i.dataset.eventKey,i.dataset.lifecycleField,i.checked):a==="s4-set-event-override"&&Dt(i.dataset.eventKey,i.value)}))}var Be=null;function $(){let e=document.getElementById("settings-4screen-root");if(!e)return;if(wt(e),!s.loaded){e.innerHTML='<div class="s4-muted-note">Loading settings\u2026</div>';return}let t=je();!t&&(s.activeTab==="feeds"||s.activeTab==="dispatchers")&&(s.activeTab="alerts");let i=oe[s.activeTab]||oe.alerts,a=$e[s.activeTab]||$e.alerts,n=s.subPages[s.activeTab],r=[{id:"alerts",label:"Alerts",shortLabel:"Alerts",icon:ie.alerts},{id:"contacts",label:"Dispatch",shortLabel:"Dispatch",icon:ie.contacts}],g=t?[{id:"feeds",label:"Feed Endpoints",shortLabel:"Feeds",icon:ie.feeds},{id:"dispatchers",label:"Dispatchers",shortLabel:"Dispatchers",icon:ie.dispatchers}]:[],o=[...r,...g],d="";s.activeTab==="alerts"?d=Le({userAlerts:s.userAlerts,catalog:s.catalog,soundCatalog:s.soundCatalog,feedStatus:He(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds,subPage:n}):s.activeTab==="contacts"?d=Ne({userContacts:s.userContacts,dispatcherAvailability:s.dispatcherAvailability,isAdmin:t,displayRollup:s.userAlerts?.displayRollup!==!1,testResults:s.testResults,testingKeys:s.testingKeys,subPage:n}):s.activeTab==="feeds"?d=Me({systemFeeds:s.systemFeeds,catalog:s.catalog,expandedFeedConfigId:s.expandedFeedConfigId,liveFeedStatus:V.currentFeedStatus?.feeds||null,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:n}):s.activeTab==="dispatchers"&&(d=Oe({systemDispatchers:s.systemDispatchers,expandedDispatcherId:s.expandedDispatcherId,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:n}));let l=t?vt():"",b=s.formError?`<div id="s4-save-error-summary" class="form-error-summary" role="alert"><div class="form-error-summary-title">Unable to save settings</div><div>${c(s.formError)}</div></div>`:"",h=s.dirtySlices.size,S=ze(h),E=y=>`
    <div class="${y}">
      ${a.map(v=>`<button type="button" class="s4-subnav-item ${v.id===n?"active":""}" ${v.id===n?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${s.activeTab}" data-action-arg2="${v.id}">${c(v.label)}</button>`).join("")}
    </div>
  `,A=y=>`
    <button type="button" class="s4-nav-item ${s.activeTab===y.id?"active":""}" ${s.activeTab===y.id?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${y.id}">
      <span class="s4-nav-icon">${y.icon}</span>
      <span class="s4-nav-label">${y.label}</span>
    </button>
    ${s.activeTab===y.id?E("s4-subnav"):""}
  `,x=`${s.activeTab}/${n}`,f=e.closest?.(".view-panel"),u=x===Be?f?.scrollTop:0;Be=x;let w=`
    <div class="s4-workspace">
      <header class="s4-header">
        <div class="s4-header-brand">
          <span class="s4-brand-icon">${ie.radar}</span>
          <h1 class="s4-header-title">Settings</h1>
          <span class="s4-scope-label">${i.scopeLabel}</span>
        </div>
        <div class="s4-header-actions">
          ${Ve(h,i)}
        </div>
      </header>

      <div class="s4-mobile-switcher" role="tablist" aria-label="Settings sections" data-tab-count="${o.length}">
        ${o.map(y=>`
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
            ${r.map(A).join("")}
          </div>
          ${g.length>0?`
            <div class="s4-nav-group">
              <div class="s4-nav-group-title">Admin / System</div>
              ${g.map(A).join("")}
            </div>
          `:""}
          <div class="s4-rail-info">
            <div class="s4-rail-info-title">${i.railTitle}</div>
            <p class="s4-rail-info-note">${i.railNote}</p>
          </div>
        </aside>
        <div class="s4-main">${l}${b}${d}</div>
      </div>
      <div id="s4-help-popover" class="s4-help-popover" role="dialog" aria-labelledby="s4-help-popover-title" aria-modal="false" hidden></div>
    </div>
    ${S}
  `;Je(e,()=>{e.innerHTML=w}),!Ue.has(e)&&typeof e.addEventListener=="function"&&(Ue.add(e),e.addEventListener("input",y=>{let v=y?.target;if(v?.id&&s.fieldErrors[v.id]&&(delete s.fieldErrors[v.id],ge(v)),s.formError){s.formError="";let T=document.getElementById("s4-save-error-summary");T&&typeof T.remove=="function"&&T.remove()}})),f&&(f.scrollTop=u)}function Bs(e){e&&(delete s.fieldErrors[e],ge(document.getElementById(e)))}function St(e,t=null){s.activeTab=e,$e[e]?.some(i=>i.id===t)&&(s.subPages[e]=t),s.fieldErrors={},s.formError="",$()}function At(e){s.search=String(e||""),s.narrowToggledIds.clear(),qe()||$()}function kt(e){s.filterLevel=String(e||"all"),s.narrowToggledIds.clear(),$()}function Tt(e){if(!e)return;let t=s.search.trim()||s.filterLevel!=="all"?s.narrowToggledIds:s.expandedFeedIds;t.delete(e)||t.add(e),qe()||$()}function Ct(){if(s.expandedFeedIds.size>0)s.expandedFeedIds.clear();else for(let e of s.catalog||[]){s.expandedFeedIds.add(e.id);for(let t of e.categories||[])s.expandedFeedIds.add(`cat:${t.id}`)}$()}function xt(e,t){C(s.userAlerts,`feeds.${e}.enabled`,!!t),P("alerts")}function Et(e,t){if(!t||t==="mixed")return;let i=(s.catalog||[]).find(n=>n.id===e),a=Array.isArray(i?.categories)&&i.categories.length>0?i.categories:null;if(a){for(let n of a)n?.id&&C(s.userAlerts,`mobileAlertProfile.categoryDefaults.${n.id}`,t);a.length>1&&s.userAlerts?.mobileAlertProfile?.categoryDefaults?.[e]!==void 0&&delete s.userAlerts.mobileAlertProfile.categoryDefaults[e]}else C(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t);P("alerts")}function Ft(e,t){!e||!t||(C(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t),P("alerts"))}function Dt(e,t){s.userAlerts.mobileAlertProfile||(s.userAlerts.mobileAlertProfile={}),s.userAlerts.mobileAlertProfile.eventOverrides||(s.userAlerts.mobileAlertProfile.eventOverrides={}),t?s.userAlerts.mobileAlertProfile.eventOverrides[e]=t:delete s.userAlerts.mobileAlertProfile.eventOverrides[e],P("alerts")}function We(e,t){C(s.userAlerts,e,t),P("alerts")}function Pt(e,t,i){C(s.userAlerts,`notificationRules.${e}.${t}`,!!i),P("alerts")}function Lt(e,t,i){if(C(s.userAlerts,`mobileAlertProfile.tiers.${e}.${t}`,i),t==="overrideVolume"){s.dirtySlices.add("alerts"),yt(e,i)||$();return}P("alerts")}function Nt(e,t){s.userAlerts[e]=t,P("alerts")}function Ot(e,t){C(s.userAlerts,`quietHours.${e}`,t),P("alerts")}function Mt(e,t){let i=new Set(s.userAlerts?.quietHours?.bypassLevels||["critical"]);t?i.add(e):i.delete(e),C(s.userAlerts,"quietHours.bypassLevels",Array.from(i)),P("alerts")}function Ut(e){let t=Number(e||0);C(s.userAlerts,"snooze.untilIso",t>0?new Date(Date.now()+t*36e5).toISOString():null),P("alerts")}function It(e,t){C(s.userAlerts,`allClear.${e}`,t),P("alerts")}function _t(e,t){C(s.userAlerts,`allClear.perLevel.${e}`,t),P("alerts")}function Bt(e){let t=be[e];t&&(C(s.userAlerts,"quietHours.bypassLevels",[...t.bypassLevels]),C(s.userAlerts,"allClear.defaultLevel",t.allClearDefault),C(s.userAlerts,"mobileAlertProfile.categoryDefaults",{...t.categoryDefaults}),k(`Applied "${t.label}" preset (unsaved).`),P("alerts"))}function Rt(e,t,i){C(s.userContacts,`${e}.${t}`,i),P("contacts")}function jt(e,t,i){let a=new Set(s.userContacts?.[e]?.levels||[]);i?a.add(t):a.delete(t),C(s.userContacts,`${e}.levels`,Array.from(a)),P("contacts")}function G(e,t=null,i=Date.now()){let a=t?.details&&typeof t.details=="object"?t.details:null,n=e&&typeof e=="object"?e:a||{},r=t?!1:n.success!==!1,g=Number.isFinite(Number(n.latencyMs))?Math.max(0,Math.round(Number(n.latencyMs))):Math.max(0,Date.now()-i);return{success:r,status:n.status||(r?"ok":"error"),latencyMs:g,checkedAt:n.checkedAt||new Date().toISOString(),message:n.message||(t?t.message:"")||(r?"Verified.":"Test failed."),error:n.error||(t?t.message:null)}}async function Kt(e){let t=`contact:${e}`,i=Date.now();s.testingKeys.add(t),$();try{let a=await M(`/api/me/contacts/${e}/test`,{method:"POST"}),n=G(a,null,i);s.testResults[t]=n,k(n.message||`Test triggered for ${e}.`)}catch(a){let n=G(null,a,i);s.testResults[t]=n,k(`Test failed: ${n.message}`)}finally{s.testingKeys.delete(t),$()}}async function Ht(e){let t=s.userContacts?.devices?.[Number(e)];if(!t?.token)return;let i=t.deviceName||"Connected Device",a=await Ce({title:"Rename Device",message:`Registered as "${i}". Leave the name empty to show that instead.`,defaultValue:t.name||"",placeholder:i,inputLabel:"Device name",confirmLabel:"Rename",validate:n=>String(n||"").trim().length>64?"Use 64 characters or fewer.":null});if(!(typeof a!="string"||a.trim()===(t.name||"")))try{let n=await M(`/api/devices/${encodeURIComponent(t.token)}`,{method:"PATCH",body:JSON.stringify({name:a})});for(let r of[s.userContacts,s.origUserContacts]){let g=r?.devices?.find(o=>o.token===t.token);g&&(n?.device?.name?g.name=n.device.name:delete g.name)}k(`Device renamed to "${n?.device?.name||i}".`),$()}catch(n){k(`Could not rename the device: ${n.message}`)}}function zt(e,t){C(s.systemFeeds,`feeds.${e}.enabled`,!!t),P("feeds")}function Vt(e){s.expandedFeedConfigId=s.expandedFeedConfigId===e?null:e,$()}function Jt(e,t){C(s.systemFeeds,e,t),P("feeds")}async function qt(e){let t=`feed:${e}`,i=Date.now();s.testingKeys.add(t),$();try{let a=await M(`/api/admin/feeds/${e}/test`,{method:"POST"}),n=G(a,null,i);s.testResults[t]=n,k(n.message||`${e.toUpperCase()} verified.`)}catch(a){let n=G(null,a,i);s.testResults[t]=n,k(`Feed test failed: ${n.message}`)}finally{s.testingKeys.delete(t),$()}}async function Wt(){let e="feed:poll_all";if(s.testingKeys.has(e))return!1;let t=Date.now();s.testingKeys.add(e),$();try{let i=await M("/api/admin/feeds/poll",{method:"POST"});i?.feedStatus&&(V.currentFeedStatus=i.feedStatus,window.renderFeedStatusBar?.(V.currentFeedStatus));let a=i?.feedStatus?.activeFeeds,n=i?.feedStatus?.totalFeeds,r=typeof a=="number"&&typeof n=="number"?`All feeds polled (${a}/${n} operational).`:"All feeds polled.";return s.testResults[e]={success:!0,status:"ok",latencyMs:Date.now()-t,checkedAt:i?.polledAt||new Date().toISOString(),message:r,error:null},k(r),typeof window<"u"&&typeof window.loadActiveAlerts=="function"&&Promise.resolve(window.loadActiveAlerts()).catch(()=>{}),!0}catch(i){let a=Number(i?.details?.retryAfter),n=i?.status===429&&Number.isFinite(a)&&a>0,r=G(null,i,t);return n&&(r.message=i?.details?.error==="sweep_in_progress"?`A feed check is running or about to start. Try again in ${a}s.`:`Rate limited \u2014 wait ${a}s before forcing another poll.`),s.testResults[e]=r,k(`Force poll failed: ${r.message}`,"error"),!1}finally{s.testingKeys.delete(e),$()}}function Qt(e){s.expandedDispatcherId=s.expandedDispatcherId===e?null:e,$()}function Gt(e,t){C(s.systemDispatchers,e,t),P("dispatchers")}async function Yt(e){let t=`dispatcher:${e}`,i=Date.now();s.testingKeys.add(t),$();try{let a=await M(`/api/admin/dispatchers/${e}/test`,{method:"POST"}),n=G(a,null,i);s.testResults[t]=n,k(n.message||`${e} gateway ready.`)}catch(a){let n=G(null,a,i);s.testResults[t]=n,k(`Dispatcher test failed: ${n.message}`)}finally{s.testingKeys.delete(t),$()}}async function Zt(e,t,i){let a=`save:${e}:${t}`,n=`clear:${e}:${t}`;if(s.pendingMutations.has(a)||s.pendingMutations.has(n))return;let r=document.getElementById(i),g=r?.value?.trim();if(!g){s.fieldErrors[i]="Enter or paste a credential value before saving.",$(),document.getElementById(i)?.focus?.();return}delete s.fieldErrors[i];let o={};C(o,t,{value:g}),s.pendingMutations.add(a),$();let d=!1;try{let b=await M(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(o)}),h=e==="feed"?b?.feeds:b?.dispatchers;de(e,h,[t]),r&&(r.value=""),k("Credential saved securely (write-only).")}catch(l){d=!0;let b=`Failed to save credential: ${l.message}. Check the value and try again.`;s.fieldErrors[i]=b,k(`Failed to save credential: ${l.message}`)}finally{s.pendingMutations.delete(a),$(),d&&document.getElementById(i)?.focus?.()}}var Xt=Object.freeze({"push.serviceAccount":"Mobile Push Service Account JSON","email.resendKey":"Resend API Key","email.sendgridKey":"SendGrid API Key","email.postmarkKey":"Postmark API Key","telegram.botToken":"Telegram Bot Token","whatsapp.accessToken":"WhatsApp Cloud API Token","signal.apiToken":"Signal API Token","airnow.apiKey":"AirNow API Key"});async function es(){let e="save:dispatcher:email.ses";if(s.pendingMutations.has(e))return;let t=document.getElementById("s4-secret-ses-key"),i=document.getElementById("s4-secret-ses-sec"),a=t?.value?.trim(),n=i?.value?.trim();if(!a&&!n){let d="Enter an AWS Access Key ID or Secret Access Key before saving.";s.fieldErrors["s4-secret-ses-key"]=d,s.fieldErrors["s4-secret-ses-sec"]=d,$(),document.getElementById("s4-secret-ses-key")?.focus?.();return}delete s.fieldErrors["s4-secret-ses-key"],delete s.fieldErrors["s4-secret-ses-sec"];let r={},g=[];a&&(r.sesKeyId={value:a},g.push("email.sesKeyId")),n&&(r.sesSecret={value:n},g.push("email.sesSecret")),s.pendingMutations.add(e),$();let o="";try{let d=await Ke({endpoint:"/api/admin/dispatchers",sliceKey:"dispatchers",patch:{email:r}});de("dispatcher",d?.dispatchers,g),t&&a&&(t.value=""),i&&n&&(i.value=""),k("SES credentials saved securely (write-only).")}catch(d){let l=`Failed to save SES credentials: ${d.message}. Check the AWS credentials and try again.`;a&&(s.fieldErrors["s4-secret-ses-key"]=l,o="s4-secret-ses-key"),n&&(s.fieldErrors["s4-secret-ses-sec"]=l,o||(o="s4-secret-ses-sec")),k(`Failed to save SES credentials: ${d.message}`)}finally{s.pendingMutations.delete(e),$(),o&&document.getElementById(o)?.focus?.()}}async function Rs(e,t=[]){let i={},a=[],n=[],r=[];for(let d of t||[]){if(!d?.fieldPath||!d?.inputId)continue;let l=document.getElementById(d.inputId),b=l?.value?.trim();b&&(C(i,d.fieldPath,{value:b}),a.push(l),n.push(d.inputId),r.push(d.fieldPath))}if(r.length===0){let d=(t||[]).map(l=>l?.inputId).filter(Boolean);for(let l of d)s.fieldErrors[l]="Enter or paste a credential value before saving.";$(),d[0]&&document.getElementById(d[0])?.focus?.();return}let g=r.map(d=>`save:${e}:${d}`);if(g.some(d=>s.pendingMutations.has(d))||r.some(d=>s.pendingMutations.has(`clear:${e}:${d}`)))return;for(let d of t||[])d?.inputId&&delete s.fieldErrors[d.inputId];for(let d of g)s.pendingMutations.add(d);$();let o=!1;try{let l=await M(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(i)}),b=e==="feed"?l?.feeds:l?.dispatchers;de(e,b,r);for(let h of a)h&&(h.value="");k("Credentials saved securely (write-only).")}catch(d){o=!0;let l=`Failed to save credentials: ${d.message}. Check the values and try again.`;for(let b of n)s.fieldErrors[b]=l;k(`Failed to save credentials: ${d.message}`)}finally{for(let d of g)s.pendingMutations.delete(d);$(),o&&n[0]&&document.getElementById(n[0])?.focus?.()}}async function ts(e,t){let i=`save:${e}:${t}`,a=`clear:${e}:${t}`;if(s.pendingMutations.has(i)||s.pendingMutations.has(a))return!1;let n=Xt[t]||"Saved Credential",r=e==="feed"?"feed polling":"live alert delivery";if(!await ue({title:`Clear ${n}`,message:`Remove the saved ${n}? Write-only credentials cannot be recovered after clearing, and ${r} may stop until a new key is saved.`,confirmLabel:"Clear Credential",cancelLabel:"Cancel",danger:!0})||s.pendingMutations.has(i)||s.pendingMutations.has(a))return!1;let o={};C(o,t,{clear:!0}),s.pendingMutations.add(a),$();try{let l=await M(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(o)}),b=e==="feed"?l?.feeds:l?.dispatchers;return de(e,b,[t]),k("Saved credential cleared."),!0}catch(d){return k(`Failed to clear credential: ${d.message}`),!1}finally{s.pendingMutations.delete(a),$()}}function ss(){s.savingAll||(s.origUserAlerts&&(s.userAlerts=JSON.parse(JSON.stringify(s.origUserAlerts))),s.origUserContacts&&(s.userContacts=JSON.parse(JSON.stringify(s.origUserContacts))),s.origSystemFeeds&&(s.systemFeeds=JSON.parse(JSON.stringify(s.origSystemFeeds))),s.origSystemDispatchers&&(s.systemDispatchers=JSON.parse(JSON.stringify(s.origSystemDispatchers))),s.dirtySlices.clear(),s.fieldErrors={},s.formError="",k("Discarded unsaved changes."),$())}async function as(){if(s.savingAll)return!1;s.savingAll=!0,s.formError="",$();try{let e=[{slice:"alerts",key:"userAlerts",origKey:"origUserAlerts",endpoint:"/api/me/alerts",wrapKey:"alerts",sliceKey:"alerts"},{slice:"contacts",key:"userContacts",origKey:"origUserContacts",endpoint:"/api/me/contacts",wrapKey:"contacts",sliceKey:"contacts",omitKeys:["devices"]},{slice:"feeds",key:"systemFeeds",origKey:"origSystemFeeds",endpoint:"/api/admin/feeds",sliceKey:"feeds",omitKeys:["auth"]},{slice:"dispatchers",key:"systemDispatchers",origKey:"origSystemDispatchers",endpoint:"/api/admin/dispatchers",sliceKey:"dispatchers"}].filter(a=>s.dirtySlices.has(a.slice)),i=(await Promise.allSettled(e.map(async a=>{let n=a.omitKeys||[],r=K(s[a.key]||{}),g=we(s[a.origKey]||{},r,{omitKeys:n});if(Object.keys(g).length>0){let o=await Ke({...a,patch:g,omitPutKeys:n}),d=we(r,s[a.key]||{},{omitKeys:n}),l=_(o?.[a.sliceKey])?o[a.sliceKey]:r;if(s[a.origKey]=K(l),s[a.key]=Se(l,d),o?.dispatcherAvailability&&(s.dispatcherAvailability=K(o.dispatcherAvailability)),Object.keys(d).length>0)return}s.dirtySlices.delete(a.slice)}))).find(a=>a.status==="rejected");if(i)throw i.reason;return s.savingAll=!1,e.some(a=>a.slice==="feeds"||a.slice==="dispatchers")?await Ae():$(),k("Settings saved."),!0}catch(e){return s.formError=`Save failed: ${e.message}. Review your settings and try again.`,k(`Save failed: ${e.message}`,"error"),!1}finally{s.savingAll&&(s.savingAll=!1,$())}}async function is(){return s.dirtySlices.size>0&&!await ue({title:"Unsaved Settings Changes",message:"You have unsaved changes in Settings. Leave without saving and open the Users tab?",confirmLabel:"Leave Without Saving",cancelLabel:"Stay Here",danger:!0})?!1:(window.activateTab?.("view-users",!0),!0)}typeof window<"u"&&typeof window.addEventListener=="function"&&window.addEventListener("beforeunload",e=>{s.dirtySlices.size>0&&(e.preventDefault(),e.returnValue="")});typeof window<"u"&&(window.s4SwitchTab=St,window.s4SetSearch=At,window.s4SetFilter=kt,window.s4ToggleExpandFeed=Tt,window.s4ToggleAllFeeds=Ct,window.s4ToggleUserFeed=xt,window.s4SetFeedDefaultLevel=Et,window.s4SetCategoryDefaultLevel=Ft,window.s4UpdateThreshold=We,window.s4UpdateTierField=Lt,window.s4UpdateSimpleField=Nt,window.s4UpdateQuietHours=Ot,window.s4ToggleQuietBypass=Mt,window.s4SetSnooze=Ut,window.s4UpdateAllClear=It,window.s4UpdateAllClearPerLevel=_t,window.s4ApplyPosturePreset=Bt,window.s4PreviewTone=De,window.s4UpdateContactField=Rt,window.s4ToggleContactLevel=jt,window.s4TestContactMethod=Kt,window.s4RenameDevice=Ht,window.s4ToggleAdminFeed=zt,window.s4ToggleAdminFeedConfig=Vt,window.s4UpdateAdminFeedField=Jt,window.s4TestAdminFeed=qt,window.s4ForcePollAllFeeds=Wt,window.s4ToggleDispatcherConfig=Qt,window.s4UpdateDispatcherField=Gt,window.s4TestDispatcher=Yt,window.s4SaveSecret=Zt,window.s4SaveSesSecrets=es,window.s4ClearSecret=ts,window.s4DiscardAll=ss,window.s4SaveAll=as,window.s4RetryLoadSlice=$t,window.s4OpenUsersAccessPolicy=is);export{Se as applyJsonMergePatch,wt as bindSettings4ScreenDelegation,te as closeSettingsHelpPopover,we as computeSparseDiff,_s as getDirtySettingsLabels,Is as getDirtySettingsSlices,Us as hasUnsavedSettingsChanges,Ae as load4ScreenSettings,_e as openSettingsHelpPopover,$ as render4ScreenSettings,Bt as s4ApplyPosturePreset,Bs as s4ClearFieldError,ts as s4ClearSecret,ss as s4DiscardAll,Wt as s4ForcePollAllFeeds,is as s4OpenUsersAccessPolicy,Ht as s4RenameDevice,$t as s4RetryLoadSlice,as as s4SaveAll,Zt as s4SaveSecret,Rs as s4SaveSecretBatch,es as s4SaveSesSecrets,Ft as s4SetCategoryDefaultLevel,Dt as s4SetEventOverride,Et as s4SetFeedDefaultLevel,kt as s4SetFilter,At as s4SetSearch,Ut as s4SetSnooze,St as s4SwitchTab,qt as s4TestAdminFeed,Kt as s4TestContactMethod,Yt as s4TestDispatcher,zt as s4ToggleAdminFeed,Vt as s4ToggleAdminFeedConfig,Ct as s4ToggleAllFeeds,jt as s4ToggleContactLevel,Qt as s4ToggleDispatcherConfig,Tt as s4ToggleExpandFeed,Mt as s4ToggleQuietBypass,xt as s4ToggleUserFeed,Jt as s4UpdateAdminFeedField,It as s4UpdateAllClear,_t as s4UpdateAllClearPerLevel,Rt as s4UpdateContactField,Gt as s4UpdateDispatcherField,Pt as s4UpdateLifecycleRule,Ot as s4UpdateQuietHours,Nt as s4UpdateSimpleField,We as s4UpdateThreshold,Lt as s4UpdateTierField};
