// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{c as I}from"./chunk-PBTIF2V2.js";import{a as w}from"./chunk-FOZ6WGRS.js";import{C as r,a as y,ia as x}from"./chunk-6ATBP6VX.js";var h=25,t={items:[],total:0,limit:h,offset:0,nextCursor:null,hasMore:!1,retentionDays:7,loading:!1,error:null,cursorStack:[""],pageIndex:0,expandedIds:new Set,filters:{status:"all",channel:"all",locationId:"all",type:"all",range:"7d"}};function G(){t.items=[],t.total=0,t.limit=h,t.offset=0,t.nextCursor=null,t.hasMore=!1,t.loading=!1,t.error=null,t.cursorStack=[""],t.pageIndex=0,t.expandedIds=new Set,t.filters={status:"all",channel:"all",locationId:"all",type:"all",range:"7d"}}var C={push:"Push (FCM)",fcm:"Push (FCM)",email:"Email",telegram:"Telegram",whatsapp:"WhatsApp",signal:"Signal"},N={push:"Push",fcm:"Push",email:"Email",telegram:"Telegram",whatsapp:"WhatsApp",signal:"Signal"};function L(e){let s=String(e||"").toLowerCase();return C[s]||(s?s.charAt(0).toUpperCase()+s.slice(1):"Channel")}function T(e){let s=String(e||"").toLowerCase();return N[s]||(s?s.charAt(0).toUpperCase()+s.slice(1):"Channel")}function f(e,s=""){let i=e?new Date(Number(e)):s?new Date(s):null;if(!i||Number.isNaN(i.getTime()))return"\u2014";try{return i.toLocaleString(void 0,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",timeZoneName:"short"})}catch{return`${i.toISOString().slice(0,16).replace("T"," ")} UTC`}}function B(e=t.filters,s="",i=h){let a=new URLSearchParams;return e.status&&e.status!=="all"&&a.set("status",e.status),e.channel&&e.channel!=="all"&&a.set("channel",e.channel),e.locationId&&e.locationId!=="all"&&a.set("locationId",e.locationId),e.type&&e.type!=="all"&&a.set("type",e.type),e.range&&e.range!=="all"&&a.set("since",e.range),a.set("limit",String(i)),s&&a.set("cursor",s),a.toString()}function H(){if(typeof document>"u")return;let e=document.getElementById("history-filter-location");if(!e)return;let s=t.filters.locationId||"all",a=[...Array.isArray(y.currentFacilities)?y.currentFacilities:[]].sort((o,n)=>String(o.name||o.id).localeCompare(String(n.name||n.id))),l=['<option value="all">Location: All Locations</option>',...a.map(o=>`<option value="${r(o.id)}">${r(o.name||o.id)}</option>`)].join("");e.innerHTML=l,e.value=a.some(o=>o.id===s)?s:"all"}function M(e){let s=T(e.channel);return e.status==="sent"?`<span class="history-badge history-badge-sent"><span class="history-dot"></span>${r(s)} Sent</span>`:e.status==="failed"?`<span class="history-badge history-badge-failed"><span class="history-dot"></span>${r(s)} Failed</span>`:`<span class="history-badge history-badge-suppressed"><span class="history-dot"></span>${r(s)} Suppressed</span>`}function F(e){return e.type==="resolution"||e.status==="resolved"?`<span class="history-badge history-badge-resolved"><span class="history-dot"></span>${e.resolutionType==="cancelled"?"Cancelled Early":"Expired"}</span>`:e.status==="sent"?'<span class="history-badge history-badge-sent"><span class="history-dot"></span>All Sent</span>':e.status==="partial"?'<span class="history-badge history-badge-failed"><span class="history-dot"></span>Partial Failure</span>':e.status==="failed"?'<span class="history-badge history-badge-failed"><span class="history-dot"></span>Failed</span>':'<span class="history-badge history-badge-suppressed"><span class="history-dot"></span>Suppressed (Mobile Tier Off)</span>'}function P(e){let s=I(e);return s?`<span class="history-severity-tag ${r(s.historyCls)}">${r(s.badge)}</span>`:""}function D(e){if(e.type==="resolution"){let a=e.resolutionType==="cancelled"?"Cancelled Early by Issuing Agency":"Scheduled Expiration",l=f(e.timestamp,e.isoTimestamp),o=e.expiresAt?f(Date.parse(e.expiresAt),e.expiresAt):null,n=e.areaDesc?r(e.areaDesc):"Monitored Locations";return`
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
    `}let s=Array.isArray(e.channels)?e.channels:[];return s.length===0?`
      <div class="history-drawer-inner">
        <div class="history-drawer-title">Per-Channel Dispatch Breakdown</div>
        <div class="history-channel-line">
          <span class="history-channel-meta">No active channels recorded for this dispatch.</span>
        </div>
      </div>
    `:`
    <div class="history-drawer-inner">
      <div class="history-drawer-title">Per-Channel Dispatch Breakdown</div>
      ${s.map(a=>{let l=L(a.channel),o=Number.isFinite(Number(a.durationMs))?`${Math.round(Number(a.durationMs))}ms`:null;if(a.status==="sent")return`
        <div class="history-channel-line">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-sent"></span>
            <span class="history-channel-name">${r(l)}</span>
            <span class="history-channel-status-sent">Sent${o?` in <span class="history-mono">${r(o)}</span>`:""}</span>
          </div>
          <span class="history-status-code history-mono">200 OK</span>
        </div>
      `;if(a.status==="suppressed"){let c=a.reason||"Suppressed by active mobile alert profile (tier off)";return`
        <div class="history-channel-line history-channel-line-suppressed">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-suppressed"></span>
            <span class="history-channel-name">${r(l)}</span>
            <span class="history-channel-status-suppressed">Suppressed</span>
            <span class="history-reason-chip history-mono">${r(c)}</span>
          </div>
          <span class="history-status-code history-status-code-suppressed history-mono">TIER OFF</span>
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
  `}function m(){if(typeof document>"u")return;let e=document.getElementById("history-table-body"),s=document.getElementById("history-pagination-summary"),i=document.getElementById("btn-history-prev"),a=document.getElementById("btn-history-next"),l=document.getElementById("btn-history-refresh");if(l&&(l.disabled=t.loading,l.textContent=t.loading?"\u23F3 Loading...":"\u21BB Refresh"),!!e){if(t.loading&&t.items.length===0)e.innerHTML='<tr><td colspan="5" class="history-empty-cell">Loading notification delivery history...</td></tr>';else if(t.error){let o=typeof t.error=="string"?new Error(t.error):t.error;w(e,{title:"Failed to load delivery history",error:o,variant:"tableRow",colspan:5,onRetry:$})}else if(t.items.length===0)e.innerHTML=`
      <tr>
        <td colspan="5" class="history-empty-cell">
          No delivery or resolution records match the selected filters in the last ${t.retentionDays} days.
        </td>
      </tr>
    `;else{let o=t.items.map(n=>{let c=t.expandedIds.has(n.id),d=r(n.id),g=f(n.timestamp,n.isoTimestamp),p=Array.isArray(n.locationNames)&&n.locationNames.length>0?n.locationNames:Array.isArray(n.locationIds)&&n.locationIds.length>0?n.locationIds:[],v=p.length>0?p.length>2?`${p.slice(0,2).join(", ")} +${p.length-2}`:p.join(", "):n.isEnterpriseWide?"All Monitored Locations":n.areaDesc||"\u2014",S=n.type==="resolution"?'<span class="history-badge history-badge-resolved"><span class="history-dot"></span>Resolved</span>':Array.isArray(n.channels)&&n.channels.length>0?n.channels.map(M).join(""):'<span class="history-badge history-badge-resolved"><span class="history-dot"></span>No Channels</span>',b=`history-drawer-${d}`,A=`
        <tr class="history-data-row${c?" expanded":""}" data-history-id="${d}">
          <td class="history-col-time">
            <button
              type="button"
              class="history-row-toggle"
              data-history-toggle="${d}"
              data-click-action="toggleHistoryRow"
              data-action-arg="${d}"
              aria-expanded="${c?"true":"false"}"
              aria-controls="${b}"
            >
              <span class="history-chevron" aria-hidden="true">${c?"\u25BE":"\u25B8"}</span>
              <span class="history-mono">${r(g)}</span>
            </button>
          </td>
          <td class="history-col-event">
            <div class="history-event-cell">
              <span class="history-event-name">${r(n.event||"Hazard Alert")}</span>
              ${P(n.severity)}
            </div>
          </td>
          <td class="history-col-location" title="${r(p.join(", ")||v)}">${r(v)}</td>
          <td class="history-col-channels">
            <div class="history-channel-pills">${S}</div>
          </td>
          <td class="history-col-outcome">${F(n)}</td>
        </tr>
      `,E=c?`<tr id="${b}" class="history-drawer-row" data-history-drawer="${d}"><td colspan="5">${D(n)}</td></tr>`:"";return A+E}).join("");e.innerHTML=o}if(s)if(t.total===0)s.innerHTML=`Showing <span class="history-mono">0</span> of <span class="history-mono">0</span> records (${t.retentionDays}-day retention)`;else{let o=t.offset+1,n=Math.min(t.total,t.offset+t.items.length);s.innerHTML=`Showing <span class="history-mono">${o}-${n}</span> of <span class="history-mono">${t.total}</span> records (${t.retentionDays}-day retention)`}i&&(i.disabled=t.loading||t.pageIndex<=0),a&&(a.disabled=t.loading||!t.hasMore||!t.nextCursor)}}async function u({resetPage:e=!1}={}){e&&(t.cursorStack=[""],t.pageIndex=0,t.expandedIds.clear()),H(),t.loading=!0,t.error=null,m();let s=t.cursorStack[t.pageIndex]||"",i=B(t.filters,s,h);try{let a=await x(`/api/notifications/history?${i}`)||{};if(t.items=Array.isArray(a.items)?a.items:[],t.total=Number(a.total||0),t.limit=Number(a.limit||h),t.offset=Number(a.offset||0),t.nextCursor=a.nextCursor||null,t.hasMore=!!a.hasMore,t.retentionDays=Number(a.retentionDays||7),e&&t.items.length>0&&t.expandedIds.size===0){let l=t.items.find(o=>o.status==="partial"||o.status==="failed");l&&t.expandedIds.add(l.id)}}catch(a){t.error=a||new Error("Unable to fetch delivery history")}finally{t.loading=!1,m()}}function R(){if(typeof document<"u"){let e=document.getElementById("history-filter-status"),s=document.getElementById("history-filter-channel"),i=document.getElementById("history-filter-location"),a=document.getElementById("history-filter-type"),l=document.getElementById("history-filter-range");e&&(t.filters.status=e.value||"all"),s&&(t.filters.channel=s.value||"all"),i&&(t.filters.locationId=i.value||"all"),a&&(t.filters.type=a.value||"all"),l&&(t.filters.range=l.value||"7d")}return u({resetPage:!0})}function $(){return u({resetPage:!1})}function k(e,s=null){if(!e)return;let i=typeof document<"u"?document.activeElement:null,a=!!(s&&(s.classList?.contains?.("history-row-toggle")||s.getAttribute?.("data-history-toggle")===e)),l=!!(i&&(i.getAttribute?.("data-history-toggle")===e||i.dataset?.historyToggle===e||i.closest?.(".history-row-toggle")?.getAttribute?.("data-history-toggle")===e)),o=a||l;if(t.expandedIds.has(e)?t.expandedIds.delete(e):t.expandedIds.add(e),m(),o&&typeof document<"u"){let n=document.getElementById("history-table-body"),d=`button.history-row-toggle[data-history-toggle="${typeof CSS<"u"&&typeof CSS.escape=="function"?CSS.escape(e):String(e).replace(/["\\]/g,"\\$&")}"]`;(n?.querySelector?.(d)||document.querySelector?.(d))?.focus?.()}}function j(){if(!(!t.hasMore||!t.nextCursor||t.loading))return t.pageIndex+=1,t.cursorStack[t.pageIndex]=t.nextCursor,u({resetPage:!1})}function O(){if(!(t.pageIndex<=0||t.loading))return t.pageIndex-=1,u({resetPage:!1})}typeof window<"u"&&(window.onHistoryFilterChange=R,window.refreshNotificationHistory=$,window.toggleHistoryRow=k,window.historyNextPage=j,window.historyPrevPage=O);export{B as buildHistoryQueryString,f as formatHistoryTimestamp,j as historyNextPage,O as historyPrevPage,t as historyState,u as loadNotificationHistory,R as onHistoryFilterChange,H as populateHistoryLocationFilter,$ as refreshNotificationHistory,m as renderNotificationHistory,P as renderSeverityTag,G as resetHistoryStateForTesting,k as toggleHistoryRow};
