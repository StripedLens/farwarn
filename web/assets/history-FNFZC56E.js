// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{c as x}from"./chunk-PBTIF2V2.js";import{_ as v,a as y,t as o}from"./chunk-WAZWEUHI.js";var p=25,s={items:[],total:0,limit:p,offset:0,nextCursor:null,hasMore:!1,retentionDays:7,loading:!1,error:null,cursorStack:[""],pageIndex:0,expandedIds:new Set,filters:{status:"all",channel:"all",locationId:"all",type:"all",range:"7d"}};function W(){s.items=[],s.total=0,s.limit=p,s.offset=0,s.nextCursor=null,s.hasMore=!1,s.loading=!1,s.error=null,s.cursorStack=[""],s.pageIndex=0,s.expandedIds=new Set,s.filters={status:"all",channel:"all",locationId:"all",type:"all",range:"7d"}}var S={push:"Push (FCM)",fcm:"Push (FCM)",email:"Email",telegram:"Telegram",whatsapp:"WhatsApp",signal:"Signal"},A={push:"Push",fcm:"Push",email:"Email",telegram:"Telegram",whatsapp:"WhatsApp",signal:"Signal"};function E(e){let t=String(e||"").toLowerCase();return S[t]||(t?t.charAt(0).toUpperCase()+t.slice(1):"Channel")}function C(e){let t=String(e||"").toLowerCase();return A[t]||(t?t.charAt(0).toUpperCase()+t.slice(1):"Channel")}function m(e,t=""){let l=e?new Date(Number(e)):t?new Date(t):null;if(!l||Number.isNaN(l.getTime()))return"\u2014";try{return l.toLocaleString(void 0,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",timeZoneName:"short"})}catch{return`${l.toISOString().slice(0,16).replace("T"," ")} UTC`}}function N(e=s.filters,t="",l=p){let a=new URLSearchParams;return e.status&&e.status!=="all"&&a.set("status",e.status),e.channel&&e.channel!=="all"&&a.set("channel",e.channel),e.locationId&&e.locationId!=="all"&&a.set("locationId",e.locationId),e.type&&e.type!=="all"&&a.set("type",e.type),e.range&&e.range!=="all"&&a.set("since",e.range),a.set("limit",String(l)),t&&a.set("cursor",t),a.toString()}function H(){if(typeof document>"u")return;let e=document.getElementById("history-filter-location");if(!e)return;let t=s.filters.locationId||"all",a=[...Array.isArray(y.currentFacilities)?y.currentFacilities:[]].sort((i,n)=>String(i.name||i.id).localeCompare(String(n.name||n.id))),r=['<option value="all">Location: All Locations</option>',...a.map(i=>`<option value="${o(i.id)}">${o(i.name||i.id)}</option>`)].join("");e.innerHTML=r,e.value=a.some(i=>i.id===t)?t:"all"}function L(e){let t=C(e.channel);return e.status==="sent"?`<span class="history-badge history-badge-sent"><span class="history-dot"></span>${o(t)} Sent</span>`:e.status==="failed"?`<span class="history-badge history-badge-failed"><span class="history-dot"></span>${o(t)} Failed</span>`:`<span class="history-badge history-badge-suppressed"><span class="history-dot"></span>${o(t)} Suppressed</span>`}function T(e){return e.type==="resolution"||e.status==="resolved"?`<span class="history-badge history-badge-resolved"><span class="history-dot"></span>${e.resolutionType==="cancelled"?"Cancelled Early":"Expired"}</span>`:e.status==="sent"?'<span class="history-badge history-badge-sent"><span class="history-dot"></span>All Sent</span>':e.status==="partial"?'<span class="history-badge history-badge-failed"><span class="history-dot"></span>Partial Failure</span>':e.status==="failed"?'<span class="history-badge history-badge-failed"><span class="history-dot"></span>Failed</span>':'<span class="history-badge history-badge-suppressed"><span class="history-dot"></span>Suppressed (Mobile Tier Off)</span>'}function M(e){let t=x(e);return t?`<span class="history-severity-tag ${o(t.historyCls)}">${o(t.badge)}</span>`:""}function B(e){if(e.type==="resolution"){let a=e.resolutionType==="cancelled"?"Cancelled Early by Issuing Agency":"Scheduled Expiration",r=m(e.timestamp,e.isoTimestamp),i=e.expiresAt?m(Date.parse(e.expiresAt),e.expiresAt):null,n=e.areaDesc?o(e.areaDesc):"Monitored Locations";return`
      <div class="history-drawer-inner">
        <div class="history-drawer-title">Alert Resolution Details</div>
        <div class="history-channel-line">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-resolved"></span>
            <span class="history-channel-name">${o(a)}</span>
            <span class="history-channel-meta">Ended ${o(r)}${i?` \xB7 Scheduled exp: ${o(i)}`:""}</span>
          </div>
          <span class="history-status-code">${n}</span>
        </div>
      </div>
    `}let t=Array.isArray(e.channels)?e.channels:[];return t.length===0?`
      <div class="history-drawer-inner">
        <div class="history-drawer-title">Per-Channel Dispatch Breakdown</div>
        <div class="history-channel-line">
          <span class="history-channel-meta">No active channels recorded for this dispatch.</span>
        </div>
      </div>
    `:`
    <div class="history-drawer-inner">
      <div class="history-drawer-title">Per-Channel Dispatch Breakdown</div>
      ${t.map(a=>{let r=E(a.channel),i=Number.isFinite(Number(a.durationMs))?`${Math.round(Number(a.durationMs))}ms`:null;if(a.status==="sent")return`
        <div class="history-channel-line">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-sent"></span>
            <span class="history-channel-name">${o(r)}</span>
            <span class="history-channel-status-sent">Sent${i?` in <span class="history-mono">${o(i)}</span>`:""}</span>
          </div>
          <span class="history-status-code history-mono">200 OK</span>
        </div>
      `;if(a.status==="suppressed"){let c=a.reason||"Suppressed by active mobile alert profile (tier off)";return`
        <div class="history-channel-line history-channel-line-suppressed">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-suppressed"></span>
            <span class="history-channel-name">${o(r)}</span>
            <span class="history-channel-status-suppressed">Suppressed</span>
            <span class="history-reason-chip history-mono">${o(c)}</span>
          </div>
          <span class="history-status-code history-status-code-suppressed history-mono">TIER OFF</span>
        </div>
      `}let n=a.error||"Channel delivery failed";return`
      <div class="history-channel-line history-channel-line-failed">
        <div class="history-channel-line-left">
          <span class="history-dot history-dot-failed"></span>
          <span class="history-channel-name">${o(r)}</span>
          <span class="history-channel-status-failed">Failed</span>
          <span class="history-error-chip history-mono">${o(n)}</span>
        </div>
        <span class="history-status-code history-status-code-failed history-mono">FAILED</span>
      </div>
    `}).join("")}
    </div>
  `}function f(){if(typeof document>"u")return;let e=document.getElementById("history-table-body"),t=document.getElementById("history-pagination-summary"),l=document.getElementById("btn-history-prev"),a=document.getElementById("btn-history-next"),r=document.getElementById("btn-history-refresh");if(r&&(r.disabled=s.loading,r.textContent=s.loading?"\u23F3 Loading...":"\u21BB Refresh"),!!e){if(s.loading&&s.items.length===0)e.innerHTML='<tr><td colspan="5" class="history-empty-cell">Loading notification delivery history...</td></tr>';else if(s.error)e.innerHTML=`
      <tr>
        <td colspan="5" class="history-empty-cell history-error-cell">
          <div>Failed to load delivery history: ${o(s.error)}</div>
          <button type="button" class="btn-secondary" style="margin-top: 10px;" onclick="refreshNotificationHistory()">Retry</button>
        </td>
      </tr>
    `;else if(s.items.length===0)e.innerHTML=`
      <tr>
        <td colspan="5" class="history-empty-cell">
          No delivery or resolution records match the selected filters in the last ${s.retentionDays} days.
        </td>
      </tr>
    `;else{let i=s.items.map(n=>{let c=s.expandedIds.has(n.id),u=o(n.id),b=m(n.timestamp,n.isoTimestamp),d=Array.isArray(n.locationNames)&&n.locationNames.length>0?n.locationNames:Array.isArray(n.locationIds)&&n.locationIds.length>0?n.locationIds:[],g=d.length>0?d.length>2?`${d.slice(0,2).join(", ")} +${d.length-2}`:d.join(", "):n.isEnterpriseWide?"All Monitored Locations":n.areaDesc||"\u2014",I=n.type==="resolution"?'<span class="history-badge history-badge-resolved"><span class="history-dot"></span>Resolved</span>':Array.isArray(n.channels)&&n.channels.length>0?n.channels.map(L).join(""):'<span class="history-badge history-badge-resolved"><span class="history-dot"></span>No Channels</span>',$=`
        <tr class="history-data-row${c?" expanded":""}" data-history-id="${u}" onclick="toggleHistoryRow('${u}')">
          <td class="history-col-time">
            <div class="history-time-cell">
              <span class="history-chevron" aria-hidden="true">${c?"\u25BE":"\u25B8"}</span>
              <span class="history-mono">${o(b)}</span>
            </div>
          </td>
          <td class="history-col-event">
            <div class="history-event-cell">
              <span class="history-event-name">${o(n.event||"Hazard Alert")}</span>
              ${M(n.severity)}
            </div>
          </td>
          <td class="history-col-location" title="${o(d.join(", ")||g)}">${o(g)}</td>
          <td class="history-col-channels">
            <div class="history-channel-pills">${I}</div>
          </td>
          <td class="history-col-outcome">${T(n)}</td>
        </tr>
      `,w=c?`<tr class="history-drawer-row" data-history-drawer="${u}"><td colspan="5">${B(n)}</td></tr>`:"";return $+w}).join("");e.innerHTML=i}if(t)if(s.total===0)t.innerHTML=`Showing <span class="history-mono">0</span> of <span class="history-mono">0</span> records (${s.retentionDays}-day retention)`;else{let i=s.offset+1,n=Math.min(s.total,s.offset+s.items.length);t.innerHTML=`Showing <span class="history-mono">${i}-${n}</span> of <span class="history-mono">${s.total}</span> records (${s.retentionDays}-day retention)`}l&&(l.disabled=s.loading||s.pageIndex<=0),a&&(a.disabled=s.loading||!s.hasMore||!s.nextCursor)}}async function h({resetPage:e=!1}={}){e&&(s.cursorStack=[""],s.pageIndex=0,s.expandedIds.clear()),H(),s.loading=!0,s.error=null,f();let t=s.cursorStack[s.pageIndex]||"",l=N(s.filters,t,p);try{let a=await v(`/api/notifications/history?${l}`)||{};if(s.items=Array.isArray(a.items)?a.items:[],s.total=Number(a.total||0),s.limit=Number(a.limit||p),s.offset=Number(a.offset||0),s.nextCursor=a.nextCursor||null,s.hasMore=!!a.hasMore,s.retentionDays=Number(a.retentionDays||7),e&&s.items.length>0&&s.expandedIds.size===0){let r=s.items.find(i=>i.status==="partial"||i.status==="failed");r&&s.expandedIds.add(r.id)}}catch(a){s.error=a?.message||"Unable to fetch delivery history"}finally{s.loading=!1,f()}}function P(){if(typeof document<"u"){let e=document.getElementById("history-filter-status"),t=document.getElementById("history-filter-channel"),l=document.getElementById("history-filter-location"),a=document.getElementById("history-filter-type"),r=document.getElementById("history-filter-range");e&&(s.filters.status=e.value||"all"),t&&(s.filters.channel=t.value||"all"),l&&(s.filters.locationId=l.value||"all"),a&&(s.filters.type=a.value||"all"),r&&(s.filters.range=r.value||"7d")}return h({resetPage:!0})}function F(){return h({resetPage:!1})}function D(e){e&&(s.expandedIds.has(e)?s.expandedIds.delete(e):s.expandedIds.add(e),f())}function R(){if(!(!s.hasMore||!s.nextCursor||s.loading))return s.pageIndex+=1,s.cursorStack[s.pageIndex]=s.nextCursor,h({resetPage:!1})}function k(){if(!(s.pageIndex<=0||s.loading))return s.pageIndex-=1,h({resetPage:!1})}typeof window<"u"&&(window.onHistoryFilterChange=P,window.refreshNotificationHistory=F,window.toggleHistoryRow=D,window.historyNextPage=R,window.historyPrevPage=k);export{N as buildHistoryQueryString,m as formatHistoryTimestamp,R as historyNextPage,k as historyPrevPage,s as historyState,h as loadNotificationHistory,P as onHistoryFilterChange,H as populateHistoryLocationFilter,F as refreshNotificationHistory,f as renderNotificationHistory,M as renderSeverityTag,W as resetHistoryStateForTesting,D as toggleHistoryRow};
