// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{a as X}from"./chunk-ZFPAH3HO.js";import{aa as at,c as ot,d as Y,t as b}from"./chunk-ZJQ5WNJD.js";import{U as W,W as lt,a as d,p as m,r as j,u as V}from"./chunk-CV5OMANZ.js";var e=d.flights,bt=1e4,wt=2200,Ft=12,At=typeof navigator<"u"&&(/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent||"")||Number(navigator.hardwareConcurrency)>0&&Number(navigator.hardwareConcurrency)<=4),Lt=At?66:33,w=new Map,J=new Map,F=null,v=null,_=null,st=0,z=[],rt=!1,ct=!1,D=!1,P=null;function kt(t){let i=t||"#38bdf8";if(J.has(i))return J.get(i);let l=64,n=document.createElement("canvas");n.width=l,n.height=l;let o=n.getContext("2d");return o&&(o.translate(l/2,l/2),o.scale(2.4,2.4),o.fillStyle=i,o.strokeStyle="rgba(2, 6, 23, 0.9)",o.lineWidth=1.2,o.lineJoin="round",o.beginPath(),o.moveTo(0,-11.5),o.lineTo(1.8,-5),o.lineTo(10.5,1.5),o.lineTo(10.5,3.6),o.lineTo(1.8,1.2),o.lineTo(1.4,6.8),o.lineTo(4.4,9.2),o.lineTo(4.4,10.6),o.lineTo(0,9.2),o.lineTo(-4.4,10.6),o.lineTo(-4.4,9.2),o.lineTo(-1.4,6.8),o.lineTo(-1.8,1.2),o.lineTo(-10.5,3.6),o.lineTo(-10.5,1.5),o.lineTo(-1.8,-5),o.closePath(),o.fill(),o.stroke()),J.set(i,n),n}function q(t){return(t%360+360)%360}function Mt(t,i,l){let n=q(i)-q(t);return n>180&&(n-=360),n<-180&&(n+=360),q(t+n*l)}function dt(t,i,l,n,o){if(!l||l<5||n==null||isNaN(n)||o<=0)return{lat:t,lon:i};let a=Math.min(Ft,o),r=l*1.15078*a/3600,g=n*Math.PI/180,s=Math.max(.2,Math.cos(t*Math.PI/180));return{lat:t+r*Math.cos(g)/69,lon:i+r*Math.sin(g)/(69.172*s)}}function H(t,i){let l=Math.max(0,(i-t.updatedAtMs)/1e3),n=dt(t.targetLat,t.targetLon,t.ac.speedKts,t.targetTrack,l);if(i>=t.blendEndMs||t.blendEndMs<=t.updatedAtMs)return{lat:n.lat,lon:n.lon,track:t.targetTrack};let o=Math.max(0,Math.min(1,(i-t.updatedAtMs)/(t.blendEndMs-t.updatedAtMs))),a=o<.5?2*o*o:1-Math.pow(-2*o+2,2)/2,c=dt(t.startLat,t.startLon,t.startSpeedKts??t.ac.speedKts,t.startTrack,l);return{lat:c.lat+(n.lat-c.lat)*a,lon:c.lon+(n.lon-c.lon)*a,track:Mt(t.startTrack,t.targetTrack,a)}}function $t(t){if(!t||typeof t!="object")return null;let i=Number(t.lat??t.rr_lat),l=Number(t.lon??t.rr_lon),n=String(t.hex||"").trim().toUpperCase();if(!n||isNaN(i)||isNaN(l))return null;let o=t.alt_baro??t.alt_geom??t.altitude,a=o==="ground"||!!t.gnd||Number(o)===0,c=a?0:Number.isFinite(Number(o))?Number(o):0,r=Number.isFinite(Number(t.gs??t.tas??t.ias))?Math.round(Number(t.gs??t.tas??t.ias)):null,g=Number.isFinite(Number(t.track??t.mag_heading??t.true_heading))?Math.round(Number(t.track??t.mag_heading??t.true_heading)):0,s=Number.isFinite(Number(t.baro_rate??t.geom_rate))?Math.round(Number(t.baro_rate??t.geom_rate)):0,p=t.squawk?String(t.squawk).trim():"",f=["7500","7600","7700"].includes(p)||t.emergency&&t.emergency!=="none",u=(Number(t.dbFlags)&1)===1;return{hex:n,callsign:String(t.flight||t.r||n).trim(),reg:String(t.r||"").trim(),type:String(t.t||"").trim(),lat:i,lon:l,altitude:c,onGround:a,speedKts:r,track:g,verticalRate:s,squawk:p,emergency:!!f,military:!!u}}var gt=typeof L<"u"&&L.Layer?L.Layer.extend({onAdd:function(t){this._map=t,this._canvas||(this._canvas=L.DomUtil.create("canvas","leaflet-flight-canvas-layer leaflet-zoom-animated"),this._canvas.style.position="absolute",this._canvas.style.top="0",this._canvas.style.left="0",this._canvas.style.pointerEvents="none",this._canvas.style.zIndex="460");let i=t.getPane("overlayPane");i&&!this._canvas.parentNode&&i.appendChild(this._canvas),t.on("move",this.redraw,this),t.on("resize",this.redraw,this),t.on("zoom",this.redraw,this),t.on("viewreset",this.redraw,this),t.on("zoomanim",this._onZoomAnim,this),this.redraw()},onRemove:function(t){this._canvas&&this._canvas.parentNode&&this._canvas.parentNode.removeChild(this._canvas),t.off("move",this.redraw,this),t.off("resize",this.redraw,this),t.off("zoom",this.redraw,this),t.off("viewreset",this.redraw,this),t.off("zoomanim",this._onZoomAnim,this)},_onZoomAnim:function(t){if(!this._canvas||!this._map)return;let i=this._map.getZoomScale(t.zoom),l=this._map._getCenterOffset(t.center)._multiplyBy(-i).add(this._map._getMapPanePos());L.DomUtil.setTransform&&L.DomUtil.setTransform(this._canvas,l,i)},redraw:function(){if(!this._canvas||!this._map||!b("flights"))return;let t=this._map.getSize(),i=Math.min(window.devicePixelRatio||1,2),l=this._map.containerPointToLayerPoint([0,0]);L.DomUtil.setTransform?L.DomUtil.setTransform(this._canvas,l,1):L.DomUtil.setPosition(this._canvas,l),(this._canvas.width!==Math.round(t.x*i)||this._canvas.height!==Math.round(t.y*i))&&(this._canvas.width=Math.round(t.x*i),this._canvas.height=Math.round(t.y*i),this._canvas.style.width=`${t.x}px`,this._canvas.style.height=`${t.y}px`);let n=this._canvas.getContext("2d");if(!n)return;n.save(),n.setTransform(i,0,0,i,0,0),n.clearRect(0,0,t.x,t.y);let o=tt(),a=performance.now(),c=[],r=28;for(let g of o){let s=w.get(g.hex),p=s?H(s,a):{lat:g.lat,lon:g.lon,track:g.track||0},f=this._map.latLngToContainerPoint([p.lat,p.lon]);if(f.x<-r||f.x>t.x+r||f.y<-r||f.y>t.y+r)continue;let u=e.selectedHex===g.hex,A=vt(g),B=kt(A),$=p.track*Math.PI/180;n.save(),n.translate(f.x,f.y),u&&(n.beginPath(),n.arc(0,0,14,0,Math.PI*2),n.strokeStyle="#38bdf8",n.lineWidth=2,n.stroke()),n.rotate($),n.drawImage(B,-11,-11,22,22),n.restore(),c.push({ac:g,x:f.x,y:f.y,lat:p.lat,lon:p.lon})}z=c,n.restore()}}):null;function ft(){let t=d.layerGroups.flights;!t||!gt||(F||(F=new gt),t.hasLayer(F)||t.addLayer(F))}function K(t,i=null){if(!d.mapInstance||!t)return;let l=d.mapInstance,n=w.get(t.hex),o=n?H(n,performance.now()):{lat:i?.[0]??t.lat,lon:i?.[1]??t.lon};P===null&&(P=l.options.scrollWheelZoom??!0),l.options.scrollWheelZoom="center",e.followHex=t.hex,e.selectedHex=t.hex,D=!0;try{l.setView([o.lat,o.lon],l.getZoom(),{animate:!1})}finally{D=!1}St(t,[o.lat,o.lon]),F&&F.redraw(),h()}function pe(t){if(!t)return!1;let i=String(t).toLowerCase(),l=z.find(o=>String(o.ac?.hex||"").toLowerCase()===i);if(l)return K(l.ac,[l.lat,l.lon]),!0;let n=(e.data||[]).find(o=>String(o?.hex||"").toLowerCase()===i);return n?(K(n,[n.lat,n.lon]),!0):!1}function Ct(){return!!e.followHex}function Z(t=!0){let i=d.mapInstance,l=!!e.followHex;e.followHex=null,i&&P!==null&&(i.options.scrollWheelZoom=P,P=null),t&&v&&i&&i.hasLayer(v)&&i.closePopup(v),l&&(e.selectedHex=null,F&&F.redraw(),h())}function It(t,i=null){if(!b("flights")||!d.mapInstance||!t)return[];let l=i||d.mapInstance.latLngToContainerPoint(t);if(!l)return[];let n=324,o=[];if(z.length>0)for(let a of z){let c=a.x-l.x,r=a.y-l.y,g=c*c+r*r;g<n&&o.push({ac:a.ac,x:a.x,y:a.y,lat:a.lat,lon:a.lon,distSq:g})}else{let a=tt(),c=typeof performance<"u"?performance.now():Date.now();for(let r of a){let g=w.get(r.hex),s=g?H(g,c):{lat:r.lat,lon:r.lon};if(s.lat==null||s.lon==null)continue;let p=d.mapInstance.latLngToContainerPoint([s.lat,s.lon]),f=p.x-l.x,u=p.y-l.y,A=f*f+u*u;A<n&&o.push({ac:r,x:p.x,y:p.y,lat:s.lat,lon:s.lon,distSq:A})}}return o.sort((a,c)=>a.distSq-c.distSq),o}function St(t,i){!d.mapInstance||typeof L>"u"||(v||(v=L.popup({className:"flight-custom-popup",closeButton:!0,autoPan:!1})),v.setLatLng(i||[t.lat,t.lon]).setContent(xt(t)).openOn(d.mapInstance))}function ht(){if(Q(),typeof requestAnimationFrame>"u")return;let t=i=>{if(!b("flights")||typeof document<"u"&&document.hidden){_=null;return}if(i-st>=Lt&&w.size>0){if(st=i,e.followHex&&d.mapInstance&&w.has(e.followHex)){let l=w.get(e.followHex),n=H(l,performance.now());D=!0;try{d.mapInstance.setView([n.lat,n.lon],d.mapInstance.getZoom(),{animate:!1})}finally{D=!1}v&&d.mapInstance.hasLayer(v)&&v.setLatLng([n.lat,n.lon])}F&&F.redraw()}_=requestAnimationFrame(t)};_=requestAnimationFrame(t)}function Q(){_!==null&&typeof cancelAnimationFrame<"u"&&(cancelAnimationFrame(_),_=null)}function Tt(){typeof document>"u"||!b("flights")||(document.hidden?(C(),Q()):(M(),e.autoRefresh&&U(),ht()))}function ut(){let t=document.getElementById("flight-radar-panel");t&&(t.style.display="flex"),ft(),d.mapInstance&&!e.zoomListenerAttached&&(d.mapInstance.on("zoomend",mt),d.mapInstance.on("moveend",Rt),e.zoomListenerAttached=!0),d.mapInstance&&!ct&&(d.mapInstance.on("dragstart",()=>Z(!0)),d.mapInstance.on("popupclose",l=>{l.popup===v&&Z(!1)}),ct=!0),typeof document<"u"&&!rt&&(document.addEventListener("visibilitychange",Tt),rt=!0),(d.mapInstance?d.mapInstance.getZoom():8)>=8&&e.searchChips.length===0&&!e.textFilter&&(e.showAll=!0),h(),M(),U(),ht()}function mt(){if(!d.mapInstance||!b("flights"))return;d.mapInstance.getZoom()<8&&e.showAll&&(e.showAll=!1,j("\u2708\uFE0F Show All Flights disabled (zoom is wider than level 8)","warning",3500),x()),h()}function Rt(){!d.mapInstance||!b("flights")||D||(mt(),e.moveDebounceTimer&&clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=setTimeout(()=>{e.moveDebounceTimer=null,b("flights")&&(M(),U())},400))}function _t(t){let i=d.mapInstance?d.mapInstance.getZoom():8;if(t&&i<8){e.showAll=!1,j("Cannot show all flights at zoom wider than 8. Please zoom in closer first.","warning",4e3),h();return}e.showAll=!!t,x(),h()}function yt(){let t=document.getElementById("flight-radar-panel");t&&(t.style.display="none"),Z(!0),C(),Q(),v&&d.mapInstance&&d.mapInstance.closePopup(v);let i=d.layerGroups.flights;i&&i.clearLayers(),e.markersMap.clear(),e.error=null,Y("flights"),w.clear(),z=[]}function U(){C(),e.autoRefresh&&(e.timer=setInterval(()=>{typeof document<"u"&&document.hidden||(b("flights")?M():C())},bt))}function C(){e.timer&&(clearInterval(e.timer),e.timer=null),e.moveDebounceTimer&&(clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=null)}function Bt(t){e.autoRefresh=t===void 0?!e.autoRefresh:!!t,localStorage.setItem("flight_auto_refresh",String(e.autoRefresh));let i=document.getElementById("chk-flight-panel-refresh");i&&(i.checked=e.autoRefresh);let l=document.getElementById("btn-flight-refresh-toggle");l&&l.classList.toggle("active",e.autoRefresh),e.autoRefresh&&b("flights")?U():C(),h()}function Nt(){e.settingsOpen=!e.settingsOpen,h()}function Et(t){let i=Number(t);e.radiusNm=isNaN(i)?150:Math.max(25,Math.min(250,i)),localStorage.setItem("flight_radius_nm",String(e.radiusNm));let l=document.getElementById("flight-panel-radius-badge");l&&(l.innerText=`${e.radiusNm} NM`);let n=document.getElementById("btn-flight-mode-radius");n&&(n.innerText=`\u2699\uFE0F ${e.radiusNm} NM`),b("flights")&&M()}function Ot(){e.boxCollapsed=!e.boxCollapsed;let t=document.getElementById("flight-radar-panel");t&&(e.boxCollapsed?t.classList.add("collapsed"):t.classList.remove("collapsed")),h()}function Pt(){let t=document.getElementById("flight-field-input"),i=document.getElementById("flight-multi-input");if(!i||!i.value.trim())return;let l=t?t.value:"callsign",o=i.value.trim().split(/[,\s]+/).map(a=>a.trim()).filter(Boolean);for(let a of o){let c=a.toUpperCase();e.searchChips.some(r=>r.field===l&&r.value===c)||e.searchChips.push({id:"chip_"+Math.random().toString(36).slice(2,9),field:l,value:c})}i.value="",e.showAll=!1,x(),h(),o.some(a=>["callsign","reg","hex","squawk"].includes(l)&&!a.includes("*")&&!a.includes("?"))&&M()}function zt(){let t=document.getElementById("flight-text-filter-input"),i=(t?t.value:e.textFilter).trim();if(!i)return;let l=i.split(/[,\s]+/).map(n=>n.trim()).filter(Boolean);for(let n of l){let o=n.toUpperCase();e.searchChips.some(a=>a.field==="any"&&a.value===o)||e.searchChips.push({id:"chip_"+Math.random().toString(36).slice(2,9),field:"any",value:o})}e.textFilter="",t&&(t.value=""),e.showAll=!1,x(),h()}function Dt(t,i){if(!i)return;let l=String(i).toUpperCase().trim();e.searchChips.some(n=>n.field===t&&n.value===l)||e.searchChips.push({id:"chip_"+Math.random().toString(36).slice(2,9),field:t,value:l}),e.showAll=!1,x(),h(),["callsign","reg","hex","squawk"].includes(t)&&!l.includes("*")&&!l.includes("?")&&M()}function Ht(t){e.searchChips=e.searchChips.filter(i=>i.id!==t),x(),h()}function qt(){e.searchChips=[],x(),h()}function Kt(){e.matchMode=e.matchMode==="or"?"and":"or",x(),h()}function Zt(t){e.textFilter=String(t||""),e.textFilter.trim()&&(e.showAll=!1),x(),h()}function Ut(){e.emergencyOnly=!e.emergencyOnly,e.emergencyOnly&&(e.showAll=!1),x(),h()}function Gt(){e.militaryOnly=!e.militaryOnly,e.militaryOnly&&(e.showAll=!1),x(),h()}function jt(){e.airborneOnly=!e.airborneOnly,e.airborneOnly&&(e.groundOnly=!1,e.showAll=!1),x(),h()}function Vt(){e.groundOnly=!e.groundOnly,e.groundOnly&&(e.airborneOnly=!1,e.showAll=!1),x(),h()}function Wt(t){e.sortBy=t||"callsign",x(),h()}async function Yt(t,i,l){let n=[`https://api.adsb.lol/v2/point/${t}/${i}/${l}`,`https://opendata.adsb.fi/api/v2/lat/${t}/lon/${i}/dist/${l}`];for(let o of n)try{let a=typeof AbortController<"u"?new AbortController:null,c=a?setTimeout(()=>a.abort(),4500):null,r=await fetch(o,a?{signal:a.signal}:void 0);if(c&&clearTimeout(c),!r.ok)continue;let g=await r.json(),s=Array.isArray(g?.ac)?g.ac:Array.isArray(g?.aircraft)?g.aircraft:null;if(!s)continue;return s.map($t).filter(Boolean)}catch{}return null}function Xt(t,i,l,n){let o=g=>g*Math.PI/180,a=o(n-i),c=Math.sin(a)*Math.cos(o(l)),r=Math.cos(o(t))*Math.sin(o(l))-Math.sin(o(t))*Math.cos(o(l))*Math.cos(a);return q(Math.atan2(c,r)*180/Math.PI)}function Jt(t){let i=performance.now(),l=new Set;for(let n of t){l.add(n.hex);let o=w.get(n.hex);if(o){let a=H(o,i),c=n.track;(c==null||c===0)&&o.rawLat!=null&&o.rawLon!=null&&V(o.rawLat,o.rawLon,n.lat,n.lon)>.05&&(c=Math.round(Xt(o.rawLat,o.rawLon,n.lat,n.lon))),w.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:a.lat,startLon:a.lon,startTrack:a.track,startSpeedKts:o.ac?.speedKts??n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:c??o.targetTrack??0,updatedAtMs:i,blendEndMs:i+wt})}else w.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:n.lat,startLon:n.lon,startTrack:n.track||0,startSpeedKts:n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:n.track||0,updatedAtMs:i,blendEndMs:i})}for(let n of w.keys())l.has(n)||w.delete(n);if(e.followHex&&v&&d.mapInstance&&d.mapInstance.hasLayer(v)){let n=w.get(e.followHex)?.ac;n&&v.setContent(xt(n))}}function Qt(t){let l=w.get(t)?.ac||e.data.find(n=>n.hex===t);l&&d.mapInstance&&K(l)}async function M(){if(!(!d.mapInstance||!b("flights"))){e.loading=!0,h();try{let t=d.mapInstance.getCenter(),i=t.lat.toFixed(3),l=t.lng.toFixed(3),n=e.radiusNm,o=[];for(let r of e.searchChips)["callsign","reg","hex","squawk"].includes(r.field)&&r.value&&!r.value.includes("*")&&!r.value.includes("?")&&o.push(`${r.field}:${encodeURIComponent(r.value)}`);let a=o.slice(0,10).join(","),c=null;if(a||(c=await Yt(i,l,n)),!c){let r=`/api/flights?lat=${i}&lon=${l}&radius=${n}`;a&&(r+=`&lookup=${a}`);let g={},s=localStorage.getItem("admin_key")||localStorage.getItem("admin_api_key")||"";s&&(g["X-Admin-Key"]=s);let p=await lt(r,{headers:g});c=Array.isArray(p?.aircraft)?p.aircraft:[]}e.error=null,Y("flights"),e.data=c,e.rawCount=e.data.length,e.lastFetched=new Date,Jt(e.data)}catch(t){let i=t instanceof W?t:new W(t?.message||"Unable to reach live flights feed",{status:0,code:"NETWORK_ERROR",endpoint:"/api/flights",method:"GET",isNetworkError:!0});i.status?console.warn("Live flights API error:",i.status,i.message):console.error("Failed to query live flights:",t),e.error=i,ot("flights",{label:"Live Flights",statusText:i.status?`HTTP ${i.status}`:"API Error",severity:"error",onRetry:()=>M()})}finally{e.loading=!1,x(),h()}}}var te=256,R=new Map,O={dataRef:null,dataLength:-1,filterKey:"",result:[]};function ee(t){if(R.has(t))return R.get(t);let i="^"+t.replace(/[.+^${}()|[\]\\]/g,"\\$&").replace(/\*/g,".*").replace(/\?/g,".")+"$",l=null;try{l=new RegExp(i,"i")}catch{l=null}if(R.size>=te){let n=R.keys().next().value;R.delete(n)}return R.set(t,l),l}function ne(t){if(!Array.isArray(t)||t.length===0)return"";let i="";for(let l=0;l<t.length;l++){let n=t[l],o=n?.field==null?"":String(n.field),a=n?.value==null?"":String(n.value);i+=`${o.length}:${o}|${a.length}:${a};`}return i}function y(t,i){if(!t)return!1;if(!i||i==="*")return!0;let l=String(t).toUpperCase().trim(),n=String(i).toUpperCase().trim();if(l===n)return!0;if(n.includes("*")||n.includes("?")){let o=ee(n);return o?o.test(l):l.includes(n.replace(/[*?]/g,""))}return l.includes(n)}function pt(t,i,l){if(!l)return!0;let n=String(l).trim();switch(i){case"callsign":return y(t.callsign,n);case"reg":return y(t.registration,n);case"hex":return y(t.hex,n);case"type":return y(t.type,n)||y(t.typeDesc,n);case"airline":return y(t.airline,n)||y(t.operator,n);case"squawk":return y(t.squawk,n);case"any":return y(t.callsign,n)||y(t.hex,n)||y(t.registration,n)||y(t.type,n)||y(t.typeDesc,n)||y(t.airline,n)||y(t.operator,n)||y(t.squawk,n);default:return y(t.callsign,n)||y(t.hex,n)}}function ie(t){if(e.sortBy==="callsign")t.sort((i,l)=>(i.callsign||i.hex).localeCompare(l.callsign||l.hex));else if(e.sortBy==="alt_desc")t.sort((i,l)=>(l.altitude||0)-(i.altitude||0));else if(e.sortBy==="alt_asc")t.sort((i,l)=>(i.altitude||0)-(l.altitude||0));else if(e.sortBy==="speed_desc")t.sort((i,l)=>(l.speedKts||0)-(i.speedKts||0));else if(e.sortBy==="nearest"&&d.mapInstance){let i=d.mapInstance.getCenter();t.sort((l,n)=>{let o=Math.hypot(l.lat-i.lat,l.lon-i.lng),a=Math.hypot(n.lat-i.lat,n.lon-i.lng);return o-a})}}function tt(){let t=Array.isArray(e.data)?e.data:[],i=!!e.showAll,l=String(e.textFilter||"").trim(),n=!!e.emergencyOnly,o=!!e.militaryOnly,a=!!e.airborneOnly,c=!!e.groundOnly,r=e.matchMode||"or",g=Array.isArray(e.searchChips)?e.searchChips:[],s=ne(g),p=`${i?1:0}|${n?1:0}|${o?1:0}|${a?1:0}|${c?1:0}|${r}|${l.length}:${l}|${s}`;if(O.dataRef===t&&O.dataLength===t.length&&O.filterKey===p)return O.result;let f;if(i)f=t.slice();else{let u=g.length>0,A=!!l;if(!u&&!A&&!(n||o||a||c))f=[];else{let $=r==="or";f=[];for(let I=0;I<t.length;I++){let k=t[I];if(!(n&&!k.emergency)&&!(o&&!k.military)&&!(a&&k.onGround)&&!(c&&!k.onGround)&&!(A&&!pt(k,"any",l))){if(u){let S=!$;for(let T=0;T<g.length;T++){let N=g[T],E=pt(k,N.field,N.value);if($){if(E){S=!0;break}}else if(!E){S=!1;break}}if(!S)continue}f.push(k)}}}}return O={dataRef:t,dataLength:t.length,filterKey:p,result:f},f}function le(){let t=tt().slice();return ie(t),t}function vt(t){if(t.emergency)return"#ef4444";if(t.military)return"#f59e0b";if(t.onGround)return"#94a3b8";let i=t.altitude||0;return i<1e4?"#22d3ee":i<25e3?"#3b82f6":"#a855f7"}function xt(t){let i=t.onGround?"On Ground":t.altitude!=null?`${t.altitude.toLocaleString()} ft`:"Unknown",l=t.verticalRate!=null?t.verticalRate>100?` \u2197 +${t.verticalRate} fpm`:t.verticalRate<-100?` \u2198 ${t.verticalRate} fpm`:" \u2794 level":"",n=t.speedKts!=null?`${t.speedKts} kts (${Math.round(t.speedKts*1.15078)} mph)`:"Unknown",o=t.track!=null?`${t.track}\xB0`:"N/A",a=t.emergency?`<span style="color: #ef4444; font-weight: 700;">\u{1F6A8} ${m(t.squawk)} (EMERGENCY)</span>`:m(t.squawk||"1200"),c="";if(Array.isArray(d.currentFacilities)&&d.currentFacilities.length>0){let r=1/0,g=null;for(let s of d.currentFacilities){let p=s.lat||s.latitude,f=s.lon||s.longitude;if(p!=null&&f!=null){let u=V(t.lat,t.lon,Number(p),Number(f));u<r&&(r=u,g=s)}}g&&r<100&&(c=`
        <div style="grid-column: span 2; margin-top: 8px; padding-top: 8px; border-top: 1px dashed rgba(255,255,255,0.12); font-size: var(--font-size-xs); color: #94a3b8;">
          \u{1F4CD} <strong>${r.toFixed(1)} mi</strong> from <span style="color: #38bdf8;">${m(g.name)}</span>
        </div>
      `)}return`
    <div class="flight-popup">
      <div class="flight-popup-header">
        <div>
          <div class="flight-popup-label" style="margin-bottom: 2px;">Flight / Callsign</div>
          <div class="flight-popup-callsign">${m(t.callsign||t.hex)}</div>
        </div>
        ${t.military?'<span class="panel-badge" style="background: rgba(245, 158, 11, 0.2); color: #f59e0b; border-color: rgba(245, 158, 11, 0.4);">MILITARY</span>':""}
        ${t.emergency?'<span class="panel-badge" style="background: rgba(239, 68, 68, 0.25); color: #ef4444; border-color: #ef4444;">EMERGENCY</span>':""}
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
  `}function x(){!d.layerGroups.flights||!d.mapInstance||!b("flights")||typeof L>"u"||(ft(),F&&F.redraw())}function h(){let t=document.getElementById("flight-radar-panel");if(!t||!b("flights"))return;let l=(d.mapInstance?d.mapInstance.getZoom():8)<8,n=le(),o=e.loading?'style="animation: spin 1s linear infinite; display: inline-block;"':"";if(e.boxCollapsed){t.innerHTML=`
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
    `).join(""),c="No aircraft match active criteria.";e.loading?c="Scanning airspace...":!e.showAll&&e.searchChips.length===0&&!e.textFilter&&!e.emergencyOnly&&!e.militaryOnly&&!e.airborneOnly&&!e.groundOnly&&(c="Enter a search query or filter above to track aircraft, or toggle 'Show All Flights'.");let r=n.length>0?n.slice(0,50).map(s=>{let p=s.onGround?"GND":`${Math.round((s.altitude||0)/1e3)}k ft`,f=s.verticalRate>100?"\u2197":s.verticalRate<-100?"\u2198":"\u2794",u=vt(s);return`
          <div class="flight-item-row ${e.selectedHex===s.hex?"selected":""}" data-click-action="focusFlightOnMap" data-action-arg="${m(s.hex)}">
            <div class="flight-item-callsign">
              <span style="color: ${u}; font-size: 12px;">\u2708\uFE0F</span>
              <span>${m(s.callsign||s.hex)}</span>
              ${s.type?`<span class="flight-item-type">${m(s.type)}</span>`:""}
              ${s.emergency?'<span style="color: #ef4444; font-weight: 800; font-size: var(--font-size-xs);">\u{1F6A8} 7700</span>':""}
              ${s.military?'<span style="color: #f59e0b; font-weight: 800; font-size: var(--font-size-xs);">MIL</span>':""}
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="flight-item-alt" style="color: ${u};">
                <span>${f}</span>
                <span>${p}</span>
              </span>
              <span class="flight-item-spd">${s.speedKts!=null?`${s.speedKts}kt`:""}</span>
            </div>
          </div>
        `}).join(""):`
      <div style="color: var(--text-dim); text-align: center; padding: 16px; font-size: var(--font-size-xs);">
        ${c}
        ${!e.showAll&&(e.searchChips.length>0||e.textFilter)?'<br><button class="btn-flight-action" style="margin-top: 6px;" data-click-action="resetFlightFilters">Reset Filters</button>':""}
      </div>
    `;if(t.querySelector(".flight-panel-body")){let s=t.querySelector(".flight-panel-count-badge");s&&(s.innerText=e.showAll?`${n.length} all / ${e.rawCount} tracked`:`${n.length} matching / ${e.rawCount} tracked`);let p=t.querySelector(".flight-refresh-spin");p&&(p.style.animation=e.loading?"spin 1s linear infinite":"none",p.style.display=e.loading?"inline-block":"");let f=document.getElementById("chk-flight-show-all"),u=document.getElementById("flight-zoom-hint");f&&(f.checked=e.showAll,f.disabled=l),u&&(u.style.display=l?"inline":"none");let A=document.getElementById("flight-search-section"),B=document.getElementById("flight-all-mode-banner");A&&(A.style.display=e.showAll?"none":"flex"),B&&(B.style.display=e.showAll?"block":"none");let $=document.getElementById("flight-settings-tray");$&&($.style.display=e.settingsOpen?"flex":"none");let I=document.getElementById("btn-flight-settings-toggle");I&&I.classList.toggle("active",e.settingsOpen);let k=document.getElementById("btn-flight-mode-radius");k&&(k.innerText=`\u2699\uFE0F ${e.radiusNm} NM`,k.classList.toggle("active",e.settingsOpen));let S=document.getElementById("btn-flight-refresh-toggle");S&&S.classList.toggle("active",e.autoRefresh);let T=document.getElementById("flight-panel-radius-slider");T&&(T.value=e.radiusNm);let N=document.getElementById("flight-panel-radius-badge");N&&(N.innerText=`${e.radiusNm} NM`);let E=document.getElementById("chk-flight-panel-refresh");E&&(E.checked=e.autoRefresh);let et=t.querySelector(".flight-match-mode-btn");et&&(et.textContent=e.matchMode==="or"?"Match: ANY (OR)":"Match: ALL (AND)");let nt=document.getElementById("flight-chips-list");nt&&(nt.innerHTML=a);let it=document.getElementById("flight-chips-clear-btn");it&&(it.style.display=e.searchChips.length>0?"inline":"none");let G=t.querySelector(".flight-table-container");G&&(e.error?X(G,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>M()}):G.innerHTML=r),t.querySelector("#pill-flight-emergency")?.classList.toggle("active",e.emergencyOnly),t.querySelector("#pill-flight-military")?.classList.toggle("active",e.militaryOnly),t.querySelector("#pill-flight-airborne")?.classList.toggle("active",e.airborneOnly),t.querySelector("#pill-flight-ground")?.classList.toggle("active",e.groundOnly);return}if(t.innerHTML=`
    <!-- Header -->
    <div class="flight-panel-header" data-click-action="toggleFlightBoxCollapse">
      <div class="flight-panel-title">
        <span class="flight-live-dot"></span>
        <span>LIVE FLIGHT RADAR</span>
        <span class="panel-badge flight-panel-count-badge" style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; border-color: rgba(56, 189, 248, 0.35);">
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
        <label style="display: flex; align-items: center; gap: 7px; cursor: ${l?"not-allowed":"pointer"}; font-size: var(--font-size-xs); font-weight: 700; color: #f1f5f9; user-select: none;">
          <input type="checkbox" id="chk-flight-show-all" ${e.showAll?"checked":""} ${l?"disabled":""} data-change-action="toggleFlightShowAll" style="cursor: pointer; width: 15px; height: 15px; accent-color: #38bdf8;">
          <span>\u{1F310} Show All Flights</span>
        </label>
        <div style="display: flex; align-items: center; gap: 6px;">
          <span id="flight-zoom-hint" style="font-size: var(--font-size-xs); color: #f59e0b; display: ${l?"inline":"none"}; font-weight: 600;" title="Zoom into level 8 or closer to view all flights">
            \u26A0\uFE0F Zoom in to level 8+
          </span>
          <button type="button" class="btn-flight-action ${e.settingsOpen?"active":""}" id="btn-flight-mode-radius" data-click-action="toggleFlightSettingsTray" title="Configure coverage radius and display settings" style="padding: 2px 6px; font-size: var(--font-size-xs);">
            \u2699\uFE0F ${e.radiusNm} NM
          </button>
        </div>
      </div>

      <div id="flight-settings-tray" style="display: ${e.settingsOpen?"flex":"none"}; flex-direction: column; gap: 9px; background: rgba(8, 14, 26, 0.9); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 6px; padding: 10px 12px; margin-bottom: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.08);">
          <span style="font-size: var(--font-size-xs); font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">\u2699\uFE0F Flight Layer Settings</span>
          <span style="font-size: var(--font-size-xs); color: #94a3b8; cursor: pointer;" data-click-action="toggleFlightSettingsTray">\u2715 Close</span>
        </div>
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <span style="font-size: var(--font-size-xs); font-weight: 600; color: #cbd5e1;">Coverage Radius:</span>
            <span id="flight-panel-radius-badge" class="panel-badge" style="background: rgba(56, 189, 248, 0.15); color: #38bdf8;">${e.radiusNm} NM</span>
          </div>
          <input type="range" id="flight-panel-radius-slider" min="25" max="250" step="25" value="${e.radiusNm}" data-input-action="setFlightRadius" class="mini-slider" style="width: 100%; accent-color: #38bdf8;">
          <div style="display: flex; justify-content: space-between; font-size: var(--font-size-xs); color: var(--text-dim); margin-top: 2px;">
            <span>25 NM (Local)</span>
            <span>150 NM (Standard)</span>
            <span>250 NM (Max)</span>
          </div>
        </div>
        <div style="display: flex; align-items: center; justify-content: space-between; padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.06);">
          <span style="font-size: var(--font-size-xs); font-weight: 600; color: #e2e8f0;">Auto-Refresh Airspace (10s):</span>
          <label class="switch-toggle">
            <input type="checkbox" id="chk-flight-panel-refresh" ${e.autoRefresh?"checked":""} data-change-action="toggleFlightAutoRefreshChecked">
            <span class="switch-slider"></span>
          </label>
        </div>
      </div>

      <div id="flight-all-mode-banner" style="display: ${e.showAll?"block":"none"}; padding: 6px 10px; border-radius: 6px; background: rgba(56, 189, 248, 0.1); border: 1px solid rgba(56, 189, 248, 0.3); font-size: var(--font-size-xs); color: #38bdf8; margin-bottom: 8px;">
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
  `,e.error){let s=t.querySelector(".flight-table-container");s&&X(s,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>M()})}}at({enableFlightTrackingLayer:ut,disableFlightTrackingLayer:yt,stopFlightRefresh:C,findIntersectingFlights:It,startFollowingFlight:K,stopFollowingFlight:Z,isFollowingFlight:Ct});typeof window<"u"&&(window.enableFlightTrackingLayer=ut,window.disableFlightTrackingLayer=yt,window.toggleFlightShowAll=_t,window.stopFlightRefresh=C,window.toggleFlightAutoRefresh=Bt,window.toggleFlightSettingsTray=Nt,window.setFlightRadius=Et,window.toggleFlightBoxCollapse=Ot,window.addFlightFilterFromInput=Pt,window.addFlightTextFilterAsChip=zt,window.addFlightFilterChip=Dt,window.removeFlightFilterChip=Ht,window.clearAllFlightChips=qt,window.toggleFlightMatchMode=Kt,window.setFlightTextFilter=Zt,window.toggleFlightEmergencyFilter=Ut,window.toggleFlightMilitaryFilter=Gt,window.toggleFlightAirborneFilter=jt,window.toggleFlightGroundFilter=Vt,window.setFlightSort=Wt,window.focusFlightOnMap=Qt,window.fetchLiveFlights=M);export{Dt as addFlightFilterChip,Pt as addFlightFilterFromInput,zt as addFlightTextFilterAsChip,ie as applyFlightSorting,xt as buildFlightPopupContent,qt as clearAllFlightChips,yt as disableFlightTrackingLayer,ut as enableFlightTrackingLayer,M as fetchLiveFlights,It as findIntersectingFlights,Qt as focusFlightOnMap,vt as getAltitudeColor,le as getFilteredAndSortedFlights,tt as getFilteredFlights,Ct as isFollowingFlight,pt as matchAircraftField,y as matchWildcard,Rt as onFlightMapMoveEnd,mt as onFlightMapZoomChange,Ht as removeFlightFilterChip,x as renderFlightMarkers,Et as setFlightRadius,Wt as setFlightSort,Zt as setFlightTextFilter,U as startFlightRefresh,K as startFollowingFlight,pe as startFollowingFlightByHex,C as stopFlightRefresh,Z as stopFollowingFlight,jt as toggleFlightAirborneFilter,Bt as toggleFlightAutoRefresh,Ot as toggleFlightBoxCollapse,Ut as toggleFlightEmergencyFilter,Vt as toggleFlightGroundFilter,Kt as toggleFlightMatchMode,Gt as toggleFlightMilitaryFilter,Nt as toggleFlightSettingsTray,_t as toggleFlightShowAll,h as updateFlightPanelUI};
