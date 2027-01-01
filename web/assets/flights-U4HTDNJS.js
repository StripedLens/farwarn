// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{A as x,f as bt,g as st,ra as wt}from"./chunk-FY7KTSYB.js";import{a as yt,b as P}from"./chunk-LTOJNSAM.js";import{a as at,b as xt}from"./chunk-NNJYPGJY.js";import"./chunk-LJJZ6HJN.js";import"./chunk-UPQL7ZGN.js";import{a as ot}from"./chunk-DCLMPSHA.js";import{C as u,E as it,I as X,a,e as M,ga as lt,ia as vt}from"./chunk-BZOP7VOC.js";var e=a.flights,U=()=>(e.refreshSeconds||30)*1e3,Nt=5e3,Dt=600*1e3,zt=4e3,Zt=90,Ht=33,Ft={adsblol:'Flights: <a href="https://www.adsb.lol/" target="_blank" rel="noopener">adsb.lol</a> (<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL</a>)',flyitaly:'Flight data: <a href="https://flyitalyadsb.com" target="_blank" rel="noopener">FlyItalyADSB (flyitalyadsb.com)</a>, CC BY-SA 4.0'},I={at:0,lat:0,lon:0,radius:0,lookup:""},q=null,ct=Date.now(),F=new Map,rt=new Map,y=null,w=null,N=null,At=0,G=[],Lt=!1,kt=!1,j=!1,K=null;function qt(t){let i=t||M("--accent-cyan");if(rt.has(i))return rt.get(i);let l=64,n=document.createElement("canvas");n.width=l,n.height=l;let o=n.getContext("2d");return o&&(o.translate(l/2,l/2),o.scale(2.4,2.4),o.fillStyle=i,o.strokeStyle="rgba(2, 6, 23, 0.9)",o.lineWidth=1.2,o.lineJoin="round",o.beginPath(),o.moveTo(0,-11.5),o.lineTo(1.8,-5),o.lineTo(10.5,1.5),o.lineTo(10.5,3.6),o.lineTo(1.8,1.2),o.lineTo(1.4,6.8),o.lineTo(4.4,9.2),o.lineTo(4.4,10.6),o.lineTo(0,9.2),o.lineTo(-4.4,10.6),o.lineTo(-4.4,9.2),o.lineTo(-1.4,6.8),o.lineTo(-1.8,1.2),o.lineTo(-10.5,3.6),o.lineTo(-10.5,1.5),o.lineTo(-1.8,-5),o.closePath(),o.fill(),o.stroke()),rt.set(i,n),n}function Q(t){return(t%360+360)%360}function Kt(t,i,l){let n=Q(i)-Q(t);return n>180&&(n-=360),n<-180&&(n+=360),Q(t+n*l)}function Ct(t,i,l,n,o){if(!l||l<5||n==null||Number.isNaN(Number(n))||o<=0)return{lat:t,lon:i};let r=Math.min(Zt,o),d=l*1.15078*r/3600,g=n*Math.PI/180,s=Math.max(.2,Math.cos(t*Math.PI/180));return{lat:t+d*Math.cos(g)/69,lon:i+d*Math.sin(g)/(69.172*s)}}function W(t,i){let l=Math.max(0,(i-t.updatedAtMs)/1e3),n=Ct(t.targetLat,t.targetLon,t.ac.speedKts,t.targetTrack,l);if(i>=t.blendEndMs||t.blendEndMs<=t.updatedAtMs)return{lat:n.lat,lon:n.lon,track:t.targetTrack};let o=Math.max(0,Math.min(1,(i-t.updatedAtMs)/(t.blendEndMs-t.updatedAtMs))),r=o<.5?2*o*o:1-(-2*o+2)**2/2,c=Ct(t.startLat,t.startLon,t.startSpeedKts??t.ac.speedKts,t.startTrack,l);return{lat:c.lat+(n.lat-c.lat)*r,lon:c.lon+(n.lon-c.lon)*r,track:Kt(t.startTrack,t.targetTrack,r)}}var J=null;function Ut(){return J||(typeof L<"u"&&L.Layer&&(J=L.Layer.extend({getAttribution:()=>Ft[e.source]||Ft.adsblol,onAdd:function(t){this._map=t,this._canvas||(this._canvas=L.DomUtil.create("canvas","leaflet-flight-canvas-layer leaflet-zoom-animated"),this._canvas.style.position="absolute",this._canvas.style.top="0",this._canvas.style.left="0",this._canvas.style.pointerEvents="none");let i=typeof t.getPane=="function"?t.getPane("flightsPane"):null;!i&&typeof t.createPane=="function"&&(i=t.createPane("flightsPane"),i.style.zIndex="470",i.style.pointerEvents="none"),!i&&typeof t.getPane=="function"&&(i=t.getPane("overlayPane")),i&&!this._canvas.parentNode&&i.appendChild(this._canvas),t.on("move",this.redraw,this),t.on("resize",this.redraw,this),t.on("zoom",this.redraw,this),t.on("viewreset",this.redraw,this),t.on("zoomanim",this._onZoomAnim,this),this.redraw()},onRemove:function(t){this._canvas?.parentNode&&this._canvas.parentNode.removeChild(this._canvas),t.off("move",this.redraw,this),t.off("resize",this.redraw,this),t.off("zoom",this.redraw,this),t.off("viewreset",this.redraw,this),t.off("zoomanim",this._onZoomAnim,this)},_onZoomAnim:function(t){if(!this._canvas||!this._map)return;let i=this._map.getZoomScale(t.zoom),l=this._map._getCenterOffset(t.center)._multiplyBy(-i).add(this._map._getMapPanePos());L.DomUtil.setTransform&&L.DomUtil.setTransform(this._canvas,l,i)},redraw:function(){if(!this._canvas||!this._map||!x("flights"))return;let t=this._map.getSize(),i=Math.min(window.devicePixelRatio||1,2),l=this._map.containerPointToLayerPoint([0,0]);L.DomUtil.setTransform?L.DomUtil.setTransform(this._canvas,l,1):L.DomUtil.setPosition(this._canvas,l),(this._canvas.width!==Math.round(t.x*i)||this._canvas.height!==Math.round(t.y*i))&&(this._canvas.width=Math.round(t.x*i),this._canvas.height=Math.round(t.y*i),this._canvas.style.width=`${t.x}px`,this._canvas.style.height=`${t.y}px`);let n=this._canvas.getContext("2d");if(!n)return;n.save(),n.setTransform(i,0,0,i,0,0),n.clearRect(0,0,t.x,t.y);let o=ht(),r=performance.now(),c=[],d=28;for(let g of o){let s=F.get(g.hex),p=s?W(s,r):{lat:g.lat,lon:g.lon,track:g.track||0},f=this._map.latLngToContainerPoint([p.lat,p.lon]);if(f.x<-d||f.x>t.x+d||f.y<-d||f.y>t.y+d)continue;let v=e.selectedHex===g.hex,A=Pt(g),D=qt(A),S=p.track*Math.PI/180;n.save(),n.translate(f.x,f.y),v&&(n.beginPath(),n.arc(0,0,14,0,Math.PI*2),n.strokeStyle=M("--accent-cyan"),n.lineWidth=2,n.stroke()),n.rotate(S),n.drawImage(D,-11,-11,22,22),n.restore(),c.push({ac:g,x:f.x,y:f.y,lat:p.lat,lon:p.lon})}G=c,n.restore()}})),J)}function Gt(){let t=Ut();return t?new t:null}function St(){let t=a.layerGroups.flights;t&&(y||(y=Gt()),y&&(t.hasLayer(y)||t.addLayer(y)))}function tt(t,i=null){if(!a.mapInstance||!t)return;let l=a.mapInstance,n=F.get(t.hex),o=n?W(n,performance.now()):{lat:i?.[0]??t.lat,lon:i?.[1]??t.lon};K===null&&(K=l.options.scrollWheelZoom??!0),l.options.scrollWheelZoom="center",e.followHex=t.hex,e.selectedHex=t.hex,j=!0;try{l.setView([o.lat,o.lon],l.getZoom(),{animate:!1})}finally{j=!1}Vt(t,[o.lat,o.lon]),y&&y.redraw(),h()}function _e(t){if(!t)return!1;let i=String(t).toLowerCase(),l=G.find(o=>String(o.ac?.hex||"").toLowerCase()===i);if(l)return tt(l.ac,[l.lat,l.lon]),!0;let n=(e.data||[]).find(o=>String(o?.hex||"").toLowerCase()===i);return n?(tt(n,[n.lat,n.lon]),!0):!1}function jt(){return!!e.followHex}function et(t=!0){let i=a.mapInstance,l=!!e.followHex;e.followHex=null,i&&K!==null&&(i.options.scrollWheelZoom=K,K=null),t&&w&&i?.hasLayer(w)&&i.closePopup(w),l&&(e.selectedHex=null,y&&y.redraw(),h())}function Wt(t,i=null){if(!x("flights")||!a.mapInstance||!t)return[];let l=i||a.mapInstance.latLngToContainerPoint(t);if(!l)return[];let n=324,o=[];if(G.length>0)for(let r of G){let c=r.x-l.x,d=r.y-l.y,g=c*c+d*d;g<n&&o.push({ac:r.ac,x:r.x,y:r.y,lat:r.lat,lon:r.lon,distSq:g})}else{let r=ht(),c=typeof performance<"u"?performance.now():Date.now();for(let d of r){let g=F.get(d.hex),s=g?W(g,c):{lat:d.lat,lon:d.lon};if(s.lat==null||s.lon==null)continue;let p=a.mapInstance.latLngToContainerPoint([s.lat,s.lon]),f=p.x-l.x,v=p.y-l.y,A=f*f+v*v;A<n&&o.push({ac:d,x:p.x,y:p.y,lat:s.lat,lon:s.lon,distSq:A})}}return o.sort((r,c)=>r.distSq-c.distSq),o}function Vt(t,i){!a.mapInstance||typeof L>"u"||(w||(w=L.popup({className:"flight-custom-popup",closeButton:!0,autoPan:!1})),w.setLatLng(i||[t.lat,t.lon]).setContent(Ot(t)).openOn(a.mapInstance))}function It(){if(dt(),typeof requestAnimationFrame>"u")return;let t=i=>{if(!x("flights")||typeof document<"u"&&document.hidden){N=null;return}if(i-At>=Ht&&F.size>0){if(At=i,e.followHex&&a.mapInstance&&F.has(e.followHex)){let l=F.get(e.followHex),n=W(l,performance.now());j=!0;try{a.mapInstance.setView([n.lat,n.lon],a.mapInstance.getZoom(),{animate:!1})}finally{j=!1}w&&a.mapInstance.hasLayer(w)&&w.setLatLng([n.lat,n.lon])}y&&y.redraw()}N=requestAnimationFrame(t)};N=requestAnimationFrame(t)}function dt(){N!==null&&typeof cancelAnimationFrame<"u"&&(cancelAnimationFrame(N),N=null)}function gt(){let t=Array.isArray(e.searchChips)&&e.searchChips.length>0,i=!!String(e.textFilter||"").trim(),l=!!(e.emergencyOnly||e.militaryOnly||e.airborneOnly||e.groundOnly);return t||i||l}function Yt(){if(gt())return!0;let t=typeof a.mapInstance?.getZoom=="function"?a.mapInstance.getZoom():8;return!!e.showAll&&t>=8}function Xt(){if(!Array.isArray(e.data)||e.data.length===0||!e.lastFetched)return!0;let t=e.lastFetched instanceof Date?e.lastFetched.getTime():Number(e.lastFetched);return Number.isFinite(t)?Date.now()-t>=U():!0}function C(){x("flights")&&!e.loading&&Xt()&&B()}function ft(t=Date.now()){return typeof document>"u"?"":document.hidden?"hidden":typeof document.hasFocus=="function"&&!document.hasFocus()?"unfocused":t-ct>Dt?"idle":""}function B(){if(clearTimeout(q),q=null,!x("flights")||!Yt()||e.loading)return;if(ft()){V();return}let t=_t(),i=X(I.lat,I.lon,t.lat,t.lon),l=I.at>0&&t.radius===I.radius&&t.lookup===I.lookup&&i<t.radius*.25,n=I.at+(l?U()-500:Nt)-Date.now();n>0?q=setTimeout(B,n):$()}function Jt(){typeof document>"u"||!x("flights")||(document.hidden?(T(),dt()):(ct=Date.now(),e.autoRefresh&&B(),Y(),It()),V())}function Mt(){let t=!!ft();ct=Date.now(),t&&e.autoRefresh&&B(),t&&V()}function Tt(){let t=at[e.source]||at.adsblol;return[{idle:"Paused. Move the mouse or tap to resume.",unfocused:"Paused. Click the page to resume."}[ft()]||"",`Source: ${t}, every ${U()/1e3} seconds.`,xt(e.usage,U()/1e3)].filter(Boolean).join(" ")}function V(){let t=typeof document<"u"?document.getElementById("flight-source-note"):null;t&&(t.textContent=Tt())}function Bt(){let t=document.getElementById("flight-radar-panel");if(t&&(t.style.display="flex"),St(),a.mapInstance&&!e.zoomListenerAttached&&(a.mapInstance.on("zoomend",Rt),a.mapInstance.on("moveend",Qt),e.zoomListenerAttached=!0),a.mapInstance&&!kt&&(a.mapInstance.on("dragstart",()=>et(!0)),a.mapInstance.on("popupclose",l=>{l.popup===w&&et(!1)}),kt=!0),typeof document<"u"&&!Lt){document.addEventListener("visibilitychange",Jt);for(let l of["pointerdown","pointermove","keydown","wheel"])document.addEventListener(l,Mt,{passive:!0});typeof window<"u"&&typeof window.addEventListener=="function"&&(window.addEventListener("focus",Mt),window.addEventListener("blur",V)),Lt=!0}let i=typeof a.mapInstance?.getZoom=="function"?a.mapInstance.getZoom():8;gt()?e.showAllPausedByZoom=!1:i>=8?(e.showAll=!0,e.showAllPausedByZoom=!1):(e.showAll=!1,e.showAllPausedByZoom=!0),h(),B(),Y(),It()}function Rt(){if(!a.mapInstance||!x("flights"))return;let t=a.mapInstance.getZoom();if(t<8&&e.showAll)e.showAll=!1,e.showAllPausedByZoom=!0,it("\u2708\uFE0F Show All Flights disabled (zoom is wider than level 8)","warning",3500),b();else if(t>=8&&e.showAllPausedByZoom&&!gt()){e.showAll=!0,e.showAllPausedByZoom=!1,b(),h(),C();return}h()}function Qt(){!a.mapInstance||!x("flights")||j||(Rt(),e.moveDebounceTimer&&clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=setTimeout(()=>{e.moveDebounceTimer=null,x("flights")&&(B(),Y())},400))}function te(t){e.showAllPausedByZoom=!1;let i=typeof a.mapInstance?.getZoom=="function"?a.mapInstance.getZoom():8;if(t&&i<8){e.showAll=!1,it("Cannot show all flights at zoom wider than 8. Please zoom in closer first.","warning",4e3),h();return}e.showAll=!!t,b(),h(),e.showAll&&C()}function Et(){e.showAllPausedByZoom=!1;let t=document.getElementById("flight-radar-panel");t&&(t.style.display="none"),et(!0),T(),dt(),w&&a.mapInstance&&a.mapInstance.closePopup(w);let i=a.layerGroups.flights;i&&i.clearLayers(),e.markersMap.clear(),e.error=null,st("flights"),F.clear(),G=[]}function Y(){T(),e.autoRefresh&&(e.timer=setInterval(()=>{x("flights")?B():T()},U()))}function T(){e.timer&&(clearInterval(e.timer),e.timer=null),clearTimeout(q),q=null,e.moveDebounceTimer&&(clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=null)}function ee(t){e.autoRefresh=t===void 0?!e.autoRefresh:!!t,localStorage.setItem("flight_auto_refresh",String(e.autoRefresh));let i=document.getElementById("chk-flight-panel-refresh");i&&(i.checked=e.autoRefresh);let l=document.getElementById("btn-flight-refresh-toggle");l&&l.classList.toggle("active",e.autoRefresh),e.autoRefresh&&x("flights")?Y():T(),h()}function ne(){e.settingsOpen=!e.settingsOpen,h()}function ie(t){let i=Number(t);e.radiusNm=Number.isNaN(i)?150:Math.max(25,Math.min(250,i)),localStorage.setItem("flight_radius_nm",String(e.radiusNm));let l=document.getElementById("flight-panel-radius-badge");l&&(l.textContent=`${e.radiusNm} NM`);let n=document.getElementById("btn-flight-mode-radius");n&&(n.textContent=`\u2699\uFE0F ${e.radiusNm} NM`),x("flights")&&$()}function le(){e.boxCollapsed=!e.boxCollapsed;let t=document.getElementById("flight-radar-panel");t&&(e.boxCollapsed?t.classList.add("collapsed"):t.classList.remove("collapsed")),h()}function oe(){let t=document.getElementById("flight-field-input"),i=document.getElementById("flight-multi-input");if(!i?.value.trim())return;let l=t?t.value:"callsign",o=i.value.trim().split(/[,\s]+/).map(c=>c.trim()).filter(Boolean);for(let c of o){let d=c.toUpperCase();e.searchChips.some(g=>g.field===l&&g.value===d)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:l,value:d})}i.value="",e.showAll=!1,e.showAllPausedByZoom=!1,b(),h(),o.some(c=>["callsign","reg","hex","squawk"].includes(l)&&!c.includes("*")&&!c.includes("?"))?$():C()}function ae(){let t=document.getElementById("flight-text-filter-input"),i=(t?t.value:e.textFilter).trim();if(!i)return;let l=i.split(/[,\s]+/).map(n=>n.trim()).filter(Boolean);for(let n of l){let o=n.toUpperCase();e.searchChips.some(r=>r.field==="any"&&r.value===o)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:"any",value:o})}e.textFilter="",t&&(t.value=""),e.showAll=!1,e.showAllPausedByZoom=!1,b(),h(),C()}function se(t,i){if(!i)return;let l=String(i).toUpperCase().trim();e.searchChips.some(o=>o.field===t&&o.value===l)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:t,value:l}),e.showAll=!1,e.showAllPausedByZoom=!1,b(),h(),["callsign","reg","hex","squawk"].includes(t)&&!l.includes("*")&&!l.includes("?")?$():C()}function re(t){e.searchChips=e.searchChips.filter(i=>i.id!==t),b(),h()}function ce(){e.searchChips=[],b(),h()}function de(){e.matchMode=e.matchMode==="or"?"and":"or",b(),h()}function ge(t){e.textFilter=String(t||""),e.textFilter.trim()&&(e.showAll=!1,e.showAllPausedByZoom=!1),b(),h(),e.textFilter.trim()&&C()}function fe(){e.emergencyOnly=!e.emergencyOnly,e.emergencyOnly&&(e.showAll=!1,e.showAllPausedByZoom=!1),b(),h(),e.emergencyOnly&&C()}function he(){e.militaryOnly=!e.militaryOnly,e.militaryOnly&&(e.showAll=!1,e.showAllPausedByZoom=!1),b(),h(),e.militaryOnly&&C()}function pe(){e.airborneOnly=!e.airborneOnly,e.airborneOnly&&(e.groundOnly=!1,e.showAll=!1,e.showAllPausedByZoom=!1),b(),h(),e.airborneOnly&&C()}function ue(){e.groundOnly=!e.groundOnly,e.groundOnly&&(e.airborneOnly=!1,e.showAll=!1,e.showAllPausedByZoom=!1),b(),h(),e.groundOnly&&C()}function me(t){e.sortBy=t||"callsign",b(),h()}function ye(t,i,l,n){let o=g=>g*Math.PI/180,r=o(n-i),c=Math.sin(r)*Math.cos(o(l)),d=Math.cos(o(t))*Math.sin(o(l))-Math.sin(o(t))*Math.cos(o(l))*Math.cos(r);return Q(Math.atan2(c,d)*180/Math.PI)}function ve(t){let i=performance.now(),l=new Set;for(let n of t){l.add(n.hex);let o=F.get(n.hex);if(o){let r=W(o,i),c=n.track;(c==null||c===0)&&o.rawLat!=null&&o.rawLon!=null&&X(o.rawLat,o.rawLon,n.lat,n.lon)>.05&&(c=Math.round(ye(o.rawLat,o.rawLon,n.lat,n.lon))),F.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:r.lat,startLon:r.lon,startTrack:r.track,startSpeedKts:o.ac?.speedKts??n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:c??o.targetTrack??0,updatedAtMs:i,blendEndMs:i+zt})}else F.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:n.lat,startLon:n.lon,startTrack:n.track||0,startSpeedKts:n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:n.track||0,updatedAtMs:i,blendEndMs:i})}for(let n of F.keys())l.has(n)||F.delete(n);if(e.followHex&&w&&a.mapInstance?.hasLayer(w)){let n=F.get(e.followHex)?.ac;n&&w.setContent(Ot(n))}}function xe(t){let l=F.get(t)?.ac||e.data.find(n=>n.hex===t);l&&a.mapInstance&&tt(l)}function _t(){let t=a.mapInstance.getCenter(),i=e.searchChips.filter(l=>["callsign","reg","hex","squawk"].includes(l.field)&&l.value&&!/[*?]/.test(l.value)).map(l=>`${l.field}:${encodeURIComponent(l.value)}`);return{lat:Number(t.lat.toFixed(3)),lon:Number(t.lng.toFixed(3)),radius:e.radiusNm,lookup:i.slice(0,10).join(",")}}async function $(){if(!(!a.mapInstance||!x("flights"))){e.loading=!0,h();try{let t=_t();Object.assign(I,t,{at:Date.now()});let i=`/api/flights?lat=${t.lat}&lon=${t.lon}&radius=${t.radius}`;t.lookup&&(i+=`&lookup=${t.lookup}`);let l={},n=localStorage.getItem("admin_key")||localStorage.getItem("admin_api_key")||"";n&&(l["X-Admin-Key"]=n);let o=await vt(i,{headers:l}),r=Array.isArray(o?.aircraft)?o.aircraft:[];e.error=null,st("flights"),e.data=r,e.rawCount=e.data.length,e.lastFetched=new Date;let c=o?.source||"adsblol";c!==e.source&&(e.source=c,y&&a.mapInstance?.hasLayer(y)&&a.mapInstance.removeLayer(y).addLayer(y)),e.usage=o?.usage||null,o?.refreshSeconds>0&&o.refreshSeconds!==e.refreshSeconds&&(e.refreshSeconds=o.refreshSeconds,e.timer&&Y()),ve(e.data)}catch(t){let i=t instanceof lt?t:new lt(t?.message||"Unable to reach live flights feed",{status:0,code:"NETWORK_ERROR",endpoint:"/api/flights",method:"GET",isNetworkError:!0});i.status?console.warn("Live flights API error:",i.status,i.message):console.error("Failed to query live flights:",t),e.error=i,bt("flights",{label:"Live Flights",statusText:i.status?`HTTP ${i.status}`:"API Error",severity:"error",onRetry:()=>$()})}finally{e.loading=!1,b(),h()}}}var be=256,O=new Map,H={dataRef:null,dataLength:-1,filterKey:"",result:[]};function we(t){if(O.has(t))return O.get(t);let i="^"+t.replace(/[.+^${}()|[\]\\]/g,"\\$&").replace(/\*/g,".*").replace(/\?/g,".")+"$",l=null;try{l=new RegExp(i,"i")}catch{l=null}if(O.size>=be){let n=O.keys().next().value;O.delete(n)}return O.set(t,l),l}function Fe(t){if(!Array.isArray(t)||t.length===0)return"";let i="";for(let l=0;l<t.length;l++){let n=t[l],o=n?.field==null?"":String(n.field),r=n?.value==null?"":String(n.value);i+=`${o.length}:${o}|${r.length}:${r};`}return i}function m(t,i){if(!t)return!1;if(!i||i==="*")return!0;let l=String(t).toUpperCase().trim(),n=String(i).toUpperCase().trim();if(l===n)return!0;if(n.includes("*")||n.includes("?")){let o=we(n);return o?o.test(l):l.includes(n.replace(/[*?]/g,""))}return l.includes(n)}function $t(t,i,l){if(!l)return!0;let n=String(l).trim();switch(i){case"callsign":return m(t.callsign,n);case"reg":return m(t.registration||t.reg,n);case"hex":return m(t.hex,n);case"type":return m(t.type,n)||m(t.typeDesc,n);case"airline":return m(t.airline,n)||m(t.operator,n);case"squawk":return m(t.squawk,n);case"any":return m(t.callsign,n)||m(t.hex,n)||m(t.registration||t.reg,n)||m(t.type,n)||m(t.typeDesc,n)||m(t.airline,n)||m(t.operator,n)||m(t.squawk,n);default:return m(t.callsign,n)||m(t.hex,n)}}function Ae(t){if(e.sortBy==="callsign")t.sort((i,l)=>(i.callsign||i.hex).localeCompare(l.callsign||l.hex));else if(e.sortBy==="alt_desc")t.sort((i,l)=>(l.altitude||0)-(i.altitude||0));else if(e.sortBy==="alt_asc")t.sort((i,l)=>(i.altitude||0)-(l.altitude||0));else if(e.sortBy==="speed_desc")t.sort((i,l)=>(l.speedKts||0)-(i.speedKts||0));else if(e.sortBy==="nearest"&&a.mapInstance){let i=a.mapInstance.getCenter();t.sort((l,n)=>{let o=Math.hypot(l.lat-i.lat,l.lon-i.lng),r=Math.hypot(n.lat-i.lat,n.lon-i.lng);return o-r})}}function ht(){let t=Array.isArray(e.data)?e.data:[],i=!!e.showAll,l=String(e.textFilter||"").trim(),n=!!e.emergencyOnly,o=!!e.militaryOnly,r=!!e.airborneOnly,c=!!e.groundOnly,d=e.matchMode||"or",g=Array.isArray(e.searchChips)?e.searchChips:[],s=Fe(g),p=`${i?1:0}|${n?1:0}|${o?1:0}|${r?1:0}|${c?1:0}|${d}|${l.length}:${l}|${s}`;if(H.dataRef===t&&H.dataLength===t.length&&H.filterKey===p)return H.result;let f;if(i)f=t.slice();else{let v=g.length>0,A=!!l;if(!v&&!A&&!(n||o||r||c))f=[];else{let S=d==="or";f=[];for(let R=0;R<t.length;R++){let k=t[R];if(!(n&&!k.emergency)&&!(o&&!k.military)&&!(r&&k.onGround)&&!(c&&!k.onGround)&&!(A&&!$t(k,"any",l))){if(v){let E=!S;for(let _=0;_<g.length;_++){let z=g[_],Z=$t(k,z.field,z.value);if(S){if(Z){E=!0;break}}else if(!Z){E=!1;break}}if(!E)continue}f.push(k)}}}}return H={dataRef:t,dataLength:t.length,filterKey:p,result:f},f}function Le(){let t=ht().slice();return Ae(t),t}function Pt(t){if(t.emergency)return M("--accent-red");if(t.military)return M("--accent-amber");if(t.onGround)return M("--text-muted");let i=t.altitude||0;return i<1e4?M("--accent-cyan"):i<25e3?M("--accent-blue"):M("--accent-purple")}function Ot(t){let i=t.onGround?"On Ground":t.altitude!=null?`${t.altitude.toLocaleString()} ft`:"Unknown",l=t.verticalRate!=null?t.verticalRate>100?` \u2197 +${t.verticalRate} fpm`:t.verticalRate<-100?` \u2198 ${t.verticalRate} fpm`:" \u2794 level":"",n=t.speedKts!=null?`${t.speedKts} kts (${Math.round(t.speedKts*1.15078)} mph)`:"Unknown",o=t.track!=null?`${t.track}\xB0`:"N/A",r=t.emergency?`<span style="color: var(--accent-red-light); font-weight: 700;">\u{1F6A8} ${u(t.squawk)} (EMERGENCY)</span>`:u(t.squawk||"1200"),c="";if(Array.isArray(a.currentFacilities)&&a.currentFacilities.length>0){let d=1/0,g=null;for(let s of a.currentFacilities){let p=s.lat||s.latitude,f=s.lon||s.longitude;if(p!=null&&f!=null){let v=X(t.lat,t.lon,Number(p),Number(f));v<d&&(d=v,g=s)}}g&&d<100&&(c=`
        <div style="grid-column: span 2; margin-top: 8px; padding-top: 8px; border-top: 1px dashed rgba(255,255,255,0.12); font-size: var(--font-size-xs); color: var(--text-muted);">
          \u{1F4CD} <strong>${d.toFixed(1)} mi</strong> from <span style="color: var(--accent-cyan);">${u(g.name)}</span>
        </div>
      `)}return`
    <div class="flight-popup">
      <div class="flight-popup-header">
        <div>
          <div class="flight-popup-label" style="margin-bottom: 2px;">Flight / Callsign</div>
          <div class="flight-popup-callsign">${u(t.callsign||t.hex)}</div>
        </div>
        ${t.military?'<span class="panel-badge" style="background: rgba(245, 158, 11, 0.2); color: var(--accent-amber); border-color: rgba(245, 158, 11, 0.4);">MILITARY</span>':""}
        ${t.emergency?'<span class="panel-badge" style="background: rgba(239, 68, 68, 0.25); color: var(--accent-red-light); border-color: var(--accent-red);">EMERGENCY</span>':""}
      </div>
      <div class="flight-popup-grid">
        <div>
          <div class="flight-popup-label">Airline / Operator</div>
          <div class="flight-popup-val">${u(t.operator||t.airline||"Private / Unlisted")}</div>
        </div>
        <div>
          <div class="flight-popup-label">Tail / Registration</div>
          <div class="flight-popup-val">${u(t.reg||t.registration||"N/A")}</div>
        </div>
        <div>
          <div class="flight-popup-label">Aircraft Model</div>
          <div class="flight-popup-val">${u(t.type||"Unknown")} ${t.typeDesc?`(${u(t.typeDesc)})`:""}</div>
        </div>
        <div>
          <div class="flight-popup-label">Altitude</div>
          <div class="flight-popup-val">${i}${l}</div>
        </div>
        <div>
          <div class="flight-popup-label">Ground Speed</div>
          <div class="flight-popup-val">${n}</div>
        </div>
        <div>
          <div class="flight-popup-label">Heading / Track</div>
          <div class="flight-popup-val">${o}</div>
        </div>
        <div>
          <div class="flight-popup-label">Squawk</div>
          <div class="flight-popup-val">${r}</div>
        </div>
        <div>
          <div class="flight-popup-label">ICAO Hex</div>
          <div class="flight-popup-val" style="font-family: monospace;">${u(t.hex)}</div>
        </div>
        ${c}
      </div>
      <div style="margin-top: 14px; padding-top: 6px; display: flex; gap: 8px; justify-content: flex-end;">
        <button type="button" class="btn-flight-action" data-click-action="addFlightFilterChip" data-action-arg="callsign" data-action-arg2="${u(t.callsign||t.hex)}">\u2795 Filter Only This</button>
        <a class="btn-flight-action" href="https://adsb.lol/?icao=${encodeURIComponent(t.hex)}" target="_blank" rel="noopener noreferrer">\u{1F310} ADS-B View</a>
      </div>
    </div>
  `}function b(){!a.layerGroups.flights||!a.mapInstance||!x("flights")||typeof L>"u"||(St(),y&&y.redraw())}function h(){let t=document.getElementById("flight-radar-panel");if(!t||!x("flights"))return;let l=(a.mapInstance?a.mapInstance.getZoom():8)<8,n=Le(),o=e.loading?"animation: spin 1s linear infinite; display: inline-block;":"";if(e.boxCollapsed){t.innerHTML=`
      <div class="flight-panel-header">
        <button type="button" class="btn-reset flight-panel-title flight-panel-title-btn" data-click-action="toggleFlightBoxCollapse" aria-expanded="false">
          <span class="flight-live-dot"></span>
          <span>\u2708\uFE0F LIVE FLIGHTS (${n.length}/${e.rawCount})</span>
        </button>
        <div class="flight-panel-actions">
          ${P({label:"Refresh flights",title:"Refresh Flights",className:"btn-flight-action",icon:"\u{1F504}",iconStyle:o,attrs:{"data-click-action":"fetchLiveFlights"}})}
          <button type="button" class="btn-flight-action" data-click-action="toggleFlightBoxCollapse" title="Expand Flights Panel">\u25BE Expand</button>
        </div>
      </div>
    `;return}let r=e.searchChips.map(s=>`
      <span class="flight-chip">
        <span>${s.field==="any"?"Any":u(s.field)}: <strong>${u(s.value)}</strong></span>
        <button type="button" class="btn-reset chip-remove" data-click-action="removeFlightFilterChip" data-action-arg="${u(s.id)}" title="Remove filter" aria-label="Remove filter ${u(s.value)}">\u2715</button>
      </span>
    `).join(""),c="No aircraft match active criteria.";e.loading?c="Scanning airspace...":!e.showAll&&e.searchChips.length===0&&!e.textFilter&&!e.emergencyOnly&&!e.militaryOnly&&!e.airborneOnly&&!e.groundOnly&&(c="Enter a search query or filter above to track aircraft, or toggle 'Show All Flights'.");let d=n.length>0?n.slice(0,50).map(s=>{let p=s.onGround?"GND":`${Math.round((s.altitude||0)/1e3)}k ft`,f=s.verticalRate>100?"\u2197":s.verticalRate<-100?"\u2198":"\u2794",v=Pt(s);return`
          <button type="button" class="btn-reset flight-item-row ${e.selectedHex===s.hex?"selected":""}" data-click-action="focusFlightOnMap" data-action-arg="${u(s.hex)}">
            <span class="flight-item-callsign">
              <span style="color: ${v}; font-size: 12px;">\u2708\uFE0F</span>
              <span>${u(s.callsign||s.hex)}</span>
              ${s.type?`<span class="flight-item-type">${u(s.type)}</span>`:""}
              ${s.emergency?'<span style="color: var(--accent-red-light); font-weight: 800; font-size: var(--font-size-xs);">\u{1F6A8} 7700</span>':""}
              ${s.military?'<span style="color: var(--accent-amber); font-weight: 800; font-size: var(--font-size-xs);">MIL</span>':""}
            </span>
            <span style="display: flex; align-items: center; gap: 8px;">
              <span class="flight-item-alt" style="color: ${v};">
                <span>${f}</span>
                <span>${p}</span>
              </span>
              <span class="flight-item-spd">${s.speedKts!=null?`${s.speedKts}kt`:""}</span>
            </span>
          </button>
        `}).join(""):`
      <div style="color: var(--text-dim); text-align: center; padding: 16px; font-size: var(--font-size-xs);">
        ${c}
        ${!e.showAll&&(e.searchChips.length>0||e.textFilter)?'<br><button class="btn-flight-action" style="margin-top: 6px;" data-click-action="resetFlightFilters">Reset Filters</button>':""}
      </div>
    `;if(t.querySelector(".flight-panel-body")){let s=t.querySelector(".flight-panel-count-badge");s&&(s.textContent=e.showAll?`${n.length} all / ${e.rawCount} tracked`:`${n.length} matching / ${e.rawCount} tracked`);let p=t.querySelector(".flight-refresh-spin");p&&(p.style.animation=e.loading?"spin 1s linear infinite":"none",p.style.display=e.loading?"inline-block":"");let f=document.getElementById("chk-flight-show-all"),v=document.getElementById("flight-zoom-hint");f&&(f.checked=e.showAll,f.disabled=l),v&&(v.style.display=l?"inline":"none");let A=document.getElementById("flight-search-section"),D=document.getElementById("flight-all-mode-banner");A&&(A.style.display=e.showAll?"none":"flex"),D&&(D.style.display=e.showAll?"block":"none");let S=document.getElementById("flight-settings-tray");S&&(S.style.display=e.settingsOpen?"flex":"none");let R=document.getElementById("btn-flight-settings-toggle");R&&R.classList.toggle("active",e.settingsOpen);let k=document.getElementById("btn-flight-mode-radius");k&&(k.textContent=`\u2699\uFE0F ${e.radiusNm} NM`,k.classList.toggle("active",e.settingsOpen));let E=document.getElementById("btn-flight-refresh-toggle");E&&E.classList.toggle("active",e.autoRefresh);let _=document.getElementById("flight-panel-radius-slider");_&&(_.value=e.radiusNm);let z=document.getElementById("flight-panel-radius-badge");z&&(z.textContent=`${e.radiusNm} NM`);let Z=document.getElementById("chk-flight-panel-refresh");Z&&(Z.checked=e.autoRefresh),V();let pt=t.querySelector(".flight-match-mode-btn");pt&&(pt.textContent=e.matchMode==="or"?"Match: ANY (OR)":"Match: ALL (AND)");let ut=document.getElementById("flight-chips-list");ut&&(ut.innerHTML=r);let mt=document.getElementById("flight-chips-clear-btn");mt&&(mt.style.display=e.searchChips.length>0?"inline":"none");let nt=t.querySelector(".flight-table-container");nt&&(e.error?ot(nt,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>$()}):nt.innerHTML=d),t.querySelector("#pill-flight-emergency")?.classList.toggle("active",e.emergencyOnly),t.querySelector("#pill-flight-military")?.classList.toggle("active",e.militaryOnly),t.querySelector("#pill-flight-airborne")?.classList.toggle("active",e.airborneOnly),t.querySelector("#pill-flight-ground")?.classList.toggle("active",e.groundOnly);return}if(t.innerHTML=`
    <!-- Header -->
    <div class="flight-panel-header">
      <button type="button" class="btn-reset flight-panel-title flight-panel-title-btn" data-click-action="toggleFlightBoxCollapse" aria-expanded="true">
        <span class="flight-live-dot"></span>
        <span>LIVE FLIGHT RADAR</span>
        <span class="panel-badge flight-panel-count-badge" style="background: rgba(56, 189, 248, 0.15); color: var(--accent-cyan); border-color: rgba(56, 189, 248, 0.35);">
          ${e.showAll?`${n.length} all / ${e.rawCount} tracked`:`${n.length} matching / ${e.rawCount} tracked`}
        </span>
      </button>
      <div class="flight-panel-actions">
        ${P({label:"Refresh flights",title:"Refresh Now",className:"btn-flight-action",icon:"\u{1F504}",iconClassName:"flight-refresh-spin",iconStyle:o,attrs:{"data-click-action":"fetchLiveFlights"}})}
        <button type="button" class="btn-flight-action ${e.autoRefresh?"active":""}" id="btn-flight-refresh-toggle" data-click-action="toggleFlightAutoRefresh" title="Turn automatic refresh on or off">
          \u23F1\uFE0F Auto
        </button>
        ${P({id:"btn-flight-settings-toggle",label:"Flight options and coverage radius",title:"Flight Options & Coverage Radius",className:`btn-flight-action ${e.settingsOpen?"active":""}`.trim(),icon:"\u2699\uFE0F",attrs:{"data-click-action":"toggleFlightSettingsTray"}})}
        ${P({label:"Minimize flights panel",title:"Minimize Panel",className:"btn-flight-action",icon:"\u2796",attrs:{"data-click-action":"toggleFlightBoxCollapse"}})}
        ${P({label:"Disable flights layer",title:"Disable Flights Layer",className:"btn-flight-action",icon:"\u2715",attrs:{"data-click-action":"toggleMapLayer","data-action-arg":"flights","data-action-arg2":"false"}})}
      </div>
    </div>

    <!-- Body -->
    <div class="flight-panel-body">
      <div class="flight-mode-bar" style="background: rgba(15, 23, 42, 0.6); padding: 7px 10px; border-radius: 6px; border: 1px solid rgba(148, 163, 184, 0.15); margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between; gap: 8px;">
        <label style="display: flex; align-items: center; gap: 7px; cursor: ${l?"not-allowed":"pointer"}; font-size: var(--font-size-xs); font-weight: 700; color: var(--text-main); user-select: none;">
          <input type="checkbox" id="chk-flight-show-all" ${e.showAll?"checked":""} ${l?"disabled":""} data-change-action="toggleFlightShowAll" style="cursor: pointer; width: 15px; height: 15px; accent-color: var(--accent-cyan);">
          <span>\u{1F310} Show All Flights</span>
        </label>
        <div style="display: flex; align-items: center; gap: 6px;">
          <span id="flight-zoom-hint" style="font-size: var(--font-size-xs); color: var(--accent-amber); display: ${l?"inline":"none"}; font-weight: 600;" title="Zoom into level 8 or closer to view all flights">
            \u26A0\uFE0F Zoom in to level 8+
          </span>
          <button type="button" class="btn-flight-action ${e.settingsOpen?"active":""}" id="btn-flight-mode-radius" data-click-action="toggleFlightSettingsTray" title="Configure coverage radius and display settings" style="padding: 2px 6px; font-size: var(--font-size-xs);">
            \u2699\uFE0F ${e.radiusNm} NM
          </button>
        </div>
      </div>

      <div id="flight-settings-tray" style="display: ${e.settingsOpen?"flex":"none"}; flex-direction: column; gap: 9px; background: rgba(8, 14, 26, 0.9); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 6px; padding: 10px 12px; margin-bottom: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.08);">
          <span style="font-size: var(--font-size-xs); font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px;">\u2699\uFE0F Flight Layer Settings</span>
          <button type="button" class="btn-reset flight-settings-close-btn" data-click-action="toggleFlightSettingsTray">\u2715 Close</button>
        </div>
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-slate-light);">Coverage Radius:</span>
            <span id="flight-panel-radius-badge" class="panel-badge" style="background: rgba(56, 189, 248, 0.15); color: var(--accent-cyan);">${e.radiusNm} NM</span>
          </div>
          <input type="range" id="flight-panel-radius-slider" aria-label="Flight coverage radius" min="25" max="250" step="25" value="${e.radiusNm}" data-input-action="setFlightRadius" class="mini-slider" style="width: 100%; accent-color: var(--accent-cyan);">
          <div style="display: flex; justify-content: space-between; font-size: var(--font-size-xs); color: var(--text-dim); margin-top: 2px;">
            <span>25 NM (Local)</span>
            <span>150 NM (Standard)</span>
            <span>250 NM (Max)</span>
          </div>
        </div>
        <div style="display: flex; align-items: center; justify-content: space-between; padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.06);">
          <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-light);">Refresh automatically</span>
          ${yt({id:"chk-flight-panel-refresh",label:"Refresh flights automatically",checked:!!e.autoRefresh,attrs:{"data-change-action":"toggleFlightAutoRefreshChecked"}})}
        </div>
        <p id="flight-source-note" style="margin: 0; font-size: var(--font-size-xs); line-height: 1.4; color: var(--text-muted);">${u(Tt())}</p>
      </div>

      <div id="flight-all-mode-banner" style="display: ${e.showAll?"block":"none"}; padding: 6px 10px; border-radius: 6px; background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.3); font-size: var(--font-size-xs); color: var(--accent-cyan); margin-bottom: 8px;">
        <span>\u{1F310} <strong>Show All Active:</strong> Displaying all flights in viewport. Uncheck above to search or filter specific flights.</span>
      </div>

      <div id="flight-search-section" style="display: ${e.showAll?"none":"flex"}; flex-direction: column; gap: 8px;">
        <div class="flight-add-bar">
          <select id="flight-field-input" class="flight-field-select" aria-label="Flight search field">
            <option value="callsign">Flight / Callsign</option>
            <option value="any">Any Field / Text</option>
            <option value="reg">Tail / Reg</option>
            <option value="type">Type (e.g. B738, *73*)</option>
            <option value="airline">Airline (e.g. AAL, DAL*)</option>
            <option value="hex">ICAO Hex</option>
            <option value="squawk">Squawk (e.g. 7700)</option>
          </select>
          <input type="text" id="flight-multi-input" class="flight-search-input" aria-label="Search flights" placeholder="Search (supports * wildcard, e.g. AA*, *738*)..." data-keydown-action="flightMultiInputKeydown">
          <button type="button" class="btn-flight-add" data-click-action="addFlightFilterFromInput">+ Add</button>
        </div>

        <div class="flight-chips-container" id="flight-chips-container">
          <button type="button" class="flight-match-mode-btn" data-click-action="toggleFlightMatchMode" title="Toggle OR vs AND logic">
            ${e.matchMode==="or"?"Match: ANY (OR)":"Match: ALL (AND)"}
          </button>
          <span id="flight-chips-list" style="display: inline-flex; flex-wrap: wrap; gap: 4px;">${r}</span>
          <button type="button" id="flight-chips-clear-btn" class="btn-link-reset flight-chips-clear" data-click-action="clearAllFlightChips" style="display: ${e.searchChips.length>0?"inline":"none"};">Clear All</button>
        </div>

        <div class="flight-controls-row">
          <div style="display: flex; flex: 1; gap: 4px;">
            <input type="text" id="flight-text-filter-input" class="flight-search-input" aria-label="Filter flights by text" placeholder="Filter any text (* wildcard supported)..." value="${u(e.textFilter)}" data-input-action="setFlightTextFilter" data-keydown-action="flightTextFilterKeydown">
            <button type="button" class="btn-flight-add" data-click-action="addFlightTextFilterAsChip" title="Add as active filter chip">+ Add</button>
          </div>
          <select class="flight-sort-select" aria-label="Sort flights" data-change-action="setFlightSort">
            <option value="callsign" ${e.sortBy==="callsign"?"selected":""}>Sort: Callsign</option>
            <option value="alt_desc" ${e.sortBy==="alt_desc"?"selected":""}>Sort: Alt (High-Low)</option>
            <option value="alt_asc" ${e.sortBy==="alt_asc"?"selected":""}>Sort: Alt (Low-High)</option>
            <option value="speed_desc" ${e.sortBy==="speed_desc"?"selected":""}>Sort: Speed</option>
            <option value="nearest" ${e.sortBy==="nearest"?"selected":""}>Sort: Nearest Center</option>
          </select>
        </div>

        <div class="flight-controls-row" style="gap: 4px;">
          <button id="pill-flight-emergency" class="flight-filter-pill ${e.emergencyOnly?"active emergency":""}" data-click-action="toggleFlightEmergencyFilter">\u{1F6A8} Emergency</button>
          <button id="pill-flight-military" class="flight-filter-pill ${e.militaryOnly?"active":""}" data-click-action="toggleFlightMilitaryFilter">\u{1F396}\uFE0F Military</button>
          <button id="pill-flight-airborne" class="flight-filter-pill ${e.airborneOnly?"active":""}" data-click-action="toggleFlightAirborneFilter">\u{1F6EB} Airborne</button>
          <button id="pill-flight-ground" class="flight-filter-pill ${e.groundOnly?"active":""}" data-click-action="toggleFlightGroundFilter">\u{1F6EC} Ground</button>
        </div>
      </div>

      <div class="flight-table-container">
        ${d}
      </div>
    </div>
  `,e.error){let s=t.querySelector(".flight-table-container");s&&ot(s,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>$()})}}wt({enableFlightTrackingLayer:Bt,disableFlightTrackingLayer:Et,stopFlightRefresh:T,findIntersectingFlights:Wt,startFollowingFlight:tt,stopFollowingFlight:et,isFollowingFlight:jt});typeof window<"u"&&(window.enableFlightTrackingLayer=Bt,window.disableFlightTrackingLayer=Et,window.toggleFlightShowAll=te,window.stopFlightRefresh=T,window.toggleFlightAutoRefresh=ee,window.toggleFlightSettingsTray=ne,window.setFlightRadius=ie,window.toggleFlightBoxCollapse=le,window.addFlightFilterFromInput=oe,window.addFlightTextFilterAsChip=ae,window.addFlightFilterChip=se,window.removeFlightFilterChip=re,window.clearAllFlightChips=ce,window.toggleFlightMatchMode=de,window.setFlightTextFilter=ge,window.toggleFlightEmergencyFilter=fe,window.toggleFlightMilitaryFilter=he,window.toggleFlightAirborneFilter=pe,window.toggleFlightGroundFilter=ue,window.setFlightSort=me,window.focusFlightOnMap=xe,window.fetchLiveFlights=$);export{se as addFlightFilterChip,oe as addFlightFilterFromInput,ae as addFlightTextFilterAsChip,Ae as applyFlightSorting,Ot as buildFlightPopupContent,ce as clearAllFlightChips,Gt as createFlightCanvasLayer,Et as disableFlightTrackingLayer,Bt as enableFlightTrackingLayer,$ as fetchLiveFlights,Wt as findIntersectingFlights,ft as flightPauseReason,Tt as flightSourceNote,xe as focusFlightOnMap,Pt as getAltitudeColor,Le as getFilteredAndSortedFlights,ht as getFilteredFlights,jt as isFollowingFlight,$t as matchAircraftField,m as matchWildcard,Qt as onFlightMapMoveEnd,Rt as onFlightMapZoomChange,re as removeFlightFilterChip,b as renderFlightMarkers,ie as setFlightRadius,me as setFlightSort,ge as setFlightTextFilter,Yt as shouldPollLiveFlights,Y as startFlightRefresh,tt as startFollowingFlight,_e as startFollowingFlightByHex,T as stopFlightRefresh,et as stopFollowingFlight,pe as toggleFlightAirborneFilter,ee as toggleFlightAutoRefresh,le as toggleFlightBoxCollapse,fe as toggleFlightEmergencyFilter,ue as toggleFlightGroundFilter,de as toggleFlightMatchMode,he as toggleFlightMilitaryFilter,ne as toggleFlightSettingsTray,te as toggleFlightShowAll,h as updateFlightPanelUI};
