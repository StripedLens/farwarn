// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{a as nt}from"./chunk-QWBMDG3T.js";import{E as ft,K as x,f as ht,g as et}from"./chunk-C7R5ZWOY.js";import{a as gt,b as P}from"./chunk-53QI3AWF.js";import"./chunk-UPQL7ZGN.js";import{C as u,E as J,I as Q,a as r,e as $,ga as tt,ia as dt}from"./chunk-XFE6MQTQ.js";var e=r.flights,xt=1e4,Mt=2200,$t=12,It=typeof navigator<"u"&&(/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent||"")||Number(navigator.hardwareConcurrency)>0&&Number(navigator.hardwareConcurrency)<=4),St=It?66:33,w=new Map,it=new Map,F=null,b=null,_=null,pt=0,H=[],ut=!1,mt=!1,q=!1,D=null;function Tt(t){let i=t||$("--accent-cyan");if(it.has(i))return it.get(i);let l=64,n=document.createElement("canvas");n.width=l,n.height=l;let a=n.getContext("2d");return a&&(a.translate(l/2,l/2),a.scale(2.4,2.4),a.fillStyle=i,a.strokeStyle="rgba(2, 6, 23, 0.9)",a.lineWidth=1.2,a.lineJoin="round",a.beginPath(),a.moveTo(0,-11.5),a.lineTo(1.8,-5),a.lineTo(10.5,1.5),a.lineTo(10.5,3.6),a.lineTo(1.8,1.2),a.lineTo(1.4,6.8),a.lineTo(4.4,9.2),a.lineTo(4.4,10.6),a.lineTo(0,9.2),a.lineTo(-4.4,10.6),a.lineTo(-4.4,9.2),a.lineTo(-1.4,6.8),a.lineTo(-1.8,1.2),a.lineTo(-10.5,3.6),a.lineTo(-10.5,1.5),a.lineTo(-1.8,-5),a.closePath(),a.fill(),a.stroke()),it.set(i,n),n}function G(t){return(t%360+360)%360}function Bt(t,i,l){let n=G(i)-G(t);return n>180&&(n-=360),n<-180&&(n+=360),G(t+n*l)}function yt(t,i,l,n,a){if(!l||l<5||n==null||Number.isNaN(Number(n))||a<=0)return{lat:t,lon:i};let s=Math.min($t,a),d=l*1.15078*s/3600,g=n*Math.PI/180,o=Math.max(.2,Math.cos(t*Math.PI/180));return{lat:t+d*Math.cos(g)/69,lon:i+d*Math.sin(g)/(69.172*o)}}function K(t,i){let l=Math.max(0,(i-t.updatedAtMs)/1e3),n=yt(t.targetLat,t.targetLon,t.ac.speedKts,t.targetTrack,l);if(i>=t.blendEndMs||t.blendEndMs<=t.updatedAtMs)return{lat:n.lat,lon:n.lon,track:t.targetTrack};let a=Math.max(0,Math.min(1,(i-t.updatedAtMs)/(t.blendEndMs-t.updatedAtMs))),s=a<.5?2*a*a:1-(-2*a+2)**2/2,c=yt(t.startLat,t.startLon,t.startSpeedKts??t.ac.speedKts,t.startTrack,l);return{lat:c.lat+(n.lat-c.lat)*s,lon:c.lon+(n.lon-c.lon)*s,track:Bt(t.startTrack,t.targetTrack,s)}}var U=null;function Rt(){return U||(typeof L<"u"&&L.Layer&&(U=L.Layer.extend({onAdd:function(t){this._map=t,this._canvas||(this._canvas=L.DomUtil.create("canvas","leaflet-flight-canvas-layer leaflet-zoom-animated"),this._canvas.style.position="absolute",this._canvas.style.top="0",this._canvas.style.left="0",this._canvas.style.pointerEvents="none");let i=typeof t.getPane=="function"?t.getPane("flightsPane"):null;!i&&typeof t.createPane=="function"&&(i=t.createPane("flightsPane"),i.style.zIndex="470",i.style.pointerEvents="none"),!i&&typeof t.getPane=="function"&&(i=t.getPane("overlayPane")),i&&!this._canvas.parentNode&&i.appendChild(this._canvas),t.on("move",this.redraw,this),t.on("resize",this.redraw,this),t.on("zoom",this.redraw,this),t.on("viewreset",this.redraw,this),t.on("zoomanim",this._onZoomAnim,this),this.redraw()},onRemove:function(t){this._canvas?.parentNode&&this._canvas.parentNode.removeChild(this._canvas),t.off("move",this.redraw,this),t.off("resize",this.redraw,this),t.off("zoom",this.redraw,this),t.off("viewreset",this.redraw,this),t.off("zoomanim",this._onZoomAnim,this)},_onZoomAnim:function(t){if(!this._canvas||!this._map)return;let i=this._map.getZoomScale(t.zoom),l=this._map._getCenterOffset(t.center)._multiplyBy(-i).add(this._map._getMapPanePos());L.DomUtil.setTransform&&L.DomUtil.setTransform(this._canvas,l,i)},redraw:function(){if(!this._canvas||!this._map||!x("flights"))return;let t=this._map.getSize(),i=Math.min(window.devicePixelRatio||1,2),l=this._map.containerPointToLayerPoint([0,0]);L.DomUtil.setTransform?L.DomUtil.setTransform(this._canvas,l,1):L.DomUtil.setPosition(this._canvas,l),(this._canvas.width!==Math.round(t.x*i)||this._canvas.height!==Math.round(t.y*i))&&(this._canvas.width=Math.round(t.x*i),this._canvas.height=Math.round(t.y*i),this._canvas.style.width=`${t.x}px`,this._canvas.style.height=`${t.y}px`);let n=this._canvas.getContext("2d");if(!n)return;n.save(),n.setTransform(i,0,0,i,0,0),n.clearRect(0,0,t.x,t.y);let a=ot(),s=performance.now(),c=[],d=28;for(let g of a){let o=w.get(g.hex),f=o?K(o,s):{lat:g.lat,lon:g.lon,track:g.track||0},h=this._map.latLngToContainerPoint([f.lat,f.lon]);if(h.x<-d||h.x>t.x+d||h.y<-d||h.y>t.y+d)continue;let y=e.selectedHex===g.hex,C=Ct(g),O=Tt(C),I=f.track*Math.PI/180;n.save(),n.translate(h.x,h.y),y&&(n.beginPath(),n.arc(0,0,14,0,Math.PI*2),n.strokeStyle=$("--accent-cyan"),n.lineWidth=2,n.stroke()),n.rotate(I),n.drawImage(O,-11,-11,22,22),n.restore(),c.push({ac:g,x:h.x,y:h.y,lat:f.lat,lon:f.lon})}H=c,n.restore()}})),U)}function Pt(){let t=Rt();return t?new t:null}function bt(){let t=r.layerGroups.flights;t&&(F||(F=Pt()),F&&(t.hasLayer(F)||t.addLayer(F)))}function V(t,i=null){if(!r.mapInstance||!t)return;let l=r.mapInstance,n=w.get(t.hex),a=n?K(n,performance.now()):{lat:i?.[0]??t.lat,lon:i?.[1]??t.lon};D===null&&(D=l.options.scrollWheelZoom??!0),l.options.scrollWheelZoom="center",e.followHex=t.hex,e.selectedHex=t.hex,q=!0;try{l.setView([a.lat,a.lon],l.getZoom(),{animate:!1})}finally{q=!1}Ot(t,[a.lat,a.lon]),F&&F.redraw(),p()}function we(t){if(!t)return!1;let i=String(t).toLowerCase(),l=H.find(a=>String(a.ac?.hex||"").toLowerCase()===i);if(l)return V(l.ac,[l.lat,l.lon]),!0;let n=(e.data||[]).find(a=>String(a?.hex||"").toLowerCase()===i);return n?(V(n,[n.lat,n.lon]),!0):!1}function Et(){return!!e.followHex}function W(t=!0){let i=r.mapInstance,l=!!e.followHex;e.followHex=null,i&&D!==null&&(i.options.scrollWheelZoom=D,D=null),t&&b&&i?.hasLayer(b)&&i.closePopup(b),l&&(e.selectedHex=null,F&&F.redraw(),p())}function _t(t,i=null){if(!x("flights")||!r.mapInstance||!t)return[];let l=i||r.mapInstance.latLngToContainerPoint(t);if(!l)return[];let n=324,a=[];if(H.length>0)for(let s of H){let c=s.x-l.x,d=s.y-l.y,g=c*c+d*d;g<n&&a.push({ac:s.ac,x:s.x,y:s.y,lat:s.lat,lon:s.lon,distSq:g})}else{let s=ot(),c=typeof performance<"u"?performance.now():Date.now();for(let d of s){let g=w.get(d.hex),o=g?K(g,c):{lat:d.lat,lon:d.lon};if(o.lat==null||o.lon==null)continue;let f=r.mapInstance.latLngToContainerPoint([o.lat,o.lon]),h=f.x-l.x,y=f.y-l.y,C=h*h+y*y;C<n&&a.push({ac:d,x:f.x,y:f.y,lat:o.lat,lon:o.lon,distSq:C})}}return a.sort((s,c)=>s.distSq-c.distSq),a}function Ot(t,i){!r.mapInstance||typeof L>"u"||(b||(b=L.popup({className:"flight-custom-popup",closeButton:!0,autoPan:!1})),b.setLatLng(i||[t.lat,t.lon]).setContent(kt(t)).openOn(r.mapInstance))}function wt(){if(lt(),typeof requestAnimationFrame>"u")return;let t=i=>{if(!x("flights")||typeof document<"u"&&document.hidden){_=null;return}if(i-pt>=St&&w.size>0){if(pt=i,e.followHex&&r.mapInstance&&w.has(e.followHex)){let l=w.get(e.followHex),n=K(l,performance.now());q=!0;try{r.mapInstance.setView([n.lat,n.lon],r.mapInstance.getZoom(),{animate:!1})}finally{q=!1}b&&r.mapInstance.hasLayer(b)&&b.setLatLng([n.lat,n.lon])}F&&F.redraw()}_=requestAnimationFrame(t)};_=requestAnimationFrame(t)}function lt(){_!==null&&typeof cancelAnimationFrame<"u"&&(cancelAnimationFrame(_),_=null)}function at(){let t=Array.isArray(e.searchChips)&&e.searchChips.length>0,i=!!String(e.textFilter||"").trim(),l=!!(e.emergencyOnly||e.militaryOnly||e.airborneOnly||e.groundOnly);return t||i||l}function j(){if(at())return!0;let t=typeof r.mapInstance?.getZoom=="function"?r.mapInstance.getZoom():8;return!!e.showAll&&t>=8}function Nt(){if(!Array.isArray(e.data)||e.data.length===0||!e.lastFetched)return!0;let t=e.lastFetched instanceof Date?e.lastFetched.getTime():Number(e.lastFetched);return Number.isFinite(t)?Date.now()-t>=xt:!0}function M(){x("flights")&&!e.loading&&Nt()&&A()}function zt(){typeof document>"u"||!x("flights")||(document.hidden?(S(),lt()):(j()&&A(),e.autoRefresh&&Y(),wt()))}function Ft(){let t=document.getElementById("flight-radar-panel");t&&(t.style.display="flex"),bt(),r.mapInstance&&!e.zoomListenerAttached&&(r.mapInstance.on("zoomend",At),r.mapInstance.on("moveend",Zt),e.zoomListenerAttached=!0),r.mapInstance&&!mt&&(r.mapInstance.on("dragstart",()=>W(!0)),r.mapInstance.on("popupclose",l=>{l.popup===b&&W(!1)}),mt=!0),typeof document<"u"&&!ut&&(document.addEventListener("visibilitychange",zt),ut=!0);let i=typeof r.mapInstance?.getZoom=="function"?r.mapInstance.getZoom():8;at()?e.showAllPausedByZoom=!1:i>=8?(e.showAll=!0,e.showAllPausedByZoom=!1):(e.showAll=!1,e.showAllPausedByZoom=!0),p(),j()&&A(),Y(),wt()}function At(){if(!r.mapInstance||!x("flights"))return;let t=r.mapInstance.getZoom();if(t<8&&e.showAll)e.showAll=!1,e.showAllPausedByZoom=!0,J("\u2708\uFE0F Show All Flights disabled (zoom is wider than level 8)","warning",3500),v();else if(t>=8&&e.showAllPausedByZoom&&!at()){e.showAll=!0,e.showAllPausedByZoom=!1,v(),p(),M();return}p()}function Zt(){!r.mapInstance||!x("flights")||q||(At(),e.moveDebounceTimer&&clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=setTimeout(()=>{e.moveDebounceTimer=null,x("flights")&&(j()&&!e.loading&&A(),Y())},400))}function Dt(t){e.showAllPausedByZoom=!1;let i=typeof r.mapInstance?.getZoom=="function"?r.mapInstance.getZoom():8;if(t&&i<8){e.showAll=!1,J("Cannot show all flights at zoom wider than 8. Please zoom in closer first.","warning",4e3),p();return}e.showAll=!!t,v(),p(),e.showAll&&M()}function Lt(){e.showAllPausedByZoom=!1;let t=document.getElementById("flight-radar-panel");t&&(t.style.display="none"),W(!0),S(),lt(),b&&r.mapInstance&&r.mapInstance.closePopup(b);let i=r.layerGroups.flights;i&&i.clearLayers(),e.markersMap.clear(),e.error=null,et("flights"),w.clear(),H=[]}function Y(){S(),e.autoRefresh&&(e.timer=setInterval(()=>{typeof document<"u"&&document.hidden||(x("flights")?j()&&A():S())},xt))}function S(){e.timer&&(clearInterval(e.timer),e.timer=null),e.moveDebounceTimer&&(clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=null)}function Ht(t){e.autoRefresh=t===void 0?!e.autoRefresh:!!t,localStorage.setItem("flight_auto_refresh",String(e.autoRefresh));let i=document.getElementById("chk-flight-panel-refresh");i&&(i.checked=e.autoRefresh);let l=document.getElementById("btn-flight-refresh-toggle");l&&l.classList.toggle("active",e.autoRefresh),e.autoRefresh&&x("flights")?Y():S(),p()}function qt(){e.settingsOpen=!e.settingsOpen,p()}function Kt(t){let i=Number(t);e.radiusNm=Number.isNaN(i)?150:Math.max(25,Math.min(250,i)),localStorage.setItem("flight_radius_nm",String(e.radiusNm));let l=document.getElementById("flight-panel-radius-badge");l&&(l.textContent=`${e.radiusNm} NM`);let n=document.getElementById("btn-flight-mode-radius");n&&(n.textContent=`\u2699\uFE0F ${e.radiusNm} NM`),x("flights")&&A()}function Ut(){e.boxCollapsed=!e.boxCollapsed;let t=document.getElementById("flight-radar-panel");t&&(e.boxCollapsed?t.classList.add("collapsed"):t.classList.remove("collapsed")),p()}function Gt(){let t=document.getElementById("flight-field-input"),i=document.getElementById("flight-multi-input");if(!i?.value.trim())return;let l=t?t.value:"callsign",a=i.value.trim().split(/[,\s]+/).map(c=>c.trim()).filter(Boolean);for(let c of a){let d=c.toUpperCase();e.searchChips.some(g=>g.field===l&&g.value===d)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:l,value:d})}i.value="",e.showAll=!1,e.showAllPausedByZoom=!1,v(),p(),a.some(c=>["callsign","reg","hex","squawk"].includes(l)&&!c.includes("*")&&!c.includes("?"))?A():M()}function Vt(){let t=document.getElementById("flight-text-filter-input"),i=(t?t.value:e.textFilter).trim();if(!i)return;let l=i.split(/[,\s]+/).map(n=>n.trim()).filter(Boolean);for(let n of l){let a=n.toUpperCase();e.searchChips.some(s=>s.field==="any"&&s.value===a)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:"any",value:a})}e.textFilter="",t&&(t.value=""),e.showAll=!1,e.showAllPausedByZoom=!1,v(),p(),M()}function Wt(t,i){if(!i)return;let l=String(i).toUpperCase().trim();e.searchChips.some(a=>a.field===t&&a.value===l)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:t,value:l}),e.showAll=!1,e.showAllPausedByZoom=!1,v(),p(),["callsign","reg","hex","squawk"].includes(t)&&!l.includes("*")&&!l.includes("?")?A():M()}function jt(t){e.searchChips=e.searchChips.filter(i=>i.id!==t),v(),p()}function Yt(){e.searchChips=[],v(),p()}function Xt(){e.matchMode=e.matchMode==="or"?"and":"or",v(),p()}function Jt(t){e.textFilter=String(t||""),e.textFilter.trim()&&(e.showAll=!1,e.showAllPausedByZoom=!1),v(),p(),e.textFilter.trim()&&M()}function Qt(){e.emergencyOnly=!e.emergencyOnly,e.emergencyOnly&&(e.showAll=!1,e.showAllPausedByZoom=!1),v(),p(),e.emergencyOnly&&M()}function te(){e.militaryOnly=!e.militaryOnly,e.militaryOnly&&(e.showAll=!1,e.showAllPausedByZoom=!1),v(),p(),e.militaryOnly&&M()}function ee(){e.airborneOnly=!e.airborneOnly,e.airborneOnly&&(e.groundOnly=!1,e.showAll=!1,e.showAllPausedByZoom=!1),v(),p(),e.airborneOnly&&M()}function ne(){e.groundOnly=!e.groundOnly,e.groundOnly&&(e.airborneOnly=!1,e.showAll=!1,e.showAllPausedByZoom=!1),v(),p(),e.groundOnly&&M()}function ie(t){e.sortBy=t||"callsign",v(),p()}function le(t,i,l,n){let a=g=>g*Math.PI/180,s=a(n-i),c=Math.sin(s)*Math.cos(a(l)),d=Math.cos(a(t))*Math.sin(a(l))-Math.sin(a(t))*Math.cos(a(l))*Math.cos(s);return G(Math.atan2(c,d)*180/Math.PI)}function ae(t){let i=performance.now(),l=new Set;for(let n of t){l.add(n.hex);let a=w.get(n.hex);if(a){let s=K(a,i),c=n.track;(c==null||c===0)&&a.rawLat!=null&&a.rawLon!=null&&Q(a.rawLat,a.rawLon,n.lat,n.lon)>.05&&(c=Math.round(le(a.rawLat,a.rawLon,n.lat,n.lon))),w.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:s.lat,startLon:s.lon,startTrack:s.track,startSpeedKts:a.ac?.speedKts??n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:c??a.targetTrack??0,updatedAtMs:i,blendEndMs:i+Mt})}else w.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:n.lat,startLon:n.lon,startTrack:n.track||0,startSpeedKts:n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:n.track||0,updatedAtMs:i,blendEndMs:i})}for(let n of w.keys())l.has(n)||w.delete(n);if(e.followHex&&b&&r.mapInstance?.hasLayer(b)){let n=w.get(e.followHex)?.ac;n&&b.setContent(kt(n))}}function oe(t){let l=w.get(t)?.ac||e.data.find(n=>n.hex===t);l&&r.mapInstance&&V(l)}async function A(){if(!(!r.mapInstance||!x("flights"))){e.loading=!0,p();try{let t=r.mapInstance.getCenter(),i=t.lat.toFixed(3),l=t.lng.toFixed(3),n=e.radiusNm,a=[];for(let h of e.searchChips)["callsign","reg","hex","squawk"].includes(h.field)&&h.value&&!h.value.includes("*")&&!h.value.includes("?")&&a.push(`${h.field}:${encodeURIComponent(h.value)}`);let s=a.slice(0,10).join(","),c=`/api/flights?lat=${i}&lon=${l}&radius=${n}`;s&&(c+=`&lookup=${s}`);let d={},g=localStorage.getItem("admin_key")||localStorage.getItem("admin_api_key")||"";g&&(d["X-Admin-Key"]=g);let o=await dt(c,{headers:d}),f=Array.isArray(o?.aircraft)?o.aircraft:[];e.error=null,et("flights"),e.data=f,e.rawCount=e.data.length,e.lastFetched=new Date,ae(e.data)}catch(t){let i=t instanceof tt?t:new tt(t?.message||"Unable to reach live flights feed",{status:0,code:"NETWORK_ERROR",endpoint:"/api/flights",method:"GET",isNetworkError:!0});i.status?console.warn("Live flights API error:",i.status,i.message):console.error("Failed to query live flights:",t),e.error=i,ht("flights",{label:"Live Flights",statusText:i.status?`HTTP ${i.status}`:"API Error",severity:"error",onRetry:()=>A()})}finally{e.loading=!1,v(),p()}}}var se=256,E=new Map,Z={dataRef:null,dataLength:-1,filterKey:"",result:[]};function re(t){if(E.has(t))return E.get(t);let i="^"+t.replace(/[.+^${}()|[\]\\]/g,"\\$&").replace(/\*/g,".*").replace(/\?/g,".")+"$",l=null;try{l=new RegExp(i,"i")}catch{l=null}if(E.size>=se){let n=E.keys().next().value;E.delete(n)}return E.set(t,l),l}function ce(t){if(!Array.isArray(t)||t.length===0)return"";let i="";for(let l=0;l<t.length;l++){let n=t[l],a=n?.field==null?"":String(n.field),s=n?.value==null?"":String(n.value);i+=`${a.length}:${a}|${s.length}:${s};`}return i}function m(t,i){if(!t)return!1;if(!i||i==="*")return!0;let l=String(t).toUpperCase().trim(),n=String(i).toUpperCase().trim();if(l===n)return!0;if(n.includes("*")||n.includes("?")){let a=re(n);return a?a.test(l):l.includes(n.replace(/[*?]/g,""))}return l.includes(n)}function vt(t,i,l){if(!l)return!0;let n=String(l).trim();switch(i){case"callsign":return m(t.callsign,n);case"reg":return m(t.registration||t.reg,n);case"hex":return m(t.hex,n);case"type":return m(t.type,n)||m(t.typeDesc,n);case"airline":return m(t.airline,n)||m(t.operator,n);case"squawk":return m(t.squawk,n);case"any":return m(t.callsign,n)||m(t.hex,n)||m(t.registration||t.reg,n)||m(t.type,n)||m(t.typeDesc,n)||m(t.airline,n)||m(t.operator,n)||m(t.squawk,n);default:return m(t.callsign,n)||m(t.hex,n)}}function de(t){if(e.sortBy==="callsign")t.sort((i,l)=>(i.callsign||i.hex).localeCompare(l.callsign||l.hex));else if(e.sortBy==="alt_desc")t.sort((i,l)=>(l.altitude||0)-(i.altitude||0));else if(e.sortBy==="alt_asc")t.sort((i,l)=>(i.altitude||0)-(l.altitude||0));else if(e.sortBy==="speed_desc")t.sort((i,l)=>(l.speedKts||0)-(i.speedKts||0));else if(e.sortBy==="nearest"&&r.mapInstance){let i=r.mapInstance.getCenter();t.sort((l,n)=>{let a=Math.hypot(l.lat-i.lat,l.lon-i.lng),s=Math.hypot(n.lat-i.lat,n.lon-i.lng);return a-s})}}function ot(){let t=Array.isArray(e.data)?e.data:[],i=!!e.showAll,l=String(e.textFilter||"").trim(),n=!!e.emergencyOnly,a=!!e.militaryOnly,s=!!e.airborneOnly,c=!!e.groundOnly,d=e.matchMode||"or",g=Array.isArray(e.searchChips)?e.searchChips:[],o=ce(g),f=`${i?1:0}|${n?1:0}|${a?1:0}|${s?1:0}|${c?1:0}|${d}|${l.length}:${l}|${o}`;if(Z.dataRef===t&&Z.dataLength===t.length&&Z.filterKey===f)return Z.result;let h;if(i)h=t.slice();else{let y=g.length>0,C=!!l;if(!y&&!C&&!(n||a||s||c))h=[];else{let I=d==="or";h=[];for(let T=0;T<t.length;T++){let k=t[T];if(!(n&&!k.emergency)&&!(a&&!k.military)&&!(s&&k.onGround)&&!(c&&!k.onGround)&&!(C&&!vt(k,"any",l))){if(y){let B=!I;for(let R=0;R<g.length;R++){let N=g[R],z=vt(k,N.field,N.value);if(I){if(z){B=!0;break}}else if(!z){B=!1;break}}if(!B)continue}h.push(k)}}}}return Z={dataRef:t,dataLength:t.length,filterKey:f,result:h},h}function ge(){let t=ot().slice();return de(t),t}function Ct(t){if(t.emergency)return $("--accent-red");if(t.military)return $("--accent-amber");if(t.onGround)return $("--text-muted");let i=t.altitude||0;return i<1e4?$("--accent-cyan"):i<25e3?$("--accent-blue"):$("--accent-purple")}function kt(t){let i=t.onGround?"On Ground":t.altitude!=null?`${t.altitude.toLocaleString()} ft`:"Unknown",l=t.verticalRate!=null?t.verticalRate>100?` \u2197 +${t.verticalRate} fpm`:t.verticalRate<-100?` \u2198 ${t.verticalRate} fpm`:" \u2794 level":"",n=t.speedKts!=null?`${t.speedKts} kts (${Math.round(t.speedKts*1.15078)} mph)`:"Unknown",a=t.track!=null?`${t.track}\xB0`:"N/A",s=t.emergency?`<span style="color: var(--accent-red-light); font-weight: 700;">\u{1F6A8} ${u(t.squawk)} (EMERGENCY)</span>`:u(t.squawk||"1200"),c="";if(Array.isArray(r.currentFacilities)&&r.currentFacilities.length>0){let d=1/0,g=null;for(let o of r.currentFacilities){let f=o.lat||o.latitude,h=o.lon||o.longitude;if(f!=null&&h!=null){let y=Q(t.lat,t.lon,Number(f),Number(h));y<d&&(d=y,g=o)}}g&&d<100&&(c=`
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
          <div class="flight-popup-val">${a}</div>
        </div>
        <div>
          <div class="flight-popup-label">Squawk</div>
          <div class="flight-popup-val">${s}</div>
        </div>
        <div>
          <div class="flight-popup-label">ICAO Hex</div>
          <div class="flight-popup-val" style="font-family: monospace;">${u(t.hex)}</div>
        </div>
        ${c}
      </div>
      <div style="margin-top: 14px; padding-top: 6px; display: flex; gap: 8px; justify-content: flex-end;">
        <button type="button" class="btn-flight-action" data-click-action="addFlightFilterChip" data-action-arg="callsign" data-action-arg2="${u(t.callsign||t.hex)}">\u2795 Filter Only This</button>
        <a class="btn-flight-action" href="https://globe.adsbexchange.com/?icao=${encodeURIComponent(t.hex)}" target="_blank" rel="noopener noreferrer">\u{1F310} ADS-B View</a>
      </div>
    </div>
  `}function v(){!r.layerGroups.flights||!r.mapInstance||!x("flights")||typeof L>"u"||(bt(),F&&F.redraw())}function p(){let t=document.getElementById("flight-radar-panel");if(!t||!x("flights"))return;let l=(r.mapInstance?r.mapInstance.getZoom():8)<8,n=ge(),a=e.loading?"animation: spin 1s linear infinite; display: inline-block;":"";if(e.boxCollapsed){t.innerHTML=`
      <div class="flight-panel-header">
        <button type="button" class="btn-reset flight-panel-title flight-panel-title-btn" data-click-action="toggleFlightBoxCollapse" aria-expanded="false">
          <span class="flight-live-dot"></span>
          <span>\u2708\uFE0F LIVE FLIGHTS (${n.length}/${e.rawCount})</span>
        </button>
        <div class="flight-panel-actions">
          ${P({label:"Refresh flights",title:"Refresh Flights",className:"btn-flight-action",icon:"\u{1F504}",iconStyle:a,attrs:{"data-click-action":"fetchLiveFlights"}})}
          <button type="button" class="btn-flight-action" data-click-action="toggleFlightBoxCollapse" title="Expand Flights Panel">\u25BE Expand</button>
        </div>
      </div>
    `;return}let s=e.searchChips.map(o=>`
      <span class="flight-chip">
        <span>${o.field==="any"?"Any":u(o.field)}: <strong>${u(o.value)}</strong></span>
        <button type="button" class="btn-reset chip-remove" data-click-action="removeFlightFilterChip" data-action-arg="${u(o.id)}" title="Remove filter" aria-label="Remove filter ${u(o.value)}">\u2715</button>
      </span>
    `).join(""),c="No aircraft match active criteria.";e.loading?c="Scanning airspace...":!e.showAll&&e.searchChips.length===0&&!e.textFilter&&!e.emergencyOnly&&!e.militaryOnly&&!e.airborneOnly&&!e.groundOnly&&(c="Enter a search query or filter above to track aircraft, or toggle 'Show All Flights'.");let d=n.length>0?n.slice(0,50).map(o=>{let f=o.onGround?"GND":`${Math.round((o.altitude||0)/1e3)}k ft`,h=o.verticalRate>100?"\u2197":o.verticalRate<-100?"\u2198":"\u2794",y=Ct(o);return`
          <button type="button" class="btn-reset flight-item-row ${e.selectedHex===o.hex?"selected":""}" data-click-action="focusFlightOnMap" data-action-arg="${u(o.hex)}">
            <span class="flight-item-callsign">
              <span style="color: ${y}; font-size: 12px;">\u2708\uFE0F</span>
              <span>${u(o.callsign||o.hex)}</span>
              ${o.type?`<span class="flight-item-type">${u(o.type)}</span>`:""}
              ${o.emergency?'<span style="color: var(--accent-red-light); font-weight: 800; font-size: var(--font-size-xs);">\u{1F6A8} 7700</span>':""}
              ${o.military?'<span style="color: var(--accent-amber); font-weight: 800; font-size: var(--font-size-xs);">MIL</span>':""}
            </span>
            <span style="display: flex; align-items: center; gap: 8px;">
              <span class="flight-item-alt" style="color: ${y};">
                <span>${h}</span>
                <span>${f}</span>
              </span>
              <span class="flight-item-spd">${o.speedKts!=null?`${o.speedKts}kt`:""}</span>
            </span>
          </button>
        `}).join(""):`
      <div style="color: var(--text-dim); text-align: center; padding: 16px; font-size: var(--font-size-xs);">
        ${c}
        ${!e.showAll&&(e.searchChips.length>0||e.textFilter)?'<br><button class="btn-flight-action" style="margin-top: 6px;" data-click-action="resetFlightFilters">Reset Filters</button>':""}
      </div>
    `;if(t.querySelector(".flight-panel-body")){let o=t.querySelector(".flight-panel-count-badge");o&&(o.textContent=e.showAll?`${n.length} all / ${e.rawCount} tracked`:`${n.length} matching / ${e.rawCount} tracked`);let f=t.querySelector(".flight-refresh-spin");f&&(f.style.animation=e.loading?"spin 1s linear infinite":"none",f.style.display=e.loading?"inline-block":"");let h=document.getElementById("chk-flight-show-all"),y=document.getElementById("flight-zoom-hint");h&&(h.checked=e.showAll,h.disabled=l),y&&(y.style.display=l?"inline":"none");let C=document.getElementById("flight-search-section"),O=document.getElementById("flight-all-mode-banner");C&&(C.style.display=e.showAll?"none":"flex"),O&&(O.style.display=e.showAll?"block":"none");let I=document.getElementById("flight-settings-tray");I&&(I.style.display=e.settingsOpen?"flex":"none");let T=document.getElementById("btn-flight-settings-toggle");T&&T.classList.toggle("active",e.settingsOpen);let k=document.getElementById("btn-flight-mode-radius");k&&(k.textContent=`\u2699\uFE0F ${e.radiusNm} NM`,k.classList.toggle("active",e.settingsOpen));let B=document.getElementById("btn-flight-refresh-toggle");B&&B.classList.toggle("active",e.autoRefresh);let R=document.getElementById("flight-panel-radius-slider");R&&(R.value=e.radiusNm);let N=document.getElementById("flight-panel-radius-badge");N&&(N.textContent=`${e.radiusNm} NM`);let z=document.getElementById("chk-flight-panel-refresh");z&&(z.checked=e.autoRefresh);let st=t.querySelector(".flight-match-mode-btn");st&&(st.textContent=e.matchMode==="or"?"Match: ANY (OR)":"Match: ALL (AND)");let rt=document.getElementById("flight-chips-list");rt&&(rt.innerHTML=s);let ct=document.getElementById("flight-chips-clear-btn");ct&&(ct.style.display=e.searchChips.length>0?"inline":"none");let X=t.querySelector(".flight-table-container");X&&(e.error?nt(X,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>A()}):X.innerHTML=d),t.querySelector("#pill-flight-emergency")?.classList.toggle("active",e.emergencyOnly),t.querySelector("#pill-flight-military")?.classList.toggle("active",e.militaryOnly),t.querySelector("#pill-flight-airborne")?.classList.toggle("active",e.airborneOnly),t.querySelector("#pill-flight-ground")?.classList.toggle("active",e.groundOnly);return}if(t.innerHTML=`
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
        ${P({label:"Refresh flights",title:"Refresh Now",className:"btn-flight-action",icon:"\u{1F504}",iconClassName:"flight-refresh-spin",iconStyle:a,attrs:{"data-click-action":"fetchLiveFlights"}})}
        <button type="button" class="btn-flight-action ${e.autoRefresh?"active":""}" id="btn-flight-refresh-toggle" data-click-action="toggleFlightAutoRefresh" title="Toggle 10s Auto-Refresh">
          \u23F1\uFE0F 10s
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
          <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-light);">Auto-Refresh Airspace (10s):</span>
          ${gt({id:"chk-flight-panel-refresh",label:"Auto-refresh airspace every 10 seconds",checked:!!e.autoRefresh,attrs:{"data-change-action":"toggleFlightAutoRefreshChecked"}})}
        </div>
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
          <span id="flight-chips-list" style="display: inline-flex; flex-wrap: wrap; gap: 4px;">${s}</span>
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
  `,e.error){let o=t.querySelector(".flight-table-container");o&&nt(o,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>A()})}}ft({enableFlightTrackingLayer:Ft,disableFlightTrackingLayer:Lt,stopFlightRefresh:S,findIntersectingFlights:_t,startFollowingFlight:V,stopFollowingFlight:W,isFollowingFlight:Et});typeof window<"u"&&(window.enableFlightTrackingLayer=Ft,window.disableFlightTrackingLayer=Lt,window.toggleFlightShowAll=Dt,window.stopFlightRefresh=S,window.toggleFlightAutoRefresh=Ht,window.toggleFlightSettingsTray=qt,window.setFlightRadius=Kt,window.toggleFlightBoxCollapse=Ut,window.addFlightFilterFromInput=Gt,window.addFlightTextFilterAsChip=Vt,window.addFlightFilterChip=Wt,window.removeFlightFilterChip=jt,window.clearAllFlightChips=Yt,window.toggleFlightMatchMode=Xt,window.setFlightTextFilter=Jt,window.toggleFlightEmergencyFilter=Qt,window.toggleFlightMilitaryFilter=te,window.toggleFlightAirborneFilter=ee,window.toggleFlightGroundFilter=ne,window.setFlightSort=ie,window.focusFlightOnMap=oe,window.fetchLiveFlights=A);export{Wt as addFlightFilterChip,Gt as addFlightFilterFromInput,Vt as addFlightTextFilterAsChip,de as applyFlightSorting,kt as buildFlightPopupContent,Yt as clearAllFlightChips,Pt as createFlightCanvasLayer,Lt as disableFlightTrackingLayer,Ft as enableFlightTrackingLayer,A as fetchLiveFlights,_t as findIntersectingFlights,oe as focusFlightOnMap,Ct as getAltitudeColor,ge as getFilteredAndSortedFlights,ot as getFilteredFlights,Et as isFollowingFlight,vt as matchAircraftField,m as matchWildcard,Zt as onFlightMapMoveEnd,At as onFlightMapZoomChange,jt as removeFlightFilterChip,v as renderFlightMarkers,Kt as setFlightRadius,ie as setFlightSort,Jt as setFlightTextFilter,j as shouldPollLiveFlights,Y as startFlightRefresh,V as startFollowingFlight,we as startFollowingFlightByHex,S as stopFlightRefresh,W as stopFollowingFlight,ee as toggleFlightAirborneFilter,Ht as toggleFlightAutoRefresh,Ut as toggleFlightBoxCollapse,Qt as toggleFlightEmergencyFilter,ne as toggleFlightGroundFilter,Xt as toggleFlightMatchMode,te as toggleFlightMilitaryFilter,qt as toggleFlightSettingsTray,Dt as toggleFlightShowAll,p as updateFlightPanelUI};
