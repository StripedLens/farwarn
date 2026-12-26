// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{X as L,a as R,q as l,s as y}from"./chunk-LFMGDUAD.js";var x=Object.freeze({critical:{label:"Critical",color:"var(--accent-red)",cls:"s4-lvl-critical"},urgent:{label:"Urgent",color:"var(--urgency-high)",cls:"s4-lvl-urgent"},standard:{label:"Standard",color:"var(--accent-yellow)",cls:"s4-lvl-standard"},subtle:{label:"Notice",color:"var(--urgency-subtle)",cls:"s4-lvl-subtle"},off:{label:"Off",color:"var(--urgency-off)",cls:"s4-lvl-off"}}),J=["critical","urgent","standard","subtle"],Me=Object.freeze([{id:"eas_attention",label:"Attention Tone"},{id:"klaxon_pulse",label:"Pulsing Tone"},{id:"high_low_siren",label:"High-Low Tone"},{id:"classic_bell",label:"Classic Bell"},{id:"urgent_triad",label:"Ascending Triad"},{id:"double_ping",label:"Double Ping"},{id:"radar_blip",label:"Radar Ping"},{id:"soft_chime",label:"Soft Chime"},{id:"none",label:"Silent (No Sound)"}]);function D({id:e,title:t,description:a,helpText:i=""}){return!t||!a?"":`<button type="button" class="s4-help-trigger" data-action="s4-toggle-help" data-help-id="${l(e||t)}" data-help-title="${l(t)}" data-help-desc="${l(a)}" data-help-extra="${l(i)}" aria-expanded="false" aria-controls="s4-help-popover" aria-label="Help: ${l(t)}">i</button>`}var ue=Object.freeze({nws:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',spc:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',wpc:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.2A4.5 4.5 0 0 0 17.5 8h-1.8A7 7 0 1 0 4 14.9"/><path d="M8 19v2"/><path d="M12 17v4"/><path d="M16 19v2"/></svg>',usgs:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',nifc:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',nhc:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2a10 10 0 0 1 9.5 6.8"/><path d="M12 22a10 10 0 0 1-9.5-6.8"/></svg>',tsunami:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 16c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 11c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/></svg>',airnow:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.59 4.59A2 2 0 1 1 11 8H2"/><path d="M12.59 19.41A2 2 0 1 0 14 16H2"/><path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2"/></svg>',space:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/></svg>',ipaws:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',gdelt:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'}),ne=Object.freeze({critical_24x7:{label:"High-Alert (24/7)",bypassLevels:["critical","urgent"],allClearDefault:"standard",categoryDefaults:{nws_severe:"critical",nws_tropical:"critical",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"urgent",nws_marine_other:"standard",spc:"standard",wpc:"standard",usgs:"urgent",nifc:"urgent",nhc:"critical",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical",gdelt:"subtle"}},balanced:{label:"Balanced",bypassLevels:["critical"],allClearDefault:"subtle",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"standard",nws_marine_other:"subtle",spc:"subtle",wpc:"subtle",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical",gdelt:"subtle"}},emergency_only:{label:"Critical Only",bypassLevels:["critical"],allClearDefault:"off",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"standard",nws_winter:"off",nws_fire_wind:"off",nws_marine_other:"off",spc:"off",wpc:"off",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"off",space:"off",ipaws:"critical",gdelt:"off"}}}),B=null;function ge(e="double_ping"){if(e==="none"){y("Notice level is silent (no audio preview).");return}try{let t=window.AudioContext||window.webkitAudioContext;if(!t)return;B||(B=new t);let a=B.createOscillator(),i=B.createGain();a.connect(i),i.connect(B.destination);let n={eas_attention:[853,"square",.35],klaxon_pulse:[660,"sawtooth",.3],high_low_siren:[740,"triangle",.3],classic_bell:[980,"sine",.25],urgent_triad:[660,"triangle",.25],double_ping:[523,"sine",.2],radar_blip:[784,"sine",.18],soft_chime:[440,"sine",.16]},[p,r,o]=n[e]||[523,"sine",.2];a.type=r,a.frequency.value=p,i.gain.setValueAtTime(.08,B.currentTime),i.gain.exponentialRampToValueAtTime(.001,B.currentTime+o),a.start(),a.stop(B.currentTime+o)}catch{y("Audio preview unavailable in this browser.")}}function Ne(e={}){let t=(o,v)=>{let b=String(o||v).match(/^(\d{1,2}):(\d{2})$/);return b?Math.min(100,Math.max(0,(Number(b[1])*60+Number(b[2]))/1440*100)):0},a=e.enabled!==!1,i=t(e.startTime,"20:00"),n=t(e.endTime,"08:00");return`
    <div class="s4-qh-track" aria-label="24-hour quiet hours timeline">
      ${(a?i>n?[[i,100-i],[0,n]]:[[i,Math.max(0,n-i)]]:[]).map(([o,v])=>`<div class="s4-qh-band" style="left:${o.toFixed(2)}%;width:${v.toFixed(2)}%;"></div>`).join("")}
    </div>
    <div class="s4-qh-axis">
      <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span>
    </div>
  `}var ae=Object.freeze([{value:"America/New_York",label:"America/New_York (ET)"},{value:"America/Chicago",label:"America/Chicago (CT)"},{value:"America/Denver",label:"America/Denver (MT)"},{value:"America/Phoenix",label:"America/Phoenix (MST)"},{value:"America/Los_Angeles",label:"America/Los_Angeles (PT)"},{value:"America/Anchorage",label:"America/Anchorage (AKT)"},{value:"America/Adak",label:"America/Adak (HST/HDT)"},{value:"Pacific/Honolulu",label:"Pacific/Honolulu (HST)"},{value:"America/Puerto_Rico",label:"America/Puerto_Rico (AST)"},{value:"UTC",label:"UTC"},{value:"Europe/London",label:"Europe/London (GMT/BST)"},{value:"Europe/Berlin",label:"Europe/Berlin (CET)"},{value:"Asia/Tokyo",label:"Asia/Tokyo (JST)"},{value:"Australia/Sydney",label:"Australia/Sydney (AET)"}]);function ie(e,t,a={}){let i=e?.id||t.id;return a?.[i]?a[i]:i==="wpc"&&a?.wpc_ero?a.wpc_ero:e?.defaultLevel||t.defaultLevel||"standard"}function he(e,t={}){let a=Array.isArray(e.categories)&&e.categories.length>0?e.categories:null;if(!a){let p=t?.[e.id]||(e.id==="wpc"?t?.wpc_ero:null)||e.defaultLevel||"standard";return{level:p,isMixed:!1,categoryLevels:[p]}}let i=a.map(p=>ie(p,e,t));return new Set(i).size>1?{level:"mixed",isMixed:!0,categoryLevels:i}:{level:i[0],isMixed:!1,categoryLevels:i}}function Pe(e){let t=new Set;for(let a of e.categories||[])for(let i of a.events||[])i?.key&&t.add(i.key);return t}function ve(e,t={}){let a=Pe(e),i=Object.entries(t||{});return a.size>0?i.filter(([n])=>a.has(n)?!0:e.id==="wpc"&&n.startsWith("wpc_ero:")?a.has(`wpc:${n.slice(8)}`):!1):i.filter(([n])=>n.startsWith(`${e.id}:`))}function le({userAlerts:e,catalog:t,feedStatus:a,search:i="",filterLevel:n="all",expandedFeedId:p=null,expandedFeedIds:r=null}){let o=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},v=i.trim().toLowerCase(),b=r instanceof Set?r:p?new Set([p]):new Set,A=(t||[]).filter(u=>{let{categoryLevels:w}=he(u,o.categoryDefaults),f=ve(u,o.eventOverrides);return!v||u.label.toLowerCase().includes(v)||u.id.toLowerCase().includes(v)||(u.categories||[]).some(d=>d.label&&d.label.toLowerCase().includes(v)||(d.events||[]).some(N=>N.label.toLowerCase().includes(v)))?n==="all"?!0:n==="customized"?f.length>0:w.includes(n)||f.some(([,d])=>d===n):!1}),$=(t||[]).filter(u=>e?.feeds?.[u.id]?.enabled!==!1&&a?.[u.id]?.enabled!==!1).length;return{html:A.map((u,w)=>{let f=a?.[u.id]?.enabled===!1,M=e?.feeds?.[u.id]?.enabled!==!1,{level:d,isMixed:N}=he(u,o.categoryDefaults),P=N?{label:"Mixed",cls:"s4-lvl-mixed"}:x[d]||x.standard,O=b.has(u.id),U=ve(u,o.eventOverrides).length,V=ue[u.id]||ue.nws,h=(u.thresholds||[]).length>0,T=(u.categories||[]).some(g=>(g.events||[]).length>0),j=(u.categories||[]).length>1?`
          <div class="s4-subcat-box">
            <div class="s4-subhead">Subcategory Defaults</div>
            <div class="s4-subcat-grid">
              ${u.categories.map(g=>{let _=ie(g,u,o.categoryDefaults),k=x[_]||x.standard;return`
                    <div class="s4-subcat-row">
                      <span class="s4-subcat-name">${l(g.label)}</span>
                      <select class="s4-level-select ${k.cls}" aria-label="Default level for ${l(g.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${l(g.id)}">
                        ${["critical","urgent","standard","subtle","off"].map(F=>`<option value="${F}" ${_===F?"selected":""}>${x[F].label}</option>`).join("")}
                      </select>
                    </div>
                  `}).join("")}
            </div>
          </div>
        `:"",te=h?`
          <div class="s4-feed-col">
            <div class="s4-subhead">Detection Parameters</div>
            <div class="s4-param-grid">
              ${u.thresholds.map(g=>{let _=g.path.split("."),k=e;for(let H of _)k=k?.[H];k===void 0&&(k=g.default);let F=`s4-thresh-${u.id}-${g.key}`.replace(/[^a-zA-Z0-9_-]/g,"_"),Y=D({id:`thresh:${u.id}:${g.key}`,title:g.plainLabel||g.label,description:g.description||`Configures ${g.label} for ${u.label}.`,helpText:g.helpText||""});return g.type==="boolean"?`
                      <div class="s4-param-tile s4-param-tile-bool">
                        <label class="s4-check" for="${F}">
                          <input type="checkbox" id="${F}" ${k?"checked":""} data-action="s4-update-threshold-bool" data-threshold-path="${l(g.path)}">
                          <span>${l(g.label)}</span>
                        </label>
                        ${Y}
                      </div>
                    `:g.type==="select"?`
                      <div class="s4-param-tile s4-field">
                        <div class="s4-field-label-row">
                          <label for="${F}">${l(g.label)}</label>
                          ${Y}
                        </div>
                        <select id="${F}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${l(g.path)}">
                          ${(g.options||[]).map(H=>`<option value="${l(H.value)}" ${String(k)===String(H.value)?"selected":""}>${l(H.label)}</option>`).join("")}
                        </select>
                      </div>
                    `:`
                    <div class="s4-param-tile s4-field">
                      <div class="s4-field-label-row">
                        <label for="${F}">${l(g.label)}${g.unit?` (${l(g.unit)})`:""}</label>
                        ${Y}
                      </div>
                      <input type="number" id="${F}" class="s4-mono-input" min="${g.min}" max="${g.max}" step="${g.step}" value="${l(k)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${l(g.path)}">
                    </div>
                  `}).join("")}
            </div>
          </div>
        `:"",G=T?`
          <div class="s4-feed-col">
            <div class="s4-subhead">Severity Tiers &amp; Lifecycle Rules</div>
            <div class="s4-event-list">
              ${u.categories.map(g=>{let _=ie(g,u,o.categoryDefaults);return(g.events||[]).map(k=>{let F=o.eventOverrides?.[k.key]||"",H=x[F||_]||x.standard,Z=e?.notificationRules?.[k.key]||{},de=Z.extended!==void 0?!!Z.extended:!0,pe=Z.ended!==void 0?!!Z.ended:!0,Fe=D({id:`event:${k.key}`,title:k.plainLabel||k.label,description:k.description||`${k.label} alerts from ${u.label}.`,helpText:k.helpText||""});return`
                        <div class="s4-event-row ${F==="off"?"is-muted":""}">
                          <div class="s4-event-name-wrap">
                            <span class="s4-event-name">${l(k.label)}</span>
                            ${Fe}
                          </div>
                          <div class="s4-event-controls">
                            <label class="s4-mini-pill ${de?"active":""}" title="Notify when this alert is updated or extended">
                              <input type="checkbox" ${de?"checked":""} aria-label="Notify on updates for ${l(k.label)}" data-action="s4-update-lifecycle" data-event-key="${l(k.key)}" data-lifecycle-field="extended"> Updates
                            </label>
                            <label class="s4-mini-pill ${pe?"active":""}" title="Notify when this alert ends (All-Clear)">
                              <input type="checkbox" ${pe?"checked":""} aria-label="Notify when ended for ${l(k.label)}" data-action="s4-update-lifecycle" data-event-key="${l(k.key)}" data-lifecycle-field="ended"> Ended
                            </label>
                            <select class="s4-level-select ${H.cls}" aria-label="Alert level for ${l(k.label)}" data-action="s4-set-event-override" data-event-key="${l(k.key)}">
                              <option value="" ${F?"":"selected"}>Inherit (${x[_]?.label||"Standard"})</option>
                              ${["critical","urgent","standard","subtle","off"].map(se=>`<option value="${se}" ${F===se?"selected":""}>${x[se].label}</option>`).join("")}
                            </select>
                          </div>
                        </div>
                      `}).join("")}).join("")}
            </div>
          </div>
        `:"",Ee=O?`
      <div class="s4-feed-expand">
        ${j}
        ${T||h?`<div class="s4-feed-body-grid ${T&&h?"is-two-col":""}">${G}${te}</div>`:`<div class="s4-muted-note">Uses feed-level default (${P.label}) across all monitored locations.</div>`}
      </div>
        `:"",Le=D({id:`feed:${u.id}`,title:u.plainLabel||u.label,description:u.description||`${u.label} location alerts checked every ${u.cadenceMinutes} minutes.`,helpText:u.helpText||`Polled every ${u.cadenceMinutes} minutes.`});return`
      <div class="s4-feed-row s4-feed-card ${!M||f?"is-off":""} ${O?"is-expanded":""}" data-feed-id="${l(u.id)}">
        <div class="s4-feed-head">
          <label class="switch-toggle" title="Enable ${l(u.label)}">
            <input type="checkbox" aria-label="Enable ${l(u.label)}" ${M?"checked":""} data-change-action="s4ToggleUserFeed" data-action-arg="${l(u.id)}">
            <span class="switch-slider"></span>
          </label>
          <span class="s4-feed-icon ${P.cls}">${V}</span>
          <button type="button" class="s4-feed-title-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${l(u.id)}">
            <span class="s4-feed-name">${w+1}. ${l(u.label)}</span>
            <span class="s4-mono-pill">${l(u.id)} \xB7 every ${u.cadenceMinutes}m</span>
            ${f?'<span class="s4-warn-pill">Feed off</span>':""}
            ${U>0?`<span class="s4-subtle-pill">${U} custom</span>`:""}
          </button>
          ${Le}
          <select class="s4-level-select ${P.cls}" aria-label="Default level for ${l(u.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${l(u.id)}">
            ${N?'<option value="mixed" selected disabled>Mixed</option>':""}
            ${["critical","urgent","standard","subtle","off"].map(g=>`<option value="${g}" ${!N&&d===g?"selected":""}>${x[g].label}</option>`).join("")}
          </select>
          <button type="button" class="s4-btn-icon" data-action="s4-toggle-expand-feed" data-feed-id="${l(u.id)}" aria-expanded="${O?"true":"false"}" aria-label="${O?"Collapse":"Expand"} ${l(u.label)}">${O?"\u25B4":"\u25BE"}</button>
        </div>
        ${Ee}
      </div>
    `}).join("")||'<div class="s4-muted-note">No feeds match your filter.</div>',filteredCount:A.length,activeFeedCount:$}}function be({userAlerts:e,catalog:t,soundCatalog:a=null,feedStatus:i,search:n="",filterLevel:p="all",expandedFeedId:r=null,expandedFeedIds:o=null,showLevelEditor:v=!1}){let b=Array.isArray(a)&&a.length>0?a:Me,A=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},$=e?.quietHours||{enabled:!0,startTime:"20:00",endTime:"08:00",bypassLevels:["critical"]},c=e?.timeZone||"America/New_York",u=ae.some(h=>h.value===c)?ae:[{value:c,label:c},...ae],w=e?.allClear||{mode:"uniform",defaultLevel:"subtle",perLevel:{}},f=e?.snooze||{untilIso:null,criticalBypass:!0},M=f.untilIso&&new Date(f.untilIso).getTime()>Date.now(),N=(o instanceof Set?o:r?new Set([r]):new Set).size>0,P=v?`
    <div class="s4-level-editor">
      ${J.map(h=>{let T=x[h],E=A.tiers?.[h]||{};return`
          <div class="s4-tier-card" data-level="${h}">
            <div class="s4-tier-head">
              <span class="s4-summary-pill ${T.cls}">
                <span class="s4-level-dot ${T.cls}"></span>
                ${T.label}
              </span>
              <button type="button" class="s4-btn-ghost" data-action="s4-preview-tone" data-sound-id="${l(E.soundId||"double_ping")}">Preview Sound</button>
            </div>
            <div class="s4-tier-grid">
              <label class="s4-field">
                <span>Delivery Mode</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${h}" data-action-arg2="mode">
                  <option value="alarm" ${E.mode==="alarm"?"selected":""}>Full-Screen Alarm</option>
                  <option value="notification" ${E.mode==="notification"?"selected":""}>Notification Banner</option>
                  <option value="silent" ${E.mode==="silent"?"selected":""}>Silent Shade Only</option>
                </select>
              </label>
              <label class="s4-field">
                <span>Alert Sound</span>
                <select aria-label="${T.label} Alert Sound" data-change-action="s4UpdateTierFieldValue" data-action-arg="${h}" data-action-arg2="soundId">
                  ${b.map(j=>`
                    <option value="${l(j.id)}" ${(E.soundId||"double_ping")===j.id?"selected":""}>${l(j.label)}</option>
                  `).join("")}
                </select>
              </label>
              <label class="s4-field">
                <span>Vibration</span>
                <select data-change-action="s4UpdateTierFieldValue" data-action-arg="${h}" data-action-arg2="vibrate">
                  <option value="constant" ${E.vibrate==="constant"?"selected":""}>Constant</option>
                  <option value="once" ${E.vibrate==="once"?"selected":""}>Once</option>
                  <option value="none" ${E.vibrate==="none"?"selected":""}>None</option>
                </select>
              </label>
              <label class="s4-field">
                <span data-s4-volume-label="${h}">Volume (${Math.round((E.overrideVolume??.8)*100)}%)</span>
                <input type="range" min="0" max="1" step="0.05" value="${E.overrideVolume??.8}" data-input-action="s4UpdateTierFieldNumber" data-action-arg="${h}" data-action-arg2="overrideVolume">
              </label>
            </div>
            <div class="s4-tier-checks">
              <label class="s4-check"><input type="checkbox" ${E.overrideSilent?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${h}" data-action-arg2="overrideSilent"> Override Silent Mode</label>
              <label class="s4-check"><input type="checkbox" ${E.bypassDnd?"checked":""} data-change-action="s4UpdateTierFieldChecked" data-action-arg="${h}" data-action-arg2="bypassDnd"> Bypass Do Not Disturb</label>
            </div>
          </div>
        `}).join("")}
    </div>
  `:"",{html:O,filteredCount:U,activeFeedCount:V}=le({userAlerts:e,catalog:t,feedStatus:i,search:n,filterLevel:p,expandedFeedId:r,expandedFeedIds:o});return`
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
              ${Object.entries(ne).map(([h,T])=>`<option value="${h}">${l(T.label)}</option>`).join("")}
            </select>
            <button type="button" class="s4-btn-secondary" data-click-action="s4ToggleLevelEditor">${v?"Hide Levels":"Customize 4 Levels"}</button>
            <span class="s4-muted">Map-only layers live in the Map dock.</span>
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds">${N?"Collapse All":"Expand All"}</button>
          </div>
        </div>
        ${P}
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types\u2026" value="${l(n)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all","critical","urgent","standard","subtle","off","customized"].map(h=>`
              <button type="button" class="s4-chip ${p===h?"active":""}" data-click-action="s4SetFilter" data-action-arg="${h}">${h==="all"?"All":h==="customized"?"Custom":x[h].label}</button>
            `).join("")}
          </div>
        </div>
        <div class="s4-feed-list">${O}</div>
      </div>

      <div class="s4-two-col">
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>Quiet Hours &amp; Snooze</h3>
              ${D({id:"section:quiet-hours",title:"Quiet Hours & Snooze",description:"Reduce overnight or temporary notifications for your tracked locations while letting selected higher-priority levels break through.",helpText:"By default, Critical alerts bypass Quiet Hours."})}
            </div>
            <label class="switch-toggle" title="Enable Quiet Hours">
              <input type="checkbox" aria-label="Enable Quiet Hours" ${$.enabled!==!1?"checked":""} data-change-action="s4UpdateQuietHoursChecked" data-action-arg="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          ${Ne($)}
          <div class="s4-qh-grid s4-mt-sm">
            <label class="s4-field">
              <span>Start</span>
              <input type="time" value="${l($.startTime||"20:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="startTime">
            </label>
            <label class="s4-field">
              <span>End</span>
              <input type="time" value="${l($.endTime||"08:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="endTime">
            </label>
            <label class="s4-field">
              <span>Timezone</span>
              <select aria-label="Quiet Hours Timezone" data-change-action="s4UpdateSimpleFieldValue" data-action-arg="timeZone">
                ${u.map(h=>`<option value="${l(h.value)}" ${c===h.value?"selected":""}>${l(h.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="s4-subhead">Levels Allowed to Bypass Quiet Hours</div>
          <div class="s4-tier-checks">
            ${J.map(h=>`<label class="s4-check"><input type="checkbox" ${($.bypassLevels||["critical"]).includes(h)?"checked":""} data-change-action="s4ToggleQuietBypass" data-action-arg="${h}"> ${x[h].label}</label>`).join("")}
          </div>
          <div class="s4-subhead">Quick Snooze</div>
          <div class="s4-chips">
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="1">1h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="4">4h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="0">${M?"Clear Snooze":"Off"}</button>
          </div>
          ${M?`<p class="s4-muted s4-mt-xs">Snoozed until ${l(new Date(f.untilIso).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}))}.</p>`:""}
        </div>

        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>All-Clear Notifications</h3>
              ${D({id:"section:all-clear",title:"All-Clear Notifications",description:"Choose how you are notified when an active alert affecting a tracked location ends or expires.",helpText:"Use Uniform for one shared level, or Customize per level to vary by original alert severity."})}
            </div>
            <select class="s4-level-select" aria-label="All-Clear mode" data-change-action="s4UpdateAllClearValue" data-action-arg="mode">
              <option value="uniform" ${w.mode!=="per_level"?"selected":""}>Same for all levels</option>
              <option value="per_level" ${w.mode==="per_level"?"selected":""}>Customize per level</option>
            </select>
          </div>
          ${w.mode!=="per_level"?`
            <label class="s4-field">
              <span>All-Clear Level</span>
              <select data-change-action="s4UpdateAllClearValue" data-action-arg="defaultLevel">
                ${["critical","urgent","standard","subtle","off"].map(h=>`<option value="${h}" ${(w.defaultLevel||"subtle")===h?"selected":""}>${x[h].label}</option>`).join("")}
              </select>
            </label>
          `:`
            <div class="s4-event-list">
              ${J.map(h=>`
                <div class="s4-event-row">
                  <span>When a <strong>${x[h].label}</strong> alert ends</span>
                  <select class="s4-level-select" aria-label="All-Clear level when ${x[h].label} alert ends" data-change-action="s4UpdateAllClearPerLevel" data-action-arg="${h}">
                    ${["critical","urgent","standard","subtle","off"].map(T=>`<option value="${T}" ${(w.perLevel?.[h]||w.defaultLevel||"subtle")===T?"selected":""}>${x[T].label}</option>`).join("")}
                  </select>
                </div>
              `).join("")}
            </div>
          `}
        </div>
      </div>
    </section>
  `}var Oe='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',Ue='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',Be='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="s4-test-spinner"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';function je(e,t=Date.now()){if(!e)return"";let a=typeof e=="number"?e:Date.parse(e);if(!Number.isFinite(a))return"";let i=Math.max(0,Math.round((t-a)/1e3));if(i<45)return"Checked just now";let n=Math.round(i/60);if(n<60)return`Checked ${n}m ago`;let p=Math.round(n/60);return p<24?`Checked ${p}h ago`:`Checked ${Math.round(p/24)}d ago`}function I(e,t={}){let{isTesting:a=!1,configureAction:i="",configureArg:n="",configureLabel:p="Configure"}=t;if(a)return`
      <div class="s4-test-strip is-testing" role="status" aria-live="polite">
        <span class="s4-test-strip-icon">${Be}</span>
        <div class="s4-test-strip-body">
          <span class="s4-test-strip-label">Testing\u2026</span>
          <span class="s4-test-strip-sep">\xB7</span>
          <span class="s4-test-strip-msg">Verifying live connectivity</span>
        </div>
      </div>
    `;if(!e||typeof e!="object")return"";let r=!!e.success,o=Number.isFinite(Number(e.latencyMs))?`${Math.max(0,Math.round(Number(e.latencyMs)))} ms`:"",v=String(e.message||e.error||(r?"Connection verified.":"Test failed.")),b=je(e.checkedAt),A=[];o&&A.push(`<span class="s4-test-strip-latency">${l(o)}</span>`),A.push(`<span class="s4-test-strip-msg">${l(v)}</span>`),b&&A.push(`<span class="s4-test-strip-time">${l(b)}</span>`);let $=!r&&i&&n?`<button type="button" class="s4-test-strip-action" data-click-action="${l(i)}" data-action-arg="${l(n)}">${l(p)}</button>`:"";return`
    <div class="s4-test-strip ${r?"is-pass":"is-fail"}" role="${r?"status":"alert"}" aria-live="polite">
      <span class="s4-test-strip-icon">${r?Oe:Ue}</span>
      <div class="s4-test-strip-body">
        <span class="s4-test-strip-label">${r?"Passed":"Failed"}</span>
        <span class="s4-test-strip-sep">\xB7</span>
        ${A.join('<span class="s4-test-strip-sep">\xB7</span>')}
      </div>
      ${$}
    </div>
  `}var _e=[{id:"email",label:"Email",placeholder:"you@company.com, ops@agency.gov"},{id:"telegram",label:"Telegram",placeholder:"-100123456789"},{id:"whatsapp",label:"WhatsApp",placeholder:"+15551234567"},{id:"signal",label:"Signal",placeholder:"+15559876543"}],He=[{tier:"critical",text:"Critical \xB7 Attention Tone"},{tier:"urgent",text:"Urgent \xB7 Heads-Up"},{tier:"standard",text:"Standard \xB7 Double Ping"},{tier:"subtle",text:"Notice \xB7 Silent Shade"}],q=Object.freeze({smartphone:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',tune:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>',desktop:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',web:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'});function Re(e){let t=String(e||"").toLowerCase();return t.includes("win")||t.includes("mac")||t.includes("linux")||t.includes("desktop")?q.desktop:t.includes("web")||t.includes("browser")||t.includes("chrome")?q.web:q.smartphone}function Ie(e){let t=e?.lastSeen||e?.updatedAt||e?.lastSeenIso;if(!t)return e?.platform?`${e.platform} \xB7 registered`:"Active session";let a=typeof t=="number"?t:Date.parse(t);if(!Number.isFinite(a))return String(t);let i=Math.max(0,Math.round((Date.now()-a)/6e4));if(i<1)return"Last seen just now";if(i<60)return`Last seen ${i}m ago`;let n=Math.round(i/60);return n<24?`Last seen ${n}h ago`:`Last seen ${Math.round(n/24)}d ago`}function fe({userContacts:e,dispatcherAvailability:t={},isAdmin:a=!1,displayRollup:i=!0,testResults:n={},testingKeys:p=new Set}){let r=Array.isArray(e?.devices)?e.devices:[],o=!!t?.push?.configured,v=c=>I(n?.[`contact:${c}`]||null,{isTesting:!!p?.has?.(`contact:${c}`)}),b=c=>!!p?.has?.(`contact:${c}`),A=r.length>0?r.map(c=>`
        <div class="s4-device-row">
          <div class="s4-device-info">
            <span class="s4-device-platform-icon">${Re(c.platform)}</span>
            <div class="s4-device-text">
              <strong class="s4-device-name">${l(c.deviceName||"Connected Device")}${c.platform?` \xB7 ${l(c.platform)}`:""}</strong>
              <span class="s4-device-seen">${l(Ie(c))}</span>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <span class="s4-status-pill ${o?"ok":"warn"}">${o?"Ready":"Push Needs Setup"}</span>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push">Test</button>
          </div>
        </div>
      `).join(""):'<div class="s4-device-empty">No mobile devices registered yet. Sign in on the Android, iOS, or Windows app to link a device automatically.</div>',$=_e.map(c=>{let u=t?.[c.id]||{enabled:!1,configured:!1},w=e?.[c.id]||{enabled:!1,destination:"",levels:["critical","urgent"]};return u.enabled?`
      <article class="s4-card s4-method-card">
        <div class="s4-method-body">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${l(c.label)}</h3>
              <span class="s4-status-pill ${u.configured?"ok":"warn"}">${u.configured?"Ready":"Needs Config"}</span>
            </div>
            <label class="switch-toggle" title="Enable ${l(c.label)} notifications">
              <input type="checkbox" aria-label="Enable ${l(c.label)} notifications" ${w.enabled?"checked":""} data-change-action="s4UpdateContactFieldChecked" data-action-arg="${c.id}" data-action-arg2="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <label class="s4-field">
            <span>Destination</span>
            <input type="text" class="s4-input-mono" aria-label="${l(c.label)} destination" placeholder="${l(c.placeholder)}" value="${l(w.destination||"")}" data-change-action="s4UpdateContactFieldValue" data-action-arg="${c.id}" data-action-arg2="destination">
          </label>
          <div class="s4-subhead">Send these alert levels</div>
          <div class="s4-tier-checks">
            ${J.map(f=>`
                <label class="s4-check">
                  <input type="checkbox" ${Array.isArray(w.levels)&&w.levels.includes(f)?"checked":""} data-change-action="s4ToggleContactLevel" data-action-arg="${c.id}" data-action-arg2="${f}">
                  <span class="s4-level-dot s4-dot-${f}"></span>
                  ${x[f].label}
                </label>
              `).join("")}
          </div>
        </div>
        ${v(c.id)}
        <footer class="s4-card-footer">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="${c.id}" ${b(c.id)?"disabled":""}>${b(c.id)?"Testing\u2026":"Send Test"}</button>
        </footer>
      </article>
    `:`
        <article class="s4-card s4-card-collapsed">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${l(c.label)}</h3>
              <span class="s4-subtle-pill">Disabled by admin</span>
            </div>
            ${a?'<button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4SwitchTab" data-action-arg="dispatchers">Configure in Dispatchers \u2192</button>':""}
          </div>
        </article>
      `}).join("");return`
    <section class="s4-section">
      <div class="s4-card s4-pinned-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${q.smartphone}</span>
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
            ${q.tune}
            <span>Device Notification Settings</span>
          </button>
        </div>

        <div class="s4-os-channels-strip">
          <span class="s4-os-channels-label">4 Local OS Channels:</span>
          <div class="s4-os-channels-pills">
            ${He.map(c=>`<span class="s4-tier-pill s4-tier-pill-${c.tier}">${l(c.text)}</span>`).join("")}
          </div>
        </div>

        <div class="s4-device-table">${A}</div>

        ${v("push")}

        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push" ${b("push")?"disabled":""}>${b("push")?"Testing\u2026":"Test Connected App"}</button>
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
      <div class="s4-methods-grid">${$}</div>
    </section>
  `}var Ke='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';function W(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function oe(e,t){return t?.configured?t.source==="env"?`<span class="s4-secret-status is-ok">${l(e)}: Configured via environment</span>`:`<span class="s4-secret-status is-ok">${l(e)}: Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>`:`<span class="s4-secret-status is-missing">${l(e)}: Not configured</span>`}function me({systemDispatchers:e,expandedDispatcherId:t=null,testResults:a={},testingKeys:i=new Set,pendingMutations:n=new Set}){let p=e||{},r=p.push||{configured:!1,serviceAccount:{}},o=p.email||{enabled:!1,provider:"ses",configured:!1},v=p.telegram||{enabled:!1,configured:!1},b=p.whatsapp||{enabled:!1,configured:!1},A=p.signal||{enabled:!1,configured:!1},$=d=>I(a?.[`dispatcher:${d}`]||null,{isTesting:!!i?.has?.(`dispatcher:${d}`),configureAction:"s4ToggleDispatcherConfig",configureArg:d,configureLabel:"Configure"}),c=d=>!!i?.has?.(`dispatcher:${d}`),u=d=>!!n?.has?.(`save:dispatcher:${d}`),w=d=>!!n?.has?.(`clear:dispatcher:${d}`),f=d=>u(d)||w(d),M=o.provider==="ses"?o.sesSecret:o.provider==="smtp"?o.smtpPass:o[`${o.provider}Key`];return`
    <section class="s4-section">
      ${r.configured?"":'<div class="s4-banner-warn">Mobile Push credentials are not configured. Background mobile push notifications will not be delivered until configured below.</div>'}

      <div class="s4-card s4-pinned-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${Ke}</span>
            <div>
              <div class="s4-inline-title">
                <h3>Connected App / Mobile Push</h3>
                <span class="s4-always-on-pill">Always On${r.configured?" \xB7 Ready":""}</span>
                ${r.configured?"":'<span class="s4-status-pill warn">Needs Config</span>'}
                ${D({id:"dispatcher:push",title:"Connected App / Mobile Push",description:"Delivers real-time location alerts directly to signed-in mobile devices using your write-only push service account credentials.",helpText:"Credentials are stored write-only and never displayed again after saving."})}
              </div>
              <p class="s4-muted">Mobile Push service account credentials (write-only).</p>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="push" ${c("push")?"disabled":""}>${c("push")?"Testing\u2026":"Send Test"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact ${t==="push"?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${t==="push"?"Close":"Configure"}</button>
          </div>
        </div>

        ${$("push")}

        <div class="s4-secret-inline-bar">
          ${oe("Service Account JSON",r.serviceAccount)}
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${r.serviceAccount?.configured?"Replace":"Add Key"}</button>
            ${r.serviceAccount?.configured?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" ${f("push.serviceAccount")?"disabled":""}>${w("push.serviceAccount")?"Clearing\u2026":"Clear"}</button>`:""}
          </div>
        </div>

        ${t==="push"?`
          <div class="s4-endpoint-drawer">
            <div class="s4-secret-row">
              <label for="s4-secret-fcm">Mobile Push Service Account JSON</label>
              ${W(r.serviceAccount)}
            </div>
            <textarea id="s4-secret-fcm" aria-label="Mobile Push Service Account JSON" rows="3" placeholder="Paste service account JSON to replace" class="s4-textarea"></textarea>
            <div class="s4-row-actions">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" data-action-arg3="s4-secret-fcm" ${f("push.serviceAccount")?"disabled":""}>${u("push.serviceAccount")?"Saving\u2026":"Save Key"}</button>
              <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="push.serviceAccount" ${f("push.serviceAccount")?"disabled":""}>${w("push.serviceAccount")?"Clearing\u2026":"Clear"}</button>
            </div>
          </div>
        `:""}
      </div>

      <div class="s4-dispatchers-grid">
        <!-- Email Gateway -->
        <article class="s4-card s4-dispatcher-card ${o.enabled?"":"is-disabled-card"}">
          <div class="s4-method-body">
            <div class="s4-card-head">
              <div class="s4-inline-title">
                <h3>Email Gateway</h3>
                <span class="s4-status-pill ${o.enabled?o.configured?"ok":"warn":"off"}">${o.enabled?o.configured?"Ready":"Needs Config":"Disabled"}</span>
                ${D({id:"dispatcher:email",title:"Email Gateway",description:"Sends matching location alerts to user email addresses using your configured outbound email provider.",helpText:"Supports SES, SMTP, Resend, SendGrid, and Postmark."})}
              </div>
              <label class="switch-toggle" title="Toggle Email Gateway">
                <input type="checkbox" aria-label="Enable Email Gateway" ${o.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="email.enabled">
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="s4-inline-two-col">
              <select aria-label="Email Provider" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.provider">
                ${["ses","smtp","resend","sendgrid","postmark"].map(d=>`<option value="${d}" ${o.provider===d?"selected":""}>${d.toUpperCase()}</option>`).join("")}
              </select>
              <input type="email" class="s4-input-mono" aria-label="From address" value="${l(o.from||"")}" placeholder="alerts@yourdomain.com" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.from">
            </div>

            <div class="s4-secret-inline-bar">
              ${oe("Credentials",M)}
              <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${M?.configured?"Replace":"Set Key"}</button>
            </div>

            ${t==="email"?`
              <div class="s4-endpoint-drawer">
                ${o.provider==="ses"?`
                  <label class="s4-field s4-mb-sm">
                    <span>AWS SES Region</span>
                    <select class="s4-input-mono" aria-label="AWS SES Region" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.sesRegion">
                      ${Array.from(new Set([...o.sesRegion?[o.sesRegion]:[],"us-east-1","us-east-2","us-west-2","ca-central-1","eu-west-1","eu-west-2","eu-central-1","ap-south-1","ap-southeast-1","ap-southeast-2","ap-northeast-1"])).map(d=>`<option value="${l(d)}" ${(o.sesRegion||"us-east-1")===d?"selected":""}>${l(d)}</option>`).join("")}
                    </select>
                  </label>
                  <div class="s4-secret-row"><span>AWS Access Key / Secret</span>${W(o.sesSecret)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-ses-key" aria-label="AWS Access Key ID" class="s4-input-mono" placeholder="AWS Access Key ID">
                    <input type="password" id="s4-secret-ses-sec" aria-label="AWS Secret Access Key" class="s4-input-mono" placeholder="AWS Secret Access Key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSesSecrets" ${u("email.ses")?"disabled":""}>${u("email.ses")?"Saving\u2026":"Save SES"}</button>
                  </div>
                `:""}
                ${o.provider==="smtp"?`
                  <div class="s4-tier-grid">
                    <label class="s4-field"><span>SMTP Host</span><input type="text" class="s4-input-mono" value="${l(o.smtpHost||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpHost"></label>
                    <label class="s4-field"><span>Port</span><input type="number" class="s4-input-mono" value="${l(o.smtpPort||587)}" data-change-action="s4UpdateDispatcherFieldNumber" data-action-arg="email.smtpPort"></label>
                    <label class="s4-field"><span>Username</span><input type="text" class="s4-input-mono" value="${l(o.smtpUser||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpUser"></label>
                    <label class="s4-field"><span>Password ${W(o.smtpPass)}</span><input type="password" id="s4-secret-smtp" class="s4-input-mono" placeholder="Replace password"></label>
                  </div>
                  <div class="s4-row-actions">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.smtpPass" data-action-arg3="s4-secret-smtp" ${f("email.smtpPass")?"disabled":""}>${u("email.smtpPass")?"Saving\u2026":"Save Key"}</button>
                  </div>
                `:""}
                ${["resend","sendgrid","postmark"].includes(o.provider)?`
                  <div class="s4-secret-row"><label for="s4-secret-${o.provider}">${o.provider.toUpperCase()} API Key</label>${W(o[`${o.provider}Key`])}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${o.provider}" aria-label="${o.provider.toUpperCase()} API Key" class="s4-input-mono" placeholder="Paste new ${o.provider} key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.${o.provider}Key" data-action-arg3="s4-secret-${o.provider}" ${f(`email.${o.provider}Key`)?"disabled":""}>${u(`email.${o.provider}Key`)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="email.${o.provider}Key" ${f(`email.${o.provider}Key`)?"disabled":""}>${w(`email.${o.provider}Key`)?"Clearing\u2026":"Clear"}</button>
                  </div>
                `:""}
              </div>
            `:""}
          </div>

          ${$("email")}

          <footer class="s4-card-footer">
            <button type="button" class="s4-btn-secondary s4-btn-compact ${t==="email"?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${t==="email"?"Close":"Configure"}</button>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="email" ${c("email")?"disabled":""}>${c("email")?"Testing\u2026":"Send Test"}</button>
          </footer>
        </article>

        ${[{id:"telegram",label:"Telegram Bot",credLabel:"Bot Token",obj:v,secretField:"telegram.botToken",secretObj:v.botToken,placeholder:"bot123456:ABC..."},{id:"whatsapp",label:"WhatsApp Cloud API",credLabel:"Cloud API Token",obj:b,secretField:"whatsapp.accessToken",secretObj:b.accessToken,placeholder:"Enter Meta Cloud API Token (write-only)\u2026"},{id:"signal",label:"Signal REST Gateway",credLabel:"API Token",obj:A,secretField:"signal.apiToken",secretObj:A.apiToken,placeholder:"Bearer token (optional)"}].map(d=>`
          <article class="s4-card s4-dispatcher-card ${d.obj.enabled?"":"is-disabled-card"}">
            <div class="s4-method-body">
              <div class="s4-card-head">
                <div class="s4-inline-title">
                  <h3>${l(d.label)}</h3>
                  <span class="s4-status-pill ${d.obj.enabled?d.obj.configured?"ok":"warn":"off"}">${d.obj.enabled?d.obj.configured?"Ready":"Needs Config":"Disabled"}</span>
                  ${D({id:`dispatcher:${d.id}`,title:d.label,description:`Enables outbound location alert delivery through ${d.label} when users opt in under Dispatch.`,helpText:"Credentials are stored write-only."})}
                </div>
                <label class="switch-toggle" title="Toggle ${l(d.label)}">
                  <input type="checkbox" aria-label="Enable ${l(d.label)}" ${d.obj.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="${d.id}.enabled">
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div class="s4-secret-inline-bar">
                ${oe(d.credLabel,d.secretObj)}
                <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${d.id}">${d.secretObj?.configured?"Replace":"Set Key"}</button>
              </div>

              ${t===d.id?`
                <div class="s4-endpoint-drawer">
                  ${d.id==="whatsapp"?`<label class="s4-field"><span>Phone Number ID</span><input type="text" class="s4-input-mono" value="${l(b.phoneNumberId||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="whatsapp.phoneNumberId"></label>`:""}
                  ${d.id==="signal"?`
                    <div class="s4-tier-grid">
                      <label class="s4-field"><span>Signal API URL (HTTPS)</span><input type="url" class="s4-input-mono" value="${l(A.apiUrl||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.apiUrl"></label>
                      <label class="s4-field"><span>Sender Number</span><input type="tel" class="s4-input-mono" value="${l(A.senderNumber||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.senderNumber"></label>
                    </div>
                  `:""}
                  <div class="s4-secret-row"><label for="s4-secret-${d.id}">${l(d.credLabel)}</label>${W(d.secretObj)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${d.id}" aria-label="${l(d.label)} ${l(d.credLabel)}" class="s4-input-mono" placeholder="${l(d.placeholder)}" autocomplete="new-password">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="${d.secretField}" data-action-arg3="s4-secret-${d.id}" ${f(d.secretField)?"disabled":""}>${u(d.secretField)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="${d.secretField}" ${f(d.secretField)?"disabled":""}>${w(d.secretField)?"Clearing\u2026":"Clear"}</button>
                  </div>
                </div>
              `:""}
            </div>

            ${$(d.id)}

            <footer class="s4-card-footer">
              <button type="button" class="s4-btn-secondary s4-btn-compact ${t===d.id?"s4-btn-active":""}" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${d.id}">${t===d.id?"Close":"Configure"}</button>
              <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestDispatcher" data-action-arg="${d.id}" ${c(d.id)?"disabled":""}>${c(d.id)?"Testing\u2026":"Send Test"}</button>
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
  `}var ze='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';function Ve(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function ye({systemFeeds:e,catalog:t,expandedFeedConfigId:a=null,liveFeedStatus:i=null,testResults:n={},testingKeys:p=new Set,pendingMutations:r=new Set}){let o=e?.feeds||{},v=!!r?.has?.("save:feed:airnow.apiKey"),b=!!r?.has?.("clear:feed:airnow.apiKey"),A=v||b,$=(t||[]).map(c=>{let u=o[c.id]?.enabled!==!1,w=a===c.id,f=i?.[c.id],M=u&&c.id==="airnow"&&!e?.airnow?.apiKey?.configured,d=u&&f&&f.ok===!1,N=u?"Active":"Disabled",P=u?"ok":"off";if(M)N="Needs Config",P="warn";else if(d){let G=typeof f.unreachableMins=="number"?` (${f.unreachableMins}m ago)`:"";N=`Error \xB7 ${f.error?String(f.error).slice(0,28):"Upstream"}${G}`,P="err"}else u&&f?.lastCheck&&(N=`Active \xB7 ${Math.max(1,Math.round((Date.now()-Number(f.lastCheck))/6e4))}m ago`);let O=["s4-endpoint-card",u?"":"is-off",M?"is-needs-config":"",w?"is-expanded":""].filter(Boolean).join(" "),U=!!e?.airnow?.apiKey?.configured,V=w?`
      <div class="s4-endpoint-drawer">
        ${c.id==="nws"?`
          <label class="s4-field">
            <span>NOAA Fair-Use Compliance Email (NWS User-Agent)</span>
            <input type="email" class="s4-input-mono" placeholder="alerts@yourdomain.com" value="${l(e?.nws?.contactEmail||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="nws.contactEmail">
          </label>
          ${e?.nws?.envContactEmailConfigured?'<p class="s4-muted">Also supplied via environment variable <code class="s4-code-inline">NWS_CONTACT_EMAIL</code>.</p>':""}
        `:""}
        ${c.id==="airnow"?`
          <div class="s4-secret-box">
            <div class="s4-secret-row">
              <label for="s4-secret-airnow">AirNow API Key (Write-Only)</label>
              ${Ve(e?.airnow?.apiKey)}
            </div>
            <div class="s4-secret-controls">
              <input type="password" id="s4-secret-airnow" aria-label="AirNow API Key" class="s4-input-mono" placeholder="${U?"Paste new API key to replace\u2026":"Enter AirNow API Key (write-only)\u2026"}" autocomplete="new-password">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow" ${A?"disabled":""}>${v?"Saving\u2026":U?"Replace":"Save Key"}</button>
              ${U?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" ${A?"disabled":""}>${b?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
          </div>
        `:""}
        ${c.id==="ipaws"?`
          <label class="s4-field">
            <span>Custom Public Alert Feed URL (Optional)</span>
            <input type="url" class="s4-input-mono" placeholder="https://..." value="${l(e?.ipaws?.feedUrl||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="ipaws.feedUrl">
          </label>
          <label class="s4-check">
            <input type="checkbox" ${e?.ipaws?.includeOpenFema!==!1?"checked":""} data-change-action="s4UpdateAdminFeedFieldChecked" data-action-arg="ipaws.includeOpenFema">
            Include OpenFEMA Disaster Declarations
          </label>
        `:""}
        ${c.requiresAdminConfig?"":`<div class="s4-muted-note">No credentials required. Public endpoint polled every ${c.cadenceMinutes} minutes.</div>`}
      </div>
    `:"",h=!w&&M?`
        <div class="s4-inline-secret-prompt">
          <input type="password" id="s4-secret-airnow-inline" aria-label="AirNow API Key" class="s4-input-mono" placeholder="Enter AirNow API Key (write-only)\u2026" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow-inline" ${A?"disabled":""}>${v?"Saving\u2026":"Save Key"}</button>
        </div>
      `:"",T=`feed:${c.id}`,E=!!p?.has?.(T),j=n?.[T]||null,te=I(j,{isTesting:E,configureAction:c.requiresAdminConfig?"s4ToggleAdminFeedConfig":"",configureArg:c.id,configureLabel:"Configure"});return`
      <article class="${O}">
        <div class="s4-endpoint-head">
          <div class="s4-endpoint-head-left">
            <label class="switch-toggle" title="Toggle ${l(c.label)}">
              <input type="checkbox" aria-label="Enable ${l(c.label)} feed" ${u?"checked":""} data-change-action="s4ToggleAdminFeed" data-action-arg="${c.id}">
              <span class="switch-slider"></span>
            </label>
            <span class="s4-feed-name">${l(c.label)}</span>
            ${D({id:`admin-feed:${c.id}`,title:c.plainLabel||c.label,description:c.description||`${c.label} server-polled feed.`,helpText:c.helpText||`Polled every ${c.cadenceMinutes} minutes.`})}
            <span class="s4-mono-pill">${l(c.id)} \xB7 ${c.cadenceMinutes}m</span>
            <span class="s4-status-pill ${P}">${l(N)}</span>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestAdminFeed" data-action-arg="${c.id}" ${E?"disabled":""}>${E?"Testing\u2026":"Test Connection"}</button>
            ${c.requiresAdminConfig?`<button type="button" class="s4-btn-secondary s4-btn-compact ${w?"s4-btn-active":""}" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="${c.id}">${w?"Configure \u25B4":"Configure \u25BE"}</button>`:""}
          </div>
        </div>
        ${te}
        ${h}
        ${V}
      </article>
    `}).join("");return`
    <section class="s4-section">
      <div class="s4-scope-banner" role="note">
        <span class="s4-scope-icon">${ze}</span>
        <p class="s4-scope-text">
          Server-polled inbound hazard feeds. Map-only layers with no auth (Rivers, NDBC, IEM, Flights) stay in the browser and only fetch when toggled on. Disabling a feed shows a subtle badge inside users' Alerts screen without deleting their rules.
        </p>
      </div>

      <div class="s4-endpoint-list">${$}</div>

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
              ${[5,10,15,20,30,45,60,90,120].map(c=>`<option value="${c}" ${Number(e?.feedStaleThresholdMinutes??20)===c?"selected":""}>${c} minutes</option>`).join("")}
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
            <input type="text" class="s4-input-mono" placeholder="company.com, hospital.org" value="${l(e?.auth?.allowedDomains||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="auth.allowedDomains">
          </label>
          `:""}
        </div>
        <div class="s4-row-actions">
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="openExportSettingsModal">Export Config Snapshot</button>
        </div>
      </div>
    </section>
  `}var s={loaded:!1,activeTab:"alerts",userAlerts:null,origUserAlerts:null,userContacts:null,origUserContacts:null,systemFeeds:null,origSystemFeeds:null,systemDispatchers:null,origSystemDispatchers:null,dispatcherAvailability:{},feedStatus:null,catalog:[],soundCatalog:[],search:"",filterLevel:"all",expandedFeedIds:new Set,expandedFeedConfigId:null,expandedDispatcherId:null,showLevelEditor:!1,dirtySlices:new Set,testResults:{},testingKeys:new Set,loadErrors:{feeds:null,dispatchers:null},retryingSlices:new Set,savingAll:!1,pendingMutations:new Set},Se=Object.freeze({alerts:"Alerts",contacts:"Dispatch",feeds:"Feed Endpoints",dispatchers:"Dispatchers"});function ts(){return s.dirtySlices.size>0}function ss(){return Array.from(s.dirtySlices)}function as(){return Array.from(s.dirtySlices).map(e=>Se[e]||e)}var X=Object.freeze({alerts:{endpoint:"PUT /api/me/alerts",storageKey:"Key: user-alerts \xB7 Independent",saveLabel:"Save Alerts",railTitle:"Isolated Storage",railNote:"Editing Alerts never overwrites Dispatch or System keys."},contacts:{endpoint:"PUT /api/me/contacts",storageKey:"Key: user-contacts \xB7 Independent",saveLabel:"Save Dispatch",railTitle:"Personal Routing",railNote:"Controls where matching alerts are delivered outside the app."},feeds:{endpoint:"Admin \xB7 system-feeds",storageKey:"Key: system-feeds \xB7 Independent",saveLabel:"Save Feed Endpoints",railTitle:"Write-Only Secrets",railNote:"Credentials are never echoed back after saving."},dispatchers:{endpoint:"Admin \xB7 system-dispatchers",storageKey:"Key: system-dispatchers \xB7 Independent",saveLabel:"Save Dispatchers",railTitle:"Outbound Security",railNote:"HTTPS-only, no redirects, no private/localhost IPs, strict TLS."}}),Q=Object.freeze({radar:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="12" x2="18.5" y2="5.5"/></svg>',alerts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',contacts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',feeds:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5" fill="currentColor"/></svg>',dispatchers:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><line x1="6.7" y1="7.3" x2="9.8" y2="9.8"/><line x1="17.3" y1="7.3" x2="14.2" y2="9.8"/><line x1="6.7" y1="16.7" x2="9.8" y2="14.2"/><line x1="17.3" y1="16.7" x2="14.2" y2="14.2"/></svg>'});function Ae(){return String(R.currentUser?.role||"").toLowerCase()==="admin"||!!R.currentUser?.isSysAdmin||!R.currentUser?.uid||R.currentUser?.uid==="system_admin"}function Je(e,t){let a=String(t).split("."),i=e;for(let n of a){if(!i||typeof i!="object")return;i=i[n]}return i}function S(e,t,a){let i=String(t).split("."),n=e;for(let p=0;p<i.length-1;p++)(!n[i[p]]||typeof n[i[p]]!="object")&&(n[i[p]]={}),n=n[i[p]];n[i[i.length-1]]=a}function ke(){return s.feedStatus||s.systemFeeds?.feeds||{}}function xe(e){if(e<=0)return"";let t=s.savingAll?"disabled":"";return`
    <div class="s4-sticky-bar" role="status">
      <span><strong>${e}</strong> section${e>1?"s":""} modified</span>
      <div class="s4-row-actions-inline">
        <button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${t}>Discard</button>
        <button type="button" class="s4-btn-primary" data-click-action="s4SaveAll" ${t}>${s.savingAll?"Saving\u2026":"Save Changes"}</button>
      </div>
    </div>
  `}function Ce(e,t){let a=s.savingAll?"disabled":"";return`
    ${e>0?`<button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${a}>Discard</button>`:""}
    <button type="button" class="s4-btn-primary ${e>0?"is-dirty":""}" data-click-action="s4SaveAll" ${a}>
      ${e>0?'<span class="s4-dirty-dot" aria-hidden="true"></span>':""}${s.savingAll?"Saving\u2026":t.saveLabel}
    </button>
  `}function qe(){let e=[{key:"feeds",label:"Feed Endpoints",err:s.loadErrors.feeds},{key:"dispatchers",label:"Dispatchers",err:s.loadErrors.dispatchers}].filter(t=>!!t.err);return e.length===0?"":e.map(t=>{let a=s.retryingSlices.has(t.key);return`
        <div class="s4-banner-warn s4-load-error-banner" role="alert" data-s4-load-error="${t.key}">
          <span class="s4-load-error-copy">Unable to load ${l(t.label)}: ${l(t.err)}</span>
          <button type="button" class="s4-btn-secondary s4-btn-compact s4-banner-retry-btn" data-click-action="s4RetryLoadSlice" data-action-arg="${t.key}" ${a?"disabled":""}>${a?"Retrying\u2026":"Retry"}</button>
        </div>
      `}).join("")}function We(){let e=document.getElementById("settings-4screen-root");if(!e)return!1;let t=s.dirtySlices.size,a=X[s.activeTab]||X.alerts,i=e.querySelector?.(".s4-header-actions");i&&(i.innerHTML=Ce(t,a));let n=e.querySelector?.(".s4-sticky-bar");if(t>0){let p=xe(t).trim();if(n){let r=n.querySelector?.("span");r&&(r.innerHTML=`<strong>${t}</strong> section${t>1?"s":""} modified`)}else typeof e.insertAdjacentHTML=="function"&&e.insertAdjacentHTML("beforeend",p)}else n&&typeof n.remove=="function"&&n.remove();return!0}function Qe(){let e=document.getElementById("settings-4screen-root"),t=e?.querySelector?.(".s4-feed-list");if(!t)return!1;let{html:a,filteredCount:i}=le({userAlerts:s.userAlerts,catalog:s.catalog,feedStatus:ke(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds});t.innerHTML=a;let n=e.querySelector?.("[data-s4-feed-count]");return n&&(n.textContent=String(i)),!0}function Ge(e,t){let i=document.getElementById("settings-4screen-root")?.querySelector?.(`[data-s4-volume-label="${e}"]`);return i?(i.textContent=`Volume (${Math.round(Number(t)*100)}%)`,We(),!0):!1}function re(e,t,a){let i=e==="feed"?s.systemFeeds:s.systemDispatchers,n=e==="feed"?s.origSystemFeeds:s.origSystemDispatchers;if(!(!t||typeof t!="object"))for(let p of a){let r=Je(t,p);if(r!==void 0&&(i&&S(i,p,JSON.parse(JSON.stringify(r))),n&&S(n,p,JSON.parse(JSON.stringify(r)))),e==="dispatcher"){let o=String(p).split(".")[0];o&&t[o]&&typeof t[o].configured=="boolean"&&(i&&S(i,`${o}.configured`,t[o].configured),n&&S(n,`${o}.configured`,t[o].configured))}}}function C(e){s.dirtySlices.add(e),m()}async function ce({force:e=!1}={}){let t=document.getElementById("settings-4screen-root");if(t)try{let a=Ae(),i=async v=>{try{return{data:await L(v),error:null}}catch(b){return{data:null,error:String(b?.message||b||"Request failed")}}},[n,p,r,o]=await Promise.all([L("/api/me/alerts"),L("/api/me/contacts"),a?i("/api/admin/feeds"):Promise.resolve({data:null,error:null}),a?i("/api/admin/dispatchers"):Promise.resolve({data:null,error:null})]);(e||!s.dirtySlices.has("alerts")||!s.userAlerts)&&(s.userAlerts=n?.alerts||{},s.origUserAlerts=JSON.parse(JSON.stringify(s.userAlerts))),s.feedStatus=n?.feedStatus||null,s.catalog=Array.isArray(n?.feedCatalog)?n.feedCatalog:[],s.soundCatalog=Array.isArray(n?.soundCatalog)?n.soundCatalog:[],(e||!s.dirtySlices.has("contacts")||!s.userContacts)&&(s.userContacts=p?.contacts||{},s.origUserContacts=JSON.parse(JSON.stringify(s.userContacts))),s.dispatcherAvailability=p?.dispatcherAvailability||{},a?(s.loadErrors.feeds=r.error,r.data?.feeds&&(e||!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=r.data.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(r.data.feeds))),s.loadErrors.dispatchers=o.error,o.data?.dispatchers&&(e||!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=o.data.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(o.data.dispatchers)))):(s.loadErrors.feeds=null,s.loadErrors.dispatchers=null),e&&s.dirtySlices.clear(),s.loaded=!0,m()}catch(a){let i=document.createElement("div");i.className="s4-banner-warn",i.setAttribute?.("role","alert"),i.textContent=`Unable to load unified settings: ${String(a?.message||a)}`;let n=document.createElement("button");n.type="button",n.className="s4-btn-secondary s4-btn-compact s4-banner-retry-btn",n.textContent="Retry",n.addEventListener?.("click",()=>{n.disabled=!0,n.textContent="Retrying\u2026",ce({force:e})}),i.appendChild(n),t.textContent="",t.appendChild(i)}}async function Ye(e){if(e!=="feeds"&&e!=="dispatchers")return ce();if(!s.retryingSlices.has(e)){s.retryingSlices.add(e),m();try{if(e==="feeds"){let t=await L("/api/admin/feeds");s.loadErrors.feeds=null,t?.feeds&&(!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=t.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(t.feeds))),y("Feed Endpoints loaded.")}else{let t=await L("/api/admin/dispatchers");s.loadErrors.dispatchers=null,t?.dispatchers&&(!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=t.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(t.dispatchers))),y("Dispatchers loaded.")}}catch(t){s.loadErrors[e]=String(t?.message||t||"Request failed"),y(`Failed to reload ${Se[e]||e}: ${s.loadErrors[e]}`)}finally{s.retryingSlices.delete(e),m()}}}var $e=new WeakSet,ee=new WeakMap;function K(e,{restoreFocus:t=!1}={}){if(!e)return;let a=e.querySelector?.("#s4-help-popover"),i=ee.get(e)||null;a&&(a.hidden=!0,a.innerHTML=""),i&&(i.setAttribute("aria-expanded","false"),i.classList?.remove?.("is-active"),ee.delete(e),t&&typeof i.focus=="function"&&i.focus())}function we(e,t){if(!e||!t)return;let a=t.querySelector?.("#s4-help-popover");if(!a)return;if((ee.get(t)||null)===e&&!a.hidden){K(t,{restoreFocus:!0});return}K(t,{restoreFocus:!1});let n=e.dataset?.helpTitle||"Alert Guide",p=e.dataset?.helpDesc||"",r=e.dataset?.helpExtra||"";a.innerHTML=`
    <div class="s4-help-popover-head">
      <span class="s4-help-popover-badge">Catalog Plain-Language Guide</span>
      <button type="button" class="s4-help-popover-close" data-action="s4-close-help" aria-label="Close guide">&times;</button>
    </div>
    <h4 class="s4-help-popover-title" id="s4-help-popover-title">${l(n)}</h4>
    <p class="s4-help-popover-desc">${l(p)}</p>
    ${r?`<div class="s4-help-popover-threshold"><span class="s4-help-popover-threshold-label">Threshold &amp; Details</span><span class="s4-help-popover-threshold-text">${l(r)}</span></div>`:""}
    <div class="s4-help-popover-footer">
      <span>Press Esc to close</span>
    </div>
  `,a.hidden=!1,e.setAttribute("aria-expanded","true"),e.classList?.add?.("is-active"),ee.set(t,e)}function Ze(e){!e||$e.has(e)||typeof e.addEventListener!="function"||($e.add(e),e.addEventListener("click",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a)){let n=e.querySelector?.("#s4-help-popover");n&&!n.hidden&&!n.contains(t.target)&&K(e,{restoreFocus:!1});return}let i=a.dataset.action;i==="s4-preview-tone"?typeof window.s4PreviewTone=="function"&&window.s4PreviewTone(a.dataset.soundId):i==="s4-toggle-expand-feed"?Te(a.dataset.feedId):i==="s4-toggle-help"?(t.stopPropagation?.(),we(a,e)):i==="s4-close-help"&&(t.stopPropagation?.(),K(e,{restoreFocus:!0}))}),e.addEventListener("keydown",t=>{if(t.key==="Escape"){let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),K(e,{restoreFocus:!0}));return}if(t.key==="Enter"||t.key===" "){let a=t.target?.closest?.('[data-action="s4-toggle-help"]');a&&e.contains(a)&&(t.preventDefault?.(),we(a,e))}}),typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("keydown",t=>{if(t.key!=="Escape")return;let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),K(e,{restoreFocus:!0}))}),e.addEventListener("change",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a))return;let i=a.dataset.action;i==="s4-update-threshold-bool"?De(a.dataset.thresholdPath,a.checked):i==="s4-update-lifecycle"?rt(a.dataset.eventKey,a.dataset.lifecycleField,a.checked):i==="s4-set-event-override"&&ot(a.dataset.eventKey,a.value)}))}function m(){let e=document.getElementById("settings-4screen-root");if(!e)return;if(Ze(e),!s.loaded){e.innerHTML='<div class="s4-muted-note">Loading settings\u2026</div>';return}let t=Ae();!t&&(s.activeTab==="feeds"||s.activeTab==="dispatchers")&&(s.activeTab="alerts");let a=X[s.activeTab]||X.alerts,i=[{id:"alerts",label:"Alerts",shortLabel:"Alerts",icon:Q.alerts},{id:"contacts",label:"Dispatch",shortLabel:"Dispatch",icon:Q.contacts}],n=t?[{id:"feeds",label:"Feed Endpoints",shortLabel:"Feeds",icon:Q.feeds},{id:"dispatchers",label:"Dispatchers",shortLabel:"Dispatchers",icon:Q.dispatchers}]:[],p=[...i,...n],r="";s.activeTab==="alerts"?r=be({userAlerts:s.userAlerts,catalog:s.catalog,soundCatalog:s.soundCatalog,feedStatus:ke(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,showLevelEditor:s.showLevelEditor}):s.activeTab==="contacts"?r=fe({userContacts:s.userContacts,dispatcherAvailability:s.dispatcherAvailability,isAdmin:t,displayRollup:s.userAlerts?.displayRollup!==!1,testResults:s.testResults,testingKeys:s.testingKeys}):s.activeTab==="feeds"?r=ye({systemFeeds:s.systemFeeds,catalog:s.catalog,expandedFeedConfigId:s.expandedFeedConfigId,liveFeedStatus:R.currentFeedStatus?.feeds||null,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations}):s.activeTab==="dispatchers"&&(r=me({systemDispatchers:s.systemDispatchers,expandedDispatcherId:s.expandedDispatcherId,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations}));let o=t?qe():"",v=s.dirtySlices.size,b=xe(v),A=$=>`
    <button type="button" class="s4-nav-item ${s.activeTab===$.id?"active":""}" data-click-action="s4SwitchTab" data-action-arg="${$.id}">
      <span class="s4-nav-icon">${$.icon}</span>
      <span class="s4-nav-label">${$.label}</span>
    </button>
  `;e.innerHTML=`
    <div class="s4-workspace">
      <header class="s4-header">
        <div class="s4-header-brand">
          <span class="s4-brand-icon">${Q.radar}</span>
          <h2 class="s4-header-title">Settings</h2>
          <span class="s4-endpoint-pill">${a.endpoint}</span>
          <span class="s4-storage-pill">${a.storageKey}</span>
        </div>
        <div class="s4-header-actions">
          ${Ce(v,a)}
        </div>
      </header>

      <div class="s4-mobile-switcher" role="tablist" aria-label="Settings sections">
        ${p.map($=>`
          <button type="button" role="tab" aria-selected="${s.activeTab===$.id?"true":"false"}" class="s4-mobile-seg ${s.activeTab===$.id?"active":""}" data-click-action="s4SwitchTab" data-action-arg="${$.id}">
            ${$.shortLabel}
          </button>
        `).join("")}
      </div>

      <div class="s4-shell">
        <aside class="s4-nav" aria-label="Settings sections">
          <div class="s4-nav-group">
            <div class="s4-nav-group-title">Your Settings</div>
            ${i.map(A).join("")}
          </div>
          ${n.length>0?`
            <div class="s4-nav-group">
              <div class="s4-nav-group-title">Admin / System</div>
              ${n.map(A).join("")}
            </div>
          `:""}
          <div class="s4-rail-info">
            <div class="s4-rail-info-title">${a.railTitle}</div>
            <p class="s4-rail-info-note">${a.railNote}</p>
          </div>
        </aside>
        <div class="s4-main">${o}${r}</div>
      </div>
      <div id="s4-help-popover" class="s4-help-popover" role="dialog" aria-labelledby="s4-help-popover-title" aria-modal="false" hidden></div>
    </div>
    ${b}
  `}function Xe(e){s.activeTab=e,m()}function et(e){s.showLevelEditor=e!==void 0?!!e:!s.showLevelEditor,m()}function tt(e){s.search=String(e||""),Qe()||m()}function st(e){s.filterLevel=String(e||"all"),m()}function Te(e){e&&(s.expandedFeedIds.has(e)?s.expandedFeedIds.delete(e):s.expandedFeedIds.add(e),m())}function at(){if(s.expandedFeedIds.size>0)s.expandedFeedIds.clear();else for(let e of s.catalog||[])e?.id&&s.expandedFeedIds.add(e.id);m()}function it(e,t){S(s.userAlerts,`feeds.${e}.enabled`,!!t),C("alerts")}function nt(e,t){if(!t||t==="mixed")return;let a=(s.catalog||[]).find(n=>n.id===e),i=Array.isArray(a?.categories)&&a.categories.length>0?a.categories:null;if(i){for(let n of i)n?.id&&S(s.userAlerts,`mobileAlertProfile.categoryDefaults.${n.id}`,t);i.length>1&&s.userAlerts?.mobileAlertProfile?.categoryDefaults?.[e]!==void 0&&delete s.userAlerts.mobileAlertProfile.categoryDefaults[e]}else S(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t);C("alerts")}function lt(e,t){!e||!t||(S(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t),C("alerts"))}function ot(e,t){s.userAlerts.mobileAlertProfile||(s.userAlerts.mobileAlertProfile={}),s.userAlerts.mobileAlertProfile.eventOverrides||(s.userAlerts.mobileAlertProfile.eventOverrides={}),t?s.userAlerts.mobileAlertProfile.eventOverrides[e]=t:delete s.userAlerts.mobileAlertProfile.eventOverrides[e],C("alerts")}function De(e,t){S(s.userAlerts,e,t),C("alerts")}function rt(e,t,a){S(s.userAlerts,`notificationRules.${e}.${t}`,!!a),C("alerts")}function ct(e,t,a){if(S(s.userAlerts,`mobileAlertProfile.tiers.${e}.${t}`,a),t==="overrideVolume"){s.dirtySlices.add("alerts"),Ge(e,a)||m();return}C("alerts")}function dt(e,t){s.userAlerts[e]=t,C("alerts")}function pt(e,t){S(s.userAlerts,`quietHours.${e}`,t),C("alerts")}function ut(e,t){let a=new Set(s.userAlerts?.quietHours?.bypassLevels||["critical"]);t?a.add(e):a.delete(e),S(s.userAlerts,"quietHours.bypassLevels",Array.from(a)),C("alerts")}function ht(e){let t=Number(e||0);S(s.userAlerts,"snooze.untilIso",t>0?new Date(Date.now()+t*36e5).toISOString():null),C("alerts")}function vt(e,t){S(s.userAlerts,`allClear.${e}`,t),C("alerts")}function gt(e,t){S(s.userAlerts,`allClear.perLevel.${e}`,t),C("alerts")}function bt(e){let t=ne[e];t&&(S(s.userAlerts,"quietHours.bypassLevels",[...t.bypassLevels]),S(s.userAlerts,"allClear.defaultLevel",t.allClearDefault),S(s.userAlerts,"mobileAlertProfile.categoryDefaults",{...t.categoryDefaults}),y(`Applied "${t.label}" preset (unsaved).`),C("alerts"))}function ft(e,t,a){S(s.userContacts,`${e}.${t}`,a),C("contacts")}function mt(e,t,a){let i=new Set(s.userContacts?.[e]?.levels||[]);a?i.add(t):i.delete(t),S(s.userContacts,`${e}.levels`,Array.from(i)),C("contacts")}function z(e,t=null,a=Date.now()){let i=t?.details&&typeof t.details=="object"?t.details:null,n=e&&typeof e=="object"?e:i||{},p=t?!1:n.success!==!1,r=Number.isFinite(Number(n.latencyMs))?Math.max(0,Math.round(Number(n.latencyMs))):Math.max(0,Date.now()-a);return{success:p,status:n.status||(p?"ok":"error"),latencyMs:r,checkedAt:n.checkedAt||new Date().toISOString(),message:n.message||(t?t.message:"")||(p?"Verified.":"Test failed."),error:n.error||(t?t.message:null)}}async function yt(e){let t=`contact:${e}`,a=Date.now();s.testingKeys.add(t),m();try{let i=await L(`/api/me/contacts/${e}/test`,{method:"POST"}),n=z(i,null,a);s.testResults[t]=n,y(n.message||`Test triggered for ${e}.`)}catch(i){let n=z(null,i,a);s.testResults[t]=n,y(`Test failed: ${n.message}`)}finally{s.testingKeys.delete(t),m()}}function $t(e,t){S(s.systemFeeds,`feeds.${e}.enabled`,!!t),C("feeds")}function wt(e){s.expandedFeedConfigId=s.expandedFeedConfigId===e?null:e,m()}function St(e,t){S(s.systemFeeds,e,t),C("feeds")}async function At(e){let t=`feed:${e}`,a=Date.now();s.testingKeys.add(t),m();try{let i=await L(`/api/admin/feeds/${e}/test`,{method:"POST"}),n=z(i,null,a);s.testResults[t]=n,y(n.message||`${e.toUpperCase()} verified.`)}catch(i){let n=z(null,i,a);s.testResults[t]=n,y(`Feed test failed: ${n.message}`)}finally{s.testingKeys.delete(t),m()}}function kt(e){s.expandedDispatcherId=s.expandedDispatcherId===e?null:e,m()}function xt(e,t){S(s.systemDispatchers,e,t),C("dispatchers")}async function Ct(e){let t=`dispatcher:${e}`,a=Date.now();s.testingKeys.add(t),m();try{let i=await L(`/api/admin/dispatchers/${e}/test`,{method:"POST"}),n=z(i,null,a);s.testResults[t]=n,y(n.message||`${e} gateway ready.`)}catch(i){let n=z(null,i,a);s.testResults[t]=n,y(`Dispatcher test failed: ${n.message}`)}finally{s.testingKeys.delete(t),m()}}async function Tt(e,t,a){let i=`save:${e}:${t}`,n=`clear:${e}:${t}`;if(s.pendingMutations.has(i)||s.pendingMutations.has(n))return;let p=document.getElementById(a),r=p?.value?.trim();if(!r){y("Paste a credential value first.");return}let o={};S(o,t,{value:r}),s.pendingMutations.add(i),m();try{let b=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(o)}),A=e==="feed"?b?.feeds:b?.dispatchers;re(e,A,[t]),p&&(p.value=""),y("Credential saved securely (write-only).")}catch(v){y(`Failed to save credential: ${v.message}`)}finally{s.pendingMutations.delete(i),m()}}async function Dt(){let e="save:dispatcher:email.ses";if(s.pendingMutations.has(e))return;let t=document.getElementById("s4-secret-ses-key"),a=document.getElementById("s4-secret-ses-sec"),i=t?.value?.trim(),n=a?.value?.trim();if(!i&&!n){y("Paste an AWS Access Key ID or Secret Access Key first.");return}let p={};i&&(p.sesKeyId={value:i}),n&&(p.sesSecret={value:n}),s.pendingMutations.add(e),m();try{let r=await L("/api/admin/dispatchers",{method:"PUT",body:JSON.stringify({email:p})});s.systemDispatchers=r.dispatchers,t&&i&&(t.value=""),a&&n&&(a.value=""),y("SES credentials saved securely (write-only).")}catch(r){y(`Failed to save SES credentials: ${r.message}`)}finally{s.pendingMutations.delete(e),m()}}async function is(e,t=[]){let a={},i=[],n=[];for(let r of t||[]){if(!r?.fieldPath||!r?.inputId)continue;let o=document.getElementById(r.inputId),v=o?.value?.trim();v&&(S(a,r.fieldPath,{value:v}),i.push(o),n.push(r.fieldPath))}if(n.length===0){y("Paste a credential value first.");return}let p=n.map(r=>`save:${e}:${r}`);if(!(p.some(r=>s.pendingMutations.has(r))||n.some(r=>s.pendingMutations.has(`clear:${e}:${r}`)))){for(let r of p)s.pendingMutations.add(r);m();try{let o=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(a)}),v=e==="feed"?o?.feeds:o?.dispatchers;re(e,v,n);for(let b of i)b&&(b.value="");y("Credentials saved securely (write-only).")}catch(r){y(`Failed to save credentials: ${r.message}`)}finally{for(let r of p)s.pendingMutations.delete(r);m()}}}async function Et(e,t){let a=`save:${e}:${t}`,i=`clear:${e}:${t}`;if(s.pendingMutations.has(a)||s.pendingMutations.has(i))return;let n={};S(n,t,{clear:!0}),s.pendingMutations.add(i),m();try{let r=await L(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(n)}),o=e==="feed"?r?.feeds:r?.dispatchers;re(e,o,[t]),y("Saved credential cleared.")}catch(p){y(`Failed to clear credential: ${p.message}`)}finally{s.pendingMutations.delete(i),m()}}function Lt(){s.savingAll||(s.origUserAlerts&&(s.userAlerts=JSON.parse(JSON.stringify(s.origUserAlerts))),s.origUserContacts&&(s.userContacts=JSON.parse(JSON.stringify(s.origUserContacts))),s.origSystemFeeds&&(s.systemFeeds=JSON.parse(JSON.stringify(s.origSystemFeeds))),s.origSystemDispatchers&&(s.systemDispatchers=JSON.parse(JSON.stringify(s.origSystemDispatchers))),s.dirtySlices.clear(),y("Discarded unsaved changes."),m())}async function Ft(){if(s.savingAll)return!1;s.savingAll=!0,m();try{let e=[];return s.dirtySlices.has("alerts")&&e.push(L("/api/me/alerts",{method:"PUT",body:JSON.stringify({alerts:s.userAlerts})})),s.dirtySlices.has("contacts")&&e.push(L("/api/me/contacts",{method:"PUT",body:JSON.stringify({contacts:s.userContacts})})),s.dirtySlices.has("feeds")&&e.push(L("/api/admin/feeds",{method:"PUT",body:JSON.stringify(s.systemFeeds)})),s.dirtySlices.has("dispatchers")&&e.push(L("/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(s.systemDispatchers)})),await Promise.all(e),s.savingAll=!1,await ce({force:!0}),y("Settings saved."),!0}catch(e){return y(`Save failed: ${e.message}`,"error"),!1}finally{s.savingAll&&(s.savingAll=!1,m())}}typeof window<"u"&&typeof window.addEventListener=="function"&&window.addEventListener("beforeunload",e=>{s.dirtySlices.size>0&&(e.preventDefault(),e.returnValue="")});typeof window<"u"&&(window.s4SwitchTab=Xe,window.s4ToggleLevelEditor=et,window.s4SetSearch=tt,window.s4SetFilter=st,window.s4ToggleExpandFeed=Te,window.s4ToggleAllFeeds=at,window.s4ToggleUserFeed=it,window.s4SetFeedDefaultLevel=nt,window.s4SetCategoryDefaultLevel=lt,window.s4UpdateThreshold=De,window.s4UpdateTierField=ct,window.s4UpdateSimpleField=dt,window.s4UpdateQuietHours=pt,window.s4ToggleQuietBypass=ut,window.s4SetSnooze=ht,window.s4UpdateAllClear=vt,window.s4UpdateAllClearPerLevel=gt,window.s4ApplyPosturePreset=bt,window.s4PreviewTone=ge,window.s4UpdateContactField=ft,window.s4ToggleContactLevel=mt,window.s4TestContactMethod=yt,window.s4ToggleAdminFeed=$t,window.s4ToggleAdminFeedConfig=wt,window.s4UpdateAdminFeedField=St,window.s4TestAdminFeed=At,window.s4ToggleDispatcherConfig=kt,window.s4UpdateDispatcherField=xt,window.s4TestDispatcher=Ct,window.s4SaveSecret=Tt,window.s4SaveSesSecrets=Dt,window.s4ClearSecret=Et,window.s4DiscardAll=Lt,window.s4SaveAll=Ft,window.s4RetryLoadSlice=Ye);export{Ze as bindSettings4ScreenDelegation,K as closeSettingsHelpPopover,as as getDirtySettingsLabels,ss as getDirtySettingsSlices,ts as hasUnsavedSettingsChanges,ce as load4ScreenSettings,we as openSettingsHelpPopover,m as render4ScreenSettings,bt as s4ApplyPosturePreset,Et as s4ClearSecret,Lt as s4DiscardAll,Ye as s4RetryLoadSlice,Ft as s4SaveAll,Tt as s4SaveSecret,is as s4SaveSecretBatch,Dt as s4SaveSesSecrets,lt as s4SetCategoryDefaultLevel,ot as s4SetEventOverride,nt as s4SetFeedDefaultLevel,st as s4SetFilter,tt as s4SetSearch,ht as s4SetSnooze,Xe as s4SwitchTab,At as s4TestAdminFeed,yt as s4TestContactMethod,Ct as s4TestDispatcher,$t as s4ToggleAdminFeed,wt as s4ToggleAdminFeedConfig,at as s4ToggleAllFeeds,mt as s4ToggleContactLevel,kt as s4ToggleDispatcherConfig,Te as s4ToggleExpandFeed,et as s4ToggleLevelEditor,ut as s4ToggleQuietBypass,it as s4ToggleUserFeed,St as s4UpdateAdminFeedField,vt as s4UpdateAllClear,gt as s4UpdateAllClearPerLevel,ft as s4UpdateContactField,xt as s4UpdateDispatcherField,rt as s4UpdateLifecycleRule,pt as s4UpdateQuietHours,dt as s4UpdateSimpleField,De as s4UpdateThreshold,ct as s4UpdateTierField};
