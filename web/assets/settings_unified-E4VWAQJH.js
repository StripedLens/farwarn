// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{b as fe,e as j,f as B}from"./chunk-OUKEUCPA.js";import{a as Ce,b as L}from"./chunk-6OCENNCI.js";import{C as o,E as k,a as W,ia as N,y as he,z as Te}from"./chunk-36RTVH3D.js";var xe=Object.freeze({alert:'<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',weather:'<path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.95 12.65a4 4 0 0 0-5.93-4.13"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/>',tornado:'<path d="M21 4H3"/><path d="M18 8H6"/><path d="M19 12H9"/><path d="M16 16h-6"/><path d="M11 20H9"/>',storm:'<path d="M6 16.33A6 6 0 0 1 7 4.5h.79a7 7 0 0 1 12.95 4A4.5 4.5 0 0 1 18.5 16.4"/><path d="m13 11-4 6h6l-4 6"/>',hurricane:'<circle cx="12" cy="12" r="3"/><path d="M20 3c-3-1-9-1.5-12.5 2.5C4.5 9 4.7 14 8 17"/><path d="M4 21c3 1 9 1.5 12.5-2.5 3-3.5 2.8-8.5-.5-11.5"/>',flood:'<path d="M20 15.2A4.5 4.5 0 0 0 17.5 7h-1.8A7 7 0 1 0 4 13.9"/><path d="M8 15v3"/><path d="M12 13v5"/><path d="M16 15v3"/><path d="M5 22h14"/>',snowflake:'<path d="M12 2v20"/><path d="m4 7 16 10"/><path d="m20 7-16 10"/><path d="m9 4 3 3 3-3"/><path d="m9 20 3-3 3 3"/>',ice:'<path d="M3 4h18"/><path d="M5 4l2 9 2-9"/><path d="m10 4 2 16 2-16"/><path d="m15 4 2 11 2-11"/>',flame:'<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',wind:'<path d="M9.59 4.59A2 2 0 1 1 11 8H2"/><path d="M12.59 19.41A2 2 0 1 0 14 16H2"/><path d="M17.73 7.73A2.5 2.5 0 1 1 19.5 12H2"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',fog:'<path d="M4 14.9A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.24"/><path d="M16 17H7"/><path d="M17 21H9"/>',waves:'<path d="M2 7c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 12c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/><path d="M2 17c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0"/>',earthquake:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',air:'<circle cx="7" cy="8" r="3"/><circle cx="16" cy="6" r="2"/><circle cx="17" cy="15" r="4"/><circle cx="7" cy="17" r="2"/>',solar:'<circle cx="8" cy="12" r="4"/><path d="M8 3v2"/><path d="M8 19v2"/><path d="M15 6c2 4 2 8 0 12"/><path d="M19 4c3 5 3 11 0 16"/>',publicAlert:'<path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>'});function Z(e,t=16){return`<svg class="s4-hazard-icon" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${xe[e]||xe.alert}</svg>`}var Ze=Object.freeze({nws:"weather",spc:"storm",wpc:"flood",nhc:"hurricane",usgs:"earthquake",tsunami:"waves",nifc:"flame",airnow:"air",space:"solar",ipaws:"publicAlert"}),se=e=>Ze[e]||"alert",Xe=Object.freeze({nws_severe:"storm",nws_tropical:"hurricane",nws_flood:"flood",nws_winter:"snowflake",nws_fire_wind:"flame",nws_marine_other:"waves"}),ge=(e,t)=>Xe[e.id]||se(t),et=Object.freeze({nws_tropical:[{label:"Hurricane",icon:"hurricane",events:["Hurricane Warning","Hurricane Watch"]},{label:"Tropical storm",icon:"storm",events:["Tropical Storm Warning","Tropical Storm Watch"]},{label:"Storm surge",icon:"waves",events:["Storm Surge Warning"]}],nws_flood:[{label:"Flash flood",icon:"flood",events:["Flash Flood Emergency","Flash Flood Warning","Flash Flood Watch"]},{label:"River & area flooding",icon:"waves",events:["Flood Warning","Flood Advisory"]}],nws_severe:[{label:"Tornado",icon:"tornado",events:["Tornado Emergency","Tornado Warning","Tornado Watch"]},{label:"Thunderstorm & wind",icon:"storm",events:["Severe Thunderstorm Warning","Severe Thunderstorm Watch","Extreme Wind Warning"]},{label:"Dust & other",icon:"alert",events:["Dust Storm Warning","Special Weather Statement"]}],nws_winter:[{label:"Snow & blizzard",icon:"snowflake",events:["Blizzard Warning","Winter Storm Warning","Winter Weather Advisory"]},{label:"Ice & freeze",icon:"ice",events:["Ice Storm Warning","Freeze Warning"]}],nws_fire_wind:[{label:"Fire",icon:"flame",events:["Red Flag Warning"]},{label:"Wind",icon:"wind",events:["High Wind Warning","Wind Advisory","Lake Wind Advisory"]},{label:"Heat",icon:"sun",events:["Excessive Heat Warning"]}],nws_marine_other:[{label:"Marine",icon:"waves",events:["Special Marine Warning"]},{label:"Fog",icon:"fog",events:["Dense Fog Advisory"]}]});function ve(e,t){let a=e.events||[],i=et[e.id];if(!i)return[{label:e.label,icon:ge(e,t),events:a}];let n=new Set(a),r=i.map(({label:h,icon:c,events:d})=>{let l=a.filter(b=>d.includes(String(b.key).replace(/^nws:/,"")));for(let b of l)n.delete(b);return{label:h,icon:c,events:l}});return r.push({label:"Other",icon:"alert",events:[...n]}),r.filter(h=>h.events.length>0)}var _=Object.freeze({critical:{label:L.critical.label,color:L.critical.color,cls:L.critical.settingsCls},urgent:{label:L.urgent.label,color:L.urgent.color,cls:L.urgent.settingsCls},standard:{label:L.standard.label,color:L.standard.color,cls:L.standard.settingsCls},subtle:{label:L.subtle.label,color:L.subtle.color,cls:L.subtle.settingsCls},off:{label:"Off",color:"var(--level-off)",cls:"s4-lvl-off"}}),X=[...Ce],tt=Object.freeze([{id:"eas_attention",label:"Attention Tone"},{id:"klaxon_pulse",label:"Pulsing Tone"},{id:"high_low_siren",label:"High-Low Tone"},{id:"classic_bell",label:"Classic Bell"},{id:"urgent_triad",label:"Ascending Triad"},{id:"double_ping",label:"Double Ping"},{id:"radar_blip",label:"Radar Ping"},{id:"soft_chime",label:"Soft Chime"},{id:"none",label:"Silent (No Sound)"}]);function P({id:e,title:t,description:a,helpText:i=""}){return!t||!a?"":`<button type="button" class="s4-help-trigger" data-action="s4-toggle-help" data-help-id="${o(e||t)}" data-help-title="${o(t)}" data-help-desc="${o(a)}" data-help-extra="${o(i)}" aria-expanded="false" aria-controls="s4-help-popover" aria-label="Help: ${o(t)}">i</button>`}function q(e,t){return`<section class="s4-section">${t&&e[t]!==void 0?e[t]:Object.values(e).join("")}</section>`}function ye(e){let t=`Polled every ${e.cadenceMinutes} minutes.`,a=String(e.helpText||"");return`${/polled every/i.test(a)?a:`${a} ${t}`.trim()} Feed ID: ${e.id}.`}var Fe='<svg class="s4-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',Ee=[...X,"off"];function ae(e){return Ee.map(t=>`<option value="${t}" ${e===t?"selected":""}>${_[t].label}</option>`).join("")}var $e=Object.freeze({critical_24x7:{label:"High-Alert (24/7)",bypassLevels:["critical","urgent"],allClearDefault:"standard",categoryDefaults:{nws_severe:"critical",nws_tropical:"critical",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"urgent",nws_marine_other:"standard",spc:"standard",wpc:"standard",usgs:"urgent",nifc:"urgent",nhc:"critical",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical"}},balanced:{label:"Balanced",bypassLevels:["critical"],allClearDefault:"subtle",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"urgent",nws_winter:"standard",nws_fire_wind:"standard",nws_marine_other:"subtle",spc:"subtle",wpc:"subtle",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"subtle",space:"subtle",ipaws:"critical"}},emergency_only:{label:"Critical Only",bypassLevels:["critical"],allClearDefault:"off",categoryDefaults:{nws_severe:"urgent",nws_tropical:"urgent",nws_flood:"standard",nws_winter:"off",nws_fire_wind:"off",nws_marine_other:"off",spc:"off",wpc:"off",usgs:"urgent",nifc:"urgent",nhc:"urgent",tsunami:"critical",airnow:"off",space:"off",ipaws:"critical"}}}),V=null;function De(e="double_ping"){if(e==="none"){k("Notice level is silent (no audio preview).");return}try{let t=window.AudioContext||window.webkitAudioContext;if(!t)return;V||(V=new t);let a=V.createOscillator(),i=V.createGain();a.connect(i),i.connect(V.destination);let n={eas_attention:[853,"square",.35],klaxon_pulse:[660,"sawtooth",.3],high_low_siren:[740,"triangle",.3],classic_bell:[980,"sine",.25],urgent_triad:[660,"triangle",.25],double_ping:[523,"sine",.2],radar_blip:[784,"sine",.18],soft_chime:[440,"sine",.16]},[r,h,c]=n[e]||[523,"sine",.2];a.type=h,a.frequency.value=r,i.gain.setValueAtTime(.08,V.currentTime),i.gain.exponentialRampToValueAtTime(.001,V.currentTime+c),a.start(),a.stop(V.currentTime+c)}catch{k("Audio preview unavailable in this browser.")}}function st(e={}){let t=(c,d)=>{let l=String(c||d).match(/^(\d{1,2}):(\d{2})$/);return l?Math.min(100,Math.max(0,(Number(l[1])*60+Number(l[2]))/1440*100)):0},a=e.enabled!==!1,i=t(e.startTime,"20:00"),n=t(e.endTime,"08:00");return`
    <div class="s4-qh-track" role="img" aria-label="24-hour quiet hours timeline">
      ${(a?i>n?[[i,100-i],[0,n]]:[[i,Math.max(0,n-i)]]:[]).map(([c,d])=>`<div class="s4-qh-band" style="left:${c.toFixed(2)}%;width:${d.toFixed(2)}%;"></div>`).join("")}
    </div>
    <div class="s4-qh-axis">
      <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span>
    </div>
  `}var be=Object.freeze([{value:"America/New_York",label:"America/New_York (ET)"},{value:"America/Chicago",label:"America/Chicago (CT)"},{value:"America/Denver",label:"America/Denver (MT)"},{value:"America/Phoenix",label:"America/Phoenix (MST)"},{value:"America/Los_Angeles",label:"America/Los_Angeles (PT)"},{value:"America/Anchorage",label:"America/Anchorage (AKT)"},{value:"America/Adak",label:"America/Adak (HST/HDT)"},{value:"Pacific/Honolulu",label:"Pacific/Honolulu (HST)"},{value:"America/Puerto_Rico",label:"America/Puerto_Rico (AST)"},{value:"UTC",label:"UTC"},{value:"Europe/London",label:"Europe/London (GMT/BST)"},{value:"Europe/Berlin",label:"Europe/Berlin (CET)"},{value:"Asia/Tokyo",label:"Asia/Tokyo (JST)"},{value:"Australia/Sydney",label:"Australia/Sydney (AET)"}]);function ce(e,t,a={}){let i=e?.id||t.id;return a?.[i]?a[i]:i==="wpc"&&a?.wpc_ero?a.wpc_ero:e?.defaultLevel||t.defaultLevel||"standard"}function at(e,t={}){let a=Array.isArray(e.categories)&&e.categories.length>0?e.categories:null;if(!a){let r=t?.[e.id]||(e.id==="wpc"?t?.wpc_ero:null)||e.defaultLevel||"standard";return{level:r,isMixed:!1,categoryLevels:[r]}}let i=a.map(r=>ce(r,e,t));return new Set(i).size>1?{level:"mixed",isMixed:!0,categoryLevels:i}:{level:i[0],isMixed:!1,categoryLevels:i}}function nt(e){let t=new Set;for(let a of e.categories||[])for(let i of a.events||[])i?.key&&t.add(i.key);return t}function Me(e,t={}){let a=nt(e),i=Object.entries(t||{});return a.size>0?i.filter(([n])=>a.has(n)?!0:e.id==="wpc"&&n.startsWith("wpc_ero:")?a.has(`wpc:${n.slice(8)}`):!1):i.filter(([n])=>n.startsWith(`${e.id}:`))}var me=e=>`${e} alert${e===1?"":"s"}`;function it(e,t,a){let i=a;for(let c of e.path.split("."))i=i?.[c];i===void 0&&(i=e.default);let n=`s4-thresh-${t.id}-${e.key}`.replace(/[^a-zA-Z0-9_-]/g,"_"),r=P({id:`thresh:${t.id}:${e.key}`,title:e.plainLabel||e.label,description:e.description||`Configures ${e.label} for ${t.label}.`,helpText:e.helpText||""});if(e.type==="boolean")return`
      <div class="s4-param-row">
        <label class="s4-check" for="${n}">
          <input type="checkbox" id="${n}" ${i?"checked":""} data-action="s4-update-threshold-bool" data-threshold-path="${o(e.path)}">
          <span>${o(e.label)}</span>
        </label>
        ${r}
      </div>
    `;let h=e.type==="select"?`<select id="${n}" data-change-action="s4UpdateThresholdAuto" data-action-arg="${o(e.path)}">
          ${(e.options||[]).map(c=>`<option value="${o(c.value)}" ${String(i)===String(c.value)?"selected":""}>${o(c.label)}</option>`).join("")}
        </select>`:`<input type="number" id="${n}" class="s4-mono-input" min="${e.min}" max="${e.max}" step="${e.step}" value="${o(i)}" data-change-action="s4UpdateThresholdNumber" data-action-arg="${o(e.path)}">`;return`
    <div class="s4-param-row s4-field">
      <div class="s4-field-label-row">
        <label for="${n}">${o(e.label)}${e.type!=="select"&&e.unit?` (${o(e.unit)})`:""}</label>
        ${r}
      </div>
      ${h}
    </div>
  `}function rt(e,t,a,i,n){let r=i.eventOverrides?.[e.key]||"",h=_[r||a]||_.standard,c=n?.notificationRules?.[e.key]||{},d=(l,b,g,S)=>`
    <label class="s4-check" title="${g}">
      <input type="checkbox" ${c[l]===void 0||c[l]?"checked":""} aria-label="${S} ${o(e.label)}" data-action="s4-update-lifecycle" data-event-key="${o(e.key)}" data-lifecycle-field="${l}"> ${b}
    </label>`;return`
    <div class="s4-event-row ${r==="off"?"is-muted":""}">
      <div class="s4-event-name-wrap">
        <span class="s4-event-name">${o(e.label)}</span>
        ${P({id:`event:${e.key}`,title:e.plainLabel||e.label,description:e.description||`${e.label} alerts from ${t.label}.`,helpText:e.helpText||""})}
      </div>
      <div class="s4-event-controls">
        ${d("extended","Updates","Notify when this alert is updated or extended","Notify on updates for")}
        ${d("ended","Ended","Notify when this alert ends (All-Clear)","Notify when ended for")}
        <select class="s4-level-select ${h.cls}" aria-label="Alert level for ${o(e.label)}" data-action="s4-set-event-override" data-event-key="${o(e.key)}">
          <option value="" ${r?"":"selected"}>Inherit (${_[a]?.label||"Standard"})</option>
          ${ae(r)}
        </select>
      </div>
    </div>
  `}function lt(e,{q:t,filterLevel:a,profile:i}){let n=(...g)=>g.some(S=>S&&String(S).toLowerCase().includes(t)),r=new Map(Me(e,i.eventOverrides)),h=(g,S)=>a==="all"||(a==="customized"?S:g===a),c=(e.categories?.length?e.categories:[{id:e.id,label:e.label,events:[]}]).map(g=>{let S=ce(g,e,i.categoryDefaults),F=ve(g,e.id).flatMap(f=>f.events.map(u=>({ev:u,named:!!t&&n(u.label,u.plainLabel,f.label)}))),A=F.filter(({ev:f})=>{let u=r.get(f.key)||r.get(String(f.key).replace(/^wpc:/,"wpc_ero:"));return h(u||S,!!u)}),x=F.length>0?A.length>0:h(S,r.size>0);return{cat:g,passes:x,allowed:A,named:A.filter(f=>f.named),catNamed:!!t&&n(g.label)}}),d=(g,S)=>new Map(g.map(F=>[F.cat.id,new Set(S(F).map(({ev:A})=>A.key))])),l=c.filter(g=>g.passes);if(l.length===0)return null;if(!t)return{shown:d(l,g=>g.allowed),open:!0};let b=l.filter(g=>g.named.length>0||g.catNamed);return b.length>0?{shown:d(b,g=>g.named.length>0?g.named:g.allowed),open:!0}:n(e.label,e.plainLabel,e.id)?{shown:d(l,g=>g.allowed),open:!1}:null}function we({userAlerts:e,catalog:t,feedStatus:a,search:i="",filterLevel:n="all",expandedFeedIds:r=new Set,narrowToggledIds:h=new Set}){let c=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},d=i.trim().toLowerCase(),l=!!d||n!=="all",b=(u,w)=>l?w.open!==h.has(u):r.has(u),g=(t||[]).filter(u=>e?.feeds?.[u.id]?.enabled!==!1&&a?.[u.id]?.enabled!==!1).length,S=(u,w,y)=>{let v=ce(u,w,c.categoryDefaults);return ve(u,w.id).map(T=>{let p=y?T.events.filter(E=>y.has(E.key)):T.events;return p.length===0?"":`
          ${T.label?`<h3 class="s4-hazard-title">${Z(T.icon)}<span>${o(T.label)}</span></h3>`:""}
          <div class="s4-event-list">${p.map(E=>rt(E,w,v,c,e)).join("")}</div>
        `}).join("")},F=(u,w,y)=>{let v=`cat:${u.id}`,T=b(v,y),p=(u.events||[]).length,E=y?.shown.get(u.id),I=ce(u,w,c.categoryDefaults),m=(u.events||[]).filter(D=>c.eventOverrides?.[D.key]).length,O=E&&E.size<p?`${E.size} of ${me(p)}`:me(p);return`
      <div class="s4-category ${T?"is-expanded":""}" data-category-id="${o(u.id)}">
        <div class="s4-category-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${o(v)}" aria-expanded="${T}">
            ${Fe}${Z(ge(u,w.id))}
            <span class="s4-expand-text"><span class="s4-category-name">${o(u.label)}</span>
            <span class="s4-muted-inline">${O}${m>0?` \xB7 ${m} custom`:""}</span></span>
          </button>
          <select class="s4-level-select ${(_[I]||_.standard).cls}" aria-label="Default level for ${o(u.label)}" data-change-action="s4SetCategoryDefaultLevel" data-action-arg="${o(u.id)}">
            ${ae(I)}
          </select>
        </div>
        ${T?`<div class="s4-category-body">${S(u,w,E)}</div>`:""}
      </div>
    `},A=({feed:u,narrowed:w})=>{let y=a?.[u.id]?.enabled===!1,v=e?.feeds?.[u.id]?.enabled!==!1,{level:T,isMixed:p}=at(u,c.categoryDefaults),E=p?{label:"Mixed",cls:"s4-lvl-mixed"}:_[T]||_.standard,I=b(u.id,w),m=Me(u,c.eventOverrides).length,O=(u.categories||[]).filter(z=>!w||w.shown.has(z.id)),D=(u.categories||[]).reduce((z,J)=>z+(J.events||[]).length,0),K=[D>0?me(D):"",m>0?`${m} custom`:""].filter(Boolean),Y=u.thresholds||[],oe="";if(I){let z=(u.categories||[]).length>1?O.map(R=>F(R,u,w)).join(""):O.map(R=>S(R,u,w?.shown.get(R.id))).join(""),J=Y.length>0?`
        <div class="s4-detection">
          <h3 class="s4-block-heading">Detection settings</h3>
          <div class="s4-param-grid">${Y.map(R=>it(R,u,e)).join("")}</div>
        </div>`:"";oe=`
        <div class="s4-feed-expand">
          ${z.trim()||J?z+J:`<div class="s4-muted-note">Every alert from this feed uses its ${E.label} level.</div>`}
        </div>`}return`
      <div class="s4-feed-row ${!v||y?"is-off":""} ${I?"is-expanded":""}" data-feed-id="${o(u.id)}">
        <div class="s4-feed-head">
          <button type="button" class="s4-expand-btn" data-click-action="s4ToggleExpandFeed" data-action-arg="${o(u.id)}" aria-expanded="${I}">
            ${Fe}${Z(se(u.id),18)}
            <span class="s4-expand-text"><span class="s4-feed-name">${o(u.label)}</span>
            ${K.length>0?`<span class="s4-muted-inline">${K.join(" \xB7 ")}</span>`:""}
            ${y?'<span class="s4-warn-pill">Feed off</span>':""}</span>
          </button>
          <div class="s4-feed-controls">
            ${P({id:`feed:${u.id}`,title:u.plainLabel||u.label,description:u.description||`${u.label} location alerts checked every ${u.cadenceMinutes} minutes.`,helpText:ye(u)})}
            <select class="s4-level-select ${E.cls}" aria-label="Default level for ${o(u.label)}" data-change-action="s4SetFeedDefaultLevel" data-action-arg="${o(u.id)}">
              ${p?'<option value="mixed" selected disabled>Mixed</option>':""}
              ${ae(p?"":T)}
            </select>
            <label class="switch-toggle" title="Enable ${o(u.label)}">
              <input type="checkbox" aria-label="Enable ${o(u.label)}" ${v?"checked":""} data-change-action="s4ToggleUserFeed" data-action-arg="${o(u.id)}">
              <span class="switch-slider"></span>
            </label>
          </div>
        </div>
        ${oe}
      </div>
    `},x=(t||[]).map(u=>({feed:u,narrowed:l?lt(u,{q:d,filterLevel:n,profile:c}):null})).filter(({narrowed:u})=>!l||u);return{html:x.map(A).join("")||'<div class="s4-muted-note">No alerts match. Clear the search or choose All.</div>',filteredCount:x.length,activeFeedCount:g}}function Le({userAlerts:e,catalog:t,soundCatalog:a=null,feedStatus:i,search:n="",filterLevel:r="all",expandedFeedIds:h=new Set,narrowToggledIds:c=new Set,subPage:d=null}){let l=Array.isArray(a)&&a.length>0?a:tt,b=e?.mobileAlertProfile||{tiers:{},categoryDefaults:{},eventOverrides:{}},g=e?.quietHours||{enabled:!0,startTime:"20:00",endTime:"08:00",bypassLevels:["critical"]},S=e?.timeZone||"America/New_York",F=be.some(m=>m.value===S)?be:[{value:S,label:S},...be],A=e?.allClear||{mode:"uniform",defaultLevel:"subtle",perLevel:{}},x=e?.snooze||{untilIso:null,criticalBypass:!0},f=x.untilIso&&new Date(x.untilIso).getTime()>Date.now(),u=`
    <div class="s4-level-editor">
      ${X.map(m=>{let O=_[m],D=b.tiers?.[m]||{};return`
          <div class="s4-tier-card" data-level="${m}">
            <div class="s4-tier-head">
              <span class="s4-summary-pill ${O.cls}">
                <span class="s4-level-dot ${O.cls}"></span>
                ${O.label}
              </span>
              <button type="button" class="s4-btn-ghost" data-action="s4-preview-tone" data-sound-id="${o(D.soundId||"double_ping")}">Preview Sound</button>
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
                  ${l.map(K=>`
                    <option value="${o(K.id)}" ${(D.soundId||"double_ping")===K.id?"selected":""}>${o(K.label)}</option>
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
  `,{html:w,filteredCount:y,activeFeedCount:v}=we({userAlerts:e,catalog:t,feedStatus:i,search:n,filterLevel:r,expandedFeedIds:h,narrowToggledIds:c}),T=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-card-head-title">
            <h2>Alert Types (<span data-s4-feed-count>${y}</span>)</h2>
            <span class="s4-muted-inline">${v} active</span>
            ${P({id:"section:alert-feeds",title:"Alert Types",description:"Choose which data feeds monitor your tracked locations and set the notification level for each feed or specific alert type.",helpText:"Updates = notify when an active alert expands or changes. Ended = notify when an alert expires. Map-only layers live in the Map dock."})}
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-ghost" data-click-action="s4ToggleAllFeeds" data-s4-expand-all>${h.size>0?"Collapse All":"Expand All"}</button>
            <select class="s4-preset-select" aria-label="Apply alert preset" data-change-action="s4ApplyPosturePreset">
              <option value="">Apply Preset\u2026</option>
              ${Object.entries($e).map(([m,O])=>`<option value="${m}">${o(O.label)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="s4-filter-bar">
          <input type="text" class="s4-search" aria-label="Search feeds or hazard types" placeholder="Search feeds or hazard types\u2026" value="${o(n)}" data-input-action="s4SetSearch">
          <div class="s4-chips">
            ${["all",...Ee,"customized"].map(m=>`
              <button type="button" class="s4-chip ${r===m?"active":""}" aria-pressed="${r===m}" data-click-action="s4SetFilter" data-action-arg="${m}">${m==="all"?"All":m==="customized"?"Custom":_[m].label}</button>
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
  `,E=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h2>Quiet Hours &amp; Snooze</h2>
              ${P({id:"section:quiet-hours",title:"Quiet Hours & Snooze",description:"Reduce overnight or temporary notifications for your tracked locations while letting selected higher-priority levels break through.",helpText:"By default, Critical alerts bypass Quiet Hours."})}
            </div>
            <label class="switch-toggle" title="Enable Quiet Hours">
              <input type="checkbox" aria-label="Enable Quiet Hours" ${g.enabled!==!1?"checked":""} data-change-action="s4UpdateQuietHoursChecked" data-action-arg="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <div class="s4-mt-md">${st(g)}</div>
          <div class="s4-qh-grid s4-mt-md">
            <label class="s4-field">
              <span>Start</span>
              <input type="time" value="${o(g.startTime||"20:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="startTime">
            </label>
            <label class="s4-field">
              <span>End</span>
              <input type="time" value="${o(g.endTime||"08:00")}" data-change-action="s4UpdateQuietHoursValue" data-action-arg="endTime">
            </label>
            <label class="s4-field">
              <span>Timezone</span>
              <select aria-label="Quiet Hours Timezone" data-change-action="s4UpdateSimpleFieldValue" data-action-arg="timeZone">
                ${F.map(m=>`<option value="${o(m.value)}" ${S===m.value?"selected":""}>${o(m.label)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="s4-subhead">Levels Allowed to Bypass Quiet Hours</div>
          <div class="s4-tier-checks">
            ${X.map(m=>`<label class="s4-check"><input type="checkbox" ${(g.bypassLevels||["critical"]).includes(m)?"checked":""} data-change-action="s4ToggleQuietBypass" data-action-arg="${m}"> ${_[m].label}</label>`).join("")}
          </div>
          <div class="s4-subhead">Quick Snooze</div>
          <div class="s4-chips">
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="1">1h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="4">4h</button>
            <button type="button" class="s4-chip" data-click-action="s4SetSnooze" data-action-arg="0">${f?"Clear Snooze":"Off"}</button>
          </div>
          ${f?`<p class="s4-muted s4-mt-xs">Snoozed until ${o(new Date(x.untilIso).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}))}.</p>`:""}
        </div>
  `,I=`
        <div class="s4-card">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h2>All-Clear Notifications</h2>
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
                ${ae(A.defaultLevel||"subtle")}
              </select>
            </label>
          `:`
            <div class="s4-event-list">
              ${X.map(m=>`
                <div class="s4-event-row">
                  <span>When a <strong>${_[m].label}</strong> alert ends</span>
                  <select class="s4-level-select" aria-label="All-Clear level when ${_[m].label} alert ends" data-change-action="s4UpdateAllClearPerLevel" data-action-arg="${m}">
                    ${ae(A.perLevel?.[m]||A.defaultLevel||"subtle")}
                  </select>
                </div>
              `).join("")}
            </div>
          `}
        </div>
  `;return q({types:T,levels:p,quiet:E,allclear:I},d)}var ot='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',ct='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',dt='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" class="s4-test-spinner"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';function pt(e,t=Date.now()){if(!e)return"";let a=typeof e=="number"?e:Date.parse(e);if(!Number.isFinite(a))return"";let i=Math.max(0,Math.round((t-a)/1e3));if(i<45)return"Checked just now";let n=Math.round(i/60);if(n<60)return`Checked ${n}m ago`;let r=Math.round(n/60);return r<24?`Checked ${r}h ago`:`Checked ${Math.round(r/24)}d ago`}function G(e,t={}){let{isTesting:a=!1,configureAction:i="",configureArg:n="",configureLabel:r="Configure"}=t;if(a)return`
      <div class="s4-test-strip is-testing" role="status" aria-live="polite">
        <span class="s4-test-strip-icon">${dt}</span>
        <div class="s4-test-strip-body">
          <span class="s4-test-strip-label">Testing\u2026</span>
          <span class="s4-test-strip-sep">\xB7</span>
          <span class="s4-test-strip-msg">Verifying live connectivity</span>
        </div>
      </div>
    `;if(!e||typeof e!="object")return"";let h=!!e.success,c=Number.isFinite(Number(e.latencyMs))?`${Math.max(0,Math.round(Number(e.latencyMs)))} ms`:"",d=String(e.message||e.error||(h?"Connection verified.":"Test failed.")),l=pt(e.checkedAt),b=[];c&&b.push(`<span class="s4-test-strip-latency">${o(c)}</span>`),b.push(`<span class="s4-test-strip-msg">${o(d)}</span>`),l&&b.push(`<span class="s4-test-strip-time">${o(l)}</span>`);let g=!h&&i&&n?`<button type="button" class="s4-test-strip-action" data-click-action="${o(i)}" data-action-arg="${o(n)}">${o(r)}</button>`:"";return`
    <div class="s4-test-strip ${h?"is-pass":"is-fail"}" role="${h?"status":"alert"}" aria-live="polite">
      <span class="s4-test-strip-icon">${h?ot:ct}</span>
      <div class="s4-test-strip-body">
        <span class="s4-test-strip-label">${h?"Passed":"Failed"}</span>
        <span class="s4-test-strip-sep">\xB7</span>
        ${b.join('<span class="s4-test-strip-sep">\xB7</span>')}
      </div>
      ${g}
    </div>
  `}var ut=[{id:"email",label:"Email",placeholder:"you@company.com, ops@agency.gov"},{id:"telegram",label:"Telegram",placeholder:"-100123456789"},{id:"whatsapp",label:"WhatsApp",placeholder:"+15551234567"},{id:"signal",label:"Signal",placeholder:"+15559876543"}],ht=[{tier:"critical",text:`${L.critical.label} \xB7 Attention Tone`},{tier:"urgent",text:`${L.urgent.label} \xB7 Heads-Up`},{tier:"standard",text:`${L.standard.label} \xB7 Double Ping`},{tier:"subtle",text:`${L.subtle.label} \xB7 Silent Shade`}],ee=Object.freeze({pencil:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',smartphone:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',tune:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>',desktop:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',web:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'});function ft(e){let t=String(e||"").toLowerCase();return t.includes("win")||t.includes("mac")||t.includes("linux")||t.includes("desktop")?ee.desktop:t.includes("web")||t.includes("browser")||t.includes("chrome")?ee.web:ee.smartphone}function gt(e){let t=e?.lastSeen||e?.updatedAt||e?.lastSeenIso;if(!t)return e?.platform?`${e.platform} \xB7 registered`:"Active session";let a=typeof t=="number"?t:Date.parse(t);if(!Number.isFinite(a))return String(t);let i=Math.max(0,Math.round((Date.now()-a)/6e4));if(i<1)return"Last seen just now";if(i<60)return`Last seen ${i}m ago`;let n=Math.round(i/60);return n<24?`Last seen ${n}h ago`:`Last seen ${Math.round(n/24)}d ago`}function Pe({userContacts:e,dispatcherAvailability:t={},isAdmin:a=!1,displayRollup:i=!0,testResults:n={},testingKeys:r=new Set,subPage:h=null}){let c=Array.isArray(e?.devices)?e.devices:[],d=!!t?.push?.configured,l=f=>G(n?.[`contact:${f}`]||null,{isTesting:!!r?.has?.(`contact:${f}`)}),b=f=>!!r?.has?.(`contact:${f}`),g=c.length>0?c.map((f,u)=>{let w=f.name||f.deviceName||"Connected Device",y=[f.name?f.deviceName:"",f.platform].filter(Boolean).join(" \xB7 ");return`
        <div class="s4-device-row">
          <div class="s4-device-info">
            <span class="s4-device-platform-icon">${ft(f.platform)}</span>
            <div class="s4-device-text">
              <span class="s4-device-title">
                <strong class="s4-device-name">${o(w)}</strong>
                <button type="button" class="s4-device-rename" data-click-action="s4RenameDevice" data-action-arg="${u}" title="Rename" aria-label="Rename ${o(w)}">${ee.pencil}</button>
              </span>
              ${y?`<span class="s4-device-registered">${o(y)}</span>`:""}
              <span class="s4-device-seen">${f.notReceiving?"Open FarWarn on this phone to reconnect it":o(gt(f))}</span>
            </div>
          </div>
          <div class="s4-row-actions-inline">
            <span class="s4-status-pill ${d&&!f.notReceiving?"ok":"warn"}">${f.notReceiving?"Not receiving":d?"Ready":"Push Needs Setup"}</span>
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestContactMethod" data-action-arg="push">Test</button>
          </div>
        </div>
      `}).join(""):'<div class="s4-device-empty">No mobile devices registered yet. Sign in on the Android, iOS, or Windows app to link a device automatically.</div>',S=ut.map(f=>{let u=t?.[f.id]||{enabled:!1,configured:!1},w=e?.[f.id]||{enabled:!1,destination:"",levels:["critical","urgent"]};return u.enabled?`
      <article class="s4-list-row">
        <div class="s4-method-body">
          <div class="s4-card-head">
            <div class="s4-inline-title">
              <h3>${o(f.label)}</h3>
              <span class="s4-status-pill ${u.configured?"ok":"warn"}">${u.configured?"Ready":"Needs Config"}</span>
            </div>
            <label class="switch-toggle" title="Enable ${o(f.label)} notifications">
              <input type="checkbox" aria-label="Enable ${o(f.label)} notifications" ${w.enabled?"checked":""} data-change-action="s4UpdateContactFieldChecked" data-action-arg="${f.id}" data-action-arg2="enabled">
              <span class="switch-slider"></span>
            </label>
          </div>
          <label class="s4-field">
            <span>Destination</span>
            <input type="text" class="s4-input-mono" aria-label="${o(f.label)} destination" placeholder="${o(f.placeholder)}" value="${o(w.destination||"")}" data-change-action="s4UpdateContactFieldValue" data-action-arg="${f.id}" data-action-arg2="destination">
          </label>
          <div class="s4-subhead">Send these alert levels</div>
          <div class="s4-tier-checks">
            ${X.map(y=>`
                <label class="s4-check">
                  <input type="checkbox" ${Array.isArray(w.levels)&&w.levels.includes(y)?"checked":""} data-change-action="s4ToggleContactLevel" data-action-arg="${f.id}" data-action-arg2="${y}">
                  <span class="s4-level-dot s4-dot-${y}"></span>
                  ${_[y].label}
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
              <h3>${o(f.label)}</h3>
              <span class="s4-subtle-pill">Disabled by admin</span>
            </div>
            ${a?'<button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4SwitchTab" data-action-arg="dispatchers" data-action-arg2="gateways">Configure in Dispatchers \u2192</button>':""}
          </div>
        </article>
      `}).join(""),F=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${ee.smartphone}</span>
            <div>
              <div class="s4-inline-title">
                <h2>Connected App</h2>
                <span class="s4-always-on-pill">Always On</span>
                ${P({id:"section:connected-app",title:"Connected App",description:"Alerts matching your rules are always sent via Mobile Push to devices signed into your account.",helpText:"Use Device Notification Settings on your phone to customize sound and Do Not Disturb behavior."})}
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
            ${ht.map(f=>`<span class="s4-tier-pill s4-tier-pill-${f.tier}">${o(f.text)}</span>`).join("")}
          </div>
        </div>

        <div class="s4-device-table">${g}</div>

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
              ${P({id:"section:monitored-places",title:"Monitored Places Display Rollup",description:"Controls whether notifications summarize a fully impacted location group under one group name instead of listing every site individually.",helpText:"Display grouping only \u2014 every tracked location continues to be monitored."})}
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
          ${P({id:"section:external-contacts",title:"Other Contact Methods",description:"Forward matching location alerts to Email, Telegram, WhatsApp, or Signal based on the alert levels you choose.",helpText:"Each method must be enabled by an administrator in Dispatchers before you can activate it."})}
        </div>
        <p class="s4-muted">Optional. Also send matching alerts by email or messaging app.</p>
        <div class="s4-row-list">${S}</div>
      </div>
  `;return q({app:F,places:A,methods:x},h)}var vt='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';function ne(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function Se(e,t){return t?.configured?t.source==="env"?`<span class="s4-secret-status is-ok">${o(e)}: Configured via environment</span>`:`<span class="s4-secret-status is-ok">${o(e)}: Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>`:`<span class="s4-secret-status is-missing">${o(e)}: Not configured</span>`}function Oe({systemDispatchers:e,expandedDispatcherId:t=null,testResults:a={},testingKeys:i=new Set,pendingMutations:n=new Set,fieldErrors:r={},subPage:h=null}){let c=e||{},d=c.push||{configured:!1,serviceAccount:{}},l=c.email||{enabled:!1,provider:"ses",configured:!1},b=c.telegram||{enabled:!1,configured:!1},g=c.whatsapp||{enabled:!1,configured:!1},S=c.signal||{enabled:!1,configured:!1},F=p=>G(a?.[`dispatcher:${p}`]||null,{isTesting:!!i?.has?.(`dispatcher:${p}`),configureAction:"s4ToggleDispatcherConfig",configureArg:p,configureLabel:"Configure"}),A=p=>!!i?.has?.(`dispatcher:${p}`),x=p=>!!n?.has?.(`save:dispatcher:${p}`),f=p=>!!n?.has?.(`clear:dispatcher:${p}`),u=p=>x(p)||f(p),w=l.provider==="ses"?l.sesSecret:l.provider==="smtp"?l.smtpPass:l[`${l.provider}Key`],y=`
      ${d.configured?"":'<div class="s4-banner-warn">Mobile Push credentials are not configured. Background mobile push notifications will not be delivered until configured below.</div>'}

      <div class="s4-card">
        <div class="s4-card-head">
          <div class="s4-pinned-head-left">
            <span class="s4-icon-badge s4-icon-badge-primary">${vt}</span>
            <div>
              <div class="s4-inline-title">
                <h2>Connected App / Mobile Push</h2>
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

        ${F("push")}

        <div class="s4-secret-inline-bar">
          ${Se("Service Account JSON",d.serviceAccount)}
          <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="push">${d.serviceAccount?.configured?"Replace":"Add Key"}</button>
        </div>

        ${t==="push"?`
          <div class="s4-endpoint-drawer">
            <div class="s4-secret-row">
              <label for="s4-secret-fcm">Mobile Push Service Account JSON</label>
              ${ne(d.serviceAccount)}
            </div>
            <textarea id="s4-secret-fcm" aria-label="Mobile Push Service Account JSON" rows="3" placeholder="Paste service account JSON to replace" class="s4-textarea ${r["s4-secret-fcm"]?"field-invalid":""}" ${j("s4-secret-fcm",r["s4-secret-fcm"])}></textarea>
            ${B("s4-secret-fcm",r["s4-secret-fcm"])}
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
                ${P({id:"dispatcher:email",title:"Email Gateway",description:"Sends matching location alerts to user email addresses using your configured outbound email provider.",helpText:"Supports SES, SMTP, Resend, SendGrid, and Postmark."})}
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
              <input type="email" class="s4-input-mono" aria-label="From address" value="${o(l.from||"")}" placeholder="alerts@yourdomain.com" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.from">
            </div>

            <div class="s4-secret-inline-bar">
              ${Se("Credentials",w)}
              <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="email">${w?.configured?"Replace":"Set Key"}</button>
            </div>

            ${t==="email"?`
              <div class="s4-endpoint-drawer">
                ${l.provider==="ses"?`
                  <label class="s4-field s4-mb-sm">
                    <span>AWS SES Region</span>
                    <select class="s4-input-mono" aria-label="AWS SES Region" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.sesRegion">
                      ${Array.from(new Set([...l.sesRegion?[l.sesRegion]:[],"us-east-1","us-east-2","us-west-2","ca-central-1","eu-west-1","eu-west-2","eu-central-1","ap-south-1","ap-southeast-1","ap-southeast-2","ap-northeast-1"])).map(p=>`<option value="${o(p)}" ${(l.sesRegion||"us-east-1")===p?"selected":""}>${o(p)}</option>`).join("")}
                    </select>
                  </label>
                  <div class="s4-secret-row"><span>AWS Access Key / Secret</span>${ne(l.sesSecret)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-ses-key" aria-label="AWS Access Key ID" class="s4-input-mono ${r["s4-secret-ses-key"]?"field-invalid":""}" ${j("s4-secret-ses-key",r["s4-secret-ses-key"])} placeholder="AWS Access Key ID">
                    <input type="password" id="s4-secret-ses-sec" aria-label="AWS Secret Access Key" class="s4-input-mono ${r["s4-secret-ses-sec"]?"field-invalid":""}" ${j("s4-secret-ses-sec",r["s4-secret-ses-sec"])} placeholder="AWS Secret Access Key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSesSecrets" ${x("email.ses")?"disabled":""}>${x("email.ses")?"Saving\u2026":"Save SES"}</button>
                  </div>
                  ${B("s4-secret-ses-key",r["s4-secret-ses-key"])}
                  ${r["s4-secret-ses-sec"]&&r["s4-secret-ses-sec"]!==r["s4-secret-ses-key"]?B("s4-secret-ses-sec",r["s4-secret-ses-sec"]):r["s4-secret-ses-sec"]?`<span id="s4-secret-ses-sec-error" class="sr-only" data-validation-managed="true">${o(r["s4-secret-ses-sec"])}</span>`:""}
                `:""}
                ${l.provider==="smtp"?`
                  <div class="s4-tier-grid">
                    <label class="s4-field"><span>SMTP Host</span><input type="text" class="s4-input-mono" value="${o(l.smtpHost||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpHost"></label>
                    <label class="s4-field"><span>Port</span><input type="number" class="s4-input-mono" value="${o(l.smtpPort||587)}" data-change-action="s4UpdateDispatcherFieldNumber" data-action-arg="email.smtpPort"></label>
                    <label class="s4-field"><span>Username</span><input type="text" class="s4-input-mono" value="${o(l.smtpUser||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="email.smtpUser"></label>
                    <label class="s4-field"><span>Password ${ne(l.smtpPass)}</span><input type="password" id="s4-secret-smtp" class="s4-input-mono ${r["s4-secret-smtp"]?"field-invalid":""}" ${j("s4-secret-smtp",r["s4-secret-smtp"])} placeholder="Replace password">${B("s4-secret-smtp",r["s4-secret-smtp"])}</label>
                  </div>
                  <div class="s4-row-actions">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.smtpPass" data-action-arg3="s4-secret-smtp" ${u("email.smtpPass")?"disabled":""}>${x("email.smtpPass")?"Saving\u2026":"Save Key"}</button>
                  </div>
                `:""}
                ${["resend","sendgrid","postmark"].includes(l.provider)?`
                  <div class="s4-secret-row"><label for="s4-secret-${l.provider}">${l.provider.toUpperCase()} API Key</label>${ne(l[`${l.provider}Key`])}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${l.provider}" aria-label="${l.provider.toUpperCase()} API Key" class="s4-input-mono ${r[`s4-secret-${l.provider}`]?"field-invalid":""}" ${j(`s4-secret-${l.provider}`,r[`s4-secret-${l.provider}`])} placeholder="Paste new ${l.provider} key">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="email.${l.provider}Key" data-action-arg3="s4-secret-${l.provider}" ${u(`email.${l.provider}Key`)?"disabled":""}>${x(`email.${l.provider}Key`)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="email.${l.provider}Key" ${u(`email.${l.provider}Key`)?"disabled":""}>${f(`email.${l.provider}Key`)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${B(`s4-secret-${l.provider}`,r[`s4-secret-${l.provider}`])}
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

        ${[{id:"telegram",label:"Telegram Bot",credLabel:"Bot Token",obj:b,secretField:"telegram.botToken",secretObj:b.botToken,placeholder:"bot123456:ABC..."},{id:"whatsapp",label:"WhatsApp Cloud API",credLabel:"Cloud API Token",obj:g,secretField:"whatsapp.accessToken",secretObj:g.accessToken,placeholder:"Enter Meta Cloud API Token (write-only)\u2026"},{id:"signal",label:"Signal REST Gateway",credLabel:"API Token",obj:S,secretField:"signal.apiToken",secretObj:S.apiToken,placeholder:"Bearer token (optional)"}].map(p=>`
          <article class="s4-list-row ${p.obj.enabled?"":"is-off"}">
            <div class="s4-method-body">
              <div class="s4-card-head">
                <div class="s4-inline-title">
                  <h3>${o(p.label)}</h3>
                  <span class="s4-status-pill ${p.obj.enabled?p.obj.configured?"ok":"warn":"off"}">${p.obj.enabled?p.obj.configured?"Ready":"Needs Config":"Disabled"}</span>
                  ${P({id:`dispatcher:${p.id}`,title:p.label,description:`Enables outbound location alert delivery through ${p.label} when users opt in under Dispatch.`,helpText:"Credentials are stored write-only."})}
                </div>
                <label class="switch-toggle" title="Toggle ${o(p.label)}">
                  <input type="checkbox" aria-label="Enable ${o(p.label)}" ${p.obj.enabled?"checked":""} data-change-action="s4UpdateDispatcherFieldChecked" data-action-arg="${p.id}.enabled">
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div class="s4-secret-inline-bar">
                ${Se(p.credLabel,p.secretObj)}
                <button type="button" class="s4-btn-ghost s4-btn-link" data-click-action="s4ToggleDispatcherConfig" data-action-arg="${p.id}">${p.secretObj?.configured?"Replace":"Set Key"}</button>
              </div>

              ${t===p.id?`
                <div class="s4-endpoint-drawer">
                  ${p.id==="whatsapp"?`<label class="s4-field"><span>Phone Number ID</span><input type="text" class="s4-input-mono" value="${o(g.phoneNumberId||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="whatsapp.phoneNumberId"></label>`:""}
                  ${p.id==="signal"?`
                    <div class="s4-tier-grid">
                      <label class="s4-field"><span>Signal API URL (HTTPS)</span><input type="url" class="s4-input-mono" value="${o(S.apiUrl||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.apiUrl"></label>
                      <label class="s4-field"><span>Sender Number</span><input type="tel" class="s4-input-mono" value="${o(S.senderNumber||"")}" data-change-action="s4UpdateDispatcherFieldValue" data-action-arg="signal.senderNumber"></label>
                    </div>
                  `:""}
                  <div class="s4-secret-row"><label for="s4-secret-${p.id}">${o(p.credLabel)}</label>${ne(p.secretObj)}</div>
                  <div class="s4-secret-controls">
                    <input type="password" id="s4-secret-${p.id}" aria-label="${o(p.label)} ${o(p.credLabel)}" class="s4-input-mono ${r[`s4-secret-${p.id}`]?"field-invalid":""}" ${j(`s4-secret-${p.id}`,r[`s4-secret-${p.id}`])} placeholder="${o(p.placeholder)}" autocomplete="new-password">
                    <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="dispatcher" data-action-arg2="${p.secretField}" data-action-arg3="s4-secret-${p.id}" ${u(p.secretField)?"disabled":""}>${x(p.secretField)?"Saving\u2026":"Save Key"}</button>
                    <button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="dispatcher" data-action-arg2="${p.secretField}" ${u(p.secretField)?"disabled":""}>${f(p.secretField)?"Clearing\u2026":"Clear"}</button>
                  </div>
                  ${B(`s4-secret-${p.id}`,r[`s4-secret-${p.id}`])}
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
  `,T=`
      <div class="s4-card">
        <div class="s4-card-head">
          <div>
            <div class="s4-inline-title">
              <h2>Simulated Alert Drills</h2>
              ${P({id:"section:simulated-drills",title:"Simulated Alert Drills",description:"Sends a clearly labeled test alert across active delivery channels so you can verify routing end-to-end.",helpText:"Simulated alerts do not represent real weather or public safety events."})}
            </div>
            <p class="s4-muted">Trigger a simulated multi-channel test alert across active gateways to verify delivery routing.</p>
          </div>
          <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="triggerEmergencyDrill">Launch Drill</button>
        </div>
      </div>
  `;return q({push:y,gateways:v,drills:T},h)}function bt(e){return e?.configured?e.source==="env"?'<span class="s4-ok-pill">Configured via environment</span>':'<span class="s4-ok-pill">Saved (\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022)</span>':'<span class="s4-warn-pill">Not configured</span>'}function Ne({systemFeeds:e,catalog:t,expandedFeedConfigId:a=null,liveFeedStatus:i=null,testResults:n={},testingKeys:r=new Set,pendingMutations:h=new Set,fieldErrors:c={},subPage:d=null}){let l=e?.feeds||{},b=!!r?.has?.("feed:poll_all"),g=n?.["feed:poll_all"]||null,S=G(g,{isTesting:b}),F=!!h?.has?.("save:feed:airnow.apiKey"),A=!!h?.has?.("clear:feed:airnow.apiKey"),x=F||A,f=v=>{let T=l[v.id]?.enabled!==!1,p=a===v.id,E=i?.[v.id],I=T&&v.id==="airnow"&&!e?.airnow?.apiKey?.configured,m=T&&E&&E.ok===!1,O=T?"Active":"Disabled",D=T?"ok":"off";if(I)O="Needs Config",D="warn";else if(m){let ke=typeof E.unreachableMins=="number"?` (${E.unreachableMins}m ago)`:"";O=`Error \xB7 ${E.error?String(E.error).slice(0,28):"Upstream"}${ke}`,D="error"}else T&&E?.lastCheck&&(O=`Active \xB7 ${Math.max(1,Math.round((Date.now()-Number(E.lastCheck))/6e4))}m ago`);let K=["s4-endpoint-card",T?"":"is-off",I?"is-needs-config":"",p?"is-expanded":""].filter(Boolean).join(" "),Y=!!e?.airnow?.apiKey?.configured,oe=p?`
      <div class="s4-endpoint-drawer">
        ${v.id==="nws"?`
          <label class="s4-field">
            <span>NOAA Fair-Use Compliance Email (NWS User-Agent)</span>
            <input type="email" class="s4-input-mono" placeholder="alerts@yourdomain.com" value="${o(e?.nws?.contactEmail||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="nws.contactEmail">
          </label>
          ${e?.nws?.envContactEmailConfigured?'<p class="s4-muted">Also supplied via environment variable <code class="s4-code-inline">NWS_CONTACT_EMAIL</code>.</p>':""}
        `:""}
        ${v.id==="airnow"?`
          <div class="s4-secret-box">
            <div class="s4-secret-row">
              <label for="s4-secret-airnow">AirNow API Key (Write-Only)</label>
              ${bt(e?.airnow?.apiKey)}
            </div>
            <div class="s4-secret-controls">
              <input type="password" id="s4-secret-airnow" aria-label="AirNow API Key" class="s4-input-mono ${c["s4-secret-airnow"]?"field-invalid":""}" ${j("s4-secret-airnow",c["s4-secret-airnow"])} placeholder="${Y?"Paste new API key to replace\u2026":"Enter AirNow API Key (write-only)\u2026"}" autocomplete="new-password">
              <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow" ${x?"disabled":""}>${F?"Saving\u2026":Y?"Replace":"Save Key"}</button>
              ${Y?`<button type="button" class="s4-btn-ghost s4-btn-compact" data-click-action="s4ClearSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" ${x?"disabled":""}>${A?"Clearing\u2026":"Clear"}</button>`:""}
            </div>
            ${B("s4-secret-airnow",c["s4-secret-airnow"])}
          </div>
        `:""}
        ${v.id==="ipaws"?`
          <label class="s4-field">
            <span>Custom Public Alert Feed URL (Optional)</span>
            <input type="url" class="s4-input-mono" placeholder="https://..." value="${o(e?.ipaws?.feedUrl||"")}" data-change-action="s4UpdateAdminFeedFieldValue" data-action-arg="ipaws.feedUrl">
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
          <input type="password" id="s4-secret-airnow-inline" aria-label="AirNow API Key" class="s4-input-mono ${c["s4-secret-airnow-inline"]?"field-invalid":""}" ${j("s4-secret-airnow-inline",c["s4-secret-airnow-inline"])} placeholder="Enter AirNow API Key (write-only)\u2026" autocomplete="new-password">
          <button type="button" class="s4-btn-primary s4-btn-compact" data-click-action="s4SaveSecret" data-action-arg="feed" data-action-arg2="airnow.apiKey" data-action-arg3="s4-secret-airnow-inline" ${x?"disabled":""}>${F?"Saving\u2026":"Save Key"}</button>
        </div>
        ${B("s4-secret-airnow-inline",c["s4-secret-airnow-inline"])}
      `:"",J=`feed:${v.id}`,R=!!r?.has?.(J),Qe=n?.[J]||null,Ye=G(Qe,{isTesting:R,configureAction:v.requiresAdminConfig?"s4ToggleAdminFeedConfig":"",configureArg:v.id,configureLabel:"Configure"});return`
      <article class="${K}">
        <div class="s4-endpoint-head">
          <div class="s4-endpoint-head-left">
            <label class="switch-toggle" title="Toggle ${o(v.label)}">
              <input type="checkbox" aria-label="Enable ${o(v.label)} feed" ${T?"checked":""} data-change-action="s4ToggleAdminFeed" data-action-arg="${v.id}">
              <span class="switch-slider"></span>
            </label>
            ${Z(se(v.id),18)}
            <span class="s4-feed-name">${o(v.label)}</span>
            ${P({id:`admin-feed:${v.id}`,title:v.plainLabel||v.label,description:v.description||`${v.label} server-polled feed.`,helpText:ye(v)})}
            <span class="s4-status-pill ${D}">${o(O)}</span>
          </div>
          <div class="s4-row-actions-inline">
            <button type="button" class="s4-btn-secondary s4-btn-compact" data-click-action="s4TestAdminFeed" data-action-arg="${v.id}" ${R?"disabled":""}>${R?"Testing\u2026":"Test Connection"}</button>
            ${v.requiresAdminConfig?`<button type="button" class="s4-btn-secondary s4-btn-compact ${p?"s4-btn-active":""}" data-click-action="s4ToggleAdminFeedConfig" data-action-arg="${v.id}">${p?"Configure \u25B4":"Configure \u25BE"}</button>`:""}
          </div>
        </div>
        ${Ye}
        ${z}
        ${oe}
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
            ${P({id:"section:system-policy",title:"Feed Outage & Stale Threshold",description:"Sets how long a feed can go without a successful check before it is flagged as stale.",helpText:"Stale feed threshold defaults to 20 minutes. User registration policy is managed in the Users tab."})}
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
  `;return q({feeds:w,policy:y},d)}var s={loaded:!1,activeTab:"alerts",subPages:{alerts:"types",contacts:"app",feeds:"feeds",dispatchers:"push"},userAlerts:null,origUserAlerts:null,userContacts:null,origUserContacts:null,systemFeeds:null,origSystemFeeds:null,systemDispatchers:null,origSystemDispatchers:null,dispatcherAvailability:{},feedStatus:null,catalog:[],soundCatalog:[],search:"",filterLevel:"all",expandedFeedIds:new Set,narrowToggledIds:new Set,expandedFeedConfigId:null,expandedDispatcherId:null,dirtySlices:new Set,testResults:{},testingKeys:new Set,loadErrors:{feeds:null,dispatchers:null},retryingSlices:new Set,savingAll:!1,pendingMutations:new Set,fieldErrors:{},formError:""},_e=new WeakSet,je=Object.freeze({alerts:"Alerts",contacts:"Dispatch",feeds:"Feed Endpoints",dispatchers:"Dispatchers"});function Bs(){return s.dirtySlices.size>0}function Hs(){return Array.from(s.dirtySlices)}function Ks(){return Array.from(s.dirtySlices).map(e=>je[e]||e)}var Ae=Object.freeze({alerts:[{id:"types",label:"Alert types"},{id:"levels",label:"Levels & sounds"},{id:"quiet",label:"Quiet hours & snooze"},{id:"allclear",label:"All-clear"}],contacts:[{id:"app",label:"Connected app"},{id:"places",label:"Monitored places"},{id:"methods",label:"Other contact methods"}],feeds:[{id:"feeds",label:"Feeds"},{id:"policy",label:"Outage limit & export"}],dispatchers:[{id:"push",label:"Mobile push"},{id:"gateways",label:"Email & messaging gateways"},{id:"drills",label:"Test drills"}]}),de=Object.freeze({alerts:{scopeLabel:"Personal settings",saveLabel:"Save Alerts",railTitle:"Independent Saving",railNote:"Changes to Alerts save on their own without affecting Dispatch or System settings."},contacts:{scopeLabel:"Personal settings",saveLabel:"Save Dispatch",railTitle:"Personal Routing",railNote:"Controls where matching alerts are delivered outside the app."},feeds:{scopeLabel:"System settings",saveLabel:"Save Feed Endpoints",railTitle:"Protected Credentials",railNote:"Saved credentials are hidden and never shown again after saving."},dispatchers:{scopeLabel:"System settings",saveLabel:"Save Dispatchers",railTitle:"Outbound Security",railNote:"Only verified secure web addresses are allowed; private network links and redirects are blocked."}}),ie=Object.freeze({radar:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="12" x2="18.5" y2="5.5"/></svg>',alerts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',contacts:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',feeds:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.5" fill="currentColor"/></svg>',dispatchers:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><line x1="6.7" y1="7.3" x2="9.8" y2="9.8"/><line x1="17.3" y1="7.3" x2="14.2" y2="9.8"/><line x1="6.7" y1="16.7" x2="9.8" y2="14.2"/><line x1="17.3" y1="16.7" x2="14.2" y2="14.2"/></svg>'});function Be(){return String(W.currentUser?.role||"").toLowerCase()==="admin"||!!W.currentUser?.isSysAdmin||!W.currentUser?.uid||W.currentUser?.uid==="system_admin"}function mt(e,t){let a=String(t).split("."),i=e;for(let n of a){if(!i||typeof i!="object")return;i=i[n]}return i}function C(e,t,a){let i=String(t).split("."),n=e;for(let r=0;r<i.length-1;r++)(!n[i[r]]||typeof n[i[r]]!="object")&&(n[i[r]]={}),n=n[i[r]];n[i[i.length-1]]=a}function H(e){return!!e&&typeof e=="object"&&!Array.isArray(e)}function U(e){return e===void 0?void 0:JSON.parse(JSON.stringify(e))}function re(e,t,{omitKeys:a=[]}={}){let i=new Set(a),n={},r=H(e)?e:{},h=H(t)?t:{};for(let[c,d]of Object.entries(h)){if(i.has(c))continue;if(!Object.hasOwn(r,c)){n[c]=U(d);continue}let l=r[c];if(Array.isArray(d)&&Array.isArray(l))JSON.stringify(l)!==JSON.stringify(d)&&(n[c]=U(d));else if(H(d)&&H(l)){let b=re(l,d);Object.keys(b).length>0&&(n[c]=b)}else l!==d&&(n[c]=U(d))}for(let c of Object.keys(r))i.has(c)||Object.hasOwn(h,c)||(n[c]=null);return n}function He(e,t){if(!H(t))return Array.isArray(t)?U(t):t;let a=H(e)?U(e):{};for(let[i,n]of Object.entries(t))i==="__proto__"||i==="constructor"||i==="prototype"||(n===null?delete a[i]:H(n)?a[i]=He(H(a[i])?a[i]:{},n):Array.isArray(n)?a[i]=U(n):a[i]=n);return a}function yt(e){let t=Number(e?.status||0);return t===404||t===405||t===501}async function le({endpoint:e,wrapKey:t=null,sliceKey:a,patch:i,omitPutKeys:n=[]}){let r=t?{[t]:i}:i;try{return await N(e,{method:"PATCH",body:JSON.stringify(r)})}catch(h){if(!yt(h))throw h;let c=await N(e,{method:"GET"}),d=a&&H(c?.[a])?c[a]:c||{},l=He(d,i);for(let g of n)H(l)&&delete l[g];let b=t?{[t]:l}:l;return await N(e,{method:"PUT",body:JSON.stringify(b)})}}function Ke(){return s.feedStatus||s.systemFeeds?.feeds||{}}function ze(e){if(e<=0)return"";let t=s.savingAll?"disabled":"";return`
    <div class="s4-sticky-bar" role="status">
      <span><strong>${e}</strong> section${e>1?"s":""} modified</span>
      <div class="s4-row-actions-inline">
        <button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${t}>Discard</button>
        <button type="button" class="s4-btn-primary" data-click-action="s4SaveAll" ${t}>${s.savingAll?"Saving\u2026":"Save Changes"}</button>
      </div>
    </div>
  `}function We(e,t){let a=s.savingAll?"disabled":"";return`
    ${e>0?`<button type="button" class="s4-btn-ghost" data-click-action="s4DiscardAll" ${a}>Discard</button>`:""}
    <button type="button" class="s4-btn-primary ${e>0?"is-dirty":""}" data-click-action="s4SaveAll" ${a}>
      ${e>0?'<span class="s4-dirty-dot" aria-hidden="true"></span>':""}${s.savingAll?"Saving\u2026":t.saveLabel}
    </button>
  `}function $t(){let e=[{key:"feeds",label:"Feed Endpoints",err:s.loadErrors.feeds},{key:"dispatchers",label:"Dispatchers",err:s.loadErrors.dispatchers}].filter(t=>!!t.err);return e.length===0?"":e.map(t=>{let a=s.retryingSlices.has(t.key);return`
        <div class="s4-banner-warn s4-load-error-banner" role="alert" data-s4-load-error="${t.key}">
          <span class="s4-load-error-copy">Unable to load ${o(t.label)}: ${o(t.err)}</span>
          <button type="button" class="s4-btn-secondary s4-btn-compact s4-banner-retry-btn" data-click-action="s4RetryLoadSlice" data-action-arg="${t.key}" ${a?"disabled":""}>${a?"Retrying\u2026":"Retry"}</button>
        </div>
      `}).join("")}function wt(){let e=document.getElementById("settings-4screen-root");if(!e)return!1;let t=s.dirtySlices.size,a=de[s.activeTab]||de.alerts,i=e.querySelector?.(".s4-header-actions");i&&(i.innerHTML=We(t,a));let n=e.querySelector?.(".s4-sticky-bar");if(t>0){let r=ze(t).trim();if(n){let h=n.querySelector?.("span");h&&(h.innerHTML=`<strong>${t}</strong> section${t>1?"s":""} modified`)}else typeof e.insertAdjacentHTML=="function"&&e.insertAdjacentHTML("beforeend",r)}else n&&typeof n.remove=="function"&&n.remove();return!0}var St=["clickAction","changeAction","action","actionArg","actionArg2"].concat(["eventKey","lifecycleField","helpId","soundId"]);function Ve(e,t){let a=r=>r.id||[r.tagName,...St.map(h=>r.dataset?.[h]||"")].join("|"),i=document.activeElement,n=i&&i!==e&&e.contains?.(i)?a(i):null;t(),!(!n||e.contains(document.activeElement))&&Array.from(e.querySelectorAll("button, input, select, textarea")).find(r=>a(r)===n)?.focus({preventScroll:!0})}function Je(){let e=document.getElementById("settings-4screen-root"),t=e?.querySelector?.(".s4-feed-list");if(!t)return!1;let{html:a,filteredCount:i}=we({userAlerts:s.userAlerts,catalog:s.catalog,feedStatus:Ke(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds});Ve(e,()=>{t.innerHTML=a});let n=e.querySelector?.("[data-s4-expand-all]");n&&(n.textContent=s.expandedFeedIds.size>0?"Collapse All":"Expand All");let r=e.querySelector?.("[data-s4-feed-count]");return r&&(r.textContent=String(i)),!0}function At(e,t){let i=document.getElementById("settings-4screen-root")?.querySelector?.(`[data-s4-volume-label="${e}"]`);return i?(i.textContent=`Volume (${Math.round(Number(t)*100)}%)`,wt(),!0):!1}function ue(e,t,a){let i=e==="feed"?s.systemFeeds:s.systemDispatchers,n=e==="feed"?s.origSystemFeeds:s.origSystemDispatchers;if(!(!t||typeof t!="object"))for(let r of a){let h=mt(t,r);if(h!==void 0&&(i&&C(i,r,JSON.parse(JSON.stringify(h))),n&&C(n,r,JSON.parse(JSON.stringify(h)))),e==="dispatcher"){let c=String(r).split(".")[0];c&&t[c]&&typeof t[c].configured=="boolean"&&(i&&C(i,`${c}.configured`,t[c].configured),n&&C(n,`${c}.configured`,t[c].configured))}}}function M(e){s.dirtySlices.add(e),$()}async function qe({force:e=!1}={}){let t=document.getElementById("settings-4screen-root");if(t)try{let a=Be(),i=async d=>{try{return{data:await N(d),error:null}}catch(l){return{data:null,error:String(l?.message||l||"Request failed")}}},[n,r,h,c]=await Promise.all([N("/api/me/alerts"),N("/api/me/contacts"),a?i("/api/admin/feeds"):Promise.resolve({data:null,error:null}),a?i("/api/admin/dispatchers"):Promise.resolve({data:null,error:null})]);(e||!s.dirtySlices.has("alerts")||!s.userAlerts)&&(s.userAlerts=n?.alerts||{},s.origUserAlerts=JSON.parse(JSON.stringify(s.userAlerts))),s.feedStatus=n?.feedStatus||null,s.catalog=Array.isArray(n?.feedCatalog)?n.feedCatalog:[],s.soundCatalog=Array.isArray(n?.soundCatalog)?n.soundCatalog:[],(e||!s.dirtySlices.has("contacts")||!s.userContacts)&&(s.userContacts=r?.contacts||{},s.origUserContacts=JSON.parse(JSON.stringify(s.userContacts))),s.dispatcherAvailability=r?.dispatcherAvailability||{},a?(s.loadErrors.feeds=h.error,h.data?.feeds&&(e||!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=h.data.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(h.data.feeds))),s.loadErrors.dispatchers=c.error,c.data?.dispatchers&&(e||!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=c.data.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(c.data.dispatchers)))):(s.loadErrors.feeds=null,s.loadErrors.dispatchers=null),e&&s.dirtySlices.clear(),s.loaded=!0,$()}catch(a){let i=document.createElement("div");i.className="s4-banner-warn",i.setAttribute?.("role","alert"),i.textContent=`Unable to load unified settings: ${String(a?.message||a)}`;let n=document.createElement("button");n.type="button",n.className="s4-btn-secondary s4-btn-compact s4-banner-retry-btn",n.textContent="Retry",n.addEventListener?.("click",()=>{n.disabled=!0,n.textContent="Retrying\u2026",qe({force:e})}),i.appendChild(n),t.textContent="",t.appendChild(i)}}async function kt(e){if(e!=="feeds"&&e!=="dispatchers")return qe();if(!s.retryingSlices.has(e)){s.retryingSlices.add(e),$();try{if(e==="feeds"){let t=await N("/api/admin/feeds");s.loadErrors.feeds=null,t?.feeds&&(!s.dirtySlices.has("feeds")||!s.systemFeeds)&&(s.systemFeeds=t.feeds,s.origSystemFeeds=JSON.parse(JSON.stringify(t.feeds))),k("Feed Endpoints loaded.")}else{let t=await N("/api/admin/dispatchers");s.loadErrors.dispatchers=null,t?.dispatchers&&(!s.dirtySlices.has("dispatchers")||!s.systemDispatchers)&&(s.systemDispatchers=t.dispatchers,s.origSystemDispatchers=JSON.parse(JSON.stringify(t.dispatchers))),k("Dispatchers loaded.")}}catch(t){s.loadErrors[e]=String(t?.message||t||"Request failed"),k(`Failed to reload ${je[e]||e}: ${s.loadErrors[e]}`)}finally{s.retryingSlices.delete(e),$()}}}var Ue=new WeakSet,pe=new WeakMap;function te(e,{restoreFocus:t=!1}={}){if(!e)return;let a=e.querySelector?.("#s4-help-popover"),i=pe.get(e)||null;a&&(a.hidden=!0,a.innerHTML=""),i&&(i.setAttribute("aria-expanded","false"),i.classList?.remove?.("is-active"),pe.delete(e),t&&typeof i.focus=="function"&&i.focus())}function Ie(e,t){if(!e||!t)return;let a=t.querySelector?.("#s4-help-popover");if(!a)return;if((pe.get(t)||null)===e&&!a.hidden){te(t,{restoreFocus:!0});return}te(t,{restoreFocus:!1});let n=e.dataset?.helpTitle||"Alert Guide",r=e.dataset?.helpDesc||"",h=e.dataset?.helpExtra||"";a.innerHTML=`
    <div class="s4-help-popover-head">
      <span class="s4-help-popover-badge">Catalog Plain-Language Guide</span>
      <button type="button" class="s4-help-popover-close" data-action="s4-close-help" aria-label="Close guide">&times;</button>
    </div>
    <h4 class="s4-help-popover-title" id="s4-help-popover-title">${o(n)}</h4>
    <p class="s4-help-popover-desc">${o(r)}</p>
    ${h?`<div class="s4-help-popover-threshold"><span class="s4-help-popover-threshold-label">Threshold &amp; Details</span><span class="s4-help-popover-threshold-text">${o(h)}</span></div>`:""}
    <div class="s4-help-popover-footer">
      <span>Press Esc to close</span>
    </div>
  `,a.hidden=!1,e.setAttribute("aria-expanded","true"),e.classList?.add?.("is-active"),pe.set(t,e)}function Tt(e){!e||Ue.has(e)||typeof e.addEventListener!="function"||(Ue.add(e),e.addEventListener("click",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a)){let n=e.querySelector?.("#s4-help-popover");n&&!n.hidden&&!n.contains(t.target)&&te(e,{restoreFocus:!1});return}let i=a.dataset.action;i==="s4-preview-tone"?typeof window.s4PreviewTone=="function"&&window.s4PreviewTone(a.dataset.soundId):i==="s4-toggle-help"?(t.stopPropagation?.(),Ie(a,e)):i==="s4-close-help"&&(t.stopPropagation?.(),te(e,{restoreFocus:!0}))}),e.addEventListener("keydown",t=>{if(t.key==="Escape"){let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),te(e,{restoreFocus:!0}));return}if(t.key==="Enter"||t.key===" "){let a=t.target?.closest?.('[data-action="s4-toggle-help"]');a&&e.contains(a)&&(t.preventDefault?.(),Ie(a,e))}}),typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("keydown",t=>{if(t.key!=="Escape")return;let a=e.querySelector?.("#s4-help-popover");a&&!a.hidden&&(t.preventDefault?.(),te(e,{restoreFocus:!0}))}),e.addEventListener("change",t=>{let a=t.target?.closest?.("[data-action]");if(!a||!e.contains(a))return;let i=a.dataset.action;i==="s4-update-threshold-bool"?Ge(a.dataset.thresholdPath,a.checked):i==="s4-update-lifecycle"?Nt(a.dataset.eventKey,a.dataset.lifecycleField,a.checked):i==="s4-set-event-override"&&Ot(a.dataset.eventKey,a.value)}))}var Re=null;function $(){let e=document.getElementById("settings-4screen-root");if(!e)return;if(Tt(e),!s.loaded){e.innerHTML='<div class="s4-muted-note">Loading settings\u2026</div>';return}let t=Be();!t&&(s.activeTab==="feeds"||s.activeTab==="dispatchers")&&(s.activeTab="alerts");let a=de[s.activeTab]||de.alerts,i=Ae[s.activeTab]||Ae.alerts,n=s.subPages[s.activeTab],r=[{id:"alerts",label:"Alerts",shortLabel:"Alerts",icon:ie.alerts},{id:"contacts",label:"Dispatch",shortLabel:"Dispatch",icon:ie.contacts}],h=t?[{id:"feeds",label:"Feed Endpoints",shortLabel:"Feeds",icon:ie.feeds},{id:"dispatchers",label:"Dispatchers",shortLabel:"Dispatchers",icon:ie.dispatchers}]:[],c=[...r,...h],d="";s.activeTab==="alerts"?d=Le({userAlerts:s.userAlerts,catalog:s.catalog,soundCatalog:s.soundCatalog,feedStatus:Ke(),search:s.search,filterLevel:s.filterLevel,expandedFeedIds:s.expandedFeedIds,narrowToggledIds:s.narrowToggledIds,subPage:n}):s.activeTab==="contacts"?d=Pe({userContacts:s.userContacts,dispatcherAvailability:s.dispatcherAvailability,isAdmin:t,displayRollup:s.userAlerts?.displayRollup!==!1,testResults:s.testResults,testingKeys:s.testingKeys,subPage:n}):s.activeTab==="feeds"?d=Ne({systemFeeds:s.systemFeeds,catalog:s.catalog,expandedFeedConfigId:s.expandedFeedConfigId,liveFeedStatus:W.currentFeedStatus?.feeds||null,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:n}):s.activeTab==="dispatchers"&&(d=Oe({systemDispatchers:s.systemDispatchers,expandedDispatcherId:s.expandedDispatcherId,testResults:s.testResults,testingKeys:s.testingKeys,pendingMutations:s.pendingMutations,fieldErrors:s.fieldErrors,subPage:n}));let l=t?$t():"",b=s.formError?`<div id="s4-save-error-summary" class="form-error-summary" role="alert"><div class="form-error-summary-title">Unable to save settings</div><div>${o(s.formError)}</div></div>`:"",g=s.dirtySlices.size,S=ze(g),F=y=>`
    <div class="${y}">
      ${i.map(v=>`<button type="button" class="s4-subnav-item ${v.id===n?"active":""}" ${v.id===n?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${s.activeTab}" data-action-arg2="${v.id}">${o(v.label)}</button>`).join("")}
    </div>
  `,A=y=>`
    <button type="button" class="s4-nav-item ${s.activeTab===y.id?"active":""}" ${s.activeTab===y.id?'aria-current="page"':""} data-click-action="s4SwitchTab" data-action-arg="${y.id}">
      <span class="s4-nav-icon">${y.icon}</span>
      <span class="s4-nav-label">${y.label}</span>
    </button>
    ${s.activeTab===y.id?F("s4-subnav"):""}
  `,x=`${s.activeTab}/${n}`,f=e.closest?.(".view-panel"),u=x===Re?f?.scrollTop:0;Re=x;let w=`
    <div class="s4-workspace">
      <header class="s4-header">
        <div class="s4-header-brand">
          <span class="s4-brand-icon">${ie.radar}</span>
          <h1 class="s4-header-title">Settings</h1>
          <span class="s4-scope-label">${a.scopeLabel}</span>
        </div>
        <div class="s4-header-actions">
          ${We(g,a)}
        </div>
      </header>

      <div class="s4-mobile-switcher" role="tablist" aria-label="Settings sections" data-tab-count="${c.length}">
        ${c.map(y=>`
          <button type="button" role="tab" aria-selected="${s.activeTab===y.id?"true":"false"}" class="s4-mobile-seg ${s.activeTab===y.id?"active":""}" data-click-action="s4SwitchTab" data-action-arg="${y.id}">
            ${y.shortLabel}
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
        <div class="s4-main">${l}${b}${d}</div>
      </div>
      <div id="s4-help-popover" class="s4-help-popover" role="dialog" aria-labelledby="s4-help-popover-title" aria-modal="false" hidden></div>
    </div>
    ${S}
  `;Ve(e,()=>{e.innerHTML=w}),!_e.has(e)&&typeof e.addEventListener=="function"&&(_e.add(e),e.addEventListener("input",y=>{let v=y?.target;if(v?.id&&s.fieldErrors[v.id]&&(delete s.fieldErrors[v.id],fe(v)),s.formError){s.formError="";let T=document.getElementById("s4-save-error-summary");T&&typeof T.remove=="function"&&T.remove()}})),f&&(f.scrollTop=u)}function zs(e){e&&(delete s.fieldErrors[e],fe(document.getElementById(e)))}function Ct(e,t=null){s.activeTab=e,Ae[e]?.some(a=>a.id===t)&&(s.subPages[e]=t),s.fieldErrors={},s.formError="",$()}function xt(e){s.search=String(e||""),s.narrowToggledIds.clear(),Je()||$()}function Ft(e){s.filterLevel=String(e||"all"),s.narrowToggledIds.clear(),$()}function Et(e){if(!e)return;let t=s.search.trim()||s.filterLevel!=="all"?s.narrowToggledIds:s.expandedFeedIds;t.delete(e)||t.add(e),Je()||$()}function Dt(){if(s.expandedFeedIds.size>0)s.expandedFeedIds.clear();else for(let e of s.catalog||[]){s.expandedFeedIds.add(e.id);for(let t of e.categories||[])s.expandedFeedIds.add(`cat:${t.id}`)}$()}function Mt(e,t){C(s.userAlerts,`feeds.${e}.enabled`,!!t),M("alerts")}function Lt(e,t){if(!t||t==="mixed")return;let a=(s.catalog||[]).find(n=>n.id===e),i=Array.isArray(a?.categories)&&a.categories.length>0?a.categories:null;if(i){for(let n of i)n?.id&&C(s.userAlerts,`mobileAlertProfile.categoryDefaults.${n.id}`,t);i.length>1&&s.userAlerts?.mobileAlertProfile?.categoryDefaults?.[e]!==void 0&&delete s.userAlerts.mobileAlertProfile.categoryDefaults[e]}else C(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t);M("alerts")}function Pt(e,t){!e||!t||(C(s.userAlerts,`mobileAlertProfile.categoryDefaults.${e}`,t),M("alerts"))}function Ot(e,t){s.userAlerts.mobileAlertProfile||(s.userAlerts.mobileAlertProfile={}),s.userAlerts.mobileAlertProfile.eventOverrides||(s.userAlerts.mobileAlertProfile.eventOverrides={}),t?s.userAlerts.mobileAlertProfile.eventOverrides[e]=t:delete s.userAlerts.mobileAlertProfile.eventOverrides[e],M("alerts")}function Ge(e,t){C(s.userAlerts,e,t),M("alerts")}function Nt(e,t,a){C(s.userAlerts,`notificationRules.${e}.${t}`,!!a),M("alerts")}function _t(e,t,a){if(C(s.userAlerts,`mobileAlertProfile.tiers.${e}.${t}`,a),t==="overrideVolume"){s.dirtySlices.add("alerts"),At(e,a)||$();return}M("alerts")}function Ut(e,t){s.userAlerts[e]=t,M("alerts")}function It(e,t){C(s.userAlerts,`quietHours.${e}`,t),M("alerts")}function Rt(e,t){let a=new Set(s.userAlerts?.quietHours?.bypassLevels||["critical"]);t?a.add(e):a.delete(e),C(s.userAlerts,"quietHours.bypassLevels",Array.from(a)),M("alerts")}function jt(e){let t=Number(e||0);C(s.userAlerts,"snooze.untilIso",t>0?new Date(Date.now()+t*36e5).toISOString():null),M("alerts")}function Bt(e,t){C(s.userAlerts,`allClear.${e}`,t),M("alerts")}function Ht(e,t){C(s.userAlerts,`allClear.perLevel.${e}`,t),M("alerts")}function Kt(e){let t=$e[e];t&&(C(s.userAlerts,"quietHours.bypassLevels",[...t.bypassLevels]),C(s.userAlerts,"allClear.defaultLevel",t.allClearDefault),C(s.userAlerts,"mobileAlertProfile.categoryDefaults",{...t.categoryDefaults}),k(`Applied "${t.label}" preset (unsaved).`),M("alerts"))}function zt(e,t,a){C(s.userContacts,`${e}.${t}`,a),M("contacts")}function Wt(e,t,a){let i=new Set(s.userContacts?.[e]?.levels||[]);a?i.add(t):i.delete(t),C(s.userContacts,`${e}.levels`,Array.from(i)),M("contacts")}function Q(e,t=null,a=Date.now()){let i=t?.details&&typeof t.details=="object"?t.details:null,n=e&&typeof e=="object"?e:i||{},r=t?!1:n.success!==!1,h=Number.isFinite(Number(n.latencyMs))?Math.max(0,Math.round(Number(n.latencyMs))):Math.max(0,Date.now()-a);return{success:r,status:n.status||(r?"ok":"error"),latencyMs:h,checkedAt:n.checkedAt||new Date().toISOString(),message:n.message||(t?t.message:"")||(r?"Verified.":"Test failed."),error:n.error||(t?t.message:null)}}async function Vt(e){let t=`contact:${e}`,a=Date.now();s.testingKeys.add(t),$();try{let i=await N(`/api/me/contacts/${e}/test`,{method:"POST"}),n=Q(i,null,a);s.testResults[t]=n,k(n.message||`Test triggered for ${e}.`)}catch(i){let n=Q(null,i,a);s.testResults[t]=n,k(`Test failed: ${n.message}`)}finally{s.testingKeys.delete(t),$()}}async function Jt(e){let t=s.userContacts?.devices?.[Number(e)];if(!t?.token)return;let a=t.deviceName||"Connected Device",i=await Te({title:"Rename Device",message:`Registered as "${a}". Leave the name empty to show that instead.`,defaultValue:t.name||"",placeholder:a,inputLabel:"Device name",confirmLabel:"Rename",validate:n=>String(n||"").trim().length>64?"Use 64 characters or fewer.":null});if(!(typeof i!="string"||i.trim()===(t.name||"")))try{let n=await N(`/api/devices/${encodeURIComponent(t.token)}`,{method:"PATCH",body:JSON.stringify({name:i})});for(let r of[s.userContacts,s.origUserContacts]){let h=r?.devices?.find(c=>c.token===t.token);h&&(n?.device?.name?h.name=n.device.name:delete h.name)}k(`Device renamed to "${n?.device?.name||a}".`),$()}catch(n){k(`Could not rename the device: ${n.message}`)}}function qt(e,t){C(s.systemFeeds,`feeds.${e}.enabled`,!!t),M("feeds")}function Gt(e){s.expandedFeedConfigId=s.expandedFeedConfigId===e?null:e,$()}function Qt(e,t){C(s.systemFeeds,e,t),M("feeds")}async function Yt(e){let t=`feed:${e}`,a=Date.now();s.testingKeys.add(t),$();try{let i=await N(`/api/admin/feeds/${e}/test`,{method:"POST"}),n=Q(i,null,a);s.testResults[t]=n,k(n.message||`${e.toUpperCase()} verified.`)}catch(i){let n=Q(null,i,a);s.testResults[t]=n,k(`Feed test failed: ${n.message}`)}finally{s.testingKeys.delete(t),$()}}async function Zt(){let e="feed:poll_all";if(s.testingKeys.has(e))return!1;let t=Date.now();s.testingKeys.add(e),$();try{let a=await N("/api/admin/feeds/poll",{method:"POST"});a?.feedStatus&&(W.currentFeedStatus=a.feedStatus,window.renderFeedStatusBar?.(W.currentFeedStatus));let i=a?.feedStatus?.activeFeeds,n=a?.feedStatus?.totalFeeds,r=typeof i=="number"&&typeof n=="number"?`All feeds polled (${i}/${n} operational).`:"All feeds polled.";return s.testResults[e]={success:!0,status:"ok",latencyMs:Date.now()-t,checkedAt:a?.polledAt||new Date().toISOString(),message:r,error:null},k(r),typeof window<"u"&&typeof window.loadActiveAlerts=="function"&&Promise.resolve(window.loadActiveAlerts()).catch(()=>{}),!0}catch(a){let i=Number(a?.details?.retryAfter),n=a?.status===429&&Number.isFinite(i)&&i>0,r=Q(null,a,t);return n&&(r.message=a?.details?.error==="sweep_in_progress"?`A feed check is running or about to start. Try again in ${i}s.`:`Rate limited \u2014 wait ${i}s before forcing another poll.`),s.testResults[e]=r,k(`Force poll failed: ${r.message}`,"error"),!1}finally{s.testingKeys.delete(e),$()}}function Xt(e){s.expandedDispatcherId=s.expandedDispatcherId===e?null:e,$()}function es(e,t){C(s.systemDispatchers,e,t),M("dispatchers")}async function ts(e){let t=`dispatcher:${e}`,a=Date.now();s.testingKeys.add(t),$();try{let i=await N(`/api/admin/dispatchers/${e}/test`,{method:"POST"}),n=Q(i,null,a);s.testResults[t]=n,k(n.message||`${e} gateway ready.`)}catch(i){let n=Q(null,i,a);s.testResults[t]=n,k(`Dispatcher test failed: ${n.message}`)}finally{s.testingKeys.delete(t),$()}}async function ss(e,t,a){let i=`save:${e}:${t}`,n=`clear:${e}:${t}`;if(s.pendingMutations.has(i)||s.pendingMutations.has(n))return;let r=document.getElementById(a),h=r?.value?.trim();if(!h){s.fieldErrors[a]="Enter or paste a credential value before saving.",$(),document.getElementById(a)?.focus?.();return}delete s.fieldErrors[a];let c={};C(c,t,{value:h}),s.pendingMutations.add(i),$();let d=!1;try{let b=await N(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(c)}),g=e==="feed"?b?.feeds:b?.dispatchers;ue(e,g,[t]),r&&(r.value=""),k("Credential saved securely (write-only).")}catch(l){d=!0;let b=`Failed to save credential: ${l.message}. Check the value and try again.`;s.fieldErrors[a]=b,k(`Failed to save credential: ${l.message}`)}finally{s.pendingMutations.delete(i),$(),d&&document.getElementById(a)?.focus?.()}}var as=Object.freeze({"push.serviceAccount":"Mobile Push Service Account JSON","email.resendKey":"Resend API Key","email.sendgridKey":"SendGrid API Key","email.postmarkKey":"Postmark API Key","telegram.botToken":"Telegram Bot Token","whatsapp.accessToken":"WhatsApp Cloud API Token","signal.apiToken":"Signal API Token","airnow.apiKey":"AirNow API Key"});async function ns(){let e="save:dispatcher:email.ses";if(s.pendingMutations.has(e))return;let t=document.getElementById("s4-secret-ses-key"),a=document.getElementById("s4-secret-ses-sec"),i=t?.value?.trim(),n=a?.value?.trim();if(!i&&!n){let d="Enter an AWS Access Key ID or Secret Access Key before saving.";s.fieldErrors["s4-secret-ses-key"]=d,s.fieldErrors["s4-secret-ses-sec"]=d,$(),document.getElementById("s4-secret-ses-key")?.focus?.();return}delete s.fieldErrors["s4-secret-ses-key"],delete s.fieldErrors["s4-secret-ses-sec"];let r={},h=[];i&&(r.sesKeyId={value:i},h.push("email.sesKeyId")),n&&(r.sesSecret={value:n},h.push("email.sesSecret")),s.pendingMutations.add(e),$();let c="";try{let d=await le({endpoint:"/api/admin/dispatchers",sliceKey:"dispatchers",patch:{email:r}});ue("dispatcher",d?.dispatchers,h),t&&i&&(t.value=""),a&&n&&(a.value=""),k("SES credentials saved securely (write-only).")}catch(d){let l=`Failed to save SES credentials: ${d.message}. Check the AWS credentials and try again.`;i&&(s.fieldErrors["s4-secret-ses-key"]=l,c="s4-secret-ses-key"),n&&(s.fieldErrors["s4-secret-ses-sec"]=l,c||(c="s4-secret-ses-sec")),k(`Failed to save SES credentials: ${d.message}`)}finally{s.pendingMutations.delete(e),$(),c&&document.getElementById(c)?.focus?.()}}async function Ws(e,t=[]){let a={},i=[],n=[],r=[];for(let d of t||[]){if(!d?.fieldPath||!d?.inputId)continue;let l=document.getElementById(d.inputId),b=l?.value?.trim();b&&(C(a,d.fieldPath,{value:b}),i.push(l),n.push(d.inputId),r.push(d.fieldPath))}if(r.length===0){let d=(t||[]).map(l=>l?.inputId).filter(Boolean);for(let l of d)s.fieldErrors[l]="Enter or paste a credential value before saving.";$(),d[0]&&document.getElementById(d[0])?.focus?.();return}let h=r.map(d=>`save:${e}:${d}`);if(h.some(d=>s.pendingMutations.has(d))||r.some(d=>s.pendingMutations.has(`clear:${e}:${d}`)))return;for(let d of t||[])d?.inputId&&delete s.fieldErrors[d.inputId];for(let d of h)s.pendingMutations.add(d);$();let c=!1;try{let l=await N(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(a)}),b=e==="feed"?l?.feeds:l?.dispatchers;ue(e,b,r);for(let g of i)g&&(g.value="");k("Credentials saved securely (write-only).")}catch(d){c=!0;let l=`Failed to save credentials: ${d.message}. Check the values and try again.`;for(let b of n)s.fieldErrors[b]=l;k(`Failed to save credentials: ${d.message}`)}finally{for(let d of h)s.pendingMutations.delete(d);$(),c&&n[0]&&document.getElementById(n[0])?.focus?.()}}async function is(e,t){let a=`save:${e}:${t}`,i=`clear:${e}:${t}`;if(s.pendingMutations.has(a)||s.pendingMutations.has(i))return!1;let n=as[t]||"Saved Credential",r=e==="feed"?"feed polling":"live alert delivery";if(!await he({title:`Clear ${n}`,message:`Remove the saved ${n}? Write-only credentials cannot be recovered after clearing, and ${r} may stop until a new key is saved.`,confirmLabel:"Clear Credential",cancelLabel:"Cancel",danger:!0})||s.pendingMutations.has(a)||s.pendingMutations.has(i))return!1;let c={};C(c,t,{clear:!0}),s.pendingMutations.add(i),$();try{let l=await N(e==="feed"?"/api/admin/feeds":"/api/admin/dispatchers",{method:"PUT",body:JSON.stringify(c)}),b=e==="feed"?l?.feeds:l?.dispatchers;return ue(e,b,[t]),k("Saved credential cleared."),!0}catch(d){return k(`Failed to clear credential: ${d.message}`),!1}finally{s.pendingMutations.delete(i),$()}}function rs(){s.savingAll||(s.origUserAlerts&&(s.userAlerts=JSON.parse(JSON.stringify(s.origUserAlerts))),s.origUserContacts&&(s.userContacts=JSON.parse(JSON.stringify(s.origUserContacts))),s.origSystemFeeds&&(s.systemFeeds=JSON.parse(JSON.stringify(s.origSystemFeeds))),s.origSystemDispatchers&&(s.systemDispatchers=JSON.parse(JSON.stringify(s.origSystemDispatchers))),s.dirtySlices.clear(),s.fieldErrors={},s.formError="",k("Discarded unsaved changes."),$())}async function ls(){if(s.savingAll)return!1;s.savingAll=!0,s.formError="",$();try{let e=[];if(s.dirtySlices.has("alerts")){let a=re(s.origUserAlerts||{},s.userAlerts||{});Object.keys(a).length>0&&e.push({slice:"alerts",promise:le({endpoint:"/api/me/alerts",wrapKey:"alerts",sliceKey:"alerts",patch:a})})}if(s.dirtySlices.has("contacts")){let a=re(s.origUserContacts||{},s.userContacts||{},{omitKeys:["devices"]});Object.keys(a).length>0&&e.push({slice:"contacts",promise:le({endpoint:"/api/me/contacts",wrapKey:"contacts",sliceKey:"contacts",patch:a,omitPutKeys:["devices"]})})}if(s.dirtySlices.has("feeds")){let a=re(s.origSystemFeeds||{},s.systemFeeds||{},{omitKeys:["auth"]});Object.keys(a).length>0&&e.push({slice:"feeds",promise:le({endpoint:"/api/admin/feeds",sliceKey:"feeds",patch:a,omitPutKeys:["auth"]})})}if(s.dirtySlices.has("dispatchers")){let a=re(s.origSystemDispatchers||{},s.systemDispatchers||{});Object.keys(a).length>0&&e.push({slice:"dispatchers",promise:le({endpoint:"/api/admin/dispatchers",sliceKey:"dispatchers",patch:a})})}let t=await Promise.all(e.map(a=>a.promise));for(let a=0;a<e.length;a++){let{slice:i}=e[a],n=t[a];i==="alerts"&&n?.alerts?(s.userAlerts=U(n.alerts),s.origUserAlerts=U(n.alerts)):i==="contacts"?(n?.contacts&&(s.userContacts=U(n.contacts),s.origUserContacts=U(n.contacts)),n?.dispatcherAvailability&&(s.dispatcherAvailability=U(n.dispatcherAvailability))):i==="feeds"&&n?.feeds?(s.systemFeeds=U(n.feeds),s.origSystemFeeds=U(n.feeds)):i==="dispatchers"&&n?.dispatchers&&(s.systemDispatchers=U(n.dispatchers),s.origSystemDispatchers=U(n.dispatchers))}return s.dirtySlices.clear(),s.savingAll=!1,$(),k("Settings saved."),!0}catch(e){return s.formError=`Save failed: ${e.message}. Review your settings and try again.`,k(`Save failed: ${e.message}`,"error"),!1}finally{s.savingAll&&(s.savingAll=!1,$())}}async function os(){return s.dirtySlices.size>0&&!await he({title:"Unsaved Settings Changes",message:"You have unsaved changes in Settings. Leave without saving and open the Users tab?",confirmLabel:"Leave Without Saving",cancelLabel:"Stay Here",danger:!0})?!1:(window.activateTab?.("view-users",!0),!0)}typeof window<"u"&&typeof window.addEventListener=="function"&&window.addEventListener("beforeunload",e=>{s.dirtySlices.size>0&&(e.preventDefault(),e.returnValue="")});typeof window<"u"&&(window.s4SwitchTab=Ct,window.s4SetSearch=xt,window.s4SetFilter=Ft,window.s4ToggleExpandFeed=Et,window.s4ToggleAllFeeds=Dt,window.s4ToggleUserFeed=Mt,window.s4SetFeedDefaultLevel=Lt,window.s4SetCategoryDefaultLevel=Pt,window.s4UpdateThreshold=Ge,window.s4UpdateTierField=_t,window.s4UpdateSimpleField=Ut,window.s4UpdateQuietHours=It,window.s4ToggleQuietBypass=Rt,window.s4SetSnooze=jt,window.s4UpdateAllClear=Bt,window.s4UpdateAllClearPerLevel=Ht,window.s4ApplyPosturePreset=Kt,window.s4PreviewTone=De,window.s4UpdateContactField=zt,window.s4ToggleContactLevel=Wt,window.s4TestContactMethod=Vt,window.s4RenameDevice=Jt,window.s4ToggleAdminFeed=qt,window.s4ToggleAdminFeedConfig=Gt,window.s4UpdateAdminFeedField=Qt,window.s4TestAdminFeed=Yt,window.s4ForcePollAllFeeds=Zt,window.s4ToggleDispatcherConfig=Xt,window.s4UpdateDispatcherField=es,window.s4TestDispatcher=ts,window.s4SaveSecret=ss,window.s4SaveSesSecrets=ns,window.s4ClearSecret=is,window.s4DiscardAll=rs,window.s4SaveAll=ls,window.s4RetryLoadSlice=kt,window.s4OpenUsersAccessPolicy=os);export{He as applyJsonMergePatch,Tt as bindSettings4ScreenDelegation,te as closeSettingsHelpPopover,re as computeSparseDiff,Ks as getDirtySettingsLabels,Hs as getDirtySettingsSlices,Bs as hasUnsavedSettingsChanges,qe as load4ScreenSettings,Ie as openSettingsHelpPopover,$ as render4ScreenSettings,Kt as s4ApplyPosturePreset,zs as s4ClearFieldError,is as s4ClearSecret,rs as s4DiscardAll,Zt as s4ForcePollAllFeeds,os as s4OpenUsersAccessPolicy,Jt as s4RenameDevice,kt as s4RetryLoadSlice,ls as s4SaveAll,ss as s4SaveSecret,Ws as s4SaveSecretBatch,ns as s4SaveSesSecrets,Pt as s4SetCategoryDefaultLevel,Ot as s4SetEventOverride,Lt as s4SetFeedDefaultLevel,Ft as s4SetFilter,xt as s4SetSearch,jt as s4SetSnooze,Ct as s4SwitchTab,Yt as s4TestAdminFeed,Vt as s4TestContactMethod,ts as s4TestDispatcher,qt as s4ToggleAdminFeed,Gt as s4ToggleAdminFeedConfig,Dt as s4ToggleAllFeeds,Wt as s4ToggleContactLevel,Xt as s4ToggleDispatcherConfig,Et as s4ToggleExpandFeed,Rt as s4ToggleQuietBypass,Mt as s4ToggleUserFeed,Qt as s4UpdateAdminFeedField,Bt as s4UpdateAllClear,Ht as s4UpdateAllClearPerLevel,zt as s4UpdateContactField,es as s4UpdateDispatcherField,Nt as s4UpdateLifecycleRule,It as s4UpdateQuietHours,Ut as s4UpdateSimpleField,Ge as s4UpdateThreshold,_t as s4UpdateTierField};
