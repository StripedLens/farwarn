// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{H as s,e as t,ma as x}from"./chunk-LVMS2AAU.js";function S(e,{title:b="Unable to load data",error:l=null,message:v="",variant:m="block",colspan:g=5,retryLabel:h="Retry",onRetry:r=null}={}){if(!e||typeof document>"u")return null;let $=v||x(l,b),p=!!(l?.isAuthError||l?.status===401),c=s(b),u=s($),H=s(h),a=`${t("refresh",13)} <span>${H}</span>`,L=`${t("clock",13)} <span>Retrying...</span>`,d=`${t("key",13)} <span>Sign In</span>`,f=n=>{!n||typeof r!="function"||n.addEventListener("click",o=>{o.preventDefault(),o.stopPropagation(),n.disabled=!0,n.innerHTML=L,Promise.resolve(r()).finally(()=>{n.isConnected&&(n.disabled=!1,n.innerHTML=a)})})},y=n=>{n&&n.addEventListener("click",o=>{o.preventDefault(),o.stopPropagation(),typeof window<"u"&&typeof window.showLoginModal=="function"&&window.showLoginModal($)})};if(m==="tableRow"){let n=document.createElement("tr");return n.className="api-inline-error-row",n.innerHTML=`
      <td colspan="${Number(g)||5}" class="api-inline-error-cell" role="alert">
        <span class="api-inline-error-icon" aria-hidden="true">${t("alert",15)}</span>
        <span class="api-inline-error-text">${c}: ${u}</span>
        ${typeof r=="function"?`<button type="button" class="btn-secondary api-inline-retry-btn" style="margin-left: 8px; font-size: var(--font-size-xs);">${a}</button>`:""}
        ${p?`<button type="button" class="btn-primary api-inline-signin-btn" style="margin-left: 6px; font-size: var(--font-size-xs); padding: 3px 10px;">${d}</button>`:""}
      </td>
    `,e.innerHTML="",e.appendChild(n),f(n.querySelector(".api-inline-retry-btn")),y(n.querySelector(".api-inline-signin-btn")),n}if(m==="compact"){let n=document.createElement("span");return n.className="api-inline-error-compact",typeof n.setAttribute=="function"&&n.setAttribute("role","alert"),n.innerHTML=`
      <span class="api-inline-error-icon" aria-hidden="true">${t("alert",14)}</span>
      <span class="api-inline-error-text">${c}: ${u}</span>
      ${typeof r=="function"?`<button type="button" class="btn-secondary api-inline-retry-btn" style="margin-left: 8px; font-size: var(--font-size-xs); padding: 2px 8px;">${a}</button>`:""}
      ${p?`<button type="button" class="btn-primary api-inline-signin-btn" style="margin-left: 6px; font-size: var(--font-size-xs); padding: 2px 8px;">${d}</button>`:""}
    `,e.innerHTML="",typeof e.appendChild=="function"&&e.appendChild(n),typeof n.querySelector=="function"&&(f(n.querySelector(".api-inline-retry-btn")),y(n.querySelector(".api-inline-signin-btn"))),n}let i=document.createElement("div");return i.className="api-inline-error",typeof i.setAttribute=="function"&&i.setAttribute("role","alert"),i.innerHTML=`
    <div class="api-inline-error-body">
      <span class="api-inline-error-icon" aria-hidden="true">${t("alert",16)}</span>
      <div class="api-inline-error-copy">
        <div class="api-inline-error-title">${c}</div>
        <div class="api-inline-error-message">${u}</div>
      </div>
    </div>
    <div class="api-inline-error-actions">
      ${typeof r=="function"?`<button type="button" class="btn-secondary api-inline-retry-btn" style="font-size: var(--font-size-xs);">${a}</button>`:""}
      ${p?`<button type="button" class="btn-primary api-inline-signin-btn" style="font-size: var(--font-size-xs); padding: 4px 10px;">${d}</button>`:""}
    </div>
  `,e.innerHTML="",typeof e.appendChild=="function"&&e.appendChild(i),typeof i.querySelector=="function"&&(f(i.querySelector(".api-inline-retry-btn")),y(i.querySelector(".api-inline-signin-btn"))),i}export{S as a};
