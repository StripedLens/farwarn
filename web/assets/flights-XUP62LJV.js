// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{a as nt}from"./chunk-YX5AREGI.js";import{E as ft,K as b,f as ht,g as et}from"./chunk-4DJTEKHN.js";import{a as gt,b as N}from"./chunk-OUF22B5C.js";import"./chunk-UPQL7ZGN.js";import{C as u,E as J,I as Q,a as d,e as M,ga as tt,ia as dt}from"./chunk-WFKMDQB3.js";var e=d.flights,bt=1e4,$t=2200,Mt=12,St=typeof navigator<"u"&&(/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent||"")||Number(navigator.hardwareConcurrency)>0&&Number(navigator.hardwareConcurrency)<=4),It=St?66:33,w=new Map,it=new Map,F=null,x=null,P=null,pt=0,H=[],ut=!1,mt=!1,q=!1,D=null;function Bt(t){let i=t||M("--accent-cyan");if(it.has(i))return it.get(i);let l=64,n=document.createElement("canvas");n.width=l,n.height=l;let o=n.getContext("2d");return o&&(o.translate(l/2,l/2),o.scale(2.4,2.4),o.fillStyle=i,o.strokeStyle="rgba(2, 6, 23, 0.9)",o.lineWidth=1.2,o.lineJoin="round",o.beginPath(),o.moveTo(0,-11.5),o.lineTo(1.8,-5),o.lineTo(10.5,1.5),o.lineTo(10.5,3.6),o.lineTo(1.8,1.2),o.lineTo(1.4,6.8),o.lineTo(4.4,9.2),o.lineTo(4.4,10.6),o.lineTo(0,9.2),o.lineTo(-4.4,10.6),o.lineTo(-4.4,9.2),o.lineTo(-1.4,6.8),o.lineTo(-1.8,1.2),o.lineTo(-10.5,3.6),o.lineTo(-10.5,1.5),o.lineTo(-1.8,-5),o.closePath(),o.fill(),o.stroke()),it.set(i,n),n}function G(t){return(t%360+360)%360}function Tt(t,i,l){let n=G(i)-G(t);return n>180&&(n-=360),n<-180&&(n+=360),G(t+n*l)}function yt(t,i,l,n,o){if(!l||l<5||n==null||Number.isNaN(Number(n))||o<=0)return{lat:t,lon:i};let a=Math.min(Mt,o),c=l*1.15078*a/3600,g=n*Math.PI/180,s=Math.max(.2,Math.cos(t*Math.PI/180));return{lat:t+c*Math.cos(g)/69,lon:i+c*Math.sin(g)/(69.172*s)}}function K(t,i){let l=Math.max(0,(i-t.updatedAtMs)/1e3),n=yt(t.targetLat,t.targetLon,t.ac.speedKts,t.targetTrack,l);if(i>=t.blendEndMs||t.blendEndMs<=t.updatedAtMs)return{lat:n.lat,lon:n.lon,track:t.targetTrack};let o=Math.max(0,Math.min(1,(i-t.updatedAtMs)/(t.blendEndMs-t.updatedAtMs))),a=o<.5?2*o*o:1-(-2*o+2)**2/2,r=yt(t.startLat,t.startLon,t.startSpeedKts??t.ac.speedKts,t.startTrack,l);return{lat:r.lat+(n.lat-r.lat)*a,lon:r.lon+(n.lon-r.lon)*a,track:Tt(t.startTrack,t.targetTrack,a)}}function Rt(t){if(!t||typeof t!="object")return null;let i=Number(t.lat??t.rr_lat),l=Number(t.lon??t.rr_lon),n=String(t.hex||"").trim().toUpperCase();if(!n||Number.isNaN(i)||Number.isNaN(l))return null;let o=t.alt_baro??t.alt_geom??t.altitude,a=o==="ground"||!!t.gnd||Number(o)===0,r=a?0:Number.isFinite(Number(o))?Number(o):0,c=Number.isFinite(Number(t.gs??t.tas??t.ias))?Math.round(Number(t.gs??t.tas??t.ias)):null,g=Number.isFinite(Number(t.track??t.mag_heading??t.true_heading))?Math.round(Number(t.track??t.mag_heading??t.true_heading)):0,s=Number.isFinite(Number(t.baro_rate??t.geom_rate))?Math.round(Number(t.baro_rate??t.geom_rate)):0,h=t.squawk?String(t.squawk).trim():"",f=["7500","7600","7700"].includes(h)||t.emergency&&t.emergency!=="none",m=(Number(t.dbFlags)&1)===1;return{hex:n,callsign:String(t.flight||t.r||n).trim(),registration:String(t.r||"").trim().toUpperCase(),type:String(t.t||"").trim(),lat:i,lon:l,altitude:r,onGround:a,speedKts:c,track:g,verticalRate:s,squawk:h,emergency:!!f,military:!!m}}var U=null;function Nt(){return U||(typeof L<"u"&&L.Layer&&(U=L.Layer.extend({onAdd:function(t){this._map=t,this._canvas||(this._canvas=L.DomUtil.create("canvas","leaflet-flight-canvas-layer leaflet-zoom-animated"),this._canvas.style.position="absolute",this._canvas.style.top="0",this._canvas.style.left="0",this._canvas.style.pointerEvents="none");let i=typeof t.getPane=="function"?t.getPane("flightsPane"):null;!i&&typeof t.createPane=="function"&&(i=t.createPane("flightsPane"),i.style.zIndex="470",i.style.pointerEvents="none"),!i&&typeof t.getPane=="function"&&(i=t.getPane("overlayPane")),i&&!this._canvas.parentNode&&i.appendChild(this._canvas),t.on("move",this.redraw,this),t.on("resize",this.redraw,this),t.on("zoom",this.redraw,this),t.on("viewreset",this.redraw,this),t.on("zoomanim",this._onZoomAnim,this),this.redraw()},onRemove:function(t){this._canvas?.parentNode&&this._canvas.parentNode.removeChild(this._canvas),t.off("move",this.redraw,this),t.off("resize",this.redraw,this),t.off("zoom",this.redraw,this),t.off("viewreset",this.redraw,this),t.off("zoomanim",this._onZoomAnim,this)},_onZoomAnim:function(t){if(!this._canvas||!this._map)return;let i=this._map.getZoomScale(t.zoom),l=this._map._getCenterOffset(t.center)._multiplyBy(-i).add(this._map._getMapPanePos());L.DomUtil.setTransform&&L.DomUtil.setTransform(this._canvas,l,i)},redraw:function(){if(!this._canvas||!this._map||!b("flights"))return;let t=this._map.getSize(),i=Math.min(window.devicePixelRatio||1,2),l=this._map.containerPointToLayerPoint([0,0]);L.DomUtil.setTransform?L.DomUtil.setTransform(this._canvas,l,1):L.DomUtil.setPosition(this._canvas,l),(this._canvas.width!==Math.round(t.x*i)||this._canvas.height!==Math.round(t.y*i))&&(this._canvas.width=Math.round(t.x*i),this._canvas.height=Math.round(t.y*i),this._canvas.style.width=`${t.x}px`,this._canvas.style.height=`${t.y}px`);let n=this._canvas.getContext("2d");if(!n)return;n.save(),n.setTransform(i,0,0,i,0,0),n.clearRect(0,0,t.x,t.y);let o=at(),a=performance.now(),r=[],c=28;for(let g of o){let s=w.get(g.hex),h=s?K(s,a):{lat:g.lat,lon:g.lon,track:g.track||0},f=this._map.latLngToContainerPoint([h.lat,h.lon]);if(f.x<-c||f.x>t.x+c||f.y<-c||f.y>t.y+c)continue;let m=e.selectedHex===g.hex,C=Ct(g),E=Bt(C),S=h.track*Math.PI/180;n.save(),n.translate(f.x,f.y),m&&(n.beginPath(),n.arc(0,0,14,0,Math.PI*2),n.strokeStyle=M("--accent-cyan"),n.lineWidth=2,n.stroke()),n.rotate(S),n.drawImage(E,-11,-11,22,22),n.restore(),r.push({ac:g,x:f.x,y:f.y,lat:h.lat,lon:h.lon})}H=r,n.restore()}})),U)}function _t(){let t=Nt();return t?new t:null}function xt(){let t=d.layerGroups.flights;t&&(F||(F=_t()),F&&(t.hasLayer(F)||t.addLayer(F)))}function j(t,i=null){if(!d.mapInstance||!t)return;let l=d.mapInstance,n=w.get(t.hex),o=n?K(n,performance.now()):{lat:i?.[0]??t.lat,lon:i?.[1]??t.lon};D===null&&(D=l.options.scrollWheelZoom??!0),l.options.scrollWheelZoom="center",e.followHex=t.hex,e.selectedHex=t.hex,q=!0;try{l.setView([o.lat,o.lon],l.getZoom(),{animate:!1})}finally{q=!1}Ot(t,[o.lat,o.lon]),F&&F.redraw(),p()}function Ae(t){if(!t)return!1;let i=String(t).toLowerCase(),l=H.find(o=>String(o.ac?.hex||"").toLowerCase()===i);if(l)return j(l.ac,[l.lat,l.lon]),!0;let n=(e.data||[]).find(o=>String(o?.hex||"").toLowerCase()===i);return n?(j(n,[n.lat,n.lon]),!0):!1}function Pt(){return!!e.followHex}function V(t=!0){let i=d.mapInstance,l=!!e.followHex;e.followHex=null,i&&D!==null&&(i.options.scrollWheelZoom=D,D=null),t&&x&&i?.hasLayer(x)&&i.closePopup(x),l&&(e.selectedHex=null,F&&F.redraw(),p())}function Et(t,i=null){if(!b("flights")||!d.mapInstance||!t)return[];let l=i||d.mapInstance.latLngToContainerPoint(t);if(!l)return[];let n=324,o=[];if(H.length>0)for(let a of H){let r=a.x-l.x,c=a.y-l.y,g=r*r+c*c;g<n&&o.push({ac:a.ac,x:a.x,y:a.y,lat:a.lat,lon:a.lon,distSq:g})}else{let a=at(),r=typeof performance<"u"?performance.now():Date.now();for(let c of a){let g=w.get(c.hex),s=g?K(g,r):{lat:c.lat,lon:c.lon};if(s.lat==null||s.lon==null)continue;let h=d.mapInstance.latLngToContainerPoint([s.lat,s.lon]),f=h.x-l.x,m=h.y-l.y,C=f*f+m*m;C<n&&o.push({ac:c,x:h.x,y:h.y,lat:s.lat,lon:s.lon,distSq:C})}}return o.sort((a,r)=>a.distSq-r.distSq),o}function Ot(t,i){!d.mapInstance||typeof L>"u"||(x||(x=L.popup({className:"flight-custom-popup",closeButton:!0,autoPan:!1})),x.setLatLng(i||[t.lat,t.lon]).setContent(kt(t)).openOn(d.mapInstance))}function wt(){if(lt(),typeof requestAnimationFrame>"u")return;let t=i=>{if(!b("flights")||typeof document<"u"&&document.hidden){P=null;return}if(i-pt>=It&&w.size>0){if(pt=i,e.followHex&&d.mapInstance&&w.has(e.followHex)){let l=w.get(e.followHex),n=K(l,performance.now());q=!0;try{d.mapInstance.setView([n.lat,n.lon],d.mapInstance.getZoom(),{animate:!1})}finally{q=!1}x&&d.mapInstance.hasLayer(x)&&x.setLatLng([n.lat,n.lon])}F&&F.redraw()}P=requestAnimationFrame(t)};P=requestAnimationFrame(t)}function lt(){P!==null&&typeof cancelAnimationFrame<"u"&&(cancelAnimationFrame(P),P=null)}function ot(){let t=Array.isArray(e.searchChips)&&e.searchChips.length>0,i=!!String(e.textFilter||"").trim(),l=!!(e.emergencyOnly||e.militaryOnly||e.airborneOnly||e.groundOnly);return t||i||l}function W(){if(ot())return!0;let t=typeof d.mapInstance?.getZoom=="function"?d.mapInstance.getZoom():8;return!!e.showAll&&t>=8}function zt(){if(!Array.isArray(e.data)||e.data.length===0||!e.lastFetched)return!0;let t=e.lastFetched instanceof Date?e.lastFetched.getTime():Number(e.lastFetched);return Number.isFinite(t)?Date.now()-t>=bt:!0}function $(){b("flights")&&!e.loading&&zt()&&A()}function Zt(){typeof document>"u"||!b("flights")||(document.hidden?(I(),lt()):(W()&&A(),e.autoRefresh&&Y(),wt()))}function Ft(){let t=document.getElementById("flight-radar-panel");t&&(t.style.display="flex"),xt(),d.mapInstance&&!e.zoomListenerAttached&&(d.mapInstance.on("zoomend",At),d.mapInstance.on("moveend",Dt),e.zoomListenerAttached=!0),d.mapInstance&&!mt&&(d.mapInstance.on("dragstart",()=>V(!0)),d.mapInstance.on("popupclose",l=>{l.popup===x&&V(!1)}),mt=!0),typeof document<"u"&&!ut&&(document.addEventListener("visibilitychange",Zt),ut=!0);let i=typeof d.mapInstance?.getZoom=="function"?d.mapInstance.getZoom():8;ot()?e.showAllPausedByZoom=!1:i>=8?(e.showAll=!0,e.showAllPausedByZoom=!1):(e.showAll=!1,e.showAllPausedByZoom=!0),p(),W()&&A(),Y(),wt()}function At(){if(!d.mapInstance||!b("flights"))return;let t=d.mapInstance.getZoom();if(t<8&&e.showAll)e.showAll=!1,e.showAllPausedByZoom=!0,J("\u2708\uFE0F Show All Flights disabled (zoom is wider than level 8)","warning",3500),v();else if(t>=8&&e.showAllPausedByZoom&&!ot()){e.showAll=!0,e.showAllPausedByZoom=!1,v(),p(),$();return}p()}function Dt(){!d.mapInstance||!b("flights")||q||(At(),e.moveDebounceTimer&&clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=setTimeout(()=>{e.moveDebounceTimer=null,b("flights")&&(W()&&!e.loading&&A(),Y())},400))}function Ht(t){e.showAllPausedByZoom=!1;let i=typeof d.mapInstance?.getZoom=="function"?d.mapInstance.getZoom():8;if(t&&i<8){e.showAll=!1,J("Cannot show all flights at zoom wider than 8. Please zoom in closer first.","warning",4e3),p();return}e.showAll=!!t,v(),p(),e.showAll&&$()}function Lt(){e.showAllPausedByZoom=!1;let t=document.getElementById("flight-radar-panel");t&&(t.style.display="none"),V(!0),I(),lt(),x&&d.mapInstance&&d.mapInstance.closePopup(x);let i=d.layerGroups.flights;i&&i.clearLayers(),e.markersMap.clear(),e.error=null,et("flights"),w.clear(),H=[]}function Y(){I(),e.autoRefresh&&(e.timer=setInterval(()=>{typeof document<"u"&&document.hidden||(b("flights")?W()&&A():I())},bt))}function I(){e.timer&&(clearInterval(e.timer),e.timer=null),e.moveDebounceTimer&&(clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=null)}function qt(t){e.autoRefresh=t===void 0?!e.autoRefresh:!!t,localStorage.setItem("flight_auto_refresh",String(e.autoRefresh));let i=document.getElementById("chk-flight-panel-refresh");i&&(i.checked=e.autoRefresh);let l=document.getElementById("btn-flight-refresh-toggle");l&&l.classList.toggle("active",e.autoRefresh),e.autoRefresh&&b("flights")?Y():I(),p()}function Kt(){e.settingsOpen=!e.settingsOpen,p()}function Ut(t){let i=Number(t);e.radiusNm=Number.isNaN(i)?150:Math.max(25,Math.min(250,i)),localStorage.setItem("flight_radius_nm",String(e.radiusNm));let l=document.getElementById("flight-panel-radius-badge");l&&(l.textContent=`${e.radiusNm} NM`);let n=document.getElementById("btn-flight-mode-radius");n&&(n.textContent=`\u2699\uFE0F ${e.radiusNm} NM`),b("flights")&&A()}function Gt(){e.boxCollapsed=!e.boxCollapsed;let t=document.getElementById("flight-radar-panel");t&&(e.boxCollapsed?t.classList.add("collapsed"):t.classList.remove("collapsed")),p()}function jt(){let t=document.getElementById("flight-field-input"),i=document.getElementById("flight-multi-input");if(!i?.value.trim())return;let l=t?t.value:"callsign",o=i.value.trim().split(/[,\s]+/).map(r=>r.trim()).filter(Boolean);for(let r of o){let c=r.toUpperCase();e.searchChips.some(g=>g.field===l&&g.value===c)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:l,value:c})}i.value="",e.showAll=!1,e.showAllPausedByZoom=!1,v(),p(),o.some(r=>["callsign","reg","hex","squawk"].includes(l)&&!r.includes("*")&&!r.includes("?"))?A():$()}function Vt(){let t=document.getElementById("flight-text-filter-input"),i=(t?t.value:e.textFilter).trim();if(!i)return;let l=i.split(/[,\s]+/).map(n=>n.trim()).filter(Boolean);for(let n of l){let o=n.toUpperCase();e.searchChips.some(a=>a.field==="any"&&a.value===o)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:"any",value:o})}e.textFilter="",t&&(t.value=""),e.showAll=!1,e.showAllPausedByZoom=!1,v(),p(),$()}function Wt(t,i){if(!i)return;let l=String(i).toUpperCase().trim();e.searchChips.some(o=>o.field===t&&o.value===l)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:t,value:l}),e.showAll=!1,e.showAllPausedByZoom=!1,v(),p(),["callsign","reg","hex","squawk"].includes(t)&&!l.includes("*")&&!l.includes("?")?A():$()}function Yt(t){e.searchChips=e.searchChips.filter(i=>i.id!==t),v(),p()}function Xt(){e.searchChips=[],v(),p()}function Jt(){e.matchMode=e.matchMode==="or"?"and":"or",v(),p()}function Qt(t){e.textFilter=String(t||""),e.textFilter.trim()&&(e.showAll=!1,e.showAllPausedByZoom=!1),v(),p(),e.textFilter.trim()&&$()}function te(){e.emergencyOnly=!e.emergencyOnly,e.emergencyOnly&&(e.showAll=!1,e.showAllPausedByZoom=!1),v(),p(),e.emergencyOnly&&$()}function ee(){e.militaryOnly=!e.militaryOnly,e.militaryOnly&&(e.showAll=!1,e.showAllPausedByZoom=!1),v(),p(),e.militaryOnly&&$()}function ne(){e.airborneOnly=!e.airborneOnly,e.airborneOnly&&(e.groundOnly=!1,e.showAll=!1,e.showAllPausedByZoom=!1),v(),p(),e.airborneOnly&&$()}function ie(){e.groundOnly=!e.groundOnly,e.groundOnly&&(e.airborneOnly=!1,e.showAll=!1,e.showAllPausedByZoom=!1),v(),p(),e.groundOnly&&$()}function le(t){e.sortBy=t||"callsign",v(),p()}async function oe(t,i,l){let n=[`https://api.adsb.lol/v2/point/${t}/${i}/${l}`,`https://opendata.adsb.fi/api/v2/lat/${t}/lon/${i}/dist/${l}`];for(let o of n)try{let a=typeof AbortController<"u"?new AbortController:null,r=a?setTimeout(()=>a.abort(),4500):null,c=await fetch(o,a?{signal:a.signal}:void 0);if(r&&clearTimeout(r),!c.ok)continue;let g=await c.json(),s=Array.isArray(g?.ac)?g.ac:Array.isArray(g?.aircraft)?g.aircraft:null;if(!s)continue;return s.map(Rt).filter(Boolean)}catch{}return null}function ae(t,i,l,n){let o=g=>g*Math.PI/180,a=o(n-i),r=Math.sin(a)*Math.cos(o(l)),c=Math.cos(o(t))*Math.sin(o(l))-Math.sin(o(t))*Math.cos(o(l))*Math.cos(a);return G(Math.atan2(r,c)*180/Math.PI)}function se(t){let i=performance.now(),l=new Set;for(let n of t){l.add(n.hex);let o=w.get(n.hex);if(o){let a=K(o,i),r=n.track;(r==null||r===0)&&o.rawLat!=null&&o.rawLon!=null&&Q(o.rawLat,o.rawLon,n.lat,n.lon)>.05&&(r=Math.round(ae(o.rawLat,o.rawLon,n.lat,n.lon))),w.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:a.lat,startLon:a.lon,startTrack:a.track,startSpeedKts:o.ac?.speedKts??n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:r??o.targetTrack??0,updatedAtMs:i,blendEndMs:i+$t})}else w.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:n.lat,startLon:n.lon,startTrack:n.track||0,startSpeedKts:n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:n.track||0,updatedAtMs:i,blendEndMs:i})}for(let n of w.keys())l.has(n)||w.delete(n);if(e.followHex&&x&&d.mapInstance?.hasLayer(x)){let n=w.get(e.followHex)?.ac;n&&x.setContent(kt(n))}}function re(t){let l=w.get(t)?.ac||e.data.find(n=>n.hex===t);l&&d.mapInstance&&j(l)}async function A(){if(!(!d.mapInstance||!b("flights"))){e.loading=!0,p();try{let t=d.mapInstance.getCenter(),i=t.lat.toFixed(3),l=t.lng.toFixed(3),n=e.radiusNm,o=[];for(let c of e.searchChips)["callsign","reg","hex","squawk"].includes(c.field)&&c.value&&!c.value.includes("*")&&!c.value.includes("?")&&o.push(`${c.field}:${encodeURIComponent(c.value)}`);let a=o.slice(0,10).join(","),r=null;if(a||(r=await oe(i,l,n)),!r){let c=`/api/flights?lat=${i}&lon=${l}&radius=${n}`;a&&(c+=`&lookup=${a}`);let g={},s=localStorage.getItem("admin_key")||localStorage.getItem("admin_api_key")||"";s&&(g["X-Admin-Key"]=s);let h=await dt(c,{headers:g});r=Array.isArray(h?.aircraft)?h.aircraft:[]}e.error=null,et("flights"),e.data=r,e.rawCount=e.data.length,e.lastFetched=new Date,se(e.data)}catch(t){let i=t instanceof tt?t:new tt(t?.message||"Unable to reach live flights feed",{status:0,code:"NETWORK_ERROR",endpoint:"/api/flights",method:"GET",isNetworkError:!0});i.status?console.warn("Live flights API error:",i.status,i.message):console.error("Failed to query live flights:",t),e.error=i,ht("flights",{label:"Live Flights",statusText:i.status?`HTTP ${i.status}`:"API Error",severity:"error",onRetry:()=>A()})}finally{e.loading=!1,v(),p()}}}var ce=256,_=new Map,Z={dataRef:null,dataLength:-1,filterKey:"",result:[]};function de(t){if(_.has(t))return _.get(t);let i="^"+t.replace(/[.+^${}()|[\]\\]/g,"\\$&").replace(/\*/g,".*").replace(/\?/g,".")+"$",l=null;try{l=new RegExp(i,"i")}catch{l=null}if(_.size>=ce){let n=_.keys().next().value;_.delete(n)}return _.set(t,l),l}function ge(t){if(!Array.isArray(t)||t.length===0)return"";let i="";for(let l=0;l<t.length;l++){let n=t[l],o=n?.field==null?"":String(n.field),a=n?.value==null?"":String(n.value);i+=`${o.length}:${o}|${a.length}:${a};`}return i}function y(t,i){if(!t)return!1;if(!i||i==="*")return!0;let l=String(t).toUpperCase().trim(),n=String(i).toUpperCase().trim();if(l===n)return!0;if(n.includes("*")||n.includes("?")){let o=de(n);return o?o.test(l):l.includes(n.replace(/[*?]/g,""))}return l.includes(n)}function vt(t,i,l){if(!l)return!0;let n=String(l).trim();switch(i){case"callsign":return y(t.callsign,n);case"reg":return y(t.registration||t.reg,n);case"hex":return y(t.hex,n);case"type":return y(t.type,n)||y(t.typeDesc,n);case"airline":return y(t.airline,n)||y(t.operator,n);case"squawk":return y(t.squawk,n);case"any":return y(t.callsign,n)||y(t.hex,n)||y(t.registration||t.reg,n)||y(t.type,n)||y(t.typeDesc,n)||y(t.airline,n)||y(t.operator,n)||y(t.squawk,n);default:return y(t.callsign,n)||y(t.hex,n)}}function he(t){if(e.sortBy==="callsign")t.sort((i,l)=>(i.callsign||i.hex).localeCompare(l.callsign||l.hex));else if(e.sortBy==="alt_desc")t.sort((i,l)=>(l.altitude||0)-(i.altitude||0));else if(e.sortBy==="alt_asc")t.sort((i,l)=>(i.altitude||0)-(l.altitude||0));else if(e.sortBy==="speed_desc")t.sort((i,l)=>(l.speedKts||0)-(i.speedKts||0));else if(e.sortBy==="nearest"&&d.mapInstance){let i=d.mapInstance.getCenter();t.sort((l,n)=>{let o=Math.hypot(l.lat-i.lat,l.lon-i.lng),a=Math.hypot(n.lat-i.lat,n.lon-i.lng);return o-a})}}function at(){let t=Array.isArray(e.data)?e.data:[],i=!!e.showAll,l=String(e.textFilter||"").trim(),n=!!e.emergencyOnly,o=!!e.militaryOnly,a=!!e.airborneOnly,r=!!e.groundOnly,c=e.matchMode||"or",g=Array.isArray(e.searchChips)?e.searchChips:[],s=ge(g),h=`${i?1:0}|${n?1:0}|${o?1:0}|${a?1:0}|${r?1:0}|${c}|${l.length}:${l}|${s}`;if(Z.dataRef===t&&Z.dataLength===t.length&&Z.filterKey===h)return Z.result;let f;if(i)f=t.slice();else{let m=g.length>0,C=!!l;if(!m&&!C&&!(n||o||a||r))f=[];else{let S=c==="or";f=[];for(let B=0;B<t.length;B++){let k=t[B];if(!(n&&!k.emergency)&&!(o&&!k.military)&&!(a&&k.onGround)&&!(r&&!k.onGround)&&!(C&&!vt(k,"any",l))){if(m){let T=!S;for(let R=0;R<g.length;R++){let O=g[R],z=vt(k,O.field,O.value);if(S){if(z){T=!0;break}}else if(!z){T=!1;break}}if(!T)continue}f.push(k)}}}}return Z={dataRef:t,dataLength:t.length,filterKey:h,result:f},f}function fe(){let t=at().slice();return he(t),t}function Ct(t){if(t.emergency)return M("--accent-red");if(t.military)return M("--accent-amber");if(t.onGround)return M("--text-muted");let i=t.altitude||0;return i<1e4?M("--accent-cyan"):i<25e3?M("--accent-blue"):M("--accent-purple")}function kt(t){let i=t.onGround?"On Ground":t.altitude!=null?`${t.altitude.toLocaleString()} ft`:"Unknown",l=t.verticalRate!=null?t.verticalRate>100?` \u2197 +${t.verticalRate} fpm`:t.verticalRate<-100?` \u2198 ${t.verticalRate} fpm`:" \u2794 level":"",n=t.speedKts!=null?`${t.speedKts} kts (${Math.round(t.speedKts*1.15078)} mph)`:"Unknown",o=t.track!=null?`${t.track}\xB0`:"N/A",a=t.emergency?`<span style="color: var(--accent-red-light); font-weight: 700;">\u{1F6A8} ${u(t.squawk)} (EMERGENCY)</span>`:u(t.squawk||"1200"),r="";if(Array.isArray(d.currentFacilities)&&d.currentFacilities.length>0){let c=1/0,g=null;for(let s of d.currentFacilities){let h=s.lat||s.latitude,f=s.lon||s.longitude;if(h!=null&&f!=null){let m=Q(t.lat,t.lon,Number(h),Number(f));m<c&&(c=m,g=s)}}g&&c<100&&(r=`
        <div style="grid-column: span 2; margin-top: 8px; padding-top: 8px; border-top: 1px dashed rgba(255,255,255,0.12); font-size: var(--font-size-xs); color: var(--text-muted);">
          \u{1F4CD} <strong>${c.toFixed(1)} mi</strong> from <span style="color: var(--accent-cyan);">${u(g.name)}</span>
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
          <div class="flight-popup-val">${a}</div>
        </div>
        <div>
          <div class="flight-popup-label">ICAO Hex</div>
          <div class="flight-popup-val" style="font-family: monospace;">${u(t.hex)}</div>
        </div>
        ${r}
      </div>
      <div style="margin-top: 14px; padding-top: 6px; display: flex; gap: 8px; justify-content: flex-end;">
        <button type="button" class="btn-flight-action" data-click-action="addFlightFilterChip" data-action-arg="callsign" data-action-arg2="${u(t.callsign||t.hex)}">\u2795 Filter Only This</button>
        <a class="btn-flight-action" href="https://globe.adsbexchange.com/?icao=${encodeURIComponent(t.hex)}" target="_blank" rel="noopener noreferrer">\u{1F310} ADS-B View</a>
      </div>
    </div>
  `}function v(){!d.layerGroups.flights||!d.mapInstance||!b("flights")||typeof L>"u"||(xt(),F&&F.redraw())}function p(){let t=document.getElementById("flight-radar-panel");if(!t||!b("flights"))return;let l=(d.mapInstance?d.mapInstance.getZoom():8)<8,n=fe(),o=e.loading?"animation: spin 1s linear infinite; display: inline-block;":"";if(e.boxCollapsed){t.innerHTML=`
      <div class="flight-panel-header">
        <button type="button" class="btn-reset flight-panel-title flight-panel-title-btn" data-click-action="toggleFlightBoxCollapse" aria-expanded="false">
          <span class="flight-live-dot"></span>
          <span>\u2708\uFE0F LIVE FLIGHTS (${n.length}/${e.rawCount})</span>
        </button>
        <div class="flight-panel-actions">
          ${N({label:"Refresh flights",title:"Refresh Flights",className:"btn-flight-action",icon:"\u{1F504}",iconStyle:o,attrs:{"data-click-action":"fetchLiveFlights"}})}
          <button type="button" class="btn-flight-action" data-click-action="toggleFlightBoxCollapse" title="Expand Flights Panel">\u25BE Expand</button>
        </div>
      </div>
    `;return}let a=e.searchChips.map(s=>`
      <span class="flight-chip">
        <span>${s.field==="any"?"Any":u(s.field)}: <strong>${u(s.value)}</strong></span>
        <button type="button" class="btn-reset chip-remove" data-click-action="removeFlightFilterChip" data-action-arg="${u(s.id)}" title="Remove filter" aria-label="Remove filter ${u(s.value)}">\u2715</button>
      </span>
    `).join(""),r="No aircraft match active criteria.";e.loading?r="Scanning airspace...":!e.showAll&&e.searchChips.length===0&&!e.textFilter&&!e.emergencyOnly&&!e.militaryOnly&&!e.airborneOnly&&!e.groundOnly&&(r="Enter a search query or filter above to track aircraft, or toggle 'Show All Flights'.");let c=n.length>0?n.slice(0,50).map(s=>{let h=s.onGround?"GND":`${Math.round((s.altitude||0)/1e3)}k ft`,f=s.verticalRate>100?"\u2197":s.verticalRate<-100?"\u2198":"\u2794",m=Ct(s);return`
          <button type="button" class="btn-reset flight-item-row ${e.selectedHex===s.hex?"selected":""}" data-click-action="focusFlightOnMap" data-action-arg="${u(s.hex)}">
            <span class="flight-item-callsign">
              <span style="color: ${m}; font-size: 12px;">\u2708\uFE0F</span>
              <span>${u(s.callsign||s.hex)}</span>
              ${s.type?`<span class="flight-item-type">${u(s.type)}</span>`:""}
              ${s.emergency?'<span style="color: var(--accent-red-light); font-weight: 800; font-size: var(--font-size-xs);">\u{1F6A8} 7700</span>':""}
              ${s.military?'<span style="color: var(--accent-amber); font-weight: 800; font-size: var(--font-size-xs);">MIL</span>':""}
            </span>
            <span style="display: flex; align-items: center; gap: 8px;">
              <span class="flight-item-alt" style="color: ${m};">
                <span>${f}</span>
                <span>${h}</span>
              </span>
              <span class="flight-item-spd">${s.speedKts!=null?`${s.speedKts}kt`:""}</span>
            </span>
          </button>
        `}).join(""):`
      <div style="color: var(--text-dim); text-align: center; padding: 16px; font-size: var(--font-size-xs);">
        ${r}
        ${!e.showAll&&(e.searchChips.length>0||e.textFilter)?'<br><button class="btn-flight-action" style="margin-top: 6px;" data-click-action="resetFlightFilters">Reset Filters</button>':""}
      </div>
    `;if(t.querySelector(".flight-panel-body")){let s=t.querySelector(".flight-panel-count-badge");s&&(s.textContent=e.showAll?`${n.length} all / ${e.rawCount} tracked`:`${n.length} matching / ${e.rawCount} tracked`);let h=t.querySelector(".flight-refresh-spin");h&&(h.style.animation=e.loading?"spin 1s linear infinite":"none",h.style.display=e.loading?"inline-block":"");let f=document.getElementById("chk-flight-show-all"),m=document.getElementById("flight-zoom-hint");f&&(f.checked=e.showAll,f.disabled=l),m&&(m.style.display=l?"inline":"none");let C=document.getElementById("flight-search-section"),E=document.getElementById("flight-all-mode-banner");C&&(C.style.display=e.showAll?"none":"flex"),E&&(E.style.display=e.showAll?"block":"none");let S=document.getElementById("flight-settings-tray");S&&(S.style.display=e.settingsOpen?"flex":"none");let B=document.getElementById("btn-flight-settings-toggle");B&&B.classList.toggle("active",e.settingsOpen);let k=document.getElementById("btn-flight-mode-radius");k&&(k.textContent=`\u2699\uFE0F ${e.radiusNm} NM`,k.classList.toggle("active",e.settingsOpen));let T=document.getElementById("btn-flight-refresh-toggle");T&&T.classList.toggle("active",e.autoRefresh);let R=document.getElementById("flight-panel-radius-slider");R&&(R.value=e.radiusNm);let O=document.getElementById("flight-panel-radius-badge");O&&(O.textContent=`${e.radiusNm} NM`);let z=document.getElementById("chk-flight-panel-refresh");z&&(z.checked=e.autoRefresh);let st=t.querySelector(".flight-match-mode-btn");st&&(st.textContent=e.matchMode==="or"?"Match: ANY (OR)":"Match: ALL (AND)");let rt=document.getElementById("flight-chips-list");rt&&(rt.innerHTML=a);let ct=document.getElementById("flight-chips-clear-btn");ct&&(ct.style.display=e.searchChips.length>0?"inline":"none");let X=t.querySelector(".flight-table-container");X&&(e.error?nt(X,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>A()}):X.innerHTML=c),t.querySelector("#pill-flight-emergency")?.classList.toggle("active",e.emergencyOnly),t.querySelector("#pill-flight-military")?.classList.toggle("active",e.militaryOnly),t.querySelector("#pill-flight-airborne")?.classList.toggle("active",e.airborneOnly),t.querySelector("#pill-flight-ground")?.classList.toggle("active",e.groundOnly);return}if(t.innerHTML=`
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
        ${N({label:"Refresh flights",title:"Refresh Now",className:"btn-flight-action",icon:"\u{1F504}",iconClassName:"flight-refresh-spin",iconStyle:o,attrs:{"data-click-action":"fetchLiveFlights"}})}
        <button type="button" class="btn-flight-action ${e.autoRefresh?"active":""}" id="btn-flight-refresh-toggle" data-click-action="toggleFlightAutoRefresh" title="Toggle 10s Auto-Refresh">
          \u23F1\uFE0F 10s
        </button>
        ${N({id:"btn-flight-settings-toggle",label:"Flight options and coverage radius",title:"Flight Options & Coverage Radius",className:`btn-flight-action ${e.settingsOpen?"active":""}`.trim(),icon:"\u2699\uFE0F",attrs:{"data-click-action":"toggleFlightSettingsTray"}})}
        ${N({label:"Minimize flights panel",title:"Minimize Panel",className:"btn-flight-action",icon:"\u2796",attrs:{"data-click-action":"toggleFlightBoxCollapse"}})}
        ${N({label:"Disable flights layer",title:"Disable Flights Layer",className:"btn-flight-action",icon:"\u2715",attrs:{"data-click-action":"toggleMapLayer","data-action-arg":"flights","data-action-arg2":"false"}})}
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
          <span id="flight-chips-list" style="display: inline-flex; flex-wrap: wrap; gap: 4px;">${a}</span>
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
        ${c}
      </div>
    </div>
  `,e.error){let s=t.querySelector(".flight-table-container");s&&nt(s,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>A()})}}ft({enableFlightTrackingLayer:Ft,disableFlightTrackingLayer:Lt,stopFlightRefresh:I,findIntersectingFlights:Et,startFollowingFlight:j,stopFollowingFlight:V,isFollowingFlight:Pt});typeof window<"u"&&(window.enableFlightTrackingLayer=Ft,window.disableFlightTrackingLayer=Lt,window.toggleFlightShowAll=Ht,window.stopFlightRefresh=I,window.toggleFlightAutoRefresh=qt,window.toggleFlightSettingsTray=Kt,window.setFlightRadius=Ut,window.toggleFlightBoxCollapse=Gt,window.addFlightFilterFromInput=jt,window.addFlightTextFilterAsChip=Vt,window.addFlightFilterChip=Wt,window.removeFlightFilterChip=Yt,window.clearAllFlightChips=Xt,window.toggleFlightMatchMode=Jt,window.setFlightTextFilter=Qt,window.toggleFlightEmergencyFilter=te,window.toggleFlightMilitaryFilter=ee,window.toggleFlightAirborneFilter=ne,window.toggleFlightGroundFilter=ie,window.setFlightSort=le,window.focusFlightOnMap=re,window.fetchLiveFlights=A);export{Wt as addFlightFilterChip,jt as addFlightFilterFromInput,Vt as addFlightTextFilterAsChip,he as applyFlightSorting,kt as buildFlightPopupContent,Xt as clearAllFlightChips,_t as createFlightCanvasLayer,Lt as disableFlightTrackingLayer,Ft as enableFlightTrackingLayer,A as fetchLiveFlights,Et as findIntersectingFlights,re as focusFlightOnMap,Ct as getAltitudeColor,fe as getFilteredAndSortedFlights,at as getFilteredFlights,Pt as isFollowingFlight,vt as matchAircraftField,y as matchWildcard,Rt as normalizeBrowserAdsbRecord,Dt as onFlightMapMoveEnd,At as onFlightMapZoomChange,Yt as removeFlightFilterChip,v as renderFlightMarkers,Ut as setFlightRadius,le as setFlightSort,Qt as setFlightTextFilter,W as shouldPollLiveFlights,Y as startFlightRefresh,j as startFollowingFlight,Ae as startFollowingFlightByHex,I as stopFlightRefresh,V as stopFollowingFlight,ne as toggleFlightAirborneFilter,qt as toggleFlightAutoRefresh,Gt as toggleFlightBoxCollapse,te as toggleFlightEmergencyFilter,ie as toggleFlightGroundFilter,Jt as toggleFlightMatchMode,ee as toggleFlightMilitaryFilter,Kt as toggleFlightSettingsTray,Ht as toggleFlightShowAll,p as updateFlightPanelUI};
