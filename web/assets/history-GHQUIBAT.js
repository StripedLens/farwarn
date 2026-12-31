// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{a as S}from"./chunk-T6KOKE7K.js";import{c as A}from"./chunk-6OCENNCI.js";import{H as r,a as y,e as f,na as w}from"./chunk-XWZ34NUK.js";var h=25,t={items:[],total:0,limit:h,offset:0,nextCursor:null,hasMore:!1,retentionDays:7,loading:!1,error:null,cursorStack:[""],pageIndex:0,expandedIds:new Set,filters:{status:"all",channel:"all",locationId:"all",type:"all",range:"7d"}};function Z(){t.items=[],t.total=0,t.limit=h,t.offset=0,t.nextCursor=null,t.hasMore=!1,t.loading=!1,t.error=null,t.cursorStack=[""],t.pageIndex=0,t.expandedIds=new Set,t.filters={status:"all",channel:"all",locationId:"all",type:"all",range:"7d"}}var L={push:"Push (FCM)",fcm:"Push (FCM)",email:"Email",telegram:"Telegram",whatsapp:"WhatsApp",signal:"Signal"},H={push:"Push",fcm:"Push",email:"Email",telegram:"Telegram",whatsapp:"WhatsApp",signal:"Signal"};function B(e){let s=String(e||"").toLowerCase();return L[s]||(s?s.charAt(0).toUpperCase()+s.slice(1):"Channel")}function M(e){let s=String(e||"").toLowerCase();return H[s]||(s?s.charAt(0).toUpperCase()+s.slice(1):"Channel")}function m(e,s=""){let i=e?new Date(Number(e)):s?new Date(s):null;if(!i||Number.isNaN(i.getTime()))return"\u2014";try{return i.toLocaleString(void 0,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",timeZoneName:"short"})}catch{return`${i.toISOString().slice(0,16).replace("T"," ")} UTC`}}function F(e=t.filters,s="",i=h){let n=new URLSearchParams;return e.status&&e.status!=="all"&&n.set("status",e.status),e.channel&&e.channel!=="all"&&n.set("channel",e.channel),e.locationId&&e.locationId!=="all"&&n.set("locationId",e.locationId),e.type&&e.type!=="all"&&n.set("type",e.type),e.range&&e.range!=="all"&&n.set("since",e.range),n.set("limit",String(i)),s&&n.set("cursor",s),n.toString()}function P(){if(typeof document>"u")return;let e=document.getElementById("history-filter-location");if(!e)return;let s=t.filters.locationId||"all",n=[...Array.isArray(y.currentFacilities)?y.currentFacilities:[]].sort((o,a)=>String(o.name||o.id).localeCompare(String(a.name||a.id))),l=['<option value="all">Location: All Locations</option>',...n.map(o=>`<option value="${r(o.id)}">${r(o.name||o.id)}</option>`)].join("");e.innerHTML=l,e.value=n.some(o=>o.id===s)?s:"all"}var v="Waiting for a phone",b=e=>e.status==="suppressed"&&e.reason===v;function D(e){let s=M(e.channel);return e.status==="sent"?`<span class="history-badge history-badge-sent"><span class="history-dot"></span>${r(s)} Sent</span>`:e.status==="failed"?`<span class="history-badge history-badge-failed"><span class="history-dot"></span>${r(s)} Failed</span>`:`<span class="history-badge history-badge-suppressed"><span class="history-dot"></span>${r(s)} ${b(e)?"Waiting":"Suppressed"}</span>`}function R(e){return e.type==="resolution"||e.status==="resolved"?`<span class="history-badge history-badge-resolved"><span class="history-dot"></span>${e.resolutionType==="cancelled"?"Cancelled Early":"Expired"}</span>`:e.status==="sent"?'<span class="history-badge history-badge-sent"><span class="history-dot"></span>All Sent</span>':e.status==="partial"?'<span class="history-badge history-badge-failed"><span class="history-dot"></span>Partial Failure</span>':e.status==="failed"?'<span class="history-badge history-badge-failed"><span class="history-dot"></span>Failed</span>':`<span class="history-badge history-badge-suppressed"><span class="history-dot"></span>${e.channels?.some(b)?v:"Suppressed (Mobile Tier Off)"}</span>`}function k(e){let s=A(e);return s?`<span class="history-severity-tag ${r(s.historyCls)}">${r(s.badge)}</span>`:""}function j(e){if(e.type==="resolution"){let n=e.resolutionType==="cancelled"?"Cancelled Early by Issuing Agency":"Scheduled Expiration",l=m(e.timestamp,e.isoTimestamp),o=e.expiresAt?m(Date.parse(e.expiresAt),e.expiresAt):null,a=e.areaDesc?r(e.areaDesc):"Monitored Locations";return`
      <div class="history-drawer-inner">
        <div class="history-drawer-title">Alert Resolution Details</div>
        <div class="history-channel-line">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-resolved"></span>
            <span class="history-channel-name">${r(n)}</span>
            <span class="history-channel-meta">Ended ${r(l)}${o?` \xB7 Scheduled exp: ${r(o)}`:""}</span>
          </div>
          <span class="history-status-code">${a}</span>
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
      ${s.map(n=>{let l=B(n.channel),o=Number.isFinite(Number(n.durationMs))?`${Math.round(Number(n.durationMs))}ms`:null;if(n.status==="sent")return`
        <div class="history-channel-line">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-sent"></span>
            <span class="history-channel-name">${r(l)}</span>
            <span class="history-channel-status-sent">Sent${o?` in <span class="history-mono">${r(o)}</span>`:""}</span>
          </div>
          <span class="history-status-code history-mono">200 OK</span>
        </div>
      `;if(n.status==="suppressed"){let c=b(n),d=c?"Sent once a phone is connected":n.reason||"Suppressed by active mobile alert profile (tier off)";return`
        <div class="history-channel-line history-channel-line-suppressed">
          <div class="history-channel-line-left">
            <span class="history-dot history-dot-suppressed"></span>
            <span class="history-channel-name">${r(l)}</span>
            <span class="history-channel-status-suppressed">${c?v:"Suppressed"}</span>
            <span class="history-reason-chip history-mono">${r(d)}</span>
          </div>
          <span class="history-status-code history-status-code-suppressed history-mono">${c?"WAITING":"TIER OFF"}</span>
        </div>
      `}let a=n.error||"Channel delivery failed";return`
      <div class="history-channel-line history-channel-line-failed">
        <div class="history-channel-line-left">
          <span class="history-dot history-dot-failed"></span>
          <span class="history-channel-name">${r(l)}</span>
          <span class="history-channel-status-failed">Failed</span>
          <span class="history-error-chip history-mono">${r(a)}</span>
        </div>
        <span class="history-status-code history-status-code-failed history-mono">FAILED</span>
      </div>
    `}).join("")}
    </div>
  `}function g(){if(typeof document>"u")return;let e=document.getElementById("history-table-body"),s=document.getElementById("history-pagination-summary"),i=document.getElementById("btn-history-prev"),n=document.getElementById("btn-history-next"),l=document.getElementById("btn-history-refresh");if(l&&(l.disabled=t.loading,l.innerHTML=t.loading?`${f("clock",13)} Loading...`:`${f("refresh",13)} Refresh`),!!e){if(t.loading&&t.items.length===0)e.innerHTML='<tr><td colspan="5" class="history-empty-cell">Loading notification delivery history...</td></tr>';else if(t.error){let o=typeof t.error=="string"?new Error(t.error):t.error;S(e,{title:"Failed to load delivery history",error:o,variant:"tableRow",colspan:5,onRetry:E})}else if(t.items.length===0)e.innerHTML=`
      <tr>
        <td colspan="5" class="history-empty-cell">
          No delivery or resolution records match the selected filters in the last ${t.retentionDays} days.
        </td>
      </tr>
    `;else{let o=t.items.map(a=>{let c=t.expandedIds.has(a.id),d=r(a.id),$=m(a.timestamp,a.isoTimestamp),p=Array.isArray(a.locationNames)&&a.locationNames.length>0?a.locationNames:Array.isArray(a.locationIds)&&a.locationIds.length>0?a.locationIds:[],I=p.length>0?p.length>2?`${p.slice(0,2).join(", ")} +${p.length-2}`:p.join(", "):a.isEnterpriseWide?"All Monitored Locations":a.areaDesc||"\u2014",C=a.type==="resolution"?'<span class="history-badge history-badge-resolved"><span class="history-dot"></span>Resolved</span>':Array.isArray(a.channels)&&a.channels.length>0?a.channels.map(D).join(""):'<span class="history-badge history-badge-resolved"><span class="history-dot"></span>No Channels</span>',x=`history-drawer-${d}`,N=`
        <tr class="history-data-row${c?" expanded":""}" data-history-id="${d}">
          <td class="history-col-time">
            <button
              type="button"
              class="history-row-toggle"
              data-history-toggle="${d}"
              data-click-action="toggleHistoryRow"
              data-action-arg="${d}"
              aria-expanded="${c?"true":"false"}"
              aria-controls="${x}"
            >
              <span class="history-chevron" aria-hidden="true">${c?"\u25BE":"\u25B8"}</span>
              <span class="history-mono">${r($)}</span>
            </button>
          </td>
          <td class="history-col-event">
            <div class="history-event-cell">
              <span class="history-event-name">${r(a.event||"Hazard Alert")}</span>
              ${k(a.severity)}
            </div>
          </td>
          <td class="history-col-location" title="${r(p.join(", ")||I)}">${r(I)}</td>
          <td class="history-col-channels">
            <div class="history-channel-pills">${C}</div>
          </td>
          <td class="history-col-outcome">${R(a)}</td>
        </tr>
      `,T=c?`<tr id="${x}" class="history-drawer-row" data-history-drawer="${d}"><td colspan="5">${j(a)}</td></tr>`:"";return N+T}).join("");e.innerHTML=o}if(s)if(t.total===0)s.innerHTML=`Showing <span class="history-mono">0</span> of <span class="history-mono">0</span> records (${t.retentionDays}-day retention)`;else{let o=t.offset+1,a=Math.min(t.total,t.offset+t.items.length);s.innerHTML=`Showing <span class="history-mono">${o}-${a}</span> of <span class="history-mono">${t.total}</span> records (${t.retentionDays}-day retention)`}i&&(i.disabled=t.loading||t.pageIndex<=0),n&&(n.disabled=t.loading||!t.hasMore||!t.nextCursor)}}async function u({resetPage:e=!1}={}){e&&(t.cursorStack=[""],t.pageIndex=0,t.expandedIds.clear()),P(),t.loading=!0,t.error=null,g();let s=t.cursorStack[t.pageIndex]||"",i=F(t.filters,s,h);try{let n=await w(`/api/notifications/history?${i}`)||{};if(t.items=Array.isArray(n.items)?n.items:[],t.total=Number(n.total||0),t.limit=Number(n.limit||h),t.offset=Number(n.offset||0),t.nextCursor=n.nextCursor||null,t.hasMore=!!n.hasMore,t.retentionDays=Number(n.retentionDays||7),e&&t.items.length>0&&t.expandedIds.size===0){let l=t.items.find(o=>o.status==="partial"||o.status==="failed");l&&t.expandedIds.add(l.id)}}catch(n){t.error=n||new Error("Unable to fetch delivery history")}finally{t.loading=!1,g()}}function O(){if(typeof document<"u"){let e=document.getElementById("history-filter-status"),s=document.getElementById("history-filter-channel"),i=document.getElementById("history-filter-location"),n=document.getElementById("history-filter-type"),l=document.getElementById("history-filter-range");e&&(t.filters.status=e.value||"all"),s&&(t.filters.channel=s.value||"all"),i&&(t.filters.locationId=i.value||"all"),n&&(t.filters.type=n.value||"all"),l&&(t.filters.range=l.value||"7d")}return u({resetPage:!0})}function E(){return u({resetPage:!1})}function W(e,s=null){if(!e)return;let i=typeof document<"u"?document.activeElement:null,n=!!(s&&(s.classList?.contains?.("history-row-toggle")||s.getAttribute?.("data-history-toggle")===e)),l=!!(i&&(i.getAttribute?.("data-history-toggle")===e||i.dataset?.historyToggle===e||i.closest?.(".history-row-toggle")?.getAttribute?.("data-history-toggle")===e)),o=n||l;if(t.expandedIds.has(e)?t.expandedIds.delete(e):t.expandedIds.add(e),g(),o&&typeof document<"u"){let a=document.getElementById("history-table-body"),d=`button.history-row-toggle[data-history-toggle="${typeof CSS<"u"&&typeof CSS.escape=="function"?CSS.escape(e):String(e).replace(/["\\]/g,"\\$&")}"]`;(a?.querySelector?.(d)||document.querySelector?.(d))?.focus?.()}}function U(){if(!(!t.hasMore||!t.nextCursor||t.loading))return t.pageIndex+=1,t.cursorStack[t.pageIndex]=t.nextCursor,u({resetPage:!1})}function _(){if(!(t.pageIndex<=0||t.loading))return t.pageIndex-=1,u({resetPage:!1})}typeof window<"u"&&(window.onHistoryFilterChange=O,window.refreshNotificationHistory=E,window.toggleHistoryRow=W,window.historyNextPage=U,window.historyPrevPage=_);export{F as buildHistoryQueryString,m as formatHistoryTimestamp,U as historyNextPage,_ as historyPrevPage,t as historyState,u as loadNotificationHistory,O as onHistoryFilterChange,P as populateHistoryLocationFilter,E as refreshNotificationHistory,g as renderNotificationHistory,k as renderSeverityTag,Z as resetHistoryStateForTesting,W as toggleHistoryRow};
