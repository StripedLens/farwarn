// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{A as b,f as wt,g as rt,ra as Ft}from"./chunk-FFYKTDS7.js";import{a as vt,b as O}from"./chunk-CSEHKK6U.js";import{a as st,b as bt}from"./chunk-NNJYPGJY.js";import"./chunk-LJJZ6HJN.js";import"./chunk-UPQL7ZGN.js";import{a as at}from"./chunk-JJ533L3R.js";import{H as m,J as lt,N as J,a,e as f,j as M,la as ot,na as xt}from"./chunk-LVMS2AAU.js";var e=a.flights,G=()=>(e.refreshSeconds||30)*1e3,Dt=5e3,zt=600*1e3,Ht=4e3,Zt=90,qt=33,At={adsblol:'Flights: <a href="https://www.adsb.lol/" target="_blank" rel="noopener">adsb.lol</a> (<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL</a>)',flyitaly:'Flight data: <a href="https://flyitalyadsb.com" target="_blank" rel="noopener">FlyItalyADSB (flyitalyadsb.com)</a>, CC BY-SA 4.0'},T={at:0,lat:0,lon:0,radius:0,lookup:""},U=null,dt=Date.now(),A=new Map,ct=new Map,v=null,F=null,D=null,$t=0,j=[],Lt=!1,kt=!1,W=!1,K=null;function Ut(t){let i=t||M("--accent-cyan");if(ct.has(i))return ct.get(i);let l=64,n=document.createElement("canvas");n.width=l,n.height=l;let o=n.getContext("2d");return o&&(o.translate(l/2,l/2),o.scale(2.4,2.4),o.fillStyle=i,o.strokeStyle="rgba(2, 6, 23, 0.9)",o.lineWidth=1.2,o.lineJoin="round",o.beginPath(),o.moveTo(0,-11.5),o.lineTo(1.8,-5),o.lineTo(10.5,1.5),o.lineTo(10.5,3.6),o.lineTo(1.8,1.2),o.lineTo(1.4,6.8),o.lineTo(4.4,9.2),o.lineTo(4.4,10.6),o.lineTo(0,9.2),o.lineTo(-4.4,10.6),o.lineTo(-4.4,9.2),o.lineTo(-1.4,6.8),o.lineTo(-1.8,1.2),o.lineTo(-10.5,3.6),o.lineTo(-10.5,1.5),o.lineTo(-1.8,-5),o.closePath(),o.fill(),o.stroke()),ct.set(i,n),n}function tt(t){return(t%360+360)%360}function Kt(t,i,l){let n=tt(i)-tt(t);return n>180&&(n-=360),n<-180&&(n+=360),tt(t+n*l)}function Ct(t,i,l,n,o){if(!l||l<5||n==null||Number.isNaN(Number(n))||o<=0)return{lat:t,lon:i};let r=Math.min(Zt,o),d=l*1.15078*r/3600,g=n*Math.PI/180,s=Math.max(.2,Math.cos(t*Math.PI/180));return{lat:t+d*Math.cos(g)/69,lon:i+d*Math.sin(g)/(69.172*s)}}function V(t,i){let l=Math.max(0,(i-t.updatedAtMs)/1e3),n=Ct(t.targetLat,t.targetLon,t.ac.speedKts,t.targetTrack,l);if(i>=t.blendEndMs||t.blendEndMs<=t.updatedAtMs)return{lat:n.lat,lon:n.lon,track:t.targetTrack};let o=Math.max(0,Math.min(1,(i-t.updatedAtMs)/(t.blendEndMs-t.updatedAtMs))),r=o<.5?2*o*o:1-(-2*o+2)**2/2,c=Ct(t.startLat,t.startLon,t.startSpeedKts??t.ac.speedKts,t.startTrack,l);return{lat:c.lat+(n.lat-c.lat)*r,lon:c.lon+(n.lon-c.lon)*r,track:Kt(t.startTrack,t.targetTrack,r)}}var Q=null;function Gt(){return Q||(typeof L<"u"&&L.Layer&&(Q=L.Layer.extend({getAttribution:()=>At[e.source]||At.adsblol,onAdd:function(t){this._map=t,this._canvas||(this._canvas=L.DomUtil.create("canvas","leaflet-flight-canvas-layer leaflet-zoom-animated"),this._canvas.style.position="absolute",this._canvas.style.top="0",this._canvas.style.left="0",this._canvas.style.pointerEvents="none");let i=typeof t.getPane=="function"?t.getPane("flightsPane"):null;!i&&typeof t.createPane=="function"&&(i=t.createPane("flightsPane"),i.style.zIndex="470",i.style.pointerEvents="none"),!i&&typeof t.getPane=="function"&&(i=t.getPane("overlayPane")),i&&!this._canvas.parentNode&&i.appendChild(this._canvas),t.on("move",this.redraw,this),t.on("resize",this.redraw,this),t.on("zoom",this.redraw,this),t.on("viewreset",this.redraw,this),t.on("zoomanim",this._onZoomAnim,this),this.redraw()},onRemove:function(t){this._canvas?.parentNode&&this._canvas.parentNode.removeChild(this._canvas),t.off("move",this.redraw,this),t.off("resize",this.redraw,this),t.off("zoom",this.redraw,this),t.off("viewreset",this.redraw,this),t.off("zoomanim",this._onZoomAnim,this)},_onZoomAnim:function(t){if(!this._canvas||!this._map)return;let i=this._map.getZoomScale(t.zoom),l=this._map._getCenterOffset(t.center)._multiplyBy(-i).add(this._map._getMapPanePos());L.DomUtil.setTransform&&L.DomUtil.setTransform(this._canvas,l,i)},redraw:function(){if(!this._canvas||!this._map||!b("flights"))return;let t=this._map.getSize(),i=Math.min(window.devicePixelRatio||1,2),l=this._map.containerPointToLayerPoint([0,0]);L.DomUtil.setTransform?L.DomUtil.setTransform(this._canvas,l,1):L.DomUtil.setPosition(this._canvas,l),(this._canvas.width!==Math.round(t.x*i)||this._canvas.height!==Math.round(t.y*i))&&(this._canvas.width=Math.round(t.x*i),this._canvas.height=Math.round(t.y*i),this._canvas.style.width=`${t.x}px`,this._canvas.style.height=`${t.y}px`);let n=this._canvas.getContext("2d");if(!n)return;n.save(),n.setTransform(i,0,0,i,0,0),n.clearRect(0,0,t.x,t.y);let o=pt(),r=performance.now(),c=[],d=28;for(let g of o){let s=A.get(g.hex),u=s?V(s,r):{lat:g.lat,lon:g.lon,track:g.track||0},h=this._map.latLngToContainerPoint([u.lat,u.lon]);if(h.x<-d||h.x>t.x+d||h.y<-d||h.y>t.y+d)continue;let x=e.selectedHex===g.hex,$=Ot(g),z=Ut($),I=u.track*Math.PI/180;n.save(),n.translate(h.x,h.y),x&&(n.beginPath(),n.arc(0,0,14,0,Math.PI*2),n.strokeStyle=M("--accent-cyan"),n.lineWidth=2,n.stroke()),n.rotate(I),n.drawImage(z,-11,-11,22,22),n.restore(),c.push({ac:g,x:h.x,y:h.y,lat:u.lat,lon:u.lon})}j=c,n.restore()}})),Q)}function jt(){let t=Gt();return t?new t:null}function It(){let t=a.layerGroups.flights;t&&(v||(v=jt()),v&&(t.hasLayer(v)||t.addLayer(v)))}function et(t,i=null){if(!a.mapInstance||!t)return;let l=a.mapInstance,n=A.get(t.hex),o=n?V(n,performance.now()):{lat:i?.[0]??t.lat,lon:i?.[1]??t.lon};K===null&&(K=l.options.scrollWheelZoom??!0),l.options.scrollWheelZoom="center",e.followHex=t.hex,e.selectedHex=t.hex,W=!0;try{l.setView([o.lat,o.lon],l.getZoom(),{animate:!1})}finally{W=!1}Yt(t,[o.lat,o.lon]),v&&v.redraw(),p()}function Oe(t){if(!t)return!1;let i=String(t).toLowerCase(),l=j.find(o=>String(o.ac?.hex||"").toLowerCase()===i);if(l)return et(l.ac,[l.lat,l.lon]),!0;let n=(e.data||[]).find(o=>String(o?.hex||"").toLowerCase()===i);return n?(et(n,[n.lat,n.lon]),!0):!1}function Wt(){return!!e.followHex}function nt(t=!0){let i=a.mapInstance,l=!!e.followHex;e.followHex=null,i&&K!==null&&(i.options.scrollWheelZoom=K,K=null),t&&F&&i?.hasLayer(F)&&i.closePopup(F),l&&(e.selectedHex=null,v&&v.redraw(),p())}function Vt(t,i=null){if(!b("flights")||!a.mapInstance||!t)return[];let l=i||a.mapInstance.latLngToContainerPoint(t);if(!l)return[];let n=324,o=[];if(j.length>0)for(let r of j){let c=r.x-l.x,d=r.y-l.y,g=c*c+d*d;g<n&&o.push({ac:r.ac,x:r.x,y:r.y,lat:r.lat,lon:r.lon,distSq:g})}else{let r=pt(),c=typeof performance<"u"?performance.now():Date.now();for(let d of r){let g=A.get(d.hex),s=g?V(g,c):{lat:d.lat,lon:d.lon};if(s.lat==null||s.lon==null)continue;let u=a.mapInstance.latLngToContainerPoint([s.lat,s.lon]),h=u.x-l.x,x=u.y-l.y,$=h*h+x*x;$<n&&o.push({ac:d,x:u.x,y:u.y,lat:s.lat,lon:s.lon,distSq:$})}}return o.sort((r,c)=>r.distSq-c.distSq),o}function Yt(t,i){!a.mapInstance||typeof L>"u"||(F||(F=L.popup({className:"flight-custom-popup",closeButton:!0,autoPan:!1})),F.setLatLng(i||[t.lat,t.lon]).setContent(Nt(t)).openOn(a.mapInstance))}function Tt(){if(gt(),typeof requestAnimationFrame>"u")return;let t=i=>{if(!b("flights")||typeof document<"u"&&document.hidden){D=null;return}if(i-$t>=qt&&A.size>0){if($t=i,e.followHex&&a.mapInstance&&A.has(e.followHex)){let l=A.get(e.followHex),n=V(l,performance.now());W=!0;try{a.mapInstance.setView([n.lat,n.lon],a.mapInstance.getZoom(),{animate:!1})}finally{W=!1}F&&a.mapInstance.hasLayer(F)&&F.setLatLng([n.lat,n.lon])}v&&v.redraw()}D=requestAnimationFrame(t)};D=requestAnimationFrame(t)}function gt(){D!==null&&typeof cancelAnimationFrame<"u"&&(cancelAnimationFrame(D),D=null)}function ft(){let t=Array.isArray(e.searchChips)&&e.searchChips.length>0,i=!!String(e.textFilter||"").trim(),l=!!(e.emergencyOnly||e.militaryOnly||e.airborneOnly||e.groundOnly);return t||i||l}function Xt(){if(ft())return!0;let t=typeof a.mapInstance?.getZoom=="function"?a.mapInstance.getZoom():8;return!!e.showAll&&t>=8}function Jt(){if(!Array.isArray(e.data)||e.data.length===0||!e.lastFetched)return!0;let t=e.lastFetched instanceof Date?e.lastFetched.getTime():Number(e.lastFetched);return Number.isFinite(t)?Date.now()-t>=G():!0}function C(){b("flights")&&!e.loading&&Jt()&&R()}function ht(t=Date.now()){return typeof document>"u"?"":document.hidden?"hidden":typeof document.hasFocus=="function"&&!document.hasFocus()?"unfocused":t-dt>zt?"idle":""}function R(){if(clearTimeout(U),U=null,!b("flights")||!Xt()||e.loading)return;if(ht()){Y();return}let t=Pt(),i=J(T.lat,T.lon,t.lat,t.lon),l=T.at>0&&t.radius===T.radius&&t.lookup===T.lookup&&i<t.radius*.25,n=T.at+(l?G()-500:Dt)-Date.now();n>0?U=setTimeout(R,n):S()}function Qt(){typeof document>"u"||!b("flights")||(document.hidden?(B(),gt()):(dt=Date.now(),e.autoRefresh&&R(),X(),Tt()),Y())}function Mt(){let t=!!ht();dt=Date.now(),t&&e.autoRefresh&&R(),t&&Y()}function Bt(){let t=st[e.source]||st.adsblol;return[{idle:"Paused. Move the mouse or tap to resume.",unfocused:"Paused. Click the page to resume."}[ht()]||"",`Source: ${t}, every ${G()/1e3} seconds.`,bt(e.usage,G()/1e3)].filter(Boolean).join(" ")}function Y(){let t=typeof document<"u"?document.getElementById("flight-source-note"):null;t&&(t.textContent=Bt())}function Rt(){let t=document.getElementById("flight-radar-panel");if(t&&(t.style.display="flex"),It(),a.mapInstance&&!e.zoomListenerAttached&&(a.mapInstance.on("zoomend",Et),a.mapInstance.on("moveend",te),e.zoomListenerAttached=!0),a.mapInstance&&!kt&&(a.mapInstance.on("dragstart",()=>nt(!0)),a.mapInstance.on("popupclose",l=>{l.popup===F&&nt(!1)}),kt=!0),typeof document<"u"&&!Lt){document.addEventListener("visibilitychange",Qt);for(let l of["pointerdown","pointermove","keydown","wheel"])document.addEventListener(l,Mt,{passive:!0});typeof window<"u"&&typeof window.addEventListener=="function"&&(window.addEventListener("focus",Mt),window.addEventListener("blur",Y)),Lt=!0}let i=typeof a.mapInstance?.getZoom=="function"?a.mapInstance.getZoom():8;ft()?e.showAllPausedByZoom=!1:i>=8?(e.showAll=!0,e.showAllPausedByZoom=!1):(e.showAll=!1,e.showAllPausedByZoom=!0),p(),R(),X(),Tt()}function Et(){if(!a.mapInstance||!b("flights"))return;let t=a.mapInstance.getZoom();if(t<8&&e.showAll)e.showAll=!1,e.showAllPausedByZoom=!0,lt("Show All Flights disabled (zoom is wider than level 8)","warning",3500),w();else if(t>=8&&e.showAllPausedByZoom&&!ft()){e.showAll=!0,e.showAllPausedByZoom=!1,w(),p(),C();return}p()}function te(){!a.mapInstance||!b("flights")||W||(Et(),e.moveDebounceTimer&&clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=setTimeout(()=>{e.moveDebounceTimer=null,b("flights")&&(R(),X())},400))}function ee(t){e.showAllPausedByZoom=!1;let i=typeof a.mapInstance?.getZoom=="function"?a.mapInstance.getZoom():8;if(t&&i<8){e.showAll=!1,lt("Cannot show all flights at zoom wider than 8. Please zoom in closer first.","warning",4e3),p();return}e.showAll=!!t,w(),p(),e.showAll&&C()}function _t(){e.showAllPausedByZoom=!1;let t=document.getElementById("flight-radar-panel");t&&(t.style.display="none"),nt(!0),B(),gt(),F&&a.mapInstance&&a.mapInstance.closePopup(F);let i=a.layerGroups.flights;i&&i.clearLayers(),e.markersMap.clear(),e.error=null,rt("flights"),A.clear(),j=[]}function X(){B(),e.autoRefresh&&(e.timer=setInterval(()=>{b("flights")?R():B()},G()))}function B(){e.timer&&(clearInterval(e.timer),e.timer=null),clearTimeout(U),U=null,e.moveDebounceTimer&&(clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=null)}function ne(t){e.autoRefresh=t===void 0?!e.autoRefresh:!!t,localStorage.setItem("flight_auto_refresh",String(e.autoRefresh));let i=document.getElementById("chk-flight-panel-refresh");i&&(i.checked=e.autoRefresh);let l=document.getElementById("btn-flight-refresh-toggle");l&&l.classList.toggle("active",e.autoRefresh),e.autoRefresh&&b("flights")?X():B(),p()}function ie(){e.settingsOpen=!e.settingsOpen,p()}function le(t){let i=Number(t);e.radiusNm=Number.isNaN(i)?150:Math.max(25,Math.min(250,i)),localStorage.setItem("flight_radius_nm",String(e.radiusNm));let l=document.getElementById("flight-panel-radius-badge");l&&(l.textContent=`${e.radiusNm} NM`);let n=document.getElementById("btn-flight-mode-radius");n&&(n.innerHTML=`${f("settings",12)} ${e.radiusNm} NM`),b("flights")&&S()}function oe(){e.boxCollapsed=!e.boxCollapsed;let t=document.getElementById("flight-radar-panel");t&&(e.boxCollapsed?t.classList.add("collapsed"):t.classList.remove("collapsed")),p()}function ae(){let t=document.getElementById("flight-field-input"),i=document.getElementById("flight-multi-input");if(!i?.value.trim())return;let l=t?t.value:"callsign",o=i.value.trim().split(/[,\s]+/).map(c=>c.trim()).filter(Boolean);for(let c of o){let d=c.toUpperCase();e.searchChips.some(g=>g.field===l&&g.value===d)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:l,value:d})}i.value="",e.showAll=!1,e.showAllPausedByZoom=!1,w(),p(),o.some(c=>["callsign","reg","hex","squawk"].includes(l)&&!c.includes("*")&&!c.includes("?"))?S():C()}function se(){let t=document.getElementById("flight-text-filter-input"),i=(t?t.value:e.textFilter).trim();if(!i)return;let l=i.split(/[,\s]+/).map(n=>n.trim()).filter(Boolean);for(let n of l){let o=n.toUpperCase();e.searchChips.some(r=>r.field==="any"&&r.value===o)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:"any",value:o})}e.textFilter="",t&&(t.value=""),e.showAll=!1,e.showAllPausedByZoom=!1,w(),p(),C()}function re(t,i){if(!i)return;let l=String(i).toUpperCase().trim();e.searchChips.some(o=>o.field===t&&o.value===l)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:t,value:l}),e.showAll=!1,e.showAllPausedByZoom=!1,w(),p(),["callsign","reg","hex","squawk"].includes(t)&&!l.includes("*")&&!l.includes("?")?S():C()}function ce(t){e.searchChips=e.searchChips.filter(i=>i.id!==t),w(),p()}function de(){e.searchChips=[],w(),p()}function ge(){e.matchMode=e.matchMode==="or"?"and":"or",w(),p()}function fe(t){e.textFilter=String(t||""),e.textFilter.trim()&&(e.showAll=!1,e.showAllPausedByZoom=!1),w(),p(),e.textFilter.trim()&&C()}function he(){e.emergencyOnly=!e.emergencyOnly,e.emergencyOnly&&(e.showAll=!1,e.showAllPausedByZoom=!1),w(),p(),e.emergencyOnly&&C()}function pe(){e.militaryOnly=!e.militaryOnly,e.militaryOnly&&(e.showAll=!1,e.showAllPausedByZoom=!1),w(),p(),e.militaryOnly&&C()}function ue(){e.airborneOnly=!e.airborneOnly,e.airborneOnly&&(e.groundOnly=!1,e.showAll=!1,e.showAllPausedByZoom=!1),w(),p(),e.airborneOnly&&C()}function me(){e.groundOnly=!e.groundOnly,e.groundOnly&&(e.airborneOnly=!1,e.showAll=!1,e.showAllPausedByZoom=!1),w(),p(),e.groundOnly&&C()}function ye(t){e.sortBy=t||"callsign",w(),p()}function ve(t,i,l,n){let o=g=>g*Math.PI/180,r=o(n-i),c=Math.sin(r)*Math.cos(o(l)),d=Math.cos(o(t))*Math.sin(o(l))-Math.sin(o(t))*Math.cos(o(l))*Math.cos(r);return tt(Math.atan2(c,d)*180/Math.PI)}function xe(t){let i=performance.now(),l=new Set;for(let n of t){l.add(n.hex);let o=A.get(n.hex);if(o){let r=V(o,i),c=n.track;(c==null||c===0)&&o.rawLat!=null&&o.rawLon!=null&&J(o.rawLat,o.rawLon,n.lat,n.lon)>.05&&(c=Math.round(ve(o.rawLat,o.rawLon,n.lat,n.lon))),A.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:r.lat,startLon:r.lon,startTrack:r.track,startSpeedKts:o.ac?.speedKts??n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:c??o.targetTrack??0,updatedAtMs:i,blendEndMs:i+Ht})}else A.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:n.lat,startLon:n.lon,startTrack:n.track||0,startSpeedKts:n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:n.track||0,updatedAtMs:i,blendEndMs:i})}for(let n of A.keys())l.has(n)||A.delete(n);if(e.followHex&&F&&a.mapInstance?.hasLayer(F)){let n=A.get(e.followHex)?.ac;n&&F.setContent(Nt(n))}}function be(t){let l=A.get(t)?.ac||e.data.find(n=>n.hex===t);l&&a.mapInstance&&et(l)}function Pt(){let t=a.mapInstance.getCenter(),i=e.searchChips.filter(l=>["callsign","reg","hex","squawk"].includes(l.field)&&l.value&&!/[*?]/.test(l.value)).map(l=>`${l.field}:${encodeURIComponent(l.value)}`);return{lat:Number(t.lat.toFixed(3)),lon:Number(t.lng.toFixed(3)),radius:e.radiusNm,lookup:i.slice(0,10).join(",")}}async function S(){if(!(!a.mapInstance||!b("flights"))){e.loading=!0,p();try{let t=Pt();Object.assign(T,t,{at:Date.now()});let i=`/api/flights?lat=${t.lat}&lon=${t.lon}&radius=${t.radius}`;t.lookup&&(i+=`&lookup=${t.lookup}`);let l={},n=localStorage.getItem("admin_key")||localStorage.getItem("admin_api_key")||"";n&&(l["X-Admin-Key"]=n);let o=await xt(i,{headers:l}),r=Array.isArray(o?.aircraft)?o.aircraft:[];e.error=null,rt("flights"),e.data=r,e.rawCount=e.data.length,e.lastFetched=new Date;let c=o?.source||"adsblol";c!==e.source&&(e.source=c,v&&a.mapInstance?.hasLayer(v)&&a.mapInstance.removeLayer(v).addLayer(v)),e.usage=o?.usage||null,o?.refreshSeconds>0&&o.refreshSeconds!==e.refreshSeconds&&(e.refreshSeconds=o.refreshSeconds,e.timer&&X()),xe(e.data)}catch(t){let i=t instanceof ot?t:new ot(t?.message||"Unable to reach live flights feed",{status:0,code:"NETWORK_ERROR",endpoint:"/api/flights",method:"GET",isNetworkError:!0});i.status?console.warn("Live flights API error:",i.status,i.message):console.error("Failed to query live flights:",t),e.error=i,wt("flights",{label:"Live Flights",statusText:i.status?`HTTP ${i.status}`:"API Error",severity:"error",onRetry:()=>S()})}finally{e.loading=!1,w(),p()}}}var we=256,N=new Map,q={dataRef:null,dataLength:-1,filterKey:"",result:[]};function Fe(t){if(N.has(t))return N.get(t);let i="^"+t.replace(/[.+^${}()|[\]\\]/g,"\\$&").replace(/\*/g,".*").replace(/\?/g,".")+"$",l=null;try{l=new RegExp(i,"i")}catch{l=null}if(N.size>=we){let n=N.keys().next().value;N.delete(n)}return N.set(t,l),l}function Ae(t){if(!Array.isArray(t)||t.length===0)return"";let i="";for(let l=0;l<t.length;l++){let n=t[l],o=n?.field==null?"":String(n.field),r=n?.value==null?"":String(n.value);i+=`${o.length}:${o}|${r.length}:${r};`}return i}function y(t,i){if(!t)return!1;if(!i||i==="*")return!0;let l=String(t).toUpperCase().trim(),n=String(i).toUpperCase().trim();if(l===n)return!0;if(n.includes("*")||n.includes("?")){let o=Fe(n);return o?o.test(l):l.includes(n.replace(/[*?]/g,""))}return l.includes(n)}function St(t,i,l){if(!l)return!0;let n=String(l).trim();switch(i){case"callsign":return y(t.callsign,n);case"reg":return y(t.registration||t.reg,n);case"hex":return y(t.hex,n);case"type":return y(t.type,n)||y(t.typeDesc,n);case"airline":return y(t.airline,n)||y(t.operator,n);case"squawk":return y(t.squawk,n);case"any":return y(t.callsign,n)||y(t.hex,n)||y(t.registration||t.reg,n)||y(t.type,n)||y(t.typeDesc,n)||y(t.airline,n)||y(t.operator,n)||y(t.squawk,n);default:return y(t.callsign,n)||y(t.hex,n)}}function $e(t){if(e.sortBy==="callsign")t.sort((i,l)=>(i.callsign||i.hex).localeCompare(l.callsign||l.hex));else if(e.sortBy==="alt_desc")t.sort((i,l)=>(l.altitude||0)-(i.altitude||0));else if(e.sortBy==="alt_asc")t.sort((i,l)=>(i.altitude||0)-(l.altitude||0));else if(e.sortBy==="speed_desc")t.sort((i,l)=>(l.speedKts||0)-(i.speedKts||0));else if(e.sortBy==="nearest"&&a.mapInstance){let i=a.mapInstance.getCenter();t.sort((l,n)=>{let o=Math.hypot(l.lat-i.lat,l.lon-i.lng),r=Math.hypot(n.lat-i.lat,n.lon-i.lng);return o-r})}}function pt(){let t=Array.isArray(e.data)?e.data:[],i=!!e.showAll,l=String(e.textFilter||"").trim(),n=!!e.emergencyOnly,o=!!e.militaryOnly,r=!!e.airborneOnly,c=!!e.groundOnly,d=e.matchMode||"or",g=Array.isArray(e.searchChips)?e.searchChips:[],s=Ae(g),u=`${i?1:0}|${n?1:0}|${o?1:0}|${r?1:0}|${c?1:0}|${d}|${l.length}:${l}|${s}`;if(q.dataRef===t&&q.dataLength===t.length&&q.filterKey===u)return q.result;let h;if(i)h=t.slice();else{let x=g.length>0,$=!!l;if(!x&&!$&&!(n||o||r||c))h=[];else{let I=d==="or";h=[];for(let E=0;E<t.length;E++){let k=t[E];if(!(n&&!k.emergency)&&!(o&&!k.military)&&!(r&&k.onGround)&&!(c&&!k.onGround)&&!($&&!St(k,"any",l))){if(x){let _=!I;for(let P=0;P<g.length;P++){let H=g[P],Z=St(k,H.field,H.value);if(I){if(Z){_=!0;break}}else if(!Z){_=!1;break}}if(!_)continue}h.push(k)}}}}return q={dataRef:t,dataLength:t.length,filterKey:u,result:h},h}function Le(){let t=pt().slice();return $e(t),t}function Ot(t){if(t.emergency)return M("--accent-red");if(t.military)return M("--accent-amber");if(t.onGround)return M("--text-muted");let i=t.altitude||0;return i<1e4?M("--accent-cyan"):i<25e3?M("--accent-blue"):M("--accent-purple")}function Nt(t){let i=t.onGround?"On Ground":t.altitude!=null?`${t.altitude.toLocaleString()} ft`:"Unknown",l=t.verticalRate!=null?t.verticalRate>100?` ${f("arrowUpRight",12)} +${t.verticalRate} fpm`:t.verticalRate<-100?` ${f("arrowDownRight",12)} ${t.verticalRate} fpm`:` ${f("arrowLeftRight",12)} level`:"",n=t.speedKts!=null?`${t.speedKts} kts (${Math.round(t.speedKts*1.15078)} mph)`:"Unknown",o=t.track!=null?`${t.track}\xB0`:"N/A",r=t.emergency?`<span style="color: var(--accent-red-light); font-weight: 700;">${f("alert",12)} ${m(t.squawk)} (EMERGENCY)</span>`:m(t.squawk||"1200"),c="";if(Array.isArray(a.currentFacilities)&&a.currentFacilities.length>0){let d=1/0,g=null;for(let s of a.currentFacilities){let u=s.lat||s.latitude,h=s.lon||s.longitude;if(u!=null&&h!=null){let x=J(t.lat,t.lon,Number(u),Number(h));x<d&&(d=x,g=s)}}g&&d<100&&(c=`
        <div style="grid-column: span 2; margin-top: 8px; padding-top: 8px; border-top: 1px dashed rgba(255,255,255,0.12); font-size: var(--font-size-xs); color: var(--text-muted);">
          ${f("mapPin",12)} <strong>${d.toFixed(1)} mi</strong> from <span style="color: var(--accent-cyan);">${m(g.name)}</span>
        </div>
      `)}return`
    <div class="flight-popup">
      <div class="flight-popup-header">
        <div>
          <div class="flight-popup-label" style="margin-bottom: 2px;">Flight / Callsign</div>
          <div class="flight-popup-callsign">${m(t.callsign||t.hex)}</div>
        </div>
        ${t.military?'<span class="panel-badge" style="background: rgba(245, 158, 11, 0.2); color: var(--accent-amber); border-color: rgba(245, 158, 11, 0.4);">MILITARY</span>':""}
        ${t.emergency?'<span class="panel-badge" style="background: rgba(239, 68, 68, 0.25); color: var(--accent-red-light); border-color: var(--accent-red);">EMERGENCY</span>':""}
      </div>
      <div class="flight-popup-grid">
        <div>
          <div class="flight-popup-label">Airline / Operator</div>
          <div class="flight-popup-val">${m(t.operator||t.airline||"Private / Unlisted")}</div>
        </div>
        <div>
          <div class="flight-popup-label">Tail / Registration</div>
          <div class="flight-popup-val">${m(t.reg||t.registration||"N/A")}</div>
        </div>
        <div>
          <div class="flight-popup-label">Aircraft Model</div>
          <div class="flight-popup-val">${m(t.type||"Unknown")} ${t.typeDesc?`(${m(t.typeDesc)})`:""}</div>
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
          <div class="flight-popup-val" style="font-family: monospace;">${m(t.hex)}</div>
        </div>
        ${c}
      </div>
      <div style="margin-top: 14px; padding-top: 6px; display: flex; gap: 8px; justify-content: flex-end;">
        <button type="button" class="btn-flight-action" data-click-action="addFlightFilterChip" data-action-arg="callsign" data-action-arg2="${m(t.callsign||t.hex)}">${f("plus",12)} Filter Only This</button>
        <a class="btn-flight-action" href="https://adsb.lol/?icao=${encodeURIComponent(t.hex)}" target="_blank" rel="noopener noreferrer">${f("globe",12)} ADS-B View</a>
      </div>
    </div>
  `}function w(){!a.layerGroups.flights||!a.mapInstance||!b("flights")||typeof L>"u"||(It(),v&&v.redraw())}function p(){let t=document.getElementById("flight-radar-panel");if(!t||!b("flights"))return;let l=(a.mapInstance?a.mapInstance.getZoom():8)<8,n=Le(),o=e.loading?"animation: spin 1s linear infinite; display: inline-block;":"";if(e.boxCollapsed){t.innerHTML=`
      <div class="flight-panel-header">
        <button type="button" class="btn-reset flight-panel-title flight-panel-title-btn" data-click-action="toggleFlightBoxCollapse" aria-expanded="false">
          <span class="flight-live-dot"></span>
          <span>${f("plane",13)} LIVE FLIGHTS (${n.length}/${e.rawCount})</span>
        </button>
        <div class="flight-panel-actions">
          ${O({label:"Refresh flights",title:"Refresh Flights",className:"btn-flight-action",iconHtml:f("refresh",13),iconStyle:o,attrs:{"data-click-action":"fetchLiveFlights"}})}
          <button type="button" class="btn-flight-action" data-click-action="toggleFlightBoxCollapse" title="Expand Flights Panel">\u25BE Expand</button>
        </div>
      </div>
    `;return}let r=e.searchChips.map(s=>`
      <span class="flight-chip">
        <span>${s.field==="any"?"Any":m(s.field)}: <strong>${m(s.value)}</strong></span>
        <button type="button" class="btn-reset chip-remove" data-click-action="removeFlightFilterChip" data-action-arg="${m(s.id)}" title="Remove filter" aria-label="Remove filter ${m(s.value)}">\u2715</button>
      </span>
    `).join(""),c="No aircraft match active criteria.";e.loading?c="Scanning airspace...":!e.showAll&&e.searchChips.length===0&&!e.textFilter&&!e.emergencyOnly&&!e.militaryOnly&&!e.airborneOnly&&!e.groundOnly&&(c="Enter a search query or filter above to track aircraft, or toggle 'Show All Flights'.");let d=n.length>0?n.slice(0,50).map(s=>{let u=s.onGround?"GND":`${Math.round((s.altitude||0)/1e3)}k ft`,h=s.verticalRate>100?f("arrowUpRight",11):s.verticalRate<-100?f("arrowDownRight",11):f("arrowLeftRight",11),x=Ot(s);return`
          <button type="button" class="btn-reset flight-item-row ${e.selectedHex===s.hex?"selected":""}" data-click-action="focusFlightOnMap" data-action-arg="${m(s.hex)}">
            <span class="flight-item-callsign">
              <span style="color: ${x}; font-size: 12px;">${f("plane",12)}</span>
              <span>${m(s.callsign||s.hex)}</span>
              ${s.type?`<span class="flight-item-type">${m(s.type)}</span>`:""}
              ${s.emergency?`<span style="color: var(--accent-red-light); font-weight: 800; font-size: var(--font-size-xs);">${f("alert",11)} 7700</span>`:""}
              ${s.military?'<span style="color: var(--accent-amber); font-weight: 800; font-size: var(--font-size-xs);">MIL</span>':""}
            </span>
            <span style="display: flex; align-items: center; gap: 8px;">
              <span class="flight-item-alt" style="color: ${x};">
                <span>${h}</span>
                <span>${u}</span>
              </span>
              <span class="flight-item-spd">${s.speedKts!=null?`${s.speedKts}kt`:""}</span>
            </span>
          </button>
        `}).join(""):`
      <div style="color: var(--text-dim); text-align: center; padding: 16px; font-size: var(--font-size-xs);">
        ${c}
        ${!e.showAll&&(e.searchChips.length>0||e.textFilter)?'<br><button class="btn-flight-action" style="margin-top: 6px;" data-click-action="resetFlightFilters">Reset Filters</button>':""}
      </div>
    `;if(t.querySelector(".flight-panel-body")){let s=t.querySelector(".flight-panel-count-badge");s&&(s.textContent=e.showAll?`${n.length} all / ${e.rawCount} tracked`:`${n.length} matching / ${e.rawCount} tracked`);let u=t.querySelector(".flight-refresh-spin");u&&(u.style.animation=e.loading?"spin 1s linear infinite":"none",u.style.display=e.loading?"inline-block":"");let h=document.getElementById("chk-flight-show-all"),x=document.getElementById("flight-zoom-hint");h&&(h.checked=e.showAll,h.disabled=l),x&&(x.style.display=l?"inline":"none");let $=document.getElementById("flight-search-section"),z=document.getElementById("flight-all-mode-banner");$&&($.style.display=e.showAll?"none":"flex"),z&&(z.style.display=e.showAll?"block":"none");let I=document.getElementById("flight-settings-tray");I&&(I.style.display=e.settingsOpen?"flex":"none");let E=document.getElementById("btn-flight-settings-toggle");E&&E.classList.toggle("active",e.settingsOpen);let k=document.getElementById("btn-flight-mode-radius");k&&(k.innerHTML=`${f("settings",12)} ${e.radiusNm} NM`,k.classList.toggle("active",e.settingsOpen));let _=document.getElementById("btn-flight-refresh-toggle");_&&_.classList.toggle("active",e.autoRefresh);let P=document.getElementById("flight-panel-radius-slider");P&&(P.value=e.radiusNm);let H=document.getElementById("flight-panel-radius-badge");H&&(H.textContent=`${e.radiusNm} NM`);let Z=document.getElementById("chk-flight-panel-refresh");Z&&(Z.checked=e.autoRefresh),Y();let ut=t.querySelector(".flight-match-mode-btn");ut&&(ut.textContent=e.matchMode==="or"?"Match: ANY (OR)":"Match: ALL (AND)");let mt=document.getElementById("flight-chips-list");mt&&(mt.innerHTML=r);let yt=document.getElementById("flight-chips-clear-btn");yt&&(yt.style.display=e.searchChips.length>0?"inline":"none");let it=t.querySelector(".flight-table-container");it&&(e.error?at(it,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>S()}):it.innerHTML=d),t.querySelector("#pill-flight-emergency")?.classList.toggle("active",e.emergencyOnly),t.querySelector("#pill-flight-military")?.classList.toggle("active",e.militaryOnly),t.querySelector("#pill-flight-airborne")?.classList.toggle("active",e.airborneOnly),t.querySelector("#pill-flight-ground")?.classList.toggle("active",e.groundOnly);return}if(t.innerHTML=`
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
        ${O({label:"Refresh flights",title:"Refresh Now",className:"btn-flight-action",iconHtml:f("refresh",13),iconClassName:"flight-refresh-spin",iconStyle:o,attrs:{"data-click-action":"fetchLiveFlights"}})}
        <button type="button" class="btn-flight-action ${e.autoRefresh?"active":""}" id="btn-flight-refresh-toggle" data-click-action="toggleFlightAutoRefresh" title="Turn automatic refresh on or off">
          ${f("clock",12)} Auto
        </button>
        ${O({id:"btn-flight-settings-toggle",label:"Flight options and coverage radius",title:"Flight Options & Coverage Radius",className:`btn-flight-action ${e.settingsOpen?"active":""}`.trim(),iconHtml:f("settings",13),attrs:{"data-click-action":"toggleFlightSettingsTray"}})}
        ${O({label:"Minimize flights panel",title:"Minimize Panel",className:"btn-flight-action",iconHtml:f("minus",13),attrs:{"data-click-action":"toggleFlightBoxCollapse"}})}
        ${O({label:"Disable flights layer",title:"Disable Flights Layer",className:"btn-flight-action",iconHtml:f("x",13),attrs:{"data-click-action":"toggleMapLayer","data-action-arg":"flights","data-action-arg2":"false"}})}
      </div>
    </div>

    <!-- Body -->
    <div class="flight-panel-body">
      <div class="flight-mode-bar" style="background: rgba(15, 23, 42, 0.6); padding: 7px 10px; border-radius: 6px; border: 1px solid rgba(148, 163, 184, 0.15); margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between; gap: 8px;">
        <label style="display: flex; align-items: center; gap: 7px; cursor: ${l?"not-allowed":"pointer"}; font-size: var(--font-size-xs); font-weight: 700; color: var(--text-main); user-select: none;">
          <input type="checkbox" id="chk-flight-show-all" ${e.showAll?"checked":""} ${l?"disabled":""} data-change-action="toggleFlightShowAll" style="cursor: pointer; width: 15px; height: 15px; accent-color: var(--accent-cyan);">
          <span>${f("globe",13)} Show All Flights</span>
        </label>
        <div style="display: flex; align-items: center; gap: 6px;">
          <span id="flight-zoom-hint" style="font-size: var(--font-size-xs); color: var(--accent-amber); display: ${l?"inline":"none"}; font-weight: 600;" title="Zoom into level 8 or closer to view all flights">
            ${f("alert",12)} Zoom in to level 8+
          </span>
          <button type="button" class="btn-flight-action ${e.settingsOpen?"active":""}" id="btn-flight-mode-radius" data-click-action="toggleFlightSettingsTray" title="Configure coverage radius and display settings" style="padding: 2px 6px; font-size: var(--font-size-xs);">
            ${f("settings",12)} ${e.radiusNm} NM
          </button>
        </div>
      </div>

      <div id="flight-settings-tray" style="display: ${e.settingsOpen?"flex":"none"}; flex-direction: column; gap: 9px; background: rgba(8, 14, 26, 0.9); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 6px; padding: 10px 12px; margin-bottom: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.08);">
          <span style="font-size: var(--font-size-xs); font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px;">${f("settings",13)} Flight Layer Settings</span>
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
          ${vt({id:"chk-flight-panel-refresh",label:"Refresh flights automatically",checked:!!e.autoRefresh,attrs:{"data-change-action":"toggleFlightAutoRefreshChecked"}})}
        </div>
        <p id="flight-source-note" style="margin: 0; font-size: var(--font-size-xs); line-height: 1.4; color: var(--text-muted);">${m(Bt())}</p>
      </div>

      <div id="flight-all-mode-banner" style="display: ${e.showAll?"block":"none"}; padding: 6px 10px; border-radius: 6px; background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.3); font-size: var(--font-size-xs); color: var(--accent-cyan); margin-bottom: 8px;">
        <span>${f("globe",13)} <strong>Show All Active:</strong> Displaying all flights in viewport. Uncheck above to search or filter specific flights.</span>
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
            <input type="text" id="flight-text-filter-input" class="flight-search-input" aria-label="Filter flights by text" placeholder="Filter any text (* wildcard supported)..." value="${m(e.textFilter)}" data-input-action="setFlightTextFilter" data-keydown-action="flightTextFilterKeydown">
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
          <button id="pill-flight-emergency" class="flight-filter-pill ${e.emergencyOnly?"active emergency":""}" data-click-action="toggleFlightEmergencyFilter">${f("alert",12)} Emergency</button>
          <button id="pill-flight-military" class="flight-filter-pill ${e.militaryOnly?"active":""}" data-click-action="toggleFlightMilitaryFilter">${f("award",12)} Military</button>
          <button id="pill-flight-airborne" class="flight-filter-pill ${e.airborneOnly?"active":""}" data-click-action="toggleFlightAirborneFilter">${f("planeTakeoff",12)} Airborne</button>
          <button id="pill-flight-ground" class="flight-filter-pill ${e.groundOnly?"active":""}" data-click-action="toggleFlightGroundFilter">${f("planeLanding",12)} Ground</button>
        </div>
      </div>

      <div class="flight-table-container">
        ${d}
      </div>
    </div>
  `,e.error){let s=t.querySelector(".flight-table-container");s&&at(s,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>S()})}}Ft({enableFlightTrackingLayer:Rt,disableFlightTrackingLayer:_t,stopFlightRefresh:B,findIntersectingFlights:Vt,startFollowingFlight:et,stopFollowingFlight:nt,isFollowingFlight:Wt});typeof window<"u"&&(window.enableFlightTrackingLayer=Rt,window.disableFlightTrackingLayer=_t,window.toggleFlightShowAll=ee,window.stopFlightRefresh=B,window.toggleFlightAutoRefresh=ne,window.toggleFlightSettingsTray=ie,window.setFlightRadius=le,window.toggleFlightBoxCollapse=oe,window.addFlightFilterFromInput=ae,window.addFlightTextFilterAsChip=se,window.addFlightFilterChip=re,window.removeFlightFilterChip=ce,window.clearAllFlightChips=de,window.toggleFlightMatchMode=ge,window.setFlightTextFilter=fe,window.toggleFlightEmergencyFilter=he,window.toggleFlightMilitaryFilter=pe,window.toggleFlightAirborneFilter=ue,window.toggleFlightGroundFilter=me,window.setFlightSort=ye,window.focusFlightOnMap=be,window.fetchLiveFlights=S);export{re as addFlightFilterChip,ae as addFlightFilterFromInput,se as addFlightTextFilterAsChip,$e as applyFlightSorting,Nt as buildFlightPopupContent,de as clearAllFlightChips,jt as createFlightCanvasLayer,_t as disableFlightTrackingLayer,Rt as enableFlightTrackingLayer,S as fetchLiveFlights,Vt as findIntersectingFlights,ht as flightPauseReason,Bt as flightSourceNote,be as focusFlightOnMap,Ot as getAltitudeColor,Le as getFilteredAndSortedFlights,pt as getFilteredFlights,Wt as isFollowingFlight,St as matchAircraftField,y as matchWildcard,te as onFlightMapMoveEnd,Et as onFlightMapZoomChange,ce as removeFlightFilterChip,w as renderFlightMarkers,le as setFlightRadius,ye as setFlightSort,fe as setFlightTextFilter,Xt as shouldPollLiveFlights,X as startFlightRefresh,et as startFollowingFlight,Oe as startFollowingFlightByHex,B as stopFlightRefresh,nt as stopFollowingFlight,ue as toggleFlightAirborneFilter,ne as toggleFlightAutoRefresh,oe as toggleFlightBoxCollapse,he as toggleFlightEmergencyFilter,me as toggleFlightGroundFilter,ge as toggleFlightMatchMode,pe as toggleFlightMilitaryFilter,ie as toggleFlightSettingsTray,ee as toggleFlightShowAll,p as updateFlightPanelUI};
