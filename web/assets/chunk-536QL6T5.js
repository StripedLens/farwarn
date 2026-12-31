// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{C as o,ha as x}from"./chunk-36RTVH3D.js";function z(e,{title:f="Unable to load data",error:a=null,message:v="",variant:y="block",colspan:g=5,retryLabel:b="\u{1F504} Retry",onRetry:t=null}={}){if(!e||typeof document>"u")return null;let m=v||x(a,f),s=!!(a?.isAuthError||a?.status===401),l=o(f),p=o(m),c=o(b),d=n=>{!n||typeof t!="function"||n.addEventListener("click",r=>{r.preventDefault(),r.stopPropagation(),n.disabled=!0,n.textContent="\u23F3 Retrying...",Promise.resolve(t()).finally(()=>{n.isConnected&&(n.disabled=!1,n.textContent=b)})})},u=n=>{n&&n.addEventListener("click",r=>{r.preventDefault(),r.stopPropagation(),typeof window<"u"&&typeof window.showLoginModal=="function"&&window.showLoginModal(m)})};if(y==="tableRow"){let n=document.createElement("tr");return n.className="api-inline-error-row",n.innerHTML=`
      <td colspan="${Number(g)||5}" class="api-inline-error-cell" role="alert">
        <span class="api-inline-error-icon" aria-hidden="true">\u26A0\uFE0F</span>
        <span class="api-inline-error-text">${l}: ${p}</span>
        ${typeof t=="function"?`<button type="button" class="btn-secondary api-inline-retry-btn" style="margin-left: 8px; font-size: var(--font-size-xs);">${c}</button>`:""}
        ${s?'<button type="button" class="btn-primary api-inline-signin-btn" style="margin-left: 6px; font-size: var(--font-size-xs); padding: 3px 10px;">\u{1F511} Sign In</button>':""}
      </td>
    `,e.innerHTML="",e.appendChild(n),d(n.querySelector(".api-inline-retry-btn")),u(n.querySelector(".api-inline-signin-btn")),n}if(y==="compact"){let n=document.createElement("span");return n.className="api-inline-error-compact",typeof n.setAttribute=="function"&&n.setAttribute("role","alert"),n.innerHTML=`
      <span class="api-inline-error-icon" aria-hidden="true">\u26A0\uFE0F</span>
      <span class="api-inline-error-text">${l}: ${p}</span>
      ${typeof t=="function"?`<button type="button" class="btn-secondary api-inline-retry-btn" style="margin-left: 8px; font-size: var(--font-size-xs); padding: 2px 8px;">${c}</button>`:""}
      ${s?'<button type="button" class="btn-primary api-inline-signin-btn" style="margin-left: 6px; font-size: var(--font-size-xs); padding: 2px 8px;">\u{1F511} Sign In</button>':""}
    `,e.innerHTML="",typeof e.appendChild=="function"&&e.appendChild(n),typeof n.querySelector=="function"&&(d(n.querySelector(".api-inline-retry-btn")),u(n.querySelector(".api-inline-signin-btn"))),n}let i=document.createElement("div");return i.className="api-inline-error",typeof i.setAttribute=="function"&&i.setAttribute("role","alert"),i.innerHTML=`
    <div class="api-inline-error-body">
      <span class="api-inline-error-icon" aria-hidden="true">\u26A0\uFE0F</span>
      <div class="api-inline-error-copy">
        <div class="api-inline-error-title">${l}</div>
        <div class="api-inline-error-message">${p}</div>
      </div>
    </div>
    <div class="api-inline-error-actions">
      ${typeof t=="function"?`<button type="button" class="btn-secondary api-inline-retry-btn" style="font-size: var(--font-size-xs);">${c}</button>`:""}
      ${s?'<button type="button" class="btn-primary api-inline-signin-btn" style="font-size: var(--font-size-xs); padding: 4px 10px;">\u{1F511} Sign In</button>':""}
    </div>
  `,e.innerHTML="",typeof e.appendChild=="function"&&e.appendChild(i),typeof i.querySelector=="function"&&(d(i.querySelector(".api-inline-retry-btn")),u(i.querySelector(".api-inline-signin-btn"))),i}export{z as a};
