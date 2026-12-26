// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{a as de,b as C}from"./chunk-PBTIF2V2.js";import{W as L,a as H,p as o,r as $}from"./chunk-CV5OMANZ.js";var A=Object.freeze({critical:{label:C.critical.label,color:C.critical.color,cls:C.critical.settingsCls},urgent:{label:C.urgent.label,color:C.urgent.color,cls:C.urgent.settingsCls},standard:{label:C.standard.label,color:C.standard.color,cls:C.standard.settingsCls},subtle:{label:C.subtle.label,color:C.subtle.color,cls:C.subtle.settingsCls},off:{label:"Off",color:"var(--urgency-off)",cls:"s4-lvl-off"}}),J=[...de],Pe=Object.freeze([{id:"eas_attention",label:"Attention Tone"},{id:"klaxon_pulse",label:"Pulsing Tone"},{id:"high_low_siren",label:"High-Low Tone"},{id:"classic_bell",label:"Classic Bell"},{id:"urgent_triad",label:"Ascending Triad"},{id:"double_ping",label:"Double Ping"},{id:"radar_blip",label:"Radar Ping"},{id:"soft_chime",label:"Soft Chime"},{id:"none",label:"Silent (No Sound)"}]);function D({id:e,title:t,description:s,helpText:i=""}){return!t||!s?"":`<button type="button" class="s4-help-trigger" data-action="s4-toggle-help" data-help-id="${o(e||t)}" data-help-title="${o(t)}" data-help-desc="${o(s)}" data-help-extra="${o(i)}" aria-expanded="false" aria-controls="s4-help-popover" aria-label="Help: ${o(t)}">i</button>`}var pe=Object.freeze({nws:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',spc:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',wpc:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.2A4.5 4.5 0 0 0 17.5 8h-1.8A7 7 0 1 0 4 14.9"/><path d="M8 19v2"/><path d="M12 17v4"/><path d="M16 19v2"/></svg>',usgs:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',nifc:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',nhc:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2a10 10 0 0 1 9.5 6.8"/><path d="M12 22a10 10 0 0 1-9.5-6.8"/></svg>',tsunami:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 16c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 11c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/></svg>',airnow:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.59 4.59A2 2 0 1 1 11 8H2"/><path d="M12.59 19.41A2 2 0 1 0 14 16H2"/><path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2"/></svg>',space:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/></svg>',ipaws:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',gdelt:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'}),ie=Object.freeze({critical_24x7:{label:"High-Alert (24/7)",bypassLevels:["critical","urgent"],allClearDefault:"standard",categoryDefaults:{nws_severe:"critical",nws_tropical:"critical",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"urgent",nws_marine_other:"standard",spc:"standard",wpc:"standard",usgs:"urgent",nifc:"urgent",nhc:"critical",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical",gdelt:"subtle"}},balanced:{label:"Balanced",bypassLevels:["critical"],allClearDefault:"subtle",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"standard",nws_marine_other:"subtle",spc:"subtle",wpc:"subtle",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical",gdelt:"subtle"}},emergency_only:{label:"Critical Only",bypassLevels:["critical"],allClearDefault:"off",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"standard",nws_winter:"off",nws_fire_wind:"off",nws_marine_other:"off",spc:"off",wpc:"off",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"off",space:"off",ipaws:"critical",gdelt:"off"}}}),_=null;function ve(e="double_ping"){if(e==="none"){$("Notice level is silent (no audio preview).");return}try{let t=window.AudioContext||window.webkitAudioContext;if(!t)return;_||(_=new t);let s=_.createOscillator(),i=_.createGain();s.connect(i),i.connect(_.destination);let n={eas_attention:[853,"square",.35],klaxon_pulse:[660,"sawtooth",.3],high_low_siren:[740,"triangle",.3],classic_bell:[980,"sine",.25],urgent_triad:[660,"triangle",.25],double_ping:[523,"sine",.2],radar_blip:[784,"sine",.18],soft_chime:[440,"sine",.16]},[c,r,p]=n[e]||[523,"sine",.2];s.type=r,s.frequency.value=c,i.gain.setValueAtTime(.08,_.currentTime),i.gain.exponentialRampToValueAtTime(.001,_.currentTime+p),s.start(),s.stop(_.currentTime+p)}catch{$("Audio preview unavailable in this browser.")}}function Me(e={}){let t=(p,d)=>{let g=String(p||d).match(/^(\d{1,2}):(\d{2})$/);return g?Math.min(100,Math.max(0,(Number(g[1])*60+Number(g[2]))/1440*100)):0},s=e.enabled!==!1,i=t(e.startTime,"20:00"),n=t(e.endTime,"08:00");return`
    <div class="s4-qh-track" aria-label="24-hour quiet hours timeline">
      ${(s?i>n?[[i,100-i],[0,n]]:[[i,Math.max(0,n-i)]]:[]).map(([p,d])=>`<div class="s4-qh-band" style="left:${p.toFixed(2)}%;width:${d.toFixed(2)}%;"></div>`).join("")}
    </div>
    <div class="s4-qh-axis">
      <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span>
    </div>
  `}var se=Object.freeze([{value:"America/New_York",label:"America/New_York (ET)"},{value:"America/Chicago",label:"America/Chicago (CT)"},{value:"America/Denver",label:"America/Denver (MT)"},{value:"America/Phoenix",label:"America/Phoenix (MST)"},{value:"America/Los_Angeles",label:"America/Los_Angeles (PT)"},{value:"America/Anchorage",label:"America/Anchorage (AKT)"},{value:"America/Adak",label:"America/Adak (HST/HDT)"},{value:"Pacific/Honolulu",label:"Pacific/Honolulu (HST)"},{value:"America/Puerto_Rico",label:"America/Puerto_Rico (AST)"},{value:"UTC",label:"UTC"},{value:"Europe/London",label:"Europe/London (GMT/BST)"},{value:"Europe/Berlin",label:"Europe/Berlin (CET)"},{value:"Asia/Tokyo",label:"Asia/Tokyo (JST)"},{value:"Australia/Sydney",label:"Australia/Sydney (AET)"}]);function ae(e,t,s={}){let i=e?.id||t.id;return s?.[i]?s[i]:i==="wpc"&&s?.wpc_ero?s.wpc_ero:e?.defaultLevel||t.defaultLevel||"standard"}function ue(e,t={}){let s=Array.isArray(e.categories)&&e.categories.length>0?e.categories:null;if(!s){let c=t?.[e.id]||(e.id==="wpc"?t?.wpc_ero:null)||e.defaultLevel||"standard";return{level:c,isMixed:!1,categoryLevels:[c]}}let i=s.map(c=>ae(c,e,t));return new Set(i).size>1?{level:"mixed",isMixed:!0,categoryLevels:i}:{level:i[0],isMixed:!1,categoryLevels:i}}function Ne(e){let t=new Set;for(let s of e.categories||[])for(let i of s.events||[])i?.key&&t.add(i.key);return t}function he(e,t={}){let s=Ne(e),i=Object.entries(t||{});return s.size>0?i.filter(([n])=>s.has(n)?!0:e.id==="wpc"&&n.startsWith("wpc_ero:")?s.has(`wpc:${n.slice(8)}`):!1):i.filter(([n])=>n.startsWith(`${e.id}:`))}function ne({userAlerts:e,catalog:t,feedStatus:s,search:i="",filterLevel:n="all",expandedFeedId:c=null,expandedFeedIds:r=null}){let p=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},d=i.trim().toLowerCase(),g=r instanceof Set?r:c?new Set([c]):new Set,b=(t||[]).filter(l=>{let{categoryLevels:S}=ue(l,p.categoryDefaults),x=he(l,p.eventOverrides);return!d||l.label.toLowerCase().includes(d)||l.id.toLowerCase().includes(d)||(l.categories||[]).some(F=>F.label&&F.label.toLowerCase().includes(d)||(F.events||[]).some(O=>O.label.toLowerCase().includes(d)))?n==="all"?!0:n==="customized"?x.length>0:S.includes(n)||x.some(([,F])=>F===n):!1}),f=(t||[]).filter(l=>e?.feeds?.[l.id]?.enabled!==!1&&s?.[l.id]?.enabled!==!1).length;return{html:b.map((l,S)=>{let x=s?.[l.id]?.enabled===!1,N=e?.feeds?.[l.id]?.enabled!==!1,{level:F,isMixed:O}=ue(l,p.categoryDefaults),j=O?{label:"Mixed",cls:"s4-lvl-mixed"}:A[F]||A.standard,M=g.has(l.id),U=he(l,p.eventOverrides).length,V=pe[l.id]||pe.nws,u=(l.thresholds||[]).length>0,T=(l.categories||[]).some(v=>(v.events||[]).length>0),q=(l.categories||[]).length>1?`
          <div class="s4-subcat-box">
            <div class="s4-subhead">Subcategory Defaults</div>
            <div class="s4-subcat-grid">
              ${l.categories.map(v=>{let B=ae(v,l,p.categoryDefaults),y=A[B]||A.standard;return`
                    <div class="s4-subcat-row">
                      <span class="s4-subcat-name">${o(v.label)}</span>
                      <select class="s4-level-select ${y.cls}" aria-label="Default level for ${o(v.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${o(v.id)}">
                        ${["critical","urgent","standard","subtle","off"].map(E=>`<option value="${E}" ${B===E?"selected":""}>${A[E].label}</option>`).join("")}
                      </select>
                    </div>
                  `}).join("")}
            </div>
          </div>
        `:"",Ce=u?`
          <div class="s4-feed-col">
            <div class="s4-subhead">Detection Parameters</div>
            <div class="s4-param-grid">
              ${l.thresholds.map(v=>{let B=v.path.split("."),y=e;for(let R of B)y=y?.[R];y===void 0&&(y=v.default);let E=`s4-thresh-${l.id}-${v.key}`.replace(/[^a-zA-Z0-9_-]/g,"_"),Y=D({id:`thresh:${l.id}:${v.key}`,title:v.plainLabel||v.label,description:v.description||`Configures ${v.label} for ${l.label}.`,helpText:v.helpText||""});return v.type==="boolean"?`
                      <div class="s4-param-tile s4-param-tile-bool">
                        <label class="s4-check" for="${E}">
                          <input type="checkbox" id="${E}" ${y?"checked":""} data-action="s4-update-threshold-bool" data-threshold-path="${o(v.path)}">
                          <span>${o(v.label)}</span>
                        </label>
                        ${Y}
                      </div>
                    `:v.type==="select"?`
                      <div class="s4-param-tile s4-field">
                        <div class="s4-field-label-row">
                          <label for="${E}">${o(v.label)}</label>
                          ${Y}
                        </div>
                        <select id="${E}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${o(v.path)}">
                          ${(v.options||[]).map(R=>`<option value="${o(R.value)}" ${String(y)===String(R.value)?"selected":""}>${o(R.label)}</option>`).join("")}
                        </select>
                      </div>
                    `:`
                    <div class="s4-param-tile s4-field">
                      <div class="s4-field-label-row">
                        <label for="${E}">${o(v.label)}${v.unit?` (${o(v.unit)})`:""}</label>
                        ${Y}
                      </div>
                      <input type="number" id="${E}" class="s4-mono-input" min="${v.min}" max="${v.max}" step="${v.step}" value="${o(y)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${o(v.path)}">
                    </div>
                  `}).join("")}
            </div>
          </div>
        `:"",De=T?`
          <div class="s4-feed-col">
            <div class="s4-subhead">Severity Tiers &amp; Lifecycle Rules</div>
            <div class="s4-event-list">
              ${l.categories.map(v=>{let B=ae(v,l,p.categoryDefaults);return(v.events||[]).map(y=>{let E=p.eventOverrides?.[y.key]||"",R=A[E||B]||A.standard,Z=e?.notificationRules?.[y.key]||{},re=Z.extended!==void 0?!!Z.extended:!0,ce=Z.ended!==void 0?!!Z.ended:!0,Fe=D({id:`event:${y.key}`,title:y.plainLabel||y.label,description:y.description||`${y.label} alerts from ${l.label}.`,helpText:y.helpText||""});return`
                        <div class="s4-event-row ${E==="off"?"is-muted":""}">
                          <div class="s4-event-name-wrap">
                            <span class="s4-event-name">${o(y.label)}</span>
                            ${Fe}
                          </div>
                          <div class="s4-event-controls">
                            <label class="s4-mini-pill ${re?"active":""}" title="Notify when this alert is updated or extended">
                              <input type="checkbox" ${re?"checked":""} aria-label="Notify on updates for ${o(y.label)}" data-action="s4-update-lifecycle" data-event-key="${o(y.key)}" data-lifecycle-field="extended"> Updates
                            </label>
                            <label class="s4-mini-pill ${ce?"active":""}" title="Notify when this alert ends (All-Clear)">
                              <input type="checkbox" ${ce?"checked":""} aria-label="Notify when ended for ${o(y.label)}" data-action="s4-update-lifecycle" data-event-key="${o(y.key)}" data-lifecycle-field="ended"> Ended
                            </label>
                            <select class="s4-level-select ${R.cls}" aria-label="Alert level for ${o(y.label)}" data-action="s4-set-event-override" data-event-key="${o(y.key)}">
                              <option value="" ${E?"":"selected"}>Inherit (${A[B]?.label||"Standard"})</option>
                              ${["critical","urgent","standard","subtle","off"].map(te=>`<option value="${te}" ${E===te?"selected":""}>${A[te].label}</option>`).join("")}
                            </select>
                          </div>
                        </div>
                      `}).join("")}).join("")}
            </div>
          </div>
        `:"",Le=M?`
      <div class="s4-feed-expand">
        ${q}
        ${T||u?`<div class="s4-feed-body-grid ${T&&u?"is-two-col":""}">${De}${Ce}</div>`:`<div class="s4-muted-note">Uses feed-level default (${j.label}) across all monitored locations.</div>`}
      </div>
        `:"",Ee=D({id:`feed:${l.id}`,title:l.plainLabel||l.label,description:l.description||`${l.label} location alerts checked every ${l.cadenceMinutes} minutes.`,helpText:l.helpText||`Polled every ${l.cadenceMinutes} minutes.`});return`
      <div class="s4-feed-row s4-feed-card ${!N||x?"is-off":""} ${M?"is-expanded":""}" data-feed-id="${o(l.id)}">
        <div class="s4-feed-head">
          <label class="switch-toggle" title="Enable ${o(l.label)}">
            <input type="checkbox" aria-label="Enable ${o(l.label)}" ${N?"checked":""} data-change-action="s4ToggleUserFeed" data-action-arg="${o(l.id)}">
            <span class="switch-slider"></span>
          </label>
          <span class="s4-feed-icon ${j.cls}">${V}</span>
          <button type="button" class="s4-feed-title-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${o(l.id)}">
            <span class="s4-feed-name">${S+1}. ${o(l.label)}</span>
            <span class="s4-mono-pill">${o(l.id)} \xB7 every ${l.cadenceMinutes}m</span>
            ${x?'<span class="s4-warn-pill">Feed off</span>':""}
            ${U>0?`<span class="s4-subtle-pill">${U} custom</span>`:""}
          </button>
          ${Ee}
          <select class="s4-level-select ${j.cls}" aria-label="Default level for ${o(l.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${o(l.id)}">
            ${O?'<option value="mixed" selected disabled>Mixed</option>':""}
            ${["critical","urgent","standard","subtle","off"].map(v=>`<option value="${v}" ${!O&&F===v?"selected":""}>${A[v].label}</option>`).join("")}
          </select>
          <button type="button" class="s4-btn-icon" data-action="s4-toggle-expand-feed" data-feed-id="${o(l.id)}" aria-expanded="${M?"true":"false"}" aria-label="${M?"Collapse":"Expand"} ${o(l.label)}">${M?"\u25B4":"\u25BE"}</button>
        </div>
        ${Le}
      </div>
    `}).join("")||'<div class="s4-muted-note">No feeds match your filter.</div>',filteredCount:b.length,activeFeedCount:f}}function ge({userAlerts:e,catalog:t,soundCatalog:s=null,feedStatus:i,search:n="",filterLevel:c="all",expandedFeedId:r=null,expandedFeedIds:p=null,showLevelEditor:d=!1}){let g=Array.isArray(s)&&s.length>0?s:Pe,b=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},f=e?.quietHours||{enabled:!0,startTime:"20:00",endTime:"08:00",bypassLevels:["critical"]},h=e?.timeZone||"America/New_York",l=se.some(u=>u.value===h)?se:[{value:h,label:h},...se],S=e?.allClear||{mode:"uniform",defaultLevel:"subtle",perLevel:{}},x=e?.snooze||{untilIso:null,criticalBypass:!0},N=x.untilIso&&new Date(x.untilIso).getTime()>Date.now(),O=(p instanceof Set?p:r?new Set([r]):new Set).size>0,j=d?`
    <div class="s4-level-editor">
      ${J.map(u=>{let T=A[u],P=b.tiers?.[u]||{};return`
          <div class="s4-tier-card" data-level="${u}">
            <div class="s4-tier-head">
              <span class="s4-summary-pill ${T.cls}">
                <span class="s4-level-dot ${T.cls}"></span>
                ${T.label}
              </span>
              <button type="button" class="s4-btn-ghost" data-action="s4-preview-tone" data-sound-id="${o(P.soundId||"double_ping")}">Preview Sound</button>
            </div>
            <div class="s4-tier-grid">
              <label class="s4-field">
                <span>Delivery Mode</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${u}" data-action-arg2="mode">
                  <option value="alarm" ${P.mode==="alarm"?"selected":""}>Full-Screen Alarm</option>
                  <option value="notification" ${P.mode==="notification"?"selected":""}>Notification Banner</option>
                  <option value="silent" ${P.mode==="silent"?"selected":""}>Silent Shade Only</option>
                </select>
              </label>
              <label class="s4-field">
                <span>Alert Sound</span>
                <select aria-label="${T.label} Alert Sound" data-change-action="s4UpdateTierFieldValue" data-action-arg="${u}" data-action-arg2="soundId">
                  ${g.map(q=>`
                    <option value="${o(q.id)}" ${(P.soundId||"double_ping")===q.id?"selected":""}>${o(q.label)}</option>
                  `).join("")}
                </select>
              </label>
              <label class="s4-field">
                <span>Vibration</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${u}" data-action-arg2="vibrate">
                  <option value="constant" ${P.vibrate==="constant"?"selected":""}>Constant</option>
                  <option value="once" ${P.vibrate==="once"?"selected":""}>Once</option>
                  <option value="none" ${P.vibrate==="none"?"selected":""}>None</option>
                </select>
              </label>
              <label class="s4-field">
                <span data-s4-volume-label="${u}">Volume (${Math.round((P.overrideVolume??.8)*100)}%)</span>
                <input type="range" min="0" max="1" step="0.05" value="${P.overrideVolume??.8}" data-input-action="s4UpdateTierFieldNumber" data-action-arg="${u}" data-action-arg2="overrideVolume">
              </label>
            </div>
            <div class="s4-tier-checks">
              <label class="s4-check"><input type="checkbox" ${P.overrideSilent?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${u}" data-action-arg2="overrideSilent"> Override Silent Mode</label>
              <label class="s4-check"><input type="checkbox" ${P.bypassDnd?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${u}" data-action-arg2="bypassDnd"> Bypass Do Not Disturb</label>
            </div>
          </div>
        `}).join("")}
    </div>
  `:"",{html:M,filteredCount:U,activeFeedCount:V}=ne({userAlerts:e,catalog:t,feedStatus:i,search:n,filterLevel:c,expandedFeedId:r,expandedFeedIds:p});return`
    <section class="s4-section">
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-card-head-title">
            <h3>Alert Feeds &amp; Rules (<span data-s4-feed-count>${U}</span>)</h3>
            <span class="s4-healthy-pill">${V} active</span>
            ${D({id:"section:alert-feeds",title:"Alert Feeds & Rules",description:"Choose which data feeds monitor your tracked locations and set the notification level for each feed or specific alert type.",helpText:"Updates = notify when an active alert expands or changes. Ended = notify when an alert expires."})}
          </div>
          <div class="s4-row-actions-inline">
            <select class="s4-preset-select" aria-label="Apply alert preset" data-change-action="s4ApplyPosturePreset">
              <option value="">Apply Preset\u2026</option>
              ${Object.entries(ie).map(([u,T])=>`<option value="${u}">${o(T.label)}</option>`).join("")}
            </select>
            <button type="button" class="s4-btn-secondary" data-click-action="s4ToggleLevelEditor">${d?"Hide Levels":"Customize 4 Levels"}</button>
            <span class="s4-muted">Map-only layers live in the Map dock.</span>
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds">${O?"Collapse All":"Expand All"}</button>
          </div>
        </div>
        ${j}
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types\u2026" value="${o(n)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all","critical","urgent","standard","subtle","off","customized"].map(u=>`
              <button type="button" class="s4-chip ${c===u?"active":""}" data-click-action="s4SetFilter" data-action-arg="${u}">${u==="all"?"All":u==="customized"?"Custom":A[u].label}</button>
            `).join("")}
          </div>
        </div>
        <div class="s4-feed-list">${M}</div>
      </div>

      <div class="s4-two-col">
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>Quiet Hours &amp; Snooze</h3>
              ${D({id:"section:quiet-hours",title:"Quiet Hours & Snooze",description:"Reduce overnight or temporary notifications for your tracked locations while letting selected higher-priority levels break through.",helpText:"By default, Critical alerts bypass Quiet Hours."})}
            </div>
            <label class="switch-toggle" title="Enable Quiet Hours">
              <input type="checkbox" aria-label="Enable Quiet Hours" ${f.enabled!==!1?"checked":""} data-change-action="s4UpdateQuietHoursChecked" data-action-arg="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          ${Me(f)}
          <div class="s4-qh-grid s4-mt-sm">
            <label class="s4-field">
              <span>Start</span>
              <input type="time" value="${o(f.startTime||"20:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="startTime">
            </label>
            <label class="s4-field">
              <span>End</span>
              <input type="time" value="${o(f.endTime||"08:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="endTime">
            </label>
            <label class="s4-field">
              <span>Timezone</span>
              <select aria-label="Quiet Hours Timezone" data-change-action="s4UpdateSimpleFieldValue" data-action-arg="timeZone">
                ${l.map(u=>`<option value="${o(u.value)}" ${h===u.value?"selected":""}>${o(u.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="s4-subhead">Levels Allowed to Bypass Quiet Hours</div>
          <div class="s4-tier-checks">
            ${J.map(u=>`<label class="s4-check"><input type="checkbox" ${(f.bypassLevels||["critical"]).includes(u)?"checked":""} data-change-action="s4ToggleQuietBypass" data-action-arg="${u}"> ${A[u].label}</label>`).join("")}
          </div>
          <div class="s4-subhead">Quick Snooze</div>
          <div class="s4-chips">
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="1">1h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="4">4h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="0">${N?"Clear Snooze":"Off"}</button>
          </div>
          ${N?`<p class="s4-muted s4-mt-xs">Snoozed until ${o(new Date(x.untilIso).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}))}.</p>`:""}
        </div>

        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>All-Clear Notifications</h3>
              ${D({id:"section:all-clear",title:"All-Clear Notifications",description:"Choose how you are notified when an active alert affecting a tracked location ends or expires.",helpText:"Use Uniform for one shared level, or Customize per level to vary by original alert severity."})}
            </div>
            <select class="s4-level-select" aria-label="All-Clear mode" data-change-action="s4UpdateAllClearValue" data-action-arg="mode">
              <option value="uniform" ${S.mode!=="per_level"?"selected":""}>Same for all levels</option>
              <option value="per_level" ${S.mode==="per_level"?"selected":""}>Customize per level</option>
            </select>
          </div>
          ${S.mode!=="per_level"?`
            <label class="s4-field">
              <span>All-Clear Level</span>
              <select data-change-action="s4UpdateAllClearValue" data-action-arg="defaultLevel">
                ${["critical","urgent","standard","subtle","off"].map(u=>`<option value="${u}" ${(S.defaultLevel||"subtle")===u?"selected":""}>${A[u].label}</option>`).join("")}
              </select>
            </label>
          `:`
            <div class="s4-event-list">
              ${J.map(u=>`
                <div class="s4-event-row">
                  <span>When a <strong>${A[u].label}</strong> alert ends</span>
                  <select class="s4-level-select" aria-label="All-Clear level when ${A[u].label} alert ends" data-change-action="s4UpdateAllClearPerLevel" data-action-arg="${u}">
                    ${["critical","urgent","standard","subtle","off"].map(T=>`<option value="${T}" ${(S.perLevel?.[u]||S.defaultLevel||"subtle")===T?"selected":""}>${A[T].label}</option>`).join("")}
                  </select>
                </div>
              `).join("")}
            </div>
          `}
        </div>
      </div>
    </section>
  `}var Oe='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',Ue='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',_e='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="s4-test-spinner"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';function je(e,t=Date.now()){if(!e)return"";let s=typeof e=="number"?e:Date.parse(e);if(!Number.isFinite(s))return"";let i=Math.max(0,Math.round((t-s)/1e3));if(i<45)return"Checked just now";let n=Math.round(i/60);if(n<60)return`Checked ${n}m ago`;let c=Math.round(n/60);return c<24?`Checked ${c}h ago`:`Checked ${Math.round(c/24)}d ago`}function I(e,t={}){let{isTesting:s=!1,configureAction:i="",configureArg:n="",configureLabel:c="Configure"}=t;if(s)return`
      <div class="s4-test-strip is-testing" role="status" aria-live="polite">
        <span class="s4-test-strip-icon">${_e}</span>
        <div class="s4-test-strip-body">
          <span class="s4-test-strip-label">Testing\u2026</span>
          <span class="s4-test-strip-sep">\xB7</span>
          <span class="s4-test-strip-msg">Verifying live connectivity</span>
        </div>
      </div>
    `;if(!e||typeof e!="object")return"";let r=!!e.success,p=Number.isFinite(Number(e.latencyMs))?`${Math.max(0,Math.round(Number(e.latencyMs)))} ms`:"",d=String(e.message||e.error||(r?"Connection verified.":"Test failed.")),g=je(e.checkedAt),b=[];p&&b.push(`<span class="s4-test-strip-latency">${o(p)}</span>`),b.push(`<span class="s4-test-strip-msg">${o(d)}</span>`),g&&b.push(`<span class="s4-test-strip-time">${o(g)}</span>`);let f=!r&&i&&n?`<button type="button" class="s4-test-strip-action" data-click-action="${o(i)}" data-action-arg="${o(n)}">${o(c)}</button>`:"";return`
    <div class="s4-test-strip ${r?"is-pass":"is-fail"}" role="${r?"status":"alert"}" aria-live="polite">
      <span class="s4-test-strip-icon">${r?Oe:Ue}</span>
      <div class="s4-test-strip-body">
        <span class="s4-test-strip-label">${r?"Passed":"Failed"}</span>
        <span class="s4-test-strip-sep">\xB7</span>
        ${b.join('<span class="s4-test-strip-sep">\xB7</span>')}
      </div>
      ${f}
    </div>
  `}var Be=[{id:"email",label:"Email",placeholder:"you@company.com, ops@agency.gov"},{id:"telegram",label:"Telegram",placeholder:"-100123456789"},{id:"whatsapp",label:"WhatsApp",placeholder:"+15551234567"},{id:"signal",label:"Signal",placeholder:"+15559876543"}],Re=[{tier:"critical",text:`${C.critical.label} \xB7 Attention Tone`},{tier:"urgent",text:`${C.urgent.label} \xB7 Heads-Up`},{tier:"standard",text:`${C.standard.label} \xB7 Double Ping`},{tier:"subtle",text:`${C.subtle.label} \xB7 Silent Shade`}],W=Object.freeze({smartphone:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',tune:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>',desktop:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',web:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'});function He(e){let t=String(e||"").toLowerCase();return t.includes("win")||t.includes("mac")||t.includes("linux")||t.includes("desktop")?W.desktop:t.includes("web")||t.includes("browser")||t.includes("chrome")?W.web:W.smartphone}function Ie(e){let t=e?.lastSeen||e?.updatedAt||e?.lastSeenIso;if(!t)return e?.platform?`${e.platform} \xB7 registered`:"Active session";let s=typeof t=="number"?t:Date.parse(t);if(!Number.isFinite(s))return String(t);let i=Math.max(0,Math.round((Date.now()-s)/6e4));if(i<1)return"Last seen just now";if(i<60)return`Last seen ${i}m ago`;let n=Math.round(i/60);return n<24?`Last seen ${n}h ago`:`Last seen ${Math.round(n/24)}d ago`}function be({userContacts:e,dispatcherAvailability:t={},isAdmin:s=!1,displayRollup:i=!0,testResults:n={},testingKeys:c=new Set}){let r=Array.isArray(e?.devices)?e.devices:[],p=!!t?.push?.configured,d=h=>I(n?.[`contact:${h}`]||null,{isTesting:!!c?.has?.(`contact:${h}`)}),g=h=>!!c?.has?.(`contact:${h}`),b=r.length>0?r.map(h=>`
        <div class="s4-device-row">
          <div class="s4-device-info">
            <span class="s4-device-platform-icon">${He(h.platform)}</span>
            <div class="s4-device-text">
              <strong class="s4-device-name">${o(h.deviceName||"Connected Device")}${h.platform?` \xB7 ${o(h.platform)}`:""}</strong>
              <span class="s4-device-seen">${o(Ie(h))}</span>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <span class="s4-status-pill ${p?"ok":"warn"}">${p?"Ready":"Push Needs Setup"}</span>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push">Test</button>
          </div>
        </div>
      `).join(""):'<div class="s4-device-empty">No mobile devices registered yet. Sign in on the Android, iOS, or Windows app to link a device automatically.</div>',f=Be.map(h=>{let l=t?.[h.id]||{enabled:!1,configured:!1},S=e?.[h.id]||{enabled:!1,destination:"",levels:["critical","urgent"]};return l.enabled?`
      <article class="s4-card s4-method-card">
        <div class="s4-method-body">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${o(h.label)}</h3>
              <span class="s4-status-pill ${l.configured?"ok":"warn"}">${l.configured?"Ready":"Needs Config"}</span>
            </div>
            <label class="switch-toggle" title="Enable ${o(h.label)} notifications">
              <input type="checkbox" aria-label="Enable ${o(h.label)} notifications" ${S.enabled?"checked":""} data-change-action="s4UpdateContactFieldChecked" data-action-arg="${h.id}" data-action-arg2="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <label class="s4-field">
            <span>Destination</span>
            <input type="text" class="s4-input-mono" aria-label="${o(h.label)} destination" placeholder="${o(h.placeholder)}" value="${o(S.destination||"")}" data-change-action="s4UpdateContactFieldValue" data-action-arg="${h.id}" data-action-arg2="destination">
          </label>
          <div class="s4-subhead">Send these alert levels</div>
          <div class="s4-tier-checks">
            ${J.map(x=>`
                <label class="s4-check">
                  <input type="checkbox" ${Array.isArray(S.levels)&&S.levels.includes(x)?"checked":""} data-change-action="s4ToggleContactLevel" data-action-arg="${h.id}" data-action-arg2="${x}">
                  <span class="s4-level-dot s4-dot-${x}"></span>
                  ${A[x].label}
                </label>
              `).join("")}
          </div>
        </div>
        ${d(h.id)}
        <footer class="s4-card-footer">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="${h.id}" ${g(h.id)?"disabled":""}>${g(h.id)?"Testing\u2026":"Send Test"}</button>
        </footer>
      </article>
    `:`
        <article class="s4-card s4-card-collapsed">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${o(h.label)}</h3>
              <span class="s4-subtle-pill">Disabled by admin</span>
            </div>
            ${s?'<button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4SwitchTab" data-action-arg="dispatchers">Configure in Dispatchers \u2192</button>':""}
          </div>
        </article>
      `}).join("");return`
    <section class="s4-section">
      <div class="s4-card s4-pinned-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${W.smartphone}</span>
            <div>
              <div class="s4-inline-title">
                <h3>Connected App</h3>
                <span class="s4-always-on-pill">Always On</span>
                ${D({id:"section:connected-app",title:"Connected App",description:"Alerts matching your rules are always sent via Mobile Push to devices signed into your account.",helpText:"Use Device Notification Settings on your phone to customize sound and Do Not Disturb behavior."})}
              </div>
              <p class="s4-muted">Primary push delivery to your signed-in devices. Cannot be switched off.</p>
            </div>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-icon-text" data-click-action="s4SwitchTabAndOpenLevels">
            ${W.tune}
            <span>Device Notification Settings</span>
          </button>
        </div>

        <div class="s4-os-channels-strip">
          <span class="s4-os-channels-label">4 Local OS Channels:</span>
          <div class="s4-os-channels-pills">
            ${Re.map(h=>`<span class="s4-tier-pill s4-tier-pill-${h.tier}">${o(h.text)}</span>`).join("")}
          </div>
        </div>

        <div class="s4-device-table">${b}</div>

        ${d("push")}

        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push" ${g("push")?"disabled":""}>${g("push")?"Testing\u2026":"Test Connected App"}</button>
        </div>
      </div>

      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h3>Monitored Places</h3>
              ${D({id:"section:monitored-places",title:"Monitored Places Display Rollup",description:"Controls whether notifications summarize a fully impacted location group under one group name instead of listing every site individually.",helpText:"Display grouping only \u2014 every tracked location continues to be monitored."})}
            </div>
            <p class="s4-muted">Any impacted site triggers an alert. Manage your site hierarchy in the <strong>Locations</strong> tab; this toggle controls display grouping only.</p>
          </div>
          <label class="s4-check">
            <input type="checkbox" ${i!==!1?"checked":""} data-change-action="s4UpdateSimpleFieldChecked" data-action-arg="displayRollup">
            Collapse 100%-impacted groups into group name
          </label>
        </div>
      </div>

      <div class="s4-section-block-head">
        <div class="s4-inline-title">
          <h3 class="s4-block-title">Optional External Contact Methods</h3>
          ${D({id:"section:external-contacts",title:"Optional External Contact Methods",description:"Forward matching location alerts to Email, Telegram, WhatsApp, or Signal based on the alert levels you choose.",helpText:"Each method must be enabled by an administrator in Dispatchers before you can activate it."})}
        </div>
      </div>
      <div class="s4-methods-grid">${f}</div>
    </section>
  `}var Ke='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';function Q(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function le(e,t){return t?.configured?t.source==="env"?`<span class="s4-secret-status is-ok">${o(e)}: Configured via environment</span>`:`<span class="s4-secret-status is-ok">${o(e)}: Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>`:`<span class="s4-secret-status is-missing">${o(e)}: Not configured</span>`}function fe({systemDispatchers:e,expandedDispatcherId:t=null,testResults:s={},testingKeys:i=new Set}){let n=e||{},c=n.push||{configured:!1,serviceAccount:{}},r=n.email||{enabled:!1,provider:"ses",configured:!1},p=n.telegram||{enabled:!1,configured:!1},d=n.whatsapp||{enabled:!1,configured:!1},g=n.signal||{enabled:!1,configured:!1},b=l=>I(s?.[`dispatcher:${l}`]||null,{isTesting:!!i?.has?.(`dispatcher:${l}`),configureAction:"s4ToggleDispatcherConfig",configureArg:l,configureLabel:"Configure"}),f=l=>!!i?.has?.(`dispatcher:${l}`),h=r.provider==="ses"?r.sesSecret:r.provider==="smtp"?r.smtpPass:r[`${r.provider}Key`];return`
    <section class="s4-section">
      ${c.configured?"":'<div class="s4-banner-warn">Mobile Push credentials are not configured. Background mobile push notifications will not be delivered until configured below.</div>'}

      <div class="s4-card s4-pinned-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${Ke}</span>
            <div>
              <div class="s4-inline-title">
                <h3>Connected App / Mobile Push</h3>
                <span class="s4-always-on-pill">Always On${c.configured?" \xB7 Ready":""}</span>
                ${c.configured?"":'<span class="s4-status-pill warn">Needs Config</span>'}
                ${D({id:"dispatcher:push",title:"Connected App / Mobile Push",description:"Delivers real-time location alerts directly to signed-in mobile devices using your write-only push service account credentials.",helpText:"Credentials are stored write-only and never displayed again after saving."})}
              </div>
              <p class="s4-muted">Mobile Push service account credentials (write-only).</p>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="push" ${f("push")?"disabled":""}>${f("push")?"Testing\u2026":"Send Test"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact ${t==="push"?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${t==="push"?"Close":"Configure"}</button>
          </div>
        </div>

        ${b("push")}

        <div class="s4-secret-inline-bar">
          ${le("Service Account JSON",c.serviceAccount)}
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${c.serviceAccount?.configured?"Replace":"Add Key"}</button>
            ${c.serviceAccount?.configured?'<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount">Clear</button>':""}
          </div>
        </div>

        ${t==="push"?`
          <div class="s4-endpoint-drawer">
            <div class="s4-secret-row">
              <label for="s4-secret-fcm">Mobile Push Service Account JSON</label>
              ${Q(c.serviceAccount)}
            </div>
            <textarea id="s4-secret-fcm" aria-label="Mobile Push Service Account JSON" rows="3" placeholder="Paste service account JSON to replace" class="s4-textarea"></textarea>
            <div class="s4-row-actions">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" data-action-arg3="s4-secret-fcm">Save Key</button>
              <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount">Clear</button>
            </div>
          </div>
        `:""}
      </div>

      <div class="s4-dispatchers-grid">
        <!-- Email Gateway -->
        <article class="s4-card s4-dispatcher-card ${r.enabled?"":"is-disabled-card"}">
          <div class="s4-method-body">
            <div class="s4-card-head">
              <div class="s4-inline-title">
                <h3>Email Gateway</h3>
                <span class="s4-status-pill ${r.enabled?r.configured?"ok":"warn":"off"}">${r.enabled?r.configured?"Ready":"Needs Config":"Disabled"}</span>
                ${D({id:"dispatcher:email",title:"Email Gateway",description:"Sends matching location alerts to user email addresses using your configured outbound email provider.",helpText:"Supports SES, SMTP, Resend, SendGrid, and Postmark."})}
              </div>
              <label class="switch-toggle" title="Toggle Email Gateway">
                <input type="checkbox" aria-label="Enable Email Gateway" ${r.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="email.enabled">
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="s4-inline-two-col">
              <select aria-label="Email Provider" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.provider">
                ${["ses","smtp","resend","sendgrid","postmark"].map(l=>`<option value="${l}" ${r.provider===l?"selected":""}>${l.toUpperCase()}</option>`).join("")}
              </select>
              <input type="email" class="s4-input-mono" aria-label="From address" value="${o(r.from||"")}" placeholder="alerts@yourdomain.com" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.from">
            </div>

            <div class="s4-secret-inline-bar">
              ${le("Credentials",h)}
              <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${h?.configured?"Replace":"Set Key"}</button>
            </div>

            ${t==="email"?`
              <div class="s4-endpoint-drawer">
                ${r.provider==="ses"?`
                  <label class="s4-field s4-mb-sm">
                    <span>AWS SES Region</span>
                    <select class="s4-input-mono" aria-label="AWS SES Region" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.sesRegion">
                      ${Array.from(new Set([...r.sesRegion?[r.sesRegion]:[],"us-east-1","us-east-2","us-west-2","ca-central-1","eu-west-1","eu-west-2","eu-central-1","ap-south-1","ap-southeast-1","ap-southeast-2","ap-northeast-1"])).map(l=>`<option value="${o(l)}" ${(r.sesRegion||"us-east-1")===l?"selected":""}>${o(l)}</option>`).join("")}
                    </select>
                  </label>
                  <div class="s4-secret-row"><span>AWS Access Key / Secret</span>${Q(r.sesSecret)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-ses-key" aria-label="AWS Access Key ID" class="s4-input-mono" placeholder="AWS Access Key ID">
                    <input type="password" id="s4-secret-ses-sec" aria-label="AWS Secret Access Key" class="s4-input-mono" placeholder="AWS Secret Access Key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSesSecrets">Save SES</button>
                  </div>
                `:""}
                ${r.provider==="smtp"?`
                  <div class="s4-tier-grid">
                    <label class="s4-field"><span>SMTP Host</span><input type="text" class="s4-input-mono" value="${o(r.smtpHost||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpHost"></label>
                    <label class="s4-field"><span>Port</span><input type="number" class="s4-input-mono" value="${o(r.smtpPort||587)}" data-change-action="s4UpdateDispatcherFieldNumber" data-action-arg="email.smtpPort"></label>
                    <label class="s4-field"><span>Username</span><input type="text" class="s4-input-mono" value="${o(r.smtpUser||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpUser"></label>
                    <label class="s4-field"><span>Password ${Q(r.smtpPass)}</span><input type="password" id="s4-secret-smtp" class="s4-input-mono" placeholder="Replace password"></label>
                  </div>
                  <div class="s4-row-actions">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.smtpPass" data-action-arg3="s4-secret-smtp">Save Key</button>
                  </div>
                `:""}
                ${["resend","sendgrid","postmark"].includes(r.provider)?`
                  <div class="s4-secret-row"><label for="s4-secret-${r.provider}">${r.provider.toUpperCase()} API Key</label>${Q(r[`${r.provider}Key`])}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${r.provider}" aria-label="${r.provider.toUpperCase()} API Key" class="s4-input-mono" placeholder="Paste new ${r.provider} key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.${r.provider}Key" data-action-arg3="s4-secret-${r.provider}">Save Key</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="email.${r.provider}Key">Clear</button>
                  </div>
                `:""}
              </div>
            `:""}
          </div>

          ${b("email")}

          <footer class="s4-card-footer">
            <button type="button" class="s4-btn-secondary s4-btn-compact ${t==="email"?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${t==="email"?"Close":"Configure"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="email" ${f("email")?"disabled":""}>${f("email")?"Testing\u2026":"Send Test"}</button>
          </footer>
        </article>

        ${[{id:"telegram",label:"Telegram Bot",credLabel:"Bot Token",obj:p,secretField:"telegram.botToken",secretObj:p.botToken,placeholder:"bot123456:ABC..."},{id:"whatsapp",label:"WhatsApp Cloud API",credLabel:"Cloud API Token",obj:d,secretField:"whatsapp.accessToken",secretObj:d.accessToken,placeholder:"Enter Meta Cloud API Token (write-only)\u2026"},{id:"signal",label:"Signal REST Gateway",credLabel:"API Token",obj:g,secretField:"signal.apiToken",secretObj:g.apiToken,placeholder:"Bearer token (optional)"}].map(l=>`
          <article class="s4-card s4-dispatcher-card ${l.obj.enabled?"":"is-disabled-card"}">
            <div class="s4-method-body">
              <div class="s4-card-head">
                <div class="s4-inline-title">
                  <h3>${o(l.label)}</h3>
                  <span class="s4-status-pill ${l.obj.enabled?l.obj.configured?"ok":"warn":"off"}">${l.obj.enabled?l.obj.configured?"Ready":"Needs Config":"Disabled"}</span>
                  ${D({id:`dispatcher:${l.id}`,title:l.label,description:`Enables outbound location alert delivery through ${l.label} when users opt in under Dispatch.`,helpText:"Credentials are stored write-only."})}
                </div>
                <label class="switch-toggle" title="Toggle ${o(l.label)}">
                  <input type="checkbox" aria-label="Enable ${o(l.label)}" ${l.obj.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="${l.id}.enabled">
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div class="s4-secret-inline-bar">
                ${le(l.credLabel,l.secretObj)}
                <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${l.id}">${l.secretObj?.configured?"Replace":"Set Key"}</button>
              </div>

              ${t===l.id?`
                <div class="s4-endpoint-drawer">
                  ${l.id==="whatsapp"?`<label class="s4-field"><span>Phone Number ID</span><input type="text" class="s4-input-mono" value="${o(d.phoneNumberId||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="whatsapp.phoneNumberId"></label>`:""}
                  ${l.id==="signal"?`
                    <div class="s4-tier-grid">
                      <label class="s4-field"><span>Signal API URL (HTTPS)</span><input type="url" class="s4-input-mono" value="${o(g.apiUrl||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.apiUrl"></label>
                      <label class="s4-field"><span>Sender Number</span><input type="tel" class="s4-input-mono" value="${o(g.senderNumber||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.senderNumber"></label>
                    </div>
                  `:""}
                  <div class="s4-secret-row"><label for="s4-secret-${l.id}">${o(l.credLabel)}</label>${Q(l.secretObj)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${l.id}" aria-label="${o(l.label)} ${o(l.credLabel)}" class="s4-input-mono" placeholder="${o(l.placeholder)}" autocomplete="new-password">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="${l.secretField}" data-action-arg3="s4-secret-${l.id}">Save Key</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="${l.secretField}">Clear</button>
                  </div>
                </div>
              `:""}
            </div>

            ${b(l.id)}

            <footer class="s4-card-footer">
              <button type="button" class="s4-btn-secondary s4-btn-compact ${t===l.id?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${l.id}">${t===l.id?"Close":"Configure"}</button>
              <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="${l.id}" ${f(l.id)?"disabled":""}>${f(l.id)?"Testing\u2026":"Send Test"}</button>
            </footer>
          </article>
        `).join("")}
      </div>

      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h3>Simulated Alert Drills</h3>
              ${D({id:"section:simulated-drills",title:"Simulated Alert Drills",description:"Sends a clearly labeled test alert across active delivery channels so you can verify routing end-to-end.",helpText:"Simulated alerts do not represent real weather or public safety events."})}
            </div>
            <p class="s4-muted">Trigger a simulated multi-channel test alert across active gateways to verify delivery routing.</p>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="triggerEmergencyDrill">Launch Drill</button>
        </div>
      </div>
    </section>
  `}var ze='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';function Ve(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function me({systemFeeds:e,catalog:t,expandedFeedConfigId:s=null,liveFeedStatus:i=null,testResults:n={},testingKeys:c=new Set}){let r=e?.feeds||{},p=(t||[]).map(d=>{let g=r[d.id]?.enabled!==!1,b=s===d.id,f=i?.[d.id],h=g&&d.id==="airnow"&&!e?.airnow?.apiKey?.configured,l=g&&f&&f.ok===!1,S=g?"Active":"Disabled",x=g?"ok":"off";if(h)S="Needs Config",x="warn";else if(l){let T=typeof f.unreachableMins=="number"?` (${f.unreachableMins}m ago)`:"";S=`Error \xB7 ${f.error?String(f.error).slice(0,28):"Upstream"}${T}`,x="err"}else g&&f?.lastCheck&&(S=`Active \xB7 ${Math.max(1,Math.round((Date.now()-Number(f.lastCheck))/6e4))}m ago`);let N=["s4-endpoint-card",g?"":"is-off",h?"is-needs-config":"",b?"is-expanded":""].filter(Boolean).join(" "),F=!!e?.airnow?.apiKey?.configured,O=b?`
      <div class="s4-endpoint-drawer">
        ${d.id==="nws"?`
          <label class="s4-field">
            <span>NOAA Fair-Use Compliance Email (NWS User-Agent)</span>
            <input type="email" class="s4-input-mono" placeholder="alerts@yourdomain.com" value="${o(e?.nws?.contactEmail||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="nws.contactEmail">
          </label>
          ${e?.nws?.envContactEmailConfigured?'<p class="s4-muted">Also supplied via environment variable <code class="s4-code-inline">NWS_CONTACT_EMAIL</code>.</p>':""}
        `:""}
        ${d.id==="airnow"?`
          <div class="s4-secret-box">
            <div class="s4-secret-row">
              <label for="s4-secret-airnow">AirNow API Key (Write-Only)</label>
              ${Ve(e?.airnow?.apiKey)}
            </div>
            <div class="s4-secret-controls">
              <input type="password" id="s4-secret-airnow" aria-label="AirNow API Key" class="s4-input-mono" placeholder="${F?"Paste new API key to replace\u2026":"Enter AirNow API Key (write-only)\u2026"}" autocomplete="new-password">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow">${F?"Replace":"Save Key"}</button>
              ${F?'<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey">Clear</button>':""}
            </div>
          </div>
        `:""}
        ${d.id==="ipaws"?`
          <label class="s4-field">
            <span>Custom Public Alert Feed URL (Optional)</span>
            <input type="url" class="s4-input-mono" placeholder="https://..." value="${o(e?.ipaws?.feedUrl||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="ipaws.feedUrl">
          </label>
          <label class="s4-check">
            <input type="checkbox" ${e?.ipaws?.includeOpenFema!==!1?"checked":""} data-change-action="s4UpdateAdminFeedFieldChecked" data-action-arg="ipaws.includeOpenFema">
            Include OpenFEMA Disaster Declarations
          </label>
        `:""}
        ${d.requiresAdminConfig?"":`<div class="s4-muted-note">No credentials required. Public endpoint polled every ${d.cadenceMinutes} minutes.</div>`}
      </div>
    `:"",j=!b&&h?`
        <div class="s4-inline-secret-prompt">
          <input type="password" id="s4-secret-airnow-inline" aria-label="AirNow API Key" class="s4-input-mono" placeholder="Enter AirNow API Key (write-only)\u2026" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow-inline">Save Key</button>
        </div>
      `:"",M=`feed:${d.id}`,U=!!c?.has?.(M),V=n?.[M]||null,u=I(V,{isTesting:U,configureAction:d.requiresAdminConfig?"s4ToggleAdminFeedConfig":"",configureArg:d.id,configureLabel:"Configure"});return`
      <article class="${N}">
        <div class="s4-endpoint-head">
          <div class="s4-endpoint-head-left">
            <label class="switch-toggle" title="Toggle ${o(d.label)}">
              <input type="checkbox" aria-label="Enable ${o(d.label)} feed" ${g?"checked":""} data-change-action="s4ToggleAdminFeed" data-action-arg="${d.id}">
              <span class="switch-slider"></span>
            </label>
            <span class="s4-feed-name">${o(d.label)}</span>
            ${D({id:`admin-feed:${d.id}`,title:d.plainLabel||d.label,description:d.description||`${d.label} server-polled feed.`,helpText:d.helpText||`Polled every ${d.cadenceMinutes} minutes.`})}
            <span class="s4-mono-pill">${o(d.id)} \xB7 ${d.cadenceMinutes}m</span>
            <span class="s4-status-pill ${x}">${o(S)}</span>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestAdminFeed" data-action-arg="${d.id}" ${U?"disabled":""}>${U?"Testing\u2026":"Test Connection"}</button>
            ${d.requiresAdminConfig?`<button type="button" class="s4-btn-secondary s4-btn-compact ${b?"s4-btn-active":""}" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="${d.id}">${b?"Configure \u25B4":"Configure \u25BE"}</button>`:""}
          </div>
        </div>
        ${u}
        ${j}
        ${O}
      </article>
    `}).join("");return`
    <section class="s4-section">
      <div class="s4-scope-banner" role="note">
        <span class="s4-scope-icon">${ze}</span>
        <p class="s4-scope-text">
          Server-polled inbound hazard feeds. Map-only layers with no auth (Rivers, NDBC, IEM, Flights) stay in the browser and only fetch when toggled on. Disabling a feed shows a subtle badge inside users' Alerts screen without deleting their rules.
        </p>
      </div>

      <div class="s4-endpoint-list">${p}</div>

      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-inline-title">
            <h3>System Policy &amp; Outage Threshold</h3>
            ${D({id:"section:system-policy",title:"System Policy & Outage Threshold",description:"Sets how long a feed can go without a successful check before it is flagged as stale, and controls how new users can register.",helpText:"Stale feed threshold defaults to 20 minutes."})}
          </div>
        </div>
        <div class="s4-tier-grid s4-mt-md">
          <label class="s4-field">
            <span>Feed Outage / Stale Alert Threshold</span>
            <select data-change-action="s4UpdateAdminFeedFieldNumber" data-action-arg="feedStaleThresholdMinutes">
              ${[5,10,15,20,30,45,60,90,120].map(d=>`<option value="${d}" ${Number(e?.feedStaleThresholdMinutes??20)===d?"selected":""}>${d} minutes</option>`).join("")}
            </select>
          </label>
          <label class="s4-field">
            <span>Registration Policy</span>
            <select data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="auth.policy">
              <option value="invite_only" ${e?.auth?.policy==="invite_only"?"selected":""}>Invite Only</option>
              <option value="domain_whitelist" ${e?.auth?.policy==="domain_whitelist"?"selected":""}>Domain Whitelist</option>
              <option value="open" ${e?.auth?.policy==="open"?"selected":""}>Open Registration</option>
            </select>
          </label>
          ${e?.auth?.policy==="domain_whitelist"?`
          <label class="s4-field">
            <span>Allowed Email Domains (comma-separated)</span>
            <input type="text" class="s4-input-mono" placeholder="company.com, hospital.org" value="${o(e?.auth?.allowedDomains||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="auth.allowedDomains">
          </label>
          `:""}
        </div>
        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="openExportSettingsModal">Export Config Snapshot</button>
        </div>
      </div>
    </section>
  `}var a={loaded:!1,activeTab:"alerts",userAlerts:null,origUserAlerts:null,userContacts:null,origUserContacts:null,systemFeeds:null,origSystemFeeds:null,systemDispatchers:null,origSystemDispatchers:null,dispatcherAvailability:{},feedStatus:null,catalog:[],soundCatalog:[],search:"",filterLevel:"all",expandedFeedIds:new Set,expandedFeedConfigId:null,expandedDispatcherId:null,showLevelEditor:!1,dirtySlices:new Set,testResults:{},testingKeys:new Set},X=Object.freeze({alerts:{endpoint:"PUT /api/me/alerts",storageKey:"Key: user-alerts \xB7 Independent",saveLabel:"Save Alerts",railTitle:"Isolated Storage",railNote:"Editing Alerts never overwrites Dispatch or System keys."},contacts:{endpoint:"PUT /api/me/contacts",storageKey:"Key: user-contacts \xB7 Independent",saveLabel:"Save Dispatch",railTitle:"Personal Routing",railNote:"Controls where matching alerts are delivered outside the app."},feeds:{endpoint:"Admin \xB7 system-feeds",storageKey:"Key: system-feeds \xB7 Independent",saveLabel:"Save Feed Endpoints",railTitle:"Write-Only Secrets",railNote:"Credentials are never echoed back after saving."},dispatchers:{endpoint:"Admin \xB7 system-dispatchers",storageKey:"Key: system-dispatchers \xB7 Independent",saveLabel:"Save Dispatchers",railTitle:"Outbound Security",railNote:"HTTPS-only, no redirects, no private/localhost IPs, strict TLS."}}),G=Object.freeze({radar:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="12" x2="18.5" y2="5.5"/></svg>',alerts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',contacts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',feeds:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5" fill="currentColor"/></svg>',dispatchers:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><line x1="6.7" y1="7.3" x2="9.8" y2="9.8"/><line x1="17.3" y1="7.3" x2="14.2" y2="9.8"/><line x1="6.7" y1="16.7" x2="9.8" y2="14.2"/><line x1="17.3" y1="16.7" x2="14.2" y2="14.2"/></svg>'});function we(){return String(H.currentUser?.role||"").toLowerCase()==="admin"||!!H.currentUser?.isSysAdmin||!H.currentUser?.uid||H.currentUser?.uid==="system_admin"}function qe(e,t){let s=String(t).split("."),i=e;for(let n of s){if(!i||typeof i!="object")return;i=i[n]}return i}function m(e,t,s){let i=String(t).split("."),n=e;for(let c=0;c<i.length-1;c++)(!n[i[c]]||typeof n[i[c]]!="object")&&(n[i[c]]={}),n=n[i[c]];n[i[i.length-1]]=s}function Se(){return a.feedStatus||a.systemFeeds?.feeds||{}}function Ae(e){return e<=0?"":`
    <div class="s4-sticky-bar" role="status">
      <span><strong>${e}</strong> section${e>1?"s":""} modified</span>
      <div class="s4-row-actions-inline">
        <button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll">Discard</button>
        <button type="button" class="s4-btn-primary" data-click-action="s4SaveAll">Save Changes</button>
      </div>
    </div>
  `}function ke(e,t){return`
    ${e>0?'<button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll">Discard</button>':""}
    <button type="button" class="s4-btn-primary ${e>0?"is-dirty":""}" data-click-action="s4SaveAll">
      ${e>0?'<span class="s4-dirty-dot" aria-hidden="true"></span>':""}${t.saveLabel}
    </button>
  `}function Je(){let e=document.getElementById("settings-4screen-root");if(!e)return!1;let t=a.dirtySlices.size,s=X[a.activeTab]||X.alerts,i=e.querySelector?.(".s4-header-actions");i&&(i.innerHTML=ke(t,s));let n=e.querySelector?.(".s4-sticky-bar");if(t>0){let c=Ae(t).trim();if(n){let r=n.querySelector?.("span");r&&(r.innerHTML=`<strong>${t}</strong> section${t>1?"s":""} modified`)}else typeof e.insertAdjacentHTML=="function"&&e.insertAdjacentHTML("beforeend",c)}else n&&typeof n.remove=="function"&&n.remove();return!0}function We(){let e=document.getElementById("settings-4screen-root"),t=e?.querySelector?.(".s4-feed-list");if(!t)return!1;let{html:s,filteredCount:i}=ne({userAlerts:a.userAlerts,catalog:a.catalog,feedStatus:Se(),search:a.search,filterLevel:a.filterLevel,expandedFeedIds:a.expandedFeedIds});t.innerHTML=s;let n=e.querySelector?.("[data-s4-feed-count]");return n&&(n.textContent=String(i)),!0}function Qe(e,t){let i=document.getElementById("settings-4screen-root")?.querySelector?.(`[data-s4-volume-label="${e}"]`);return i?(i.textContent=`Volume (${Math.round(Number(t)*100)}%)`,Je(),!0):!1}function oe(e,t,s){let i=e==="feed"?a.systemFeeds:a.systemDispatchers,n=e==="feed"?a.origSystemFeeds:a.origSystemDispatchers;if(!(!t||typeof t!="object"))for(let c of s){let r=qe(t,c);if(r!==void 0&&(i&&m(i,c,JSON.parse(JSON.stringify(r))),n&&m(n,c,JSON.parse(JSON.stringify(r)))),e==="dispatcher"){let p=String(c).split(".")[0];p&&t[p]&&typeof t[p].configured=="boolean"&&(i&&m(i,`${p}.configured`,t[p].configured),n&&m(n,`${p}.configured`,t[p].configured))}}}function k(e){a.dirtySlices.add(e),w()}async function Ge(){let e=document.getElementById("settings-4screen-root");if(e)try{let t=we(),[s,i,n,c]=await Promise.all([L("/api/me/alerts"),L("/api/me/contacts"),t?L("/api/admin/feeds").catch(()=>null):Promise.resolve(null),t?L("/api/admin/dispatchers").catch(()=>null):Promise.resolve(null)]);a.userAlerts=s?.alerts||{},a.origUserAlerts=JSON.parse(JSON.stringify(a.userAlerts)),a.feedStatus=s?.feedStatus||null,a.catalog=Array.isArray(s?.feedCatalog)?s.feedCatalog:[],a.soundCatalog=Array.isArray(s?.soundCatalog)?s.soundCatalog:[],a.userContacts=i?.contacts||{},a.origUserContacts=JSON.parse(JSON.stringify(a.userContacts)),a.dispatcherAvailability=i?.dispatcherAvailability||{},n?.feeds&&(a.systemFeeds=n.feeds,a.origSystemFeeds=JSON.parse(JSON.stringify(n.feeds))),c?.dispatchers&&(a.systemDispatchers=c.dispatchers,a.origSystemDispatchers=JSON.parse(JSON.stringify(c.dispatchers))),a.dirtySlices.clear(),a.loaded=!0,w()}catch(t){let s=document.createElement("div");s.className="s4-banner-warn",s.textContent=`Unable to load unified settings: ${String(t?.message||t)}`,e.textContent="",e.appendChild(s)}}var ye=new WeakSet,ee=new WeakMap;function K(e,{restoreFocus:t=!1}={}){if(!e)return;let s=e.querySelector?.("#s4-help-popover"),i=ee.get(e)||null;s&&(s.hidden=!0,s.innerHTML=""),i&&(i.setAttribute("aria-expanded","false"),i.classList?.remove?.("is-active"),ee.delete(e),t&&typeof i.focus=="function"&&i.focus())}function $e(e,t){if(!e||!t)return;let s=t.querySelector?.("#s4-help-popover");if(!s)return;if((ee.get(t)||null)===e&&!s.hidden){K(t,{restoreFocus:!0});return}K(t,{restoreFocus:!1});let n=e.dataset?.helpTitle||"Alert Guide",c=e.dataset?.helpDesc||"",r=e.dataset?.helpExtra||"";s.innerHTML=`
    <div class="s4-help-popover-head">
      <span class="s4-help-popover-badge">Catalog Plain-Language Guide</span>
      <button type="button" class="s4-help-popover-close" data-action="s4-close-help" aria-label="Close guide">&times;</button>
    </div>
    <h4 class="s4-help-popover-title" id="s4-help-popover-title">${o(n)}</h4>
    <p class="s4-help-popover-desc">${o(c)}</p>
    ${r?`<div class="s4-help-popover-threshold"><span class="s4-help-popover-threshold-label">Threshold &amp; Details</span><span class="s4-help-popover-threshold-text">${o(r)}</span></div>`:""}
    <div class="s4-help-popover-footer">
      <span>Press Esc to close</span>
    </div>
  `,s.hidden=!1,e.setAttribute("aria-expanded","true"),e.classList?.add?.("is-active"),ee.set(t,e)}function Ye(e){!e||ye.has(e)||typeof e.addEventListener!="function"||(ye.add(e),e.addEventListener("click",t=>{let s=t.target?.closest?.("[data-action]");if(!s||!e.contains(s)){let n=e.querySelector?.("#s4-help-popover");n&&!n.hidden&&!n.contains(t.target)&&K(e,{restoreFocus:!1});return}let i=s.dataset.action;i==="s4-preview-tone"?typeof window.s4PreviewTone=="function"&&window.s4PreviewTone(s.dataset.soundId):i==="s4-toggle-expand-feed"?xe(s.dataset.feedId):i==="s4-toggle-help"?(t.stopPropagation?.(),$e(s,e)):i==="s4-close-help"&&(t.stopPropagation?.(),K(e,{restoreFocus:!0}))}),e.addEventListener("keydown",t=>{if(t.key==="Escape"){let s=e.querySelector?.("#s4-help-popover");s&&!s.hidden&&(t.preventDefault?.(),K(e,{restoreFocus:!0}));return}if(t.key==="Enter"||t.key===" "){let s=t.target?.closest?.('[data-action="s4-toggle-help"]');s&&e.contains(s)&&(t.preventDefault?.(),$e(s,e))}}),typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("keydown",t=>{if(t.key!=="Escape")return;let s=e.querySelector?.("#s4-help-popover");s&&!s.hidden&&(t.preventDefault?.(),K(e,{restoreFocus:!0}))}),e.addEventListener("change",t=>{let s=t.target?.closest?.("[data-action]");if(!s||!e.contains(s))return;let i=s.dataset.action;i==="s4-update-threshold-bool"?Te(s.dataset.thresholdPath,s.checked):i==="s4-update-lifecycle"?ot(s.dataset.eventKey,s.dataset.lifecycleField,s.checked):i==="s4-set-event-override"&&lt(s.dataset.eventKey,s.value)}))}function w(){let e=document.getElementById("settings-4screen-root");if(!e)return;if(Ye(e),!a.loaded){e.innerHTML='<div class="s4-muted-note">Loading settings\u2026</div>';return}let t=we();!t&&(a.activeTab==="feeds"||a.activeTab==="dispatchers")&&(a.activeTab="alerts");let s=X[a.activeTab]||X.alerts,i=[{id:"alerts",label:"Alerts",shortLabel:"Alerts",icon:G.alerts},{id:"contacts",label:"Dispatch",shortLabel:"Dispatch",icon:G.contacts}],n=t?[{id:"feeds",label:"Feed Endpoints",shortLabel:"Feeds",icon:G.feeds},{id:"dispatchers",label:"Dispatchers",shortLabel:"Dispatchers",icon:G.dispatchers}]:[],c=[...i,...n],r="";a.activeTab==="alerts"?r=ge({userAlerts:a.userAlerts,catalog:a.catalog,soundCatalog:a.soundCatalog,feedStatus:Se(),search:a.search,filterLevel:a.filterLevel,expandedFeedIds:a.expandedFeedIds,showLevelEditor:a.showLevelEditor}):a.activeTab==="contacts"?r=be({userContacts:a.userContacts,dispatcherAvailability:a.dispatcherAvailability,isAdmin:t,displayRollup:a.userAlerts?.displayRollup!==!1,testResults:a.testResults,testingKeys:a.testingKeys}):a.activeTab==="feeds"?r=me({systemFeeds:a.systemFeeds,catalog:a.catalog,expandedFeedConfigId:a.expandedFeedConfigId,liveFeedStatus:H.currentFeedStatus?.feeds||null,testResults:a.testResults,testingKeys:a.testingKeys}):a.activeTab==="dispatchers"&&(r=fe({systemDispatchers:a.systemDispatchers,expandedDispatcherId:a.expandedDispatcherId,testResults:a.testResults,testingKeys:a.testingKeys}));let p=a.dirtySlices.size,d=Ae(p),g=b=>`
    <button type="button" class="s4-nav-item ${a.activeTab===b.id?"active":""}" data-click-action="s4SwitchTab" data-action-arg="${b.id}">
      <span class="s4-nav-icon">${b.icon}</span>
      <span class="s4-nav-label">${b.label}</span>
    </button>
  `;e.innerHTML=`
    <div class="s4-workspace">
      <header class="s4-header">
        <div class="s4-header-brand">
          <span class="s4-brand-icon">${G.radar}</span>
          <h2 class="s4-header-title">Settings</h2>
          <span class="s4-endpoint-pill">${s.endpoint}</span>
          <span class="s4-storage-pill">${s.storageKey}</span>
        </div>
        <div class="s4-header-actions">
          ${ke(p,s)}
        </div>
      </header>

      <div class="s4-mobile-switcher" role="tablist" aria-label="Settings sections">
        ${c.map(b=>`
          <button type="button" role="tab" aria-selected="${a.activeTab===b.id?"true":"false"}" class="s4-mobile-seg ${a.activeTab===b.id?"active":""}" data-click-action="s4SwitchTab" data-action-arg="${b.id}">
            ${b.shortLabel}
          </button>
        `).join("")}
      </div>

      <div class="s4-shell">
        <aside class="s4-nav" aria-label="Settings sections">
          <div class="s4-nav-group">
            <div class="s4-nav-group-title">Your Settings</div>
            ${i.map(g).join("")}
          </div>
          ${n.length>0?`
            <div class="s4-nav-group">
              <div class="s4-nav-group-title">Admin / System</div>
              ${n.map(g).join("")}
            </div>
          `:""}
          <div class="s4-rail-info">
            <div class="s4-rail-info-title">${s.railTitle}</div>
            <p class="s4-rail-info-note">${s.railNote}</p>
          </div>
        </aside>
        <div class="s4-main">${r}</div>
      </div>
      <div id="s4-help-popover" class="s4-help-popover" role="dialog" aria-labelledby="s4-help-popover-title" aria-modal="false" hidden></div>
    </div>
    ${d}
  `}function Ze(e){a.activeTab=e,w()}function Xe(e){a.showLevelEditor=e!==void 0?!!e:!a.showLevelEditor,w()}function et(e){a.search=String(e||""),We()||w()}function tt(e){a.filterLevel=String(e||"all"),w()}function xe(e){e&&(a.expandedFeedIds.has(e)?a.expandedFeedIds.delete(e):a.expandedFeedIds.add(e),w())}function st(){if(a.expandedFeedIds.size>0)a.expandedFeedIds.clear();else for(let e of a.catalog||[])e?.id&&a.expandedFeedIds.add(e.id);w()}function at(e,t){m(a.userAlerts,`feeds.${e}.enabled`,!!t),k("alerts")}function it(e,t){if(!t||t==="mixed")return;let s=(a.catalog||[]).find(n=>n.id===e),i=Array.isArray(s?.categories)&&s.categories.length>0?s.categories:null;if(i){for(let n of i)n?.id&&m(a.userAlerts,`mobileAlertProfile.categoryDefaults.${n.id}`,t);i.length>1&&a.userAlerts?.mobileAlertProfile?.categoryDefaults?.[e]!==void 0&&delete a.userAlerts.mobileAlertProfile.categoryDefaults[e]}else m(a.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t);k("alerts")}function nt(e,t){!e||!t||(m(a.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t),k("alerts"))}function lt(e,t){a.userAlerts.mobileAlertProfile||(a.userAlerts.mobileAlertProfile={}),a.userAlerts.mobileAlertProfile.eventOverrides||(a.userAlerts.mobileAlertProfile.eventOverrides={}),t?a.userAlerts.mobileAlertProfile.eventOverrides[e]=t:delete a.userAlerts.mobileAlertProfile.eventOverrides[e],k("alerts")}function Te(e,t){m(a.userAlerts,e,t),k("alerts")}function ot(e,t,s){m(a.userAlerts,`notificationRules.${e}.${t}`,!!s),k("alerts")}function rt(e,t,s){if(m(a.userAlerts,`mobileAlertProfile.tiers.${e}.${t}`,s),t==="overrideVolume"){a.dirtySlices.add("alerts"),Qe(e,s)||w();return}k("alerts")}function ct(e,t){a.userAlerts[e]=t,k("alerts")}function dt(e,t){m(a.userAlerts,`quietHours.${e}`,t),k("alerts")}function pt(e,t){let s=new Set(a.userAlerts?.quietHours?.bypassLevels||["critical"]);t?s.add(e):s.delete(e),m(a.userAlerts,"quietHours.bypassLevels",Array.from(s)),k("alerts")}function ut(e){let t=Number(e||0);m(a.userAlerts,"snooze.untilIso",t>0?new Date(Date.now()+t*36e5).toISOString():null),k("alerts")}function ht(e,t){m(a.userAlerts,`allClear.${e}`,t),k("alerts")}function vt(e,t){m(a.userAlerts,`allClear.perLevel.${e}`,t),k("alerts")}function gt(e){let t=ie[e];t&&(m(a.userAlerts,"quietHours.bypassLevels",[...t.bypassLevels]),m(a.userAlerts,"allClear.defaultLevel",t.allClearDefault),m(a.userAlerts,"mobileAlertProfile.categoryDefaults",{...t.categoryDefaults}),$(`Applied "${t.label}" preset (unsaved).`),k("alerts"))}function bt(e,t,s){m(a.userContacts,`${e}.${t}`,s),k("contacts")}function ft(e,t,s){let i=new Set(a.userContacts?.[e]?.levels||[]);s?i.add(t):i.delete(t),m(a.userContacts,`${e}.levels`,Array.from(i)),k("contacts")}function z(e,t=null,s=Date.now()){let i=t?.details&&typeof t.details=="object"?t.details:null,n=e&&typeof e=="object"?e:i||{},c=t?!1:n.success!==!1,r=Number.isFinite(Number(n.latencyMs))?Math.max(0,Math.round(Number(n.latencyMs))):Math.max(0,Date.now()-s);return{success:c,status:n.status||(c?"ok":"error"),latencyMs:r,checkedAt:n.checkedAt||new Date().toISOString(),message:n.message||(t?t.message:"")||(c?"Verified.":"Test failed."),error:n.error||(t?t.message:null)}}async function mt(e){let t=`contact:${e}`,s=Date.now();a.testingKeys.add(t),w();try{let i=await L(`/api/me/contacts/${e}/test`,{method:"POST"}),n=z(i,null,s);a.testResults[t]=n,$(n.message||`Test triggered for ${e}.`)}catch(i){let n=z(null,i,s);a.testResults[t]=n,$(`Test failed: ${n.message}`)}finally{a.testingKeys.delete(t),w()}}function yt(e,t){m(a.systemFeeds,`feeds.${e}.enabled`,!!t),k("feeds")}function $t(e){a.expandedFeedConfigId=a.expandedFeedConfigId===e?null:e,w()}function wt(e,t){m(a.systemFeeds,e,t),k("feeds")}async function St(e){let t=`feed:${e}`,s=Date.now();a.testingKeys.add(t),w();try{let i=await L(`/api/admin/feeds/${e}/test`,{method:"POST"}),n=z(i,null,s);a.testResults[t]=n,$(n.message||`${e.toUpperCase()} verified.`)}catch(i){let n=z(null,i,s);a.testResults[t]=n,$(`Feed test failed: ${n.message}`)}finally{a.testingKeys.delete(t),w()}}function At(e){a.expandedDispatcherId=a.expandedDispatcherId===e?null:e,w()}function kt(e,t){m(a.systemDispatchers,e,t),k("dispatchers")}async function xt(e){let t=`dispatcher:${e}`,s=Date.now();a.testingKeys.add(t),w();try{let i=await L(`/api/admin/dispatchers/${e}/test`,{method:"POST"}),n=z(i,null,s);a.testResults[t]=n,$(n.message||`${e} gateway ready.`)}catch(i){let n=z(null,i,s);a.testResults[t]=n,$(`Dispatcher test failed: ${n.message}`)}finally{a.testingKeys.delete(t),w()}}async function Tt(e,t,s){let i=document.getElementById(s),n=i?.value?.trim();if(!n){$("Paste a credential value first.");return}let c={};m(c,t,{value:n});try{let p=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(c)}),d=e==="feed"?p?.feeds:p?.dispatchers;oe(e,d,[t]),i&&(i.value=""),$("Credential saved securely (write-only)."),w()}catch(r){$(`Failed to save credential: ${r.message}`)}}async function Ct(){let e=document.getElementById("s4-secret-ses-key"),t=document.getElementById("s4-secret-ses-sec"),s=e?.value?.trim(),i=t?.value?.trim();if(!s&&!i){$("Paste an AWS Access Key ID or Secret Access Key first.");return}let n={};s&&(n.sesKeyId={value:s}),i&&(n.sesSecret={value:i});try{let c=await L("/api/admin/dispatchers",{method:"PUT",body:JSON.stringify({email:n})});a.systemDispatchers=c.dispatchers,e&&s&&(e.value=""),t&&i&&(t.value=""),$("SES credentials saved securely (write-only)."),w()}catch(c){$(`Failed to save SES credentials: ${c.message}`)}}async function ss(e,t=[]){let s={},i=[],n=[];for(let c of t||[]){if(!c?.fieldPath||!c?.inputId)continue;let r=document.getElementById(c.inputId),p=r?.value?.trim();p&&(m(s,c.fieldPath,{value:p}),i.push(r),n.push(c.fieldPath))}if(n.length===0){$("Paste a credential value first.");return}try{let r=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(s)}),p=e==="feed"?r?.feeds:r?.dispatchers;oe(e,p,n);for(let d of i)d&&(d.value="");$("Credentials saved securely (write-only)."),w()}catch(c){$(`Failed to save credentials: ${c.message}`)}}async function Dt(e,t){let s={};m(s,t,{clear:!0});try{let n=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(s)}),c=e==="feed"?n?.feeds:n?.dispatchers;oe(e,c,[t]),$("Saved credential cleared."),w()}catch(i){$(`Failed to clear credential: ${i.message}`)}}function Lt(){a.origUserAlerts&&(a.userAlerts=JSON.parse(JSON.stringify(a.origUserAlerts))),a.origUserContacts&&(a.userContacts=JSON.parse(JSON.stringify(a.origUserContacts))),a.origSystemFeeds&&(a.systemFeeds=JSON.parse(JSON.stringify(a.origSystemFeeds))),a.origSystemDispatchers&&(a.systemDispatchers=JSON.parse(JSON.stringify(a.origSystemDispatchers))),a.dirtySlices.clear(),$("Discarded unsaved changes."),w()}async function Et(){try{let e=[];a.dirtySlices.has("alerts")&&e.push(L("/api/me/alerts",{method:"PUT",body:JSON.stringify({alerts:a.userAlerts})})),a.dirtySlices.has("contacts")&&e.push(L("/api/me/contacts",{method:"PUT",body:JSON.stringify({contacts:a.userContacts})})),a.dirtySlices.has("feeds")&&e.push(L("/api/admin/feeds",{method:"PUT",body:JSON.stringify(a.systemFeeds)})),a.dirtySlices.has("dispatchers")&&e.push(L("/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(a.systemDispatchers)})),await Promise.all(e),await Ge(),$("Settings saved.")}catch(e){$(`Save failed: ${e.message}`)}}typeof window<"u"&&typeof window.addEventListener=="function"&&window.addEventListener("beforeunload",e=>{a.dirtySlices.size>0&&(e.preventDefault(),e.returnValue="")});typeof window<"u"&&(window.s4SwitchTab=Ze,window.s4ToggleLevelEditor=Xe,window.s4SetSearch=et,window.s4SetFilter=tt,window.s4ToggleExpandFeed=xe,window.s4ToggleAllFeeds=st,window.s4ToggleUserFeed=at,window.s4SetFeedDefaultLevel=it,window.s4SetCategoryDefaultLevel=nt,window.s4UpdateThreshold=Te,window.s4UpdateTierField=rt,window.s4UpdateSimpleField=ct,window.s4UpdateQuietHours=dt,window.s4ToggleQuietBypass=pt,window.s4SetSnooze=ut,window.s4UpdateAllClear=ht,window.s4UpdateAllClearPerLevel=vt,window.s4ApplyPosturePreset=gt,window.s4PreviewTone=ve,window.s4UpdateContactField=bt,window.s4ToggleContactLevel=ft,window.s4TestContactMethod=mt,window.s4ToggleAdminFeed=yt,window.s4ToggleAdminFeedConfig=$t,window.s4UpdateAdminFeedField=wt,window.s4TestAdminFeed=St,window.s4ToggleDispatcherConfig=At,window.s4UpdateDispatcherField=kt,window.s4TestDispatcher=xt,window.s4SaveSecret=Tt,window.s4SaveSesSecrets=Ct,window.s4ClearSecret=Dt,window.s4DiscardAll=Lt,window.s4SaveAll=Et);export{Ye as bindSettings4ScreenDelegation,K as closeSettingsHelpPopover,Ge as load4ScreenSettings,$e as openSettingsHelpPopover,w as render4ScreenSettings,gt as s4ApplyPosturePreset,Dt as s4ClearSecret,Lt as s4DiscardAll,Et as s4SaveAll,Tt as s4SaveSecret,ss as s4SaveSecretBatch,Ct as s4SaveSesSecrets,nt as s4SetCategoryDefaultLevel,lt as s4SetEventOverride,it as s4SetFeedDefaultLevel,tt as s4SetFilter,et as s4SetSearch,ut as s4SetSnooze,Ze as s4SwitchTab,St as s4TestAdminFeed,mt as s4TestContactMethod,xt as s4TestDispatcher,yt as s4ToggleAdminFeed,$t as s4ToggleAdminFeedConfig,st as s4ToggleAllFeeds,ft as s4ToggleContactLevel,At as s4ToggleDispatcherConfig,xe as s4ToggleExpandFeed,Xe as s4ToggleLevelEditor,pt as s4ToggleQuietBypass,at as s4ToggleUserFeed,wt as s4UpdateAdminFeedField,ht as s4UpdateAllClear,vt as s4UpdateAllClearPerLevel,bt as s4UpdateContactField,kt as s4UpdateDispatcherField,ot as s4UpdateLifecycleRule,dt as s4UpdateQuietHours,ct as s4UpdateSimpleField,Te as s4UpdateThreshold,rt as s4UpdateTierField};
