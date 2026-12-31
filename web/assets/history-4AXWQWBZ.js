// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{a as w}from"./chunk-HUMVD4PF.js";import{c as S}from"./chunk-6OCENNCI.js";import{C as r,a as y,ia as $}from"./chunk-DY45FE5E.js";var h=25,e={items:[],total:0,limit:h,offset:0,nextCursor:null,hasMore:!1,retentionDays:7,loading:!1,error:null,cursorStack:[""],pageIndex:0,expandedIds:new Set,filters:{status:"all",channel:"all",locationId:"all",type:"all",range:"7d"}};function Q(){e.items=[],e.total=0,e.limit=h,e.offset=0,e.nextCursor=null,e.hasMore=!1,e.loading=!1,e.error=null,e.cursorStack=[""],e.pageIndex=0,e.expandedIds=new Set,e.filters={status:"all",channel:"all",locationId:"all",type:"all",range:"7d"}}var T={push:"Push (FCM)",fcm:"Push (FCM)",email:"Email",telegram:"Telegram",whatsapp:"WhatsApp",signal:"Signal"},L={push:"Push",fcm:"Push",email:"Email",telegram:"Telegram",whatsapp:"WhatsApp",signal:"Signal"};function B(t){let s=String(t||"").toLowerCase();return T[s]||(s?s.charAt(0).toUpperCase()+s.slice(1):"Channel")}function H(t){let s=String(t||"").toLowerCase();return L[s]||(s?s.charAt(0).toUpperCase()+s.slice(1):"Channel")}function f(t,s=""){let i=t?new Date(Number(t)):s?new Date(s):null;if(!i||Number.isNaN(i.getTime()))return"\u2014";try{return i.toLocaleString(void 0,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",timeZoneName:"short"})}catch{return`${i.toISOString().slice(0,16).replace("T"," ")} UTC`}}function M(t=e.filters,s="",i=h){let a=new URLSearchParams;return t.status&&t.status!=="all"&&a.set("status",t.status),t.channel&&t.channel!=="all"&&a.set("channel",t.channel),t.locationId&&t.locationId!=="all"&&a.set("locationId",t.locationId),t.type&&t.type!=="all"&&a.set("type",t.type),t.range&&t.range!=="all"&&a.set("since",t.range),a.set("limit",String(i)),s&&a.set("cursor",s),a.toString()}function F(){if(typeof document>"u")return;let t=document.getElementById("history-filter-location");if(!t)return;let s=e.filters.locationId||"all",a=[...Array.isArray(y.currentFacilities)?y.currentFacilities:[]].sort((o,n)=>String(o.name||o.id).localeCompare(String(n.name||n.id))),l=['<option value="all">Location: All Locations</option>',...a.map(o=>`<option value="${r(o.id)}">${r(o.name||o.id)}</option>`)].join("");t.innerHTML=l,t.value=a.some(o=>o.id===s)?s:"all"}var g="Waiting for a phone",v=t=>t.status==="suppressed"&&t.reason===g;function P(t){let s=H(t.channel);return t.status==="sent"?`<span class="history-badge history-badge-sent"><span class="history-dot"></span>${r(s)} Sent</span>`:t.status==="failed"?`<span class="history-badge history-badge-failed"><span class="history-dot"></span>${r(s)} Failed</span>`:`<span class="history-badge history-badge-suppressed"><span class="history-dot"></span>${r(s)} ${v(t)?"Waiting":"Suppressed"}</span>`}function D(t){return t.type==="resolution"||t.status==="resolved"?`<span class="history-badge history-badge-resolved"><span class="history-dot"></span>${t.resolutionType==="cancelled"?"Cancelled Early":"Expired"}</span>`:t.status==="sent"?'<span class="history-badge history-badge-sent"><span class="history-dot"></span>All Sent</span>':t.status==="partial"?'<span class="history-badge history-badge-failed"><span class="history-dot"></span>Partial Failure</span>':t.status==="failed"?'<span class="history-badge history-badge-failed"><span class="history-dot"></span>Failed</span>':`<span class="history-badge history-badge-suppressed"><span class="history-dot"></span>${t.channels?.some(v)?g:"Suppressed (Mobile Tier Off)"}</span>`}function R(t){let s=S(t);return s?`<span class="history-severity-tag ${r(s.historyCls)}">${r(s.badge)}</span>`:""}function k(t){if(t.type==="resolution"){let a=t.resolutionType==="cancelled"?"Cancelled Early by Issuing Agency":"Scheduled Expiration",l=f(t.timestamp,t.isoTimestamp),o=t.expiresAt?f(Date.parse(t.expiresAt),t.expiresAt):null,n=t.areaDesc?r(t.areaDesc):"Monitored Locations";return`
      <div class="history-drawer-inner">
        <div class="history-drawer-title">Alert Resolution Details</div>
        <div class="history-channel-line">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-resolved"></span>
            <span class="history-channel-name">${r(a)}</span>
            <span class="history-channel-meta">Ended ${r(l)}${o?` \xB7 Scheduled exp: ${r(o)}`:""}</span>
          </div>
          <span class="history-status-code">${n}</span>
        </div>
      </div>
    `}let s=Array.isArray(t.channels)?t.channels:[];return s.length===0?`
      <div class="history-drawer-inner">
        <div class="history-drawer-title">Per-Channel Dispatch Breakdown</div>
        <div class="history-channel-line">
          <span class="history-channel-meta">No active channels recorded for this dispatch.</span>
        </div>
      </div>
    `:`
    <div class="history-drawer-inner">
      <div class="history-drawer-title">Per-Channel Dispatch Breakdown</div>
      ${s.map(a=>{let l=B(a.channel),o=Number.isFinite(Number(a.durationMs))?`${Math.round(Number(a.durationMs))}ms`:null;if(a.status==="sent")return`
        <div class="history-channel-line">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-sent"></span>
            <span class="history-channel-name">${r(l)}</span>
            <span class="history-channel-status-sent">Sent${o?` in <span class="history-mono">${r(o)}</span>`:""}</span>
          </div>
          <span class="history-status-code history-mono">200 OK</span>
        </div>
      `;if(a.status==="suppressed"){let c=v(a),d=c?"Sent once a phone is connected":a.reason||"Suppressed by active mobile alert profile (tier off)";return`
        <div class="history-channel-line history-channel-line-suppressed">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-suppressed"></span>
            <span class="history-channel-name">${r(l)}</span>
            <span class="history-channel-status-suppressed">${c?g:"Suppressed"}</span>
            <span class="history-reason-chip history-mono">${r(d)}</span>
          </div>
          <span class="history-status-code history-status-code-suppressed history-mono">${c?"WAITING":"TIER OFF"}</span>
        </div>
      `}let n=a.error||"Channel delivery failed";return`
      <div class="history-channel-line history-channel-line-failed">
        <div class="history-channel-line-left">
          <span class="history-dot history-dot-failed"></span>
          <span class="history-channel-name">${r(l)}</span>
          <span class="history-channel-status-failed">Failed</span>
          <span class="history-error-chip history-mono">${r(n)}</span>
        </div>
        <span class="history-status-code history-status-code-failed history-mono">FAILED</span>
      </div>
    `}).join("")}
    </div>
  `}function m(){if(typeof document>"u")return;let t=document.getElementById("history-table-body"),s=document.getElementById("history-pagination-summary"),i=document.getElementById("btn-history-prev"),a=document.getElementById("btn-history-next"),l=document.getElementById("btn-history-refresh");if(l&&(l.disabled=e.loading,l.textContent=e.loading?"\u23F3 Loading...":"\u21BB Refresh"),!!t){if(e.loading&&e.items.length===0)t.innerHTML='<tr><td colspan="5" class="history-empty-cell">Loading notification delivery history...</td></tr>';else if(e.error){let o=typeof e.error=="string"?new Error(e.error):e.error;w(t,{title:"Failed to load delivery history",error:o,variant:"tableRow",colspan:5,onRetry:A})}else if(e.items.length===0)t.innerHTML=`
      <tr>
        <td colspan="5" class="history-empty-cell">
          No delivery or resolution records match the selected filters in the last ${e.retentionDays} days.
        </td>
      </tr>
    `;else{let o=e.items.map(n=>{let c=e.expandedIds.has(n.id),d=r(n.id),b=f(n.timestamp,n.isoTimestamp),p=Array.isArray(n.locationNames)&&n.locationNames.length>0?n.locationNames:Array.isArray(n.locationIds)&&n.locationIds.length>0?n.locationIds:[],x=p.length>0?p.length>2?`${p.slice(0,2).join(", ")} +${p.length-2}`:p.join(", "):n.isEnterpriseWide?"All Monitored Locations":n.areaDesc||"\u2014",E=n.type==="resolution"?'<span class="history-badge history-badge-resolved"><span class="history-dot"></span>Resolved</span>':Array.isArray(n.channels)&&n.channels.length>0?n.channels.map(P).join(""):'<span class="history-badge history-badge-resolved"><span class="history-dot"></span>No Channels</span>',I=`history-drawer-${d}`,C=`
        <tr class="history-data-row${c?" expanded":""}" data-history-id="${d}">
          <td class="history-col-time" data-label="Timestamp">
            <button
              type="button"
              class="history-row-toggle"
              data-history-toggle="${d}"
              data-click-action="toggleHistoryRow"
              data-action-arg="${d}"
              aria-expanded="${c?"true":"false"}"
              aria-controls="${I}"
            >
              <span class="history-chevron" aria-hidden="true">${c?"\u25BE":"\u25B8"}</span>
              <span class="history-mono">${r(b)}</span>
            </button>
          </td>
          <td class="history-col-event" data-label="Alert Event">
            <div class="history-event-cell">
              <span class="history-event-name">${r(n.event||"Hazard Alert")}</span>
              ${R(n.severity)}
            </div>
          </td>
          <td class="history-col-location" data-label="Location" title="${r(p.join(", ")||x)}">${r(x)}</td>
          <td class="history-col-channels" data-label="Channels">
            <div class="history-channel-pills">${E}</div>
          </td>
          <td class="history-col-outcome" data-label="Outcome">${D(n)}</td>
        </tr>
      `,N=c?`<tr id="${I}" class="history-drawer-row" data-history-drawer="${d}"><td colspan="5">${k(n)}</td></tr>`:"";return C+N}).join("");t.innerHTML=o}if(s)if(e.total===0)s.innerHTML=`Showing <span class="history-mono">0</span> of <span class="history-mono">0</span> records (${e.retentionDays}-day retention)`;else{let o=e.offset+1,n=Math.min(e.total,e.offset+e.items.length);s.innerHTML=`Showing <span class="history-mono">${o}-${n}</span> of <span class="history-mono">${e.total}</span> records (${e.retentionDays}-day retention)`}i&&(i.disabled=e.loading||e.pageIndex<=0),a&&(a.disabled=e.loading||!e.hasMore||!e.nextCursor)}}async function u({resetPage:t=!1}={}){t&&(e.cursorStack=[""],e.pageIndex=0,e.expandedIds.clear()),F(),e.loading=!0,e.error=null,m();let s=e.cursorStack[e.pageIndex]||"",i=M(e.filters,s,h);try{let a=await $(`/api/notifications/history?${i}`)||{};if(e.items=Array.isArray(a.items)?a.items:[],e.total=Number(a.total||0),e.limit=Number(a.limit||h),e.offset=Number(a.offset||0),e.nextCursor=a.nextCursor||null,e.hasMore=!!a.hasMore,e.retentionDays=Number(a.retentionDays||7),t&&e.items.length>0&&e.expandedIds.size===0){let l=e.items.find(o=>o.status==="partial"||o.status==="failed");l&&e.expandedIds.add(l.id)}}catch(a){e.error=a||new Error("Unable to fetch delivery history")}finally{e.loading=!1,m()}}function O(){if(typeof document<"u"){let t=document.getElementById("history-filter-status"),s=document.getElementById("history-filter-channel"),i=document.getElementById("history-filter-location"),a=document.getElementById("history-filter-type"),l=document.getElementById("history-filter-range");t&&(e.filters.status=t.value||"all"),s&&(e.filters.channel=s.value||"all"),i&&(e.filters.locationId=i.value||"all"),a&&(e.filters.type=a.value||"all"),l&&(e.filters.range=l.value||"7d")}return u({resetPage:!0})}function A(){return u({resetPage:!1})}function j(t,s=null){if(!t)return;let i=typeof document<"u"?document.activeElement:null,a=!!(s&&(s.classList?.contains?.("history-row-toggle")||s.getAttribute?.("data-history-toggle")===t)),l=!!(i&&(i.getAttribute?.("data-history-toggle")===t||i.dataset?.historyToggle===t||i.closest?.(".history-row-toggle")?.getAttribute?.("data-history-toggle")===t)),o=a||l;if(e.expandedIds.has(t)?e.expandedIds.delete(t):e.expandedIds.add(t),m(),o&&typeof document<"u"){let n=document.getElementById("history-table-body"),d=`button.history-row-toggle[data-history-toggle="${typeof CSS<"u"&&typeof CSS.escape=="function"?CSS.escape(t):String(t).replace(/["\\]/g,"\\$&")}"]`;(n?.querySelector?.(d)||document.querySelector?.(d))?.focus?.()}}function W(){if(!(!e.hasMore||!e.nextCursor||e.loading))return e.pageIndex+=1,e.cursorStack[e.pageIndex]=e.nextCursor,u({resetPage:!1})}function U(){if(!(e.pageIndex<=0||e.loading))return e.pageIndex-=1,u({resetPage:!1})}typeof window<"u"&&(window.onHistoryFilterChange=O,window.refreshNotificationHistory=A,window.toggleHistoryRow=j,window.historyNextPage=W,window.historyPrevPage=U);export{M as buildHistoryQueryString,f as formatHistoryTimestamp,W as historyNextPage,U as historyPrevPage,e as historyState,u as loadNotificationHistory,O as onHistoryFilterChange,F as populateHistoryLocationFilter,A as refreshNotificationHistory,m as renderNotificationHistory,R as renderSeverityTag,Q as resetHistoryStateForTesting,j as toggleHistoryRow};
