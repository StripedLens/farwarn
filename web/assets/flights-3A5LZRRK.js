// web/app.js
// Auto-generated from web/src/main.js by scripts/build-ui.mjs (esbuild).
// Do NOT edit directly; update modules in web/src/ and run `npm run build:ui`.
import{a as it}from"./chunk-T6KOKE7K.js";import{E as pt,K as b,f as ft,g as nt}from"./chunk-BCBSXYDC.js";import{a as ht,b as E}from"./chunk-PLB25SVY.js";import"./chunk-UPQL7ZGN.js";import{H as m,J as Q,N as tt,a as r,e as f,j as I,la as et,na as gt}from"./chunk-XWZ34NUK.js";var e=r.flights,bt=1e4,Mt=2200,It=12,St=typeof navigator<"u"&&(/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent||"")||Number(navigator.hardwareConcurrency)>0&&Number(navigator.hardwareConcurrency)<=4),Tt=St?66:33,F=new Map,lt=new Map,A=null,w=null,O=null,ut=0,q=[],mt=!1,yt=!1,K=!1,Z=null;function Rt(t){let i=t||I("--accent-cyan");if(lt.has(i))return lt.get(i);let l=64,n=document.createElement("canvas");n.width=l,n.height=l;let a=n.getContext("2d");return a&&(a.translate(l/2,l/2),a.scale(2.4,2.4),a.fillStyle=i,a.strokeStyle="rgba(2, 6, 23, 0.9)",a.lineWidth=1.2,a.lineJoin="round",a.beginPath(),a.moveTo(0,-11.5),a.lineTo(1.8,-5),a.lineTo(10.5,1.5),a.lineTo(10.5,3.6),a.lineTo(1.8,1.2),a.lineTo(1.4,6.8),a.lineTo(4.4,9.2),a.lineTo(4.4,10.6),a.lineTo(0,9.2),a.lineTo(-4.4,10.6),a.lineTo(-4.4,9.2),a.lineTo(-1.4,6.8),a.lineTo(-1.8,1.2),a.lineTo(-10.5,3.6),a.lineTo(-10.5,1.5),a.lineTo(-1.8,-5),a.closePath(),a.fill(),a.stroke()),lt.set(i,n),n}function V(t){return(t%360+360)%360}function Bt(t,i,l){let n=V(i)-V(t);return n>180&&(n-=360),n<-180&&(n+=360),V(t+n*l)}function vt(t,i,l,n,a){if(!l||l<5||n==null||Number.isNaN(Number(n))||a<=0)return{lat:t,lon:i};let s=Math.min(It,a),d=l*1.15078*s/3600,g=n*Math.PI/180,o=Math.max(.2,Math.cos(t*Math.PI/180));return{lat:t+d*Math.cos(g)/69,lon:i+d*Math.sin(g)/(69.172*o)}}function U(t,i){let l=Math.max(0,(i-t.updatedAtMs)/1e3),n=vt(t.targetLat,t.targetLon,t.ac.speedKts,t.targetTrack,l);if(i>=t.blendEndMs||t.blendEndMs<=t.updatedAtMs)return{lat:n.lat,lon:n.lon,track:t.targetTrack};let a=Math.max(0,Math.min(1,(i-t.updatedAtMs)/(t.blendEndMs-t.updatedAtMs))),s=a<.5?2*a*a:1-(-2*a+2)**2/2,c=vt(t.startLat,t.startLon,t.startSpeedKts??t.ac.speedKts,t.startTrack,l);return{lat:c.lat+(n.lat-c.lat)*s,lon:c.lon+(n.lon-c.lon)*s,track:Bt(t.startTrack,t.targetTrack,s)}}var G=null;function Pt(){return G||(typeof L<"u"&&L.Layer&&(G=L.Layer.extend({onAdd:function(t){this._map=t,this._canvas||(this._canvas=L.DomUtil.create("canvas","leaflet-flight-canvas-layer leaflet-zoom-animated"),this._canvas.style.position="absolute",this._canvas.style.top="0",this._canvas.style.left="0",this._canvas.style.pointerEvents="none");let i=typeof t.getPane=="function"?t.getPane("flightsPane"):null;!i&&typeof t.createPane=="function"&&(i=t.createPane("flightsPane"),i.style.zIndex="470",i.style.pointerEvents="none"),!i&&typeof t.getPane=="function"&&(i=t.getPane("overlayPane")),i&&!this._canvas.parentNode&&i.appendChild(this._canvas),t.on("move",this.redraw,this),t.on("resize",this.redraw,this),t.on("zoom",this.redraw,this),t.on("viewreset",this.redraw,this),t.on("zoomanim",this._onZoomAnim,this),this.redraw()},onRemove:function(t){this._canvas?.parentNode&&this._canvas.parentNode.removeChild(this._canvas),t.off("move",this.redraw,this),t.off("resize",this.redraw,this),t.off("zoom",this.redraw,this),t.off("viewreset",this.redraw,this),t.off("zoomanim",this._onZoomAnim,this)},_onZoomAnim:function(t){if(!this._canvas||!this._map)return;let i=this._map.getZoomScale(t.zoom),l=this._map._getCenterOffset(t.center)._multiplyBy(-i).add(this._map._getMapPanePos());L.DomUtil.setTransform&&L.DomUtil.setTransform(this._canvas,l,i)},redraw:function(){if(!this._canvas||!this._map||!b("flights"))return;let t=this._map.getSize(),i=Math.min(window.devicePixelRatio||1,2),l=this._map.containerPointToLayerPoint([0,0]);L.DomUtil.setTransform?L.DomUtil.setTransform(this._canvas,l,1):L.DomUtil.setPosition(this._canvas,l),(this._canvas.width!==Math.round(t.x*i)||this._canvas.height!==Math.round(t.y*i))&&(this._canvas.width=Math.round(t.x*i),this._canvas.height=Math.round(t.y*i),this._canvas.style.width=`${t.x}px`,this._canvas.style.height=`${t.y}px`);let n=this._canvas.getContext("2d");if(!n)return;n.save(),n.setTransform(i,0,0,i,0,0),n.clearRect(0,0,t.x,t.y);let a=st(),s=performance.now(),c=[],d=28;for(let g of a){let o=F.get(g.hex),p=o?U(o,s):{lat:g.lat,lon:g.lon,track:g.track||0},h=this._map.latLngToContainerPoint([p.lat,p.lon]);if(h.x<-d||h.x>t.x+d||h.y<-d||h.y>t.y+d)continue;let v=e.selectedHex===g.hex,k=kt(g),N=Rt(k),S=p.track*Math.PI/180;n.save(),n.translate(h.x,h.y),v&&(n.beginPath(),n.arc(0,0,14,0,Math.PI*2),n.strokeStyle=I("--accent-cyan"),n.lineWidth=2,n.stroke()),n.rotate(S),n.drawImage(N,-11,-11,22,22),n.restore(),c.push({ac:g,x:h.x,y:h.y,lat:p.lat,lon:p.lon})}q=c,n.restore()}})),G)}function Et(){let t=Pt();return t?new t:null}function wt(){let t=r.layerGroups.flights;t&&(A||(A=Et()),A&&(t.hasLayer(A)||t.addLayer(A)))}function W(t,i=null){if(!r.mapInstance||!t)return;let l=r.mapInstance,n=F.get(t.hex),a=n?U(n,performance.now()):{lat:i?.[0]??t.lat,lon:i?.[1]??t.lon};Z===null&&(Z=l.options.scrollWheelZoom??!0),l.options.scrollWheelZoom="center",e.followHex=t.hex,e.selectedHex=t.hex,K=!0;try{l.setView([a.lat,a.lon],l.getZoom(),{animate:!1})}finally{K=!1}Nt(t,[a.lat,a.lon]),A&&A.redraw(),u()}function Ae(t){if(!t)return!1;let i=String(t).toLowerCase(),l=q.find(a=>String(a.ac?.hex||"").toLowerCase()===i);if(l)return W(l.ac,[l.lat,l.lon]),!0;let n=(e.data||[]).find(a=>String(a?.hex||"").toLowerCase()===i);return n?(W(n,[n.lat,n.lon]),!0):!1}function _t(){return!!e.followHex}function j(t=!0){let i=r.mapInstance,l=!!e.followHex;e.followHex=null,i&&Z!==null&&(i.options.scrollWheelZoom=Z,Z=null),t&&w&&i?.hasLayer(w)&&i.closePopup(w),l&&(e.selectedHex=null,A&&A.redraw(),u())}function Ot(t,i=null){if(!b("flights")||!r.mapInstance||!t)return[];let l=i||r.mapInstance.latLngToContainerPoint(t);if(!l)return[];let n=324,a=[];if(q.length>0)for(let s of q){let c=s.x-l.x,d=s.y-l.y,g=c*c+d*d;g<n&&a.push({ac:s.ac,x:s.x,y:s.y,lat:s.lat,lon:s.lon,distSq:g})}else{let s=st(),c=typeof performance<"u"?performance.now():Date.now();for(let d of s){let g=F.get(d.hex),o=g?U(g,c):{lat:d.lat,lon:d.lon};if(o.lat==null||o.lon==null)continue;let p=r.mapInstance.latLngToContainerPoint([o.lat,o.lon]),h=p.x-l.x,v=p.y-l.y,k=h*h+v*v;k<n&&a.push({ac:d,x:p.x,y:p.y,lat:o.lat,lon:o.lon,distSq:k})}}return a.sort((s,c)=>s.distSq-c.distSq),a}function Nt(t,i){!r.mapInstance||typeof L>"u"||(w||(w=L.popup({className:"flight-custom-popup",closeButton:!0,autoPan:!1})),w.setLatLng(i||[t.lat,t.lon]).setContent(Ct(t)).openOn(r.mapInstance))}function Ft(){if(at(),typeof requestAnimationFrame>"u")return;let t=i=>{if(!b("flights")||typeof document<"u"&&document.hidden){O=null;return}if(i-ut>=Tt&&F.size>0){if(ut=i,e.followHex&&r.mapInstance&&F.has(e.followHex)){let l=F.get(e.followHex),n=U(l,performance.now());K=!0;try{r.mapInstance.setView([n.lat,n.lon],r.mapInstance.getZoom(),{animate:!1})}finally{K=!1}w&&r.mapInstance.hasLayer(w)&&w.setLatLng([n.lat,n.lon])}A&&A.redraw()}O=requestAnimationFrame(t)};O=requestAnimationFrame(t)}function at(){O!==null&&typeof cancelAnimationFrame<"u"&&(cancelAnimationFrame(O),O=null)}function ot(){let t=Array.isArray(e.searchChips)&&e.searchChips.length>0,i=!!String(e.textFilter||"").trim(),l=!!(e.emergencyOnly||e.militaryOnly||e.airborneOnly||e.groundOnly);return t||i||l}function Y(){if(ot())return!0;let t=typeof r.mapInstance?.getZoom=="function"?r.mapInstance.getZoom():8;return!!e.showAll&&t>=8}function zt(){if(!Array.isArray(e.data)||e.data.length===0||!e.lastFetched)return!0;let t=e.lastFetched instanceof Date?e.lastFetched.getTime():Number(e.lastFetched);return Number.isFinite(t)?Date.now()-t>=bt:!0}function M(){b("flights")&&!e.loading&&zt()&&$()}function Dt(){typeof document>"u"||!b("flights")||(document.hidden?(T(),at()):(Y()&&$(),e.autoRefresh&&X(),Ft()))}function At(){let t=document.getElementById("flight-radar-panel");t&&(t.style.display="flex"),wt(),r.mapInstance&&!e.zoomListenerAttached&&(r.mapInstance.on("zoomend",$t),r.mapInstance.on("moveend",Ht),e.zoomListenerAttached=!0),r.mapInstance&&!yt&&(r.mapInstance.on("dragstart",()=>j(!0)),r.mapInstance.on("popupclose",l=>{l.popup===w&&j(!1)}),yt=!0),typeof document<"u"&&!mt&&(document.addEventListener("visibilitychange",Dt),mt=!0);let i=typeof r.mapInstance?.getZoom=="function"?r.mapInstance.getZoom():8;ot()?e.showAllPausedByZoom=!1:i>=8?(e.showAll=!0,e.showAllPausedByZoom=!1):(e.showAll=!1,e.showAllPausedByZoom=!0),u(),Y()&&$(),X(),Ft()}function $t(){if(!r.mapInstance||!b("flights"))return;let t=r.mapInstance.getZoom();if(t<8&&e.showAll)e.showAll=!1,e.showAllPausedByZoom=!0,Q("Show All Flights disabled (zoom is wider than level 8)","warning",3500),x();else if(t>=8&&e.showAllPausedByZoom&&!ot()){e.showAll=!0,e.showAllPausedByZoom=!1,x(),u(),M();return}u()}function Ht(){!r.mapInstance||!b("flights")||K||($t(),e.moveDebounceTimer&&clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=setTimeout(()=>{e.moveDebounceTimer=null,b("flights")&&(Y()&&!e.loading&&$(),X())},400))}function Zt(t){e.showAllPausedByZoom=!1;let i=typeof r.mapInstance?.getZoom=="function"?r.mapInstance.getZoom():8;if(t&&i<8){e.showAll=!1,Q("Cannot show all flights at zoom wider than 8. Please zoom in closer first.","warning",4e3),u();return}e.showAll=!!t,x(),u(),e.showAll&&M()}function Lt(){e.showAllPausedByZoom=!1;let t=document.getElementById("flight-radar-panel");t&&(t.style.display="none"),j(!0),T(),at(),w&&r.mapInstance&&r.mapInstance.closePopup(w);let i=r.layerGroups.flights;i&&i.clearLayers(),e.markersMap.clear(),e.error=null,nt("flights"),F.clear(),q=[]}function X(){T(),e.autoRefresh&&(e.timer=setInterval(()=>{typeof document<"u"&&document.hidden||(b("flights")?Y()&&$():T())},bt))}function T(){e.timer&&(clearInterval(e.timer),e.timer=null),e.moveDebounceTimer&&(clearTimeout(e.moveDebounceTimer),e.moveDebounceTimer=null)}function qt(t){e.autoRefresh=t===void 0?!e.autoRefresh:!!t,localStorage.setItem("flight_auto_refresh",String(e.autoRefresh));let i=document.getElementById("chk-flight-panel-refresh");i&&(i.checked=e.autoRefresh);let l=document.getElementById("btn-flight-refresh-toggle");l&&l.classList.toggle("active",e.autoRefresh),e.autoRefresh&&b("flights")?X():T(),u()}function Kt(){e.settingsOpen=!e.settingsOpen,u()}function Ut(t){let i=Number(t);e.radiusNm=Number.isNaN(i)?150:Math.max(25,Math.min(250,i)),localStorage.setItem("flight_radius_nm",String(e.radiusNm));let l=document.getElementById("flight-panel-radius-badge");l&&(l.textContent=`${e.radiusNm} NM`);let n=document.getElementById("btn-flight-mode-radius");n&&(n.innerHTML=`${f("settings",12)} ${e.radiusNm} NM`),b("flights")&&$()}function Gt(){e.boxCollapsed=!e.boxCollapsed;let t=document.getElementById("flight-radar-panel");t&&(e.boxCollapsed?t.classList.add("collapsed"):t.classList.remove("collapsed")),u()}function Vt(){let t=document.getElementById("flight-field-input"),i=document.getElementById("flight-multi-input");if(!i?.value.trim())return;let l=t?t.value:"callsign",a=i.value.trim().split(/[,\s]+/).map(c=>c.trim()).filter(Boolean);for(let c of a){let d=c.toUpperCase();e.searchChips.some(g=>g.field===l&&g.value===d)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:l,value:d})}i.value="",e.showAll=!1,e.showAllPausedByZoom=!1,x(),u(),a.some(c=>["callsign","reg","hex","squawk"].includes(l)&&!c.includes("*")&&!c.includes("?"))?$():M()}function Wt(){let t=document.getElementById("flight-text-filter-input"),i=(t?t.value:e.textFilter).trim();if(!i)return;let l=i.split(/[,\s]+/).map(n=>n.trim()).filter(Boolean);for(let n of l){let a=n.toUpperCase();e.searchChips.some(s=>s.field==="any"&&s.value===a)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:"any",value:a})}e.textFilter="",t&&(t.value=""),e.showAll=!1,e.showAllPausedByZoom=!1,x(),u(),M()}function jt(t,i){if(!i)return;let l=String(i).toUpperCase().trim();e.searchChips.some(a=>a.field===t&&a.value===l)||e.searchChips.push({id:`chip_${Math.random().toString(36).slice(2,9)}`,field:t,value:l}),e.showAll=!1,e.showAllPausedByZoom=!1,x(),u(),["callsign","reg","hex","squawk"].includes(t)&&!l.includes("*")&&!l.includes("?")?$():M()}function Yt(t){e.searchChips=e.searchChips.filter(i=>i.id!==t),x(),u()}function Xt(){e.searchChips=[],x(),u()}function Jt(){e.matchMode=e.matchMode==="or"?"and":"or",x(),u()}function Qt(t){e.textFilter=String(t||""),e.textFilter.trim()&&(e.showAll=!1,e.showAllPausedByZoom=!1),x(),u(),e.textFilter.trim()&&M()}function te(){e.emergencyOnly=!e.emergencyOnly,e.emergencyOnly&&(e.showAll=!1,e.showAllPausedByZoom=!1),x(),u(),e.emergencyOnly&&M()}function ee(){e.militaryOnly=!e.militaryOnly,e.militaryOnly&&(e.showAll=!1,e.showAllPausedByZoom=!1),x(),u(),e.militaryOnly&&M()}function ne(){e.airborneOnly=!e.airborneOnly,e.airborneOnly&&(e.groundOnly=!1,e.showAll=!1,e.showAllPausedByZoom=!1),x(),u(),e.airborneOnly&&M()}function ie(){e.groundOnly=!e.groundOnly,e.groundOnly&&(e.airborneOnly=!1,e.showAll=!1,e.showAllPausedByZoom=!1),x(),u(),e.groundOnly&&M()}function le(t){e.sortBy=t||"callsign",x(),u()}function ae(t,i,l,n){let a=g=>g*Math.PI/180,s=a(n-i),c=Math.sin(s)*Math.cos(a(l)),d=Math.cos(a(t))*Math.sin(a(l))-Math.sin(a(t))*Math.cos(a(l))*Math.cos(s);return V(Math.atan2(c,d)*180/Math.PI)}function oe(t){let i=performance.now(),l=new Set;for(let n of t){l.add(n.hex);let a=F.get(n.hex);if(a){let s=U(a,i),c=n.track;(c==null||c===0)&&a.rawLat!=null&&a.rawLon!=null&&tt(a.rawLat,a.rawLon,n.lat,n.lon)>.05&&(c=Math.round(ae(a.rawLat,a.rawLon,n.lat,n.lon))),F.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:s.lat,startLon:s.lon,startTrack:s.track,startSpeedKts:a.ac?.speedKts??n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:c??a.targetTrack??0,updatedAtMs:i,blendEndMs:i+Mt})}else F.set(n.hex,{ac:n,rawLat:n.lat,rawLon:n.lon,startLat:n.lat,startLon:n.lon,startTrack:n.track||0,startSpeedKts:n.speedKts,targetLat:n.lat,targetLon:n.lon,targetTrack:n.track||0,updatedAtMs:i,blendEndMs:i})}for(let n of F.keys())l.has(n)||F.delete(n);if(e.followHex&&w&&r.mapInstance?.hasLayer(w)){let n=F.get(e.followHex)?.ac;n&&w.setContent(Ct(n))}}function se(t){let l=F.get(t)?.ac||e.data.find(n=>n.hex===t);l&&r.mapInstance&&W(l)}async function $(){if(!(!r.mapInstance||!b("flights"))){e.loading=!0,u();try{let t=r.mapInstance.getCenter(),i=t.lat.toFixed(3),l=t.lng.toFixed(3),n=e.radiusNm,a=[];for(let h of e.searchChips)["callsign","reg","hex","squawk"].includes(h.field)&&h.value&&!h.value.includes("*")&&!h.value.includes("?")&&a.push(`${h.field}:${encodeURIComponent(h.value)}`);let s=a.slice(0,10).join(","),c=`/api/flights?lat=${i}&lon=${l}&radius=${n}`;s&&(c+=`&lookup=${s}`);let d={},g=localStorage.getItem("admin_key")||localStorage.getItem("admin_api_key")||"";g&&(d["X-Admin-Key"]=g);let o=await gt(c,{headers:d}),p=Array.isArray(o?.aircraft)?o.aircraft:[];e.error=null,nt("flights"),e.data=p,e.rawCount=e.data.length,e.lastFetched=new Date,oe(e.data)}catch(t){let i=t instanceof et?t:new et(t?.message||"Unable to reach live flights feed",{status:0,code:"NETWORK_ERROR",endpoint:"/api/flights",method:"GET",isNetworkError:!0});i.status?console.warn("Live flights API error:",i.status,i.message):console.error("Failed to query live flights:",t),e.error=i,ft("flights",{label:"Live Flights",statusText:i.status?`HTTP ${i.status}`:"API Error",severity:"error",onRetry:()=>$()})}finally{e.loading=!1,x(),u()}}}var re=256,_=new Map,H={dataRef:null,dataLength:-1,filterKey:"",result:[]};function ce(t){if(_.has(t))return _.get(t);let i="^"+t.replace(/[.+^${}()|[\]\\]/g,"\\$&").replace(/\*/g,".*").replace(/\?/g,".")+"$",l=null;try{l=new RegExp(i,"i")}catch{l=null}if(_.size>=re){let n=_.keys().next().value;_.delete(n)}return _.set(t,l),l}function de(t){if(!Array.isArray(t)||t.length===0)return"";let i="";for(let l=0;l<t.length;l++){let n=t[l],a=n?.field==null?"":String(n.field),s=n?.value==null?"":String(n.value);i+=`${a.length}:${a}|${s.length}:${s};`}return i}function y(t,i){if(!t)return!1;if(!i||i==="*")return!0;let l=String(t).toUpperCase().trim(),n=String(i).toUpperCase().trim();if(l===n)return!0;if(n.includes("*")||n.includes("?")){let a=ce(n);return a?a.test(l):l.includes(n.replace(/[*?]/g,""))}return l.includes(n)}function xt(t,i,l){if(!l)return!0;let n=String(l).trim();switch(i){case"callsign":return y(t.callsign,n);case"reg":return y(t.registration||t.reg,n);case"hex":return y(t.hex,n);case"type":return y(t.type,n)||y(t.typeDesc,n);case"airline":return y(t.airline,n)||y(t.operator,n);case"squawk":return y(t.squawk,n);case"any":return y(t.callsign,n)||y(t.hex,n)||y(t.registration||t.reg,n)||y(t.type,n)||y(t.typeDesc,n)||y(t.airline,n)||y(t.operator,n)||y(t.squawk,n);default:return y(t.callsign,n)||y(t.hex,n)}}function ge(t){if(e.sortBy==="callsign")t.sort((i,l)=>(i.callsign||i.hex).localeCompare(l.callsign||l.hex));else if(e.sortBy==="alt_desc")t.sort((i,l)=>(l.altitude||0)-(i.altitude||0));else if(e.sortBy==="alt_asc")t.sort((i,l)=>(i.altitude||0)-(l.altitude||0));else if(e.sortBy==="speed_desc")t.sort((i,l)=>(l.speedKts||0)-(i.speedKts||0));else if(e.sortBy==="nearest"&&r.mapInstance){let i=r.mapInstance.getCenter();t.sort((l,n)=>{let a=Math.hypot(l.lat-i.lat,l.lon-i.lng),s=Math.hypot(n.lat-i.lat,n.lon-i.lng);return a-s})}}function st(){let t=Array.isArray(e.data)?e.data:[],i=!!e.showAll,l=String(e.textFilter||"").trim(),n=!!e.emergencyOnly,a=!!e.militaryOnly,s=!!e.airborneOnly,c=!!e.groundOnly,d=e.matchMode||"or",g=Array.isArray(e.searchChips)?e.searchChips:[],o=de(g),p=`${i?1:0}|${n?1:0}|${a?1:0}|${s?1:0}|${c?1:0}|${d}|${l.length}:${l}|${o}`;if(H.dataRef===t&&H.dataLength===t.length&&H.filterKey===p)return H.result;let h;if(i)h=t.slice();else{let v=g.length>0,k=!!l;if(!v&&!k&&!(n||a||s||c))h=[];else{let S=d==="or";h=[];for(let R=0;R<t.length;R++){let C=t[R];if(!(n&&!C.emergency)&&!(a&&!C.military)&&!(s&&C.onGround)&&!(c&&!C.onGround)&&!(k&&!xt(C,"any",l))){if(v){let B=!S;for(let P=0;P<g.length;P++){let z=g[P],D=xt(C,z.field,z.value);if(S){if(D){B=!0;break}}else if(!D){B=!1;break}}if(!B)continue}h.push(C)}}}}return H={dataRef:t,dataLength:t.length,filterKey:p,result:h},h}function he(){let t=st().slice();return ge(t),t}function kt(t){if(t.emergency)return I("--accent-red");if(t.military)return I("--accent-amber");if(t.onGround)return I("--text-muted");let i=t.altitude||0;return i<1e4?I("--accent-cyan"):i<25e3?I("--accent-blue"):I("--accent-purple")}function Ct(t){let i=t.onGround?"On Ground":t.altitude!=null?`${t.altitude.toLocaleString()} ft`:"Unknown",l=t.verticalRate!=null?t.verticalRate>100?` ${f("arrowUpRight",12)} +${t.verticalRate} fpm`:t.verticalRate<-100?` ${f("arrowDownRight",12)} ${t.verticalRate} fpm`:` ${f("arrowLeftRight",12)} level`:"",n=t.speedKts!=null?`${t.speedKts} kts (${Math.round(t.speedKts*1.15078)} mph)`:"Unknown",a=t.track!=null?`${t.track}\xB0`:"N/A",s=t.emergency?`<span style="color: var(--accent-red-light); font-weight: 700;">${f("alert",12)} ${m(t.squawk)} (EMERGENCY)</span>`:m(t.squawk||"1200"),c="";if(Array.isArray(r.currentFacilities)&&r.currentFacilities.length>0){let d=1/0,g=null;for(let o of r.currentFacilities){let p=o.lat||o.latitude,h=o.lon||o.longitude;if(p!=null&&h!=null){let v=tt(t.lat,t.lon,Number(p),Number(h));v<d&&(d=v,g=o)}}g&&d<100&&(c=`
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
          <div class="flight-popup-val">${a}</div>
        </div>
        <div>
          <div class="flight-popup-label">Squawk</div>
          <div class="flight-popup-val">${s}</div>
        </div>
        <div>
          <div class="flight-popup-label">ICAO Hex</div>
          <div class="flight-popup-val" style="font-family: monospace;">${m(t.hex)}</div>
        </div>
        ${c}
      </div>
      <div style="margin-top: 14px; padding-top: 6px; display: flex; gap: 8px; justify-content: flex-end;">
        <button type="button" class="btn-flight-action" data-click-action="addFlightFilterChip" data-action-arg="callsign" data-action-arg2="${m(t.callsign||t.hex)}">${f("plus",12)} Filter Only This</button>
        <a class="btn-flight-action" href="https://globe.adsbexchange.com/?icao=${encodeURIComponent(t.hex)}" target="_blank" rel="noopener noreferrer">${f("globe",12)} ADS-B View</a>
      </div>
    </div>
  `}function x(){!r.layerGroups.flights||!r.mapInstance||!b("flights")||typeof L>"u"||(wt(),A&&A.redraw())}function u(){let t=document.getElementById("flight-radar-panel");if(!t||!b("flights"))return;let l=(r.mapInstance?r.mapInstance.getZoom():8)<8,n=he(),a=e.loading?"animation: spin 1s linear infinite; display: inline-block;":"";if(e.boxCollapsed){t.innerHTML=`
      <div class="flight-panel-header">
        <button type="button" class="btn-reset flight-panel-title flight-panel-title-btn" data-click-action="toggleFlightBoxCollapse" aria-expanded="false">
          <span class="flight-live-dot"></span>
          <span>${f("plane",13)} LIVE FLIGHTS (${n.length}/${e.rawCount})</span>
        </button>
        <div class="flight-panel-actions">
          ${E({label:"Refresh flights",title:"Refresh Flights",className:"btn-flight-action",iconHtml:f("refresh",13),iconStyle:a,attrs:{"data-click-action":"fetchLiveFlights"}})}
          <button type="button" class="btn-flight-action" data-click-action="toggleFlightBoxCollapse" title="Expand Flights Panel">\u25BE Expand</button>
        </div>
      </div>
    `;return}let s=e.searchChips.map(o=>`
      <span class="flight-chip">
        <span>${o.field==="any"?"Any":m(o.field)}: <strong>${m(o.value)}</strong></span>
        <button type="button" class="btn-reset chip-remove" data-click-action="removeFlightFilterChip" data-action-arg="${m(o.id)}" title="Remove filter" aria-label="Remove filter ${m(o.value)}">\u2715</button>
      </span>
    `).join(""),c="No aircraft match active criteria.";e.loading?c="Scanning airspace...":!e.showAll&&e.searchChips.length===0&&!e.textFilter&&!e.emergencyOnly&&!e.militaryOnly&&!e.airborneOnly&&!e.groundOnly&&(c="Enter a search query or filter above to track aircraft, or toggle 'Show All Flights'.");let d=n.length>0?n.slice(0,50).map(o=>{let p=o.onGround?"GND":`${Math.round((o.altitude||0)/1e3)}k ft`,h=o.verticalRate>100?f("arrowUpRight",11):o.verticalRate<-100?f("arrowDownRight",11):f("arrowLeftRight",11),v=kt(o);return`
          <button type="button" class="btn-reset flight-item-row ${e.selectedHex===o.hex?"selected":""}" data-click-action="focusFlightOnMap" data-action-arg="${m(o.hex)}">
            <span class="flight-item-callsign">
              <span style="color: ${v}; font-size: 12px;">${f("plane",12)}</span>
              <span>${m(o.callsign||o.hex)}</span>
              ${o.type?`<span class="flight-item-type">${m(o.type)}</span>`:""}
              ${o.emergency?`<span style="color: var(--accent-red-light); font-weight: 800; font-size: var(--font-size-xs);">${f("alert",11)} 7700</span>`:""}
              ${o.military?'<span style="color: var(--accent-amber); font-weight: 800; font-size: var(--font-size-xs);">MIL</span>':""}
            </span>
            <span style="display: flex; align-items: center; gap: 8px;">
              <span class="flight-item-alt" style="color: ${v};">
                <span>${h}</span>
                <span>${p}</span>
              </span>
              <span class="flight-item-spd">${o.speedKts!=null?`${o.speedKts}kt`:""}</span>
            </span>
          </button>
        `}).join(""):`
      <div style="color: var(--text-dim); text-align: center; padding: 16px; font-size: var(--font-size-xs);">
        ${c}
        ${!e.showAll&&(e.searchChips.length>0||e.textFilter)?'<br><button class="btn-flight-action" style="margin-top: 6px;" data-click-action="resetFlightFilters">Reset Filters</button>':""}
      </div>
    `;if(t.querySelector(".flight-panel-body")){let o=t.querySelector(".flight-panel-count-badge");o&&(o.textContent=e.showAll?`${n.length} all / ${e.rawCount} tracked`:`${n.length} matching / ${e.rawCount} tracked`);let p=t.querySelector(".flight-refresh-spin");p&&(p.style.animation=e.loading?"spin 1s linear infinite":"none",p.style.display=e.loading?"inline-block":"");let h=document.getElementById("chk-flight-show-all"),v=document.getElementById("flight-zoom-hint");h&&(h.checked=e.showAll,h.disabled=l),v&&(v.style.display=l?"inline":"none");let k=document.getElementById("flight-search-section"),N=document.getElementById("flight-all-mode-banner");k&&(k.style.display=e.showAll?"none":"flex"),N&&(N.style.display=e.showAll?"block":"none");let S=document.getElementById("flight-settings-tray");S&&(S.style.display=e.settingsOpen?"flex":"none");let R=document.getElementById("btn-flight-settings-toggle");R&&R.classList.toggle("active",e.settingsOpen);let C=document.getElementById("btn-flight-mode-radius");C&&(C.innerHTML=`${f("settings",12)} ${e.radiusNm} NM`,C.classList.toggle("active",e.settingsOpen));let B=document.getElementById("btn-flight-refresh-toggle");B&&B.classList.toggle("active",e.autoRefresh);let P=document.getElementById("flight-panel-radius-slider");P&&(P.value=e.radiusNm);let z=document.getElementById("flight-panel-radius-badge");z&&(z.textContent=`${e.radiusNm} NM`);let D=document.getElementById("chk-flight-panel-refresh");D&&(D.checked=e.autoRefresh);let rt=t.querySelector(".flight-match-mode-btn");rt&&(rt.textContent=e.matchMode==="or"?"Match: ANY (OR)":"Match: ALL (AND)");let ct=document.getElementById("flight-chips-list");ct&&(ct.innerHTML=s);let dt=document.getElementById("flight-chips-clear-btn");dt&&(dt.style.display=e.searchChips.length>0?"inline":"none");let J=t.querySelector(".flight-table-container");J&&(e.error?it(J,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>$()}):J.innerHTML=d),t.querySelector("#pill-flight-emergency")?.classList.toggle("active",e.emergencyOnly),t.querySelector("#pill-flight-military")?.classList.toggle("active",e.militaryOnly),t.querySelector("#pill-flight-airborne")?.classList.toggle("active",e.airborneOnly),t.querySelector("#pill-flight-ground")?.classList.toggle("active",e.groundOnly);return}if(t.innerHTML=`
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
        ${E({label:"Refresh flights",title:"Refresh Now",className:"btn-flight-action",iconHtml:f("refresh",13),iconClassName:"flight-refresh-spin",iconStyle:a,attrs:{"data-click-action":"fetchLiveFlights"}})}
        <button type="button" class="btn-flight-action ${e.autoRefresh?"active":""}" id="btn-flight-refresh-toggle" data-click-action="toggleFlightAutoRefresh" title="Toggle 10s Auto-Refresh">
          ${f("clock",12)} 10s
        </button>
        ${E({id:"btn-flight-settings-toggle",label:"Flight options and coverage radius",title:"Flight Options & Coverage Radius",className:`btn-flight-action ${e.settingsOpen?"active":""}`.trim(),iconHtml:f("settings",13),attrs:{"data-click-action":"toggleFlightSettingsTray"}})}
        ${E({label:"Minimize flights panel",title:"Minimize Panel",className:"btn-flight-action",iconHtml:f("minus",13),attrs:{"data-click-action":"toggleFlightBoxCollapse"}})}
        ${E({label:"Disable flights layer",title:"Disable Flights Layer",className:"btn-flight-action",iconHtml:f("x",13),attrs:{"data-click-action":"toggleMapLayer","data-action-arg":"flights","data-action-arg2":"false"}})}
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
          <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-light);">Auto-Refresh Airspace (10s):</span>
          ${ht({id:"chk-flight-panel-refresh",label:"Auto-refresh airspace every 10 seconds",checked:!!e.autoRefresh,attrs:{"data-change-action":"toggleFlightAutoRefreshChecked"}})}
        </div>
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
          <span id="flight-chips-list" style="display: inline-flex; flex-wrap: wrap; gap: 4px;">${s}</span>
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
  `,e.error){let o=t.querySelector(".flight-table-container");o&&it(o,{title:"Live Flights Unavailable",error:e.error,variant:"block",retryLabel:"Retry",onRetry:()=>$()})}}pt({enableFlightTrackingLayer:At,disableFlightTrackingLayer:Lt,stopFlightRefresh:T,findIntersectingFlights:Ot,startFollowingFlight:W,stopFollowingFlight:j,isFollowingFlight:_t});typeof window<"u"&&(window.enableFlightTrackingLayer=At,window.disableFlightTrackingLayer=Lt,window.toggleFlightShowAll=Zt,window.stopFlightRefresh=T,window.toggleFlightAutoRefresh=qt,window.toggleFlightSettingsTray=Kt,window.setFlightRadius=Ut,window.toggleFlightBoxCollapse=Gt,window.addFlightFilterFromInput=Vt,window.addFlightTextFilterAsChip=Wt,window.addFlightFilterChip=jt,window.removeFlightFilterChip=Yt,window.clearAllFlightChips=Xt,window.toggleFlightMatchMode=Jt,window.setFlightTextFilter=Qt,window.toggleFlightEmergencyFilter=te,window.toggleFlightMilitaryFilter=ee,window.toggleFlightAirborneFilter=ne,window.toggleFlightGroundFilter=ie,window.setFlightSort=le,window.focusFlightOnMap=se,window.fetchLiveFlights=$);export{jt as addFlightFilterChip,Vt as addFlightFilterFromInput,Wt as addFlightTextFilterAsChip,ge as applyFlightSorting,Ct as buildFlightPopupContent,Xt as clearAllFlightChips,Et as createFlightCanvasLayer,Lt as disableFlightTrackingLayer,At as enableFlightTrackingLayer,$ as fetchLiveFlights,Ot as findIntersectingFlights,se as focusFlightOnMap,kt as getAltitudeColor,he as getFilteredAndSortedFlights,st as getFilteredFlights,_t as isFollowingFlight,xt as matchAircraftField,y as matchWildcard,Ht as onFlightMapMoveEnd,$t as onFlightMapZoomChange,Yt as removeFlightFilterChip,x as renderFlightMarkers,Ut as setFlightRadius,le as setFlightSort,Qt as setFlightTextFilter,Y as shouldPollLiveFlights,X as startFlightRefresh,W as startFollowingFlight,Ae as startFollowingFlightByHex,T as stopFlightRefresh,j as stopFollowingFlight,ne as toggleFlightAirborneFilter,qt as toggleFlightAutoRefresh,Gt as toggleFlightBoxCollapse,te as toggleFlightEmergencyFilter,ie as toggleFlightGroundFilter,Jt as toggleFlightMatchMode,ee as toggleFlightMilitaryFilter,Kt as toggleFlightSettingsTray,Zt as toggleFlightShowAll,u as updateFlightPanelUI};
