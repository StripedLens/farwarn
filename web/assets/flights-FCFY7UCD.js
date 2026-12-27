// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{a as J}from"./chunk-OIZV4GLK.js";import{aa as st,c as at,d as X,t as b}from"./chunk-QYXBGNRU.js";import{V as Y,X as ot,a as d,d as $,q as m,s as V,v as W}from"./chunk-ZQUCDJCS.js";var e=d.flights,wt=1e4,Ft=2200,At=12,Lt=typeof navigator<"u"&&(/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent||"")||Number(navigator.hardwareConcurrency)>0&&Number(navigator.hardwareConcurrency)<=4),kt=Lt?66:33,w=new Map,Q=new Map,F=null,v=null,B=null,rt=0,z=[],ct=!1,dt=!1,H=!1,D=null;function Mt(t){let i=t||$("--accent-cyan");if(Q.has(i))return Q.get(i);let l=64,n=document.createElement("canvas");n.width=l,n.height=l;let o=n.getContext("2d");return o&&(o.translate(l/2,l/2),o.scale(2.4,2.4),o.fillStyle=i,o.strokeStyle="rgba(2, 6, 23, 0.9)",o.lineWidth=1.2,o.lineJoin="round",o.beginPath(),o.moveTo(0,-11.5),o.lineTo(1.8,-5),o.lineTo(10.5,1.5),o.lineTo(10.5,3.6),o.lineTo(1.8,1.2),o.lineTo(1.4,6.8),o.lineTo(4.4,9.2),o.lineTo(4.4,10.6),o.lineTo(0,9.2),o.lineTo(-4.4,10.6),o.lineTo(-4.4,9.2),o.lineTo(-1.4,6.8),o.lineTo(-1.8,1.2),o.lineTo(-10.5,3.6),o.lineTo(-10.5,1.5),o.lineTo(-1.8,-5),o.closePath(),o.fill(),o.stroke()),Q.set(i,n),n}function K(t){return(t%360+360)%360}function $t(t,i,l){let n=K(i)-K(t);return n>180&&(n-=360),n<-180&&(n+=360),K(t+n*l)}function gt(t,i,l,n,o){if(!l||l<5||n==null||isNaN(n)||o<=0)return{lat:t,lon:i};let a=Math.min(At,o),r=l*1.15078*a/3600,g=n*Math.PI/180,s=Math.max(.2,Math.cos(t*Math.PI/180));return{lat:t+r*Math.cos(g)/69,lon:i+r*Math.sin(g)/(69.172*s)}}function q(t,i){let l=Math.max(0,(i-t.updatedAtMs)/1e3),n=gt(t.targetLat,t.targetLon,t.ac.speedKts,t.targetTrack,l);if(i>=t.blendEndMs||t.blendEndMs<=t.updatedAtMs)return{lat:n.lat,lon:n.lon,track:t.targetTrack};let o=Math.max(0,Math.min(1,(i-t.updatedAtMs)/(t.blendEndMs-t.updatedAtMs))),a=o<.5?2*o*o:1-Math.pow(-2*o+2,2)/2,c=gt(t.startLat,t.startLon,t.startSpeedKts??t.ac.speedKts,t.startTrack,l);return{lat:c.lat+(n.lat-c.lat)*a,lon:c.lon+(n.lon-c.lon)*a,track:$t(t.startTrack,t.targetTrack,a)}}function Ct(t){if(!t||typeof t!="object")return null;let i=Number(t.lat??t.rr_lat),l=Number(t.lon??t.rr_lon),n=String(t.hex||"").trim().toUpperCase();if(!n||isNaN(i)||isNaN(l))return null;let o=t.alt_baro??t.alt_geom??t.altitude,a=o==="ground"||!!t.gnd||Number(o)===0,c=a?0:Number.isFinite(Number(o))?Number(o):0,r=Number.isFinite(Number(t.gs??t.tas??t.ias))?Math.round(Number(t.gs??t.tas??t.ias)):null,g=Number.isFinite(Number(t.track??t.mag_heading??t.true_heading))?Math.round(Number(t.track??t.mag_heading??t.true_heading)):0,s=Number.isFinite(Number(t.baro_rate??t.geom_rate))?Math.round(Number(t.baro_rate??t.geom_rate)):0,p=t.squawk?String(t.squawk).trim():"",h=["7500","7600","7700"].includes(p)||t.emergency&&t.emergency!=="none",u=(Number(t.dbFlags)&1)===1;return{hex:n,callsign:String(t.flight||t.r||n).trim(),reg:String(t.r||"").trim(),type:String(t.t||"").trim(),lat:i,lon:l,altitude:c,onGround:a,speedKts:r,track:g,verticalRate:s,squawk:p,emergency:!!h,military:!!u}}var pt=typeof L<"u"&&L.Layer?L.Layer.extend({onAdd:function(t){this._map=t,this._canvas||(this._canvas=L.DomUtil.create("canvas","leaflet-flight-canvas-layer leaflet-zoom-animated"),this._canvas.style.position="absolute",this._canvas.style.top="0",this._canvas.style.left="0",this._canvas.style.pointerEvents="none",this._canvas.style.zIndex="460");let i=t.getPane("overlayPane");i&&!this._canvas.parentNode&&i.appendChild(this._canvas),t.on("move",this.redraw,this),t.on("resize",this.redraw,this),t.on("zoom",this.redraw,this),t.on("viewreset",this.redraw,this),t.on("zoomanim",this._onZoomAnim,this),this.redraw()},onRemove:function(t){this._canvas&&this._canvas.parentNode&&this._canvas.parentNode.removeChild(this._canvas),t.off("move",this.redraw,this),t.off("resize",this.redraw,this),t.off("zoom",this.redraw,this),t.off("viewreset",this.redraw,this),t.off("zoomanim",this._onZoomAnim,this)},_onZoomAnim:function(t){if(!this._canvas||!this._map)return;let i=this._map.getZoomScale(t.zoom),l=this._map._getCenterOffset(t.center)._multiplyBy(-i).add(this._map._getMapPanePos());L.DomUtil.setTransform&&L.DomUtil.setTransform(this._canvas,l,i)},redraw:function(){if(!this._canvas||!this._map||!b("flights"))return;let t=this._map.getSize(),i=Math.min(window.devicePixelRatio||1,2),l=this._map.containerPointToLayerPoint([0,0]);L.DomUtil.setTransform?L.DomUtil.setTransform(this._canvas,l,1):L.DomUtil.setPosition(this._canvas,l),(this._canvas.width!==Math.round(t.x*i)||this._canvas.height!==Math.round(t.y*i))&&(this._canvas.width=Math.round(t.x*i),this._canvas.height=Math.round(t.y*i),this._canvas.style.width=`${t.x}px`,this._canvas.style.height=`${t.y}px`);let n=this._canvas.getContext("2d");if(!n)return;n.save(),n.setTransform(i,0,0,i,0,0),n.clearRect(0,0,t.x,t.y);let o=et(),a=performance.now(),c=[],r=28;for(let g of o){let s=w.get(g.hex),p=s?q(s,a):{lat:g.lat,lon:g.lon,track:g.track||0},h=this._map.latLngToContainerPoint([p.lat,p.lon]);if(h.x<-r||h.x>t.x+r||h.y<-r||h.y>t.y+r)continue;let u=e.selectedHex===g.hex,A=xt(g),N=Mt(A),C=p.track*Math.PI/180;n.save(),n.translate(h.x,h.y),u&&(n.beginPath(),n.arc(0,0,14,0,Math.PI*2),n.strokeStyle=$("--accent-cyan"),n.lineWidth=2,n.stroke()),n.rotate(C),n.drawImage(N,-11,-11,22,22),n.restore(),c.push({ac:g,x:h.x,y:h.y,lat:p.lat,lon:p.lon})}z=c,n.restore()}}):null;function ft(){let t=d.layerGroups.flights;!t||!pt||(F||(F=new pt),t.hasLayer(F)||t.addLayer(F))}function Z(t,i=null){if(!d.mapInstance||!t)return;let l=d.mapInstance,n=w.get(t.hex),o=n?q(n,performance.now()):{lat:i?.[0]??t.lat,lon:i?.[1]??t.lon};D===null&&(D=l.options.scrollWheelZoom??!0),l.options.scrollWheelZoom="center",e.followHex=t.hex,e.selectedHex=t.hex,H=!0;try{l.setView([o.lat,o.lon],l.getZoom(),{animate:!1})}finally{H=!1}Tt(t,[o.lat,o.lon]),F&&F.redraw(),f()}function fe(t){if(!t)return!1;let i=String(t).toLowerCase(),l=z.find(o=>String(o.ac?.hex||"").toLowerCase()===i);if(l)return Z(l.ac,[l.lat,l.lon]),!0;let n=(e.data||[]).find(o=>String(o?.hex||"").toLowerCase()===i);return n?(Z(n,[n.lat,n.lon]),!0):!1}function It(){return!!e.followHex}function U(t=!0){let i=d.mapInstance,l=!!e.followHex;e.followHex=null,i&&D!==null&&(i.options.scrollWheelZoom=D,D=null),t&&v&&i&&i.hasLayer(v)&&i.closePopup(v),l&&(e.selectedHex=null,F&&F.redraw(),f())}function St(t,i=null){if(!b("flights")||!d.mapInstance||!t)return[];let l=i||d.mapInstance.latLngToContainerPoint(t);if(!l)return[];let n=324,o=[];if(z.length>0)for(let a of z){let c=a.x-l.x,r=a.y-l.y,g=c*c+r*r;g<n&&o.push({ac:a.ac,x:a.x,y:a.y,lat:a.lat,lon:a.lon,distSq:g})}else{let a=et(),c=typeof performance<"u"?performance.now():Date.now();for(let r of a){let g=w.get(r.hex),s=g?q(g,c):{lat:r.lat,lon:r.lon};if(s.lat==null||s.lon==null)continue;let p=d.mapInstance.latLngToContainerPoint([s.lat,s.lon]),h=p.x-l.x,u=p.y-l.y,A=h*h+u*u;A<n&&o.push({ac:r,x:p.x,y:p.y,lat:s.lat,lon:s.lon,distSq:A})}}return o.sort((a,c)=>a.distSq-c.distSq),o}function Tt(t,i){!d.mapInstance||typeof L>"u"||(v||(v=L.popup({className:"flight-custom-popup",closeButton:!0,autoPan:!1})),v.setLatLng(i||[t.lat,t.lon]).setContent(bt(t)).openOn(d.mapInstance))}function ut(){if(tt(),typeof requestAnimationFrame>"u")return;let t=i=>{if(!b("flights")||typeof document<"u"&&document.hidden){B=null;return}if(i-rt>=kt&&w.size>0){if(rt=i,e.followHex&&d.mapInstance&&w.has(e.followHex)){let l=w.get(e.followHex),n=q(l,performance.now());H=!0;try{d.mapInstance.setView([n.lat,n.lon],d.mapInstance.getZoom(),{animate:!1})}finally{H=!1}v&&d.mapInstance.hasLayer(v)&&v.setLatLng([n.lat,n.lon])}F&&F.redraw()}B=requestAnimationFrame(t)};B=requestAnimationFrame(t)}function tt(){B!==null&&typeof cancelAnimationFrame<"u"&&(cancelAnimationFrame(B),B=null)}function Rt(){typeof document>"u"||!b("flights")||(document.hidden?(I(),tt()):(M(),e.autoRefresh&&G(),ut()))}function mt(){let t=document.getElementById("flight-radar-panel");t&&(t.style.display="flex"),ft(),d.mapInstance&&!e.zoomListenerAttached&&(d.mapInstance.on("zoomend",yt),d.mapInstance.on("moveend",_t),e.zoomListenerAttached=!0),d.mapInstance&&!dt&&(d.mapInstance.on("dragstart",()=>U(!0)),d.mapInstance.on("popupclose",l=>{l.popup===v&&U(!1)}),dt=!0),typeof document<"u"&&!ct&&(document.addEventListener("visibilitychange",Rt),ct=!0),(d.mapInstance?d.mapInstance.getZoom():8)>=8&&e.searchChips.length===0&&!e.textFilter&&(e.showAll=!0),f(),M(),G(),ut()}function yt(){if(!d.mapInstance||!b("flights"))return;d.mapInstance.getZoom()<8&&e.showAll&&(e.showAll=!1,V("\u2708\uFE0F Show All Flights disabled (zoom is wider than level 8)","warning",3500),x()),f()}function _t(){!d.mapInstance||!b("flights")||H||(yt(),e.moveDebounceTimer&&clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=setTimeout(()=>{e.moveDebounceTimer=null,b("flights")&&(M(),G())},400))}function Bt(t){let i=d.mapInstance?d.mapInstance.getZoom():8;if(t&&i<8){e.showAll=!1,V("Cannot show all flights at zoom wider than 8. Please zoom in closer first.","warning",4e3),f();return}e.showAll=!!t,x(),f()}function vt(){let t=document.getElementById("flight-radar-panel");t&&(t.style.display="none"),U(!0),I(),tt(),v&&d.mapInstance&&d.mapInstance.closePopup(v);let i=d.layerGroups.flights;i&&i.clearLayers(),e.markersMap.clear(),e.error=null,X("flights"),w.clear(),z=[]}function G(){I(),e.autoRefresh&&(e.timer=setInterval(()=>{typeof document<"u"&&document.hidden||(b("flights")?M():I())},wt))}function I(){e.timer&&(clearInterval(e.timer),e.timer=null),e.moveDebounceTimer&&(clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=null)}function Nt(t){e.autoRefresh=t===void 0?!e.autoRefresh:!!t,localStorage.setItem("flight_auto_refresh",String(e.autoRefresh));let i=document.getElementById("chk-flight-panel-refresh");i&&(i.checked=e.autoRefresh);let l=document.getElementById("btn-flight-refresh-toggle");l&&l.classList.toggle("active",e.autoRefresh),e.autoRefresh&&b("flights")?G():I(),f()}function Et(){e.settingsOpen=!e.settingsOpen,f()}function Ot(t){let i=Number(t);e.radiusNm=isNaN(i)?150:Math.max(25,Math.min(250,i)),localStorage.setItem("flight_radius_nm",String(e.radiusNm));let l=document.getElementById("flight-panel-radius-badge");l&&(l.innerText=`${e.radiusNm} NM`);let n=document.getElementById("btn-flight-mode-radius");n&&(n.innerText=`\u2699\uFE0F ${e.radiusNm} NM`),b("flights")&&M()}function Pt(){e.boxCollapsed=!e.boxCollapsed;let t=document.getElementById("flight-radar-panel");t&&(e.boxCollapsed?t.classList.add("collapsed"):t.classList.remove("collapsed")),f()}function Dt(){let t=document.getElementById("flight-field-input"),i=document.getElementById("flight-multi-input");if(!i||!i.value.trim())return;let l=t?t.value:"callsign",o=i.value.trim().split(/[,\s]+/).map(a=>a.trim()).filter(Boolean);for(let a of o){let c=a.toUpperCase();e.searchChips.some(r=>r.field===l&&r.value===c)||e.searchChips.push({id:"chip_"+Math.random().toString(36).slice(2,9),field:l,value:c})}i.value="",e.showAll=!1,x(),f(),o.some(a=>["callsign","reg","hex","squawk"].includes(l)&&!a.includes("*")&&!a.includes("?"))&&M()}function zt(){let t=document.getElementById("flight-text-filter-input"),i=(t?t.value:e.textFilter).trim();if(!i)return;let l=i.split(/[,\s]+/).map(n=>n.trim()).filter(Boolean);for(let n of l){let o=n.toUpperCase();e.searchChips.some(a=>a.field==="any"&&a.value===o)||e.searchChips.push({id:"chip_"+Math.random().toString(36).slice(2,9),field:"any",value:o})}e.textFilter="",t&&(t.value=""),e.showAll=!1,x(),f()}function Ht(t,i){if(!i)return;let l=String(i).toUpperCase().trim();e.searchChips.some(n=>n.field===t&&n.value===l)||e.searchChips.push({id:"chip_"+Math.random().toString(36).slice(2,9),field:t,value:l}),e.showAll=!1,x(),f(),["callsign","reg","hex","squawk"].includes(t)&&!l.includes("*")&&!l.includes("?")&&M()}function qt(t){e.searchChips=e.searchChips.filter(i=>i.id!==t),x(),f()}function Kt(){e.searchChips=[],x(),f()}function Zt(){e.matchMode=e.matchMode==="or"?"and":"or",x(),f()}function Ut(t){e.textFilter=String(t||""),e.textFilter.trim()&&(e.showAll=!1),x(),f()}function Gt(){e.emergencyOnly=!e.emergencyOnly,e.emergencyOnly&&(e.showAll=!1),x(),f()}function jt(){e.militaryOnly=!e.militaryOnly,e.militaryOnly&&(e.showAll=!1),x(),f()}function Vt(){e.airborneOnly=!e.airborneOnly,e.airborneOnly&&(e.groundOnly=!1,e.showAll=!1),x(),f()}function Wt(){e.groundOnly=!e.groundOnly,e.groundOnly&&(e.airborneOnly=!1,e.showAll=!1),x(),f()}function Yt(t){e.sortBy=t||"callsign",x(),f()}async function Xt(t,i,l){let n=[`https://api.adsb.lol/v2/point/${t}/${i}/${l}`,`https://opendata.adsb.fi/api/v2/lat/${t}/lon/${i}/dist/${l}`];for(let o of n)try{let a=typeof AbortController<"u"?new AbortController:null,c=a?setTimeout(()=>a.abort(),4500):null,r=await fetch(o,a?{signal:a.signal}:void 0);if(c&&clearTimeout(c),!r.ok)continue;let g=await r.json(),s=Array.isArray(g?.ac)?g.ac:Array.isArray(g?.aircraft)?g.aircraft:null;if(!s)continue;return s.map(Ct).filter(Boolean)}catch{}return null}function Jt(t,i,l,n){let o=g=>g*Math.PI/180,a=o(n-i),c=Math.sin(a)*Math.cos(o(l)),r=Math.cos(o(t))*Math.sin(o(l))-Math.sin(o(t))*Math.cos(o(l))*Math.cos(a);return K(Math.atan2(c,r)*180/Math.PI)}function Qt(t){let i=performance.now(),l=new Set;for(let n of t){l.add(n.hex);let o=w.get(n.hex);if(o){let a=q(o,i),c=n.track;(c==null||c===0)&&o.rawLat!=null&&o.rawLon!=null&&W(o.rawLat,o.rawLon,n.lat,n.lon)>.05&&(c=Math.round(Jt(o.rawLat,o.rawLon,n.lat,n.lon))),w.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:a.lat,startLon:a.lon,startTrack:a.track,startSpeedKts:o.ac?.speedKts??n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:c??o.targetTrack??0,updatedAtMs:i,blendEndMs:i+Ft})}else w.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:n.lat,startLon:n.lon,startTrack:n.track||0,startSpeedKts:n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:n.track||0,updatedAtMs:i,blendEndMs:i})}for(let n of w.keys())l.has(n)||w.delete(n);if(e.followHex&&v&&d.mapInstance&&d.mapInstance.hasLayer(v)){let n=w.get(e.followHex)?.ac;n&&v.setContent(bt(n))}}function te(t){let l=w.get(t)?.ac||e.data.find(n=>n.hex===t);l&&d.mapInstance&&Z(l)}async function M(){if(!(!d.mapInstance||!b("flights"))){e.loading=!0,f();try{let t=d.mapInstance.getCenter(),i=t.lat.toFixed(3),l=t.lng.toFixed(3),n=e.radiusNm,o=[];for(let r of e.searchChips)["callsign","reg","hex","squawk"].includes(r.field)&&r.value&&!r.value.includes("*")&&!r.value.includes("?")&&o.push(`${r.field}:${encodeURIComponent(r.value)}`);let a=o.slice(0,10).join(","),c=null;if(a||(c=await Xt(i,l,n)),!c){let r=`/api/flights?lat=${i}&lon=${l}&radius=${n}`;a&&(r+=`&lookup=${a}`);let g={},s=localStorage.getItem("admin_key")||localStorage.getItem("admin_api_key")||"";s&&(g["X-Admin-Key"]=s);let p=await ot(r,{headers:g});c=Array.isArray(p?.aircraft)?p.aircraft:[]}e.error=null,X("flights"),e.data=c,e.rawCount=e.data.length,e.lastFetched=new Date,Qt(e.data)}catch(t){let i=t instanceof Y?t:new Y(t?.message||"Unable to reach live flights feed",{status:0,code:"NETWORK_ERROR",endpoint:"/api/flights",method:"GET",isNetworkError:!0});i.status?console.warn("Live flights API error:",i.status,i.message):console.error("Failed to query live flights:",t),e.error=i,at("flights",{label:"Live Flights",statusText:i.status?`HTTP ${i.status}`:"API Error",severity:"error",onRetry:()=>M()})}finally{e.loading=!1,x(),f()}}}var ee=256,_=new Map,P={dataRef:null,dataLength:-1,filterKey:"",result:[]};function ne(t){if(_.has(t))return _.get(t);let i="^"+t.replace(/[.+^${}()|[\]\\]/g,"\\$&").replace(/\*/g,".*").replace(/\?/g,".")+"$",l=null;try{l=new RegExp(i,"i")}catch{l=null}if(_.size>=ee){let n=_.keys().next().value;_.delete(n)}return _.set(t,l),l}function ie(t){if(!Array.isArray(t)||t.length===0)return"";let i="";for(let l=0;l<t.length;l++){let n=t[l],o=n?.field==null?"":String(n.field),a=n?.value==null?"":String(n.value);i+=`${o.length}:${o}|${a.length}:${a};`}return i}function y(t,i){if(!t)return!1;if(!i||i==="*")return!0;let l=String(t).toUpperCase().trim(),n=String(i).toUpperCase().trim();if(l===n)return!0;if(n.includes("*")||n.includes("?")){let o=ne(n);return o?o.test(l):l.includes(n.replace(/[*?]/g,""))}return l.includes(n)}function ht(t,i,l){if(!l)return!0;let n=String(l).trim();switch(i){case"callsign":return y(t.callsign,n);case"reg":return y(t.registration,n);case"hex":return y(t.hex,n);case"type":return y(t.type,n)||y(t.typeDesc,n);case"airline":return y(t.airline,n)||y(t.operator,n);case"squawk":return y(t.squawk,n);case"any":return y(t.callsign,n)||y(t.hex,n)||y(t.registration,n)||y(t.type,n)||y(t.typeDesc,n)||y(t.airline,n)||y(t.operator,n)||y(t.squawk,n);default:return y(t.callsign,n)||y(t.hex,n)}}function le(t){if(e.sortBy==="callsign")t.sort((i,l)=>(i.callsign||i.hex).localeCompare(l.callsign||l.hex));else if(e.sortBy==="alt_desc")t.sort((i,l)=>(l.altitude||0)-(i.altitude||0));else if(e.sortBy==="alt_asc")t.sort((i,l)=>(i.altitude||0)-(l.altitude||0));else if(e.sortBy==="speed_desc")t.sort((i,l)=>(l.speedKts||0)-(i.speedKts||0));else if(e.sortBy==="nearest"&&d.mapInstance){let i=d.mapInstance.getCenter();t.sort((l,n)=>{let o=Math.hypot(l.lat-i.lat,l.lon-i.lng),a=Math.hypot(n.lat-i.lat,n.lon-i.lng);return o-a})}}function et(){let t=Array.isArray(e.data)?e.data:[],i=!!e.showAll,l=String(e.textFilter||"").trim(),n=!!e.emergencyOnly,o=!!e.militaryOnly,a=!!e.airborneOnly,c=!!e.groundOnly,r=e.matchMode||"or",g=Array.isArray(e.searchChips)?e.searchChips:[],s=ie(g),p=`${i?1:0}|${n?1:0}|${o?1:0}|${a?1:0}|${c?1:0}|${r}|${l.length}:${l}|${s}`;if(P.dataRef===t&&P.dataLength===t.length&&P.filterKey===p)return P.result;let h;if(i)h=t.slice();else{let u=g.length>0,A=!!l;if(!u&&!A&&!(n||o||a||c))h=[];else{let C=r==="or";h=[];for(let S=0;S<t.length;S++){let k=t[S];if(!(n&&!k.emergency)&&!(o&&!k.military)&&!(a&&k.onGround)&&!(c&&!k.onGround)&&!(A&&!ht(k,"any",l))){if(u){let T=!C;for(let R=0;R<g.length;R++){let E=g[R],O=ht(k,E.field,E.value);if(C){if(O){T=!0;break}}else if(!O){T=!1;break}}if(!T)continue}h.push(k)}}}}return P={dataRef:t,dataLength:t.length,filterKey:p,result:h},h}function oe(){let t=et().slice();return le(t),t}function xt(t){if(t.emergency)return $("--accent-red");if(t.military)return $("--accent-amber");if(t.onGround)return $("--text-muted");let i=t.altitude||0;return i<1e4?$("--accent-cyan"):i<25e3?$("--accent-blue"):$("--accent-purple")}function bt(t){let i=t.onGround?"On Ground":t.altitude!=null?`${t.altitude.toLocaleString()} ft`:"Unknown",l=t.verticalRate!=null?t.verticalRate>100?` \u2197 +${t.verticalRate} fpm`:t.verticalRate<-100?` \u2198 ${t.verticalRate} fpm`:" \u2794 level":"",n=t.speedKts!=null?`${t.speedKts} kts (${Math.round(t.speedKts*1.15078)} mph)`:"Unknown",o=t.track!=null?`${t.track}\xB0`:"N/A",a=t.emergency?`<span style="color: var(--accent-red); font-weight: 700;">\u{1F6A8} ${m(t.squawk)} (EMERGENCY)</span>`:m(t.squawk||"1200"),c="";if(Array.isArray(d.currentFacilities)&&d.currentFacilities.length>0){let r=1/0,g=null;for(let s of d.currentFacilities){let p=s.lat||s.latitude,h=s.lon||s.longitude;if(p!=null&&h!=null){let u=W(t.lat,t.lon,Number(p),Number(h));u<r&&(r=u,g=s)}}g&&r<100&&(c=`
        <div style="grid-column: span 2; margin-top: 8px; padding-top: 8px; border-top: 1px dashed rgba(255,255,255,0.12); font-size: 11px; color: var(--text-muted);">
          \u{1F4CD} <strong>${r.toFixed(1)} mi</strong> from <span style="color: var(--accent-cyan);">${m(g.name)}</span>
        </div>
      `)}return`
    <div class="flight-popup">
      <div class="flight-popup-header">
        <div>
          <div class="flight-popup-label" style="margin-bottom: 2px;">Flight / Callsign</div>
          <div class="flight-popup-callsign">${m(t.callsign||t.hex)}</div>
        </div>
        ${t.military?'<span class="panel-badge" style="background: rgba(245, 158, 11, 0.2); color: var(--accent-amber); border-color: rgba(245, 158, 11, 0.4);">MILITARY</span>':""}
        ${t.emergency?'<span class="panel-badge" style="background: rgba(239, 68, 68, 0.25); color: var(--accent-red); border-color: var(--accent-red);">EMERGENCY</span>':""}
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
          <div class="flight-popup-val">${a}</div>
        </div>
        <div>
          <div class="flight-popup-label">ICAO Hex</div>
          <div class="flight-popup-val" style="font-family: monospace;">${m(t.hex)}</div>
        </div>
        ${c}
      </div>
      <div style="margin-top: 14px; padding-top: 6px; display: flex; gap: 8px; justify-content: flex-end;">
        <button type="button" class="btn-flight-action" data-click-action="addFlightFilterChip" data-action-arg="callsign" data-action-arg2="${m(t.callsign||t.hex)}">\u2795 Filter Only This</button>
        <a class="btn-flight-action" href="https://globe.adsbexchange.com/?icao=${encodeURIComponent(t.hex)}" target="_blank" rel="noopener noreferrer">\u{1F310} ADS-B View</a>
      </div>
    </div>
  `}function x(){!d.layerGroups.flights||!d.mapInstance||!b("flights")||typeof L>"u"||(ft(),F&&F.redraw())}function f(){let t=document.getElementById("flight-radar-panel");if(!t||!b("flights"))return;let l=(d.mapInstance?d.mapInstance.getZoom():8)<8,n=oe(),o=e.loading?'style="animation: spin 1s linear infinite; display: inline-block;"':"";if(e.boxCollapsed){t.innerHTML=`
      <div class="flight-panel-header" data-click-action="toggleFlightBoxCollapse">
        <div class="flight-panel-title">
          <span class="flight-live-dot"></span>
          <span>\u2708\uFE0F LIVE FLIGHTS (${n.length}/${e.rawCount})</span>
        </div>
        <div class="flight-panel-actions">
          <button class="btn-flight-action" data-click-action="fetchLiveFlights" data-stop-propagation="true" title="Refresh Flights">
            <span ${o}>\u{1F504}</span>
          </button>
          <button class="btn-flight-action" title="Expand Flights Panel">\u25BE Expand</button>
        </div>
      </div>
    `;return}let a=e.searchChips.map(s=>`
      <span class="flight-chip">
        <span>${s.field==="any"?"Any":m(s.field)}: <strong>${m(s.value)}</strong></span>
        <span class="chip-remove" data-click-action="removeFlightFilterChip" data-action-arg="${m(s.id)}" title="Remove filter">\u2715</span>
      </span>
    `).join(""),c="No aircraft match active criteria.";e.loading?c="Scanning airspace...":!e.showAll&&e.searchChips.length===0&&!e.textFilter&&!e.emergencyOnly&&!e.militaryOnly&&!e.airborneOnly&&!e.groundOnly&&(c="Enter a search query or filter above to track aircraft, or toggle 'Show All Flights'.");let r=n.length>0?n.slice(0,50).map(s=>{let p=s.onGround?"GND":`${Math.round((s.altitude||0)/1e3)}k ft`,h=s.verticalRate>100?"\u2197":s.verticalRate<-100?"\u2198":"\u2794",u=xt(s);return`
          <div class="flight-item-row ${e.selectedHex===s.hex?"selected":""}" data-click-action="focusFlightOnMap" data-action-arg="${m(s.hex)}">
            <div class="flight-item-callsign">
              <span style="color: ${u}; font-size: 12px;">\u2708\uFE0F</span>
              <span>${m(s.callsign||s.hex)}</span>
              ${s.type?`<span class="flight-item-type">${m(s.type)}</span>`:""}
              ${s.emergency?'<span style="color: var(--accent-red); font-weight: 800; font-size: 9px;">\u{1F6A8} 7700</span>':""}
              ${s.military?'<span style="color: var(--accent-amber); font-weight: 800; font-size: 9px;">MIL</span>':""}
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="flight-item-alt" style="color: ${u};">
                <span>${h}</span>
                <span>${p}</span>
              </span>
              <span class="flight-item-spd">${s.speedKts!=null?`${s.speedKts}kt`:""}</span>
            </div>
          </div>
        `}).join(""):`
      <div style="color: var(--text-dim); text-align: center; padding: 16px; font-size: 11px;">
        ${c}
        ${!e.showAll&&(e.searchChips.length>0||e.textFilter)?'<br><button class="btn-flight-action" style="margin-top: 6px;" data-click-action="resetFlightFilters">Reset Filters</button>':""}
      </div>
    `;if(t.querySelector(".flight-panel-body")){let s=t.querySelector(".flight-panel-count-badge");s&&(s.innerText=e.showAll?`${n.length} all / ${e.rawCount} tracked`:`${n.length} matching / ${e.rawCount} tracked`);let p=t.querySelector(".flight-refresh-spin");p&&(p.style.animation=e.loading?"spin 1s linear infinite":"none",p.style.display=e.loading?"inline-block":"");let h=document.getElementById("chk-flight-show-all"),u=document.getElementById("flight-zoom-hint");h&&(h.checked=e.showAll,h.disabled=l),u&&(u.style.display=l?"inline":"none");let A=document.getElementById("flight-search-section"),N=document.getElementById("flight-all-mode-banner");A&&(A.style.display=e.showAll?"none":"flex"),N&&(N.style.display=e.showAll?"block":"none");let C=document.getElementById("flight-settings-tray");C&&(C.style.display=e.settingsOpen?"flex":"none");let S=document.getElementById("btn-flight-settings-toggle");S&&S.classList.toggle("active",e.settingsOpen);let k=document.getElementById("btn-flight-mode-radius");k&&(k.innerText=`\u2699\uFE0F ${e.radiusNm} NM`,k.classList.toggle("active",e.settingsOpen));let T=document.getElementById("btn-flight-refresh-toggle");T&&T.classList.toggle("active",e.autoRefresh);let R=document.getElementById("flight-panel-radius-slider");R&&(R.value=e.radiusNm);let E=document.getElementById("flight-panel-radius-badge");E&&(E.innerText=`${e.radiusNm} NM`);let O=document.getElementById("chk-flight-panel-refresh");O&&(O.checked=e.autoRefresh);let nt=t.querySelector(".flight-match-mode-btn");nt&&(nt.textContent=e.matchMode==="or"?"Match: ANY (OR)":"Match: ALL (AND)");let it=document.getElementById("flight-chips-list");it&&(it.innerHTML=a);let lt=document.getElementById("flight-chips-clear-btn");lt&&(lt.style.display=e.searchChips.length>0?"inline":"none");let j=t.querySelector(".flight-table-container");j&&(e.error?J(j,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>M()}):j.innerHTML=r),t.querySelector("#pill-flight-emergency")?.classList.toggle("active",e.emergencyOnly),t.querySelector("#pill-flight-military")?.classList.toggle("active",e.militaryOnly),t.querySelector("#pill-flight-airborne")?.classList.toggle("active",e.airborneOnly),t.querySelector("#pill-flight-ground")?.classList.toggle("active",e.groundOnly);return}if(t.innerHTML=`
    <!-- Header -->
    <div class="flight-panel-header" data-click-action="toggleFlightBoxCollapse">
      <div class="flight-panel-title">
        <span class="flight-live-dot"></span>
        <span>LIVE FLIGHT RADAR</span>
        <span class="panel-badge flight-panel-count-badge" style="background: rgba(56, 189, 248, 0.15); color: var(--accent-cyan); border-color: rgba(56, 189, 248, 0.35);">
          ${e.showAll?`${n.length} all / ${e.rawCount} tracked`:`${n.length} matching / ${e.rawCount} tracked`}
        </span>
      </div>
      <div class="flight-panel-actions" data-stop-propagation="true">
        <button class="btn-flight-action" data-click-action="fetchLiveFlights" title="Refresh Now">
          <span class="flight-refresh-spin" ${o}>\u{1F504}</span>
        </button>
        <button class="btn-flight-action ${e.autoRefresh?"active":""}" id="btn-flight-refresh-toggle" data-click-action="toggleFlightAutoRefresh" title="Toggle 10s Auto-Refresh">
          \u23F1\uFE0F 10s
        </button>
        <button class="btn-flight-action ${e.settingsOpen?"active":""}" id="btn-flight-settings-toggle" data-click-action="toggleFlightSettingsTray" title="Flight Options & Coverage Radius">
          \u2699\uFE0F
        </button>
        <button class="btn-flight-action" data-click-action="toggleFlightBoxCollapse" title="Minimize Panel">
          \u2796
        </button>
        <button class="btn-flight-action" data-click-action="toggleMapLayer" data-action-arg="flights" data-action-arg2="false" title="Disable Flights Layer">
          \u2715
        </button>
      </div>
    </div>

    <!-- Body -->
    <div class="flight-panel-body">
      <div class="flight-mode-bar" style="background: rgba(15, 23, 42, 0.6); padding: 7px 10px; border-radius: 6px; border: 1px solid rgba(148, 163, 184, 0.15); margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between; gap: 8px;">
        <label style="display: flex; align-items: center; gap: 7px; cursor: ${l?"not-allowed":"pointer"}; font-size: 11.5px; font-weight: 700; color: var(--text-main); user-select: none;">
          <input type="checkbox" id="chk-flight-show-all" ${e.showAll?"checked":""} ${l?"disabled":""} data-change-action="toggleFlightShowAll" style="cursor: pointer; width: 15px; height: 15px; accent-color: var(--accent-cyan);">
          <span>\u{1F310} Show All Flights</span>
        </label>
        <div style="display: flex; align-items: center; gap: 6px;">
          <span id="flight-zoom-hint" style="font-size: 10px; color: var(--accent-amber); display: ${l?"inline":"none"}; font-weight: 600;" title="Zoom into level 8 or closer to view all flights">
            \u26A0\uFE0F Zoom in to level 8+
          </span>
          <button type="button" class="btn-flight-action ${e.settingsOpen?"active":""}" id="btn-flight-mode-radius" data-click-action="toggleFlightSettingsTray" title="Configure coverage radius and display settings" style="padding: 2px 6px; font-size: 10.5px;">
            \u2699\uFE0F ${e.radiusNm} NM
          </button>
        </div>
      </div>

      <div id="flight-settings-tray" style="display: ${e.settingsOpen?"flex":"none"}; flex-direction: column; gap: 9px; background: rgba(8, 14, 26, 0.9); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 6px; padding: 10px 12px; margin-bottom: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.08);">
          <span style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px;">\u2699\uFE0F Flight Layer Settings</span>
          <span style="font-size: 10.5px; color: var(--text-muted); cursor: pointer;" data-click-action="toggleFlightSettingsTray">\u2715 Close</span>
        </div>
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: 11px; font-weight: 600; color: var(--text-slate-light);">Coverage Radius:</span>
            <span id="flight-panel-radius-badge" class="panel-badge" style="background: rgba(56, 189, 248, 0.15); color: var(--accent-cyan);">${e.radiusNm} NM</span>
          </div>
          <input type="range" id="flight-panel-radius-slider" min="25" max="250" step="25" value="${e.radiusNm}" data-input-action="setFlightRadius" class="mini-slider" style="width: 100%; accent-color: var(--accent-cyan);">
          <div style="display: flex; justify-content: space-between; font-size: 9.5px; color: var(--text-dim); margin-top: 2px;">
            <span>25 NM (Local)</span>
            <span>150 NM (Standard)</span>
            <span>250 NM (Max)</span>
          </div>
        </div>
        <div style="display: flex; align-items: center; justify-content: space-between; padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.06);">
          <span style="font-size: 11px; font-weight: 600; color: var(--text-light);">Auto-Refresh Airspace (10s):</span>
          <label class="switch-toggle">
            <input type="checkbox" id="chk-flight-panel-refresh" ${e.autoRefresh?"checked":""} data-change-action="toggleFlightAutoRefreshChecked">
            <span class="switch-slider"></span>
          </label>
        </div>
      </div>

      <div id="flight-all-mode-banner" style="display: ${e.showAll?"block":"none"}; padding: 6px 10px; border-radius: 6px; background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.3); font-size: 11px; color: var(--accent-cyan); margin-bottom: 8px;">
        <span>\u{1F310} <strong>Show All Active:</strong> Displaying all flights in viewport. Uncheck above to search or filter specific flights.</span>
      </div>

      <div id="flight-search-section" style="display: ${e.showAll?"none":"flex"}; flex-direction: column; gap: 8px;">
        <div class="flight-add-bar">
          <select id="flight-field-input" class="flight-field-select">
            <option value="callsign">Flight / Callsign</option>
            <option value="any">Any Field / Text</option>
            <option value="reg">Tail / Reg</option>
            <option value="type">Type (e.g. B738, *73*)</option>
            <option value="airline">Airline (e.g. AAL, DAL*)</option>
            <option value="hex">ICAO Hex</option>
            <option value="squawk">Squawk (e.g. 7700)</option>
          </select>
          <input type="text" id="flight-multi-input" class="flight-search-input" placeholder="Search (supports * wildcard, e.g. AA*, *738*)..." data-keydown-action="flightMultiInputKeydown">
          <button type="button" class="btn-flight-add" data-click-action="addFlightFilterFromInput">+ Add</button>
        </div>

        <div class="flight-chips-container" id="flight-chips-container">
          <button type="button" class="flight-match-mode-btn" data-click-action="toggleFlightMatchMode" title="Toggle OR vs AND logic">
            ${e.matchMode==="or"?"Match: ANY (OR)":"Match: ALL (AND)"}
          </button>
          <span id="flight-chips-list" style="display: inline-flex; flex-wrap: wrap; gap: 4px;">${a}</span>
          <span id="flight-chips-clear-btn" class="flight-chips-clear" data-click-action="clearAllFlightChips" style="display: ${e.searchChips.length>0?"inline":"none"};">Clear All</span>
        </div>

        <div class="flight-controls-row">
          <div style="display: flex; flex: 1; gap: 4px;">
            <input type="text" id="flight-text-filter-input" class="flight-search-input" placeholder="Filter any text (* wildcard supported)..." value="${m(e.textFilter)}" data-input-action="setFlightTextFilter" data-keydown-action="flightTextFilterKeydown">
            <button type="button" class="btn-flight-add" data-click-action="addFlightTextFilterAsChip" title="Add as active filter chip">+ Add</button>
          </div>
          <select class="flight-sort-select" data-change-action="setFlightSort">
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
        ${r}
      </div>
    </div>
  `,e.error){let s=t.querySelector(".flight-table-container");s&&J(s,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>M()})}}st({enableFlightTrackingLayer:mt,disableFlightTrackingLayer:vt,stopFlightRefresh:I,findIntersectingFlights:St,startFollowingFlight:Z,stopFollowingFlight:U,isFollowingFlight:It});typeof window<"u"&&(window.enableFlightTrackingLayer=mt,window.disableFlightTrackingLayer=vt,window.toggleFlightShowAll=Bt,window.stopFlightRefresh=I,window.toggleFlightAutoRefresh=Nt,window.toggleFlightSettingsTray=Et,window.setFlightRadius=Ot,window.toggleFlightBoxCollapse=Pt,window.addFlightFilterFromInput=Dt,window.addFlightTextFilterAsChip=zt,window.addFlightFilterChip=Ht,window.removeFlightFilterChip=qt,window.clearAllFlightChips=Kt,window.toggleFlightMatchMode=Zt,window.setFlightTextFilter=Ut,window.toggleFlightEmergencyFilter=Gt,window.toggleFlightMilitaryFilter=jt,window.toggleFlightAirborneFilter=Vt,window.toggleFlightGroundFilter=Wt,window.setFlightSort=Yt,window.focusFlightOnMap=te,window.fetchLiveFlights=M);export{Ht as addFlightFilterChip,Dt as addFlightFilterFromInput,zt as addFlightTextFilterAsChip,le as applyFlightSorting,bt as buildFlightPopupContent,Kt as clearAllFlightChips,vt as disableFlightTrackingLayer,mt as enableFlightTrackingLayer,M as fetchLiveFlights,St as findIntersectingFlights,te as focusFlightOnMap,xt as getAltitudeColor,oe as getFilteredAndSortedFlights,et as getFilteredFlights,It as isFollowingFlight,ht as matchAircraftField,y as matchWildcard,_t as onFlightMapMoveEnd,yt as onFlightMapZoomChange,qt as removeFlightFilterChip,x as renderFlightMarkers,Ot as setFlightRadius,Yt as setFlightSort,Ut as setFlightTextFilter,G as startFlightRefresh,Z as startFollowingFlight,fe as startFollowingFlightByHex,I as stopFlightRefresh,U as stopFollowingFlight,Vt as toggleFlightAirborneFilter,Nt as toggleFlightAutoRefresh,Pt as toggleFlightBoxCollapse,Gt as toggleFlightEmergencyFilter,Wt as toggleFlightGroundFilter,Zt as toggleFlightMatchMode,jt as toggleFlightMilitaryFilter,Et as toggleFlightSettingsTray,Bt as toggleFlightShowAll,f as updateFlightPanelUI};
