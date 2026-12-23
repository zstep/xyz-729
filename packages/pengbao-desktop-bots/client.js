window.__ModuleLoader__.load({
  id: 'pengbao-desktop-bots',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";var Ls=Object.create;var Ee=Object.defineProperty;var Ds=Object.getOwnPropertyDescriptor;var Hs=Object.getOwnPropertyNames;var Os=Object.getPrototypeOf,Fs=Object.prototype.hasOwnProperty;var zs=(e,t)=>{for(var s in t)Ee(e,s,{get:t[s],enumerable:!0})},xt=(e,t,s,o)=>{if(t&&typeof t=="object"||typeof t=="function")for(let r of Hs(t))!Fs.call(e,r)&&r!==s&&Ee(e,r,{get:()=>t[r],enumerable:!(o=Ds(t,r))||o.enumerable});return e};var xe=(e,t,s)=>(s=e!=null?Ls(Os(e)):{},xt(t||!e||!e.__esModule?Ee(s,"default",{value:e,enumerable:!0}):s,e)),Gs=e=>xt(Ee({},"__esModule",{value:!0}),e);var lr={};zs(lr,{BotHomePanel:()=>ys,BotMarketGlyph:()=>bs,BotMarketPlaceholder:()=>gs,BotsRoot:()=>or,apply:()=>sr,currentBotsApi:()=>ar,currentBotsMenuAction:()=>ks,currentBotsRuntime:()=>nr,currentBotsStore:()=>rr,currentHostLocale:()=>Bs,currentLayout:()=>vs,currentWorkspaceUi:()=>ir,inject:()=>er});module.exports=Gs(lr);var Be=xe(require("react"),1);var Vs=new Set(["revision","live","message","send-confirmed"]),$s=300,_s=3e4;function Ws(e){if(!e)return null;let t="message",s,o=[],r=!1;for(let n of e.split(/\r?\n/)){if(n===""||n.startsWith(":"))continue;let l=n.indexOf(":"),f=l===-1?n:n.slice(0,l),p=l===-1?"":n.slice(l+1);p.startsWith(" ")&&(p=p.slice(1)),f==="event"?(t=p===""?"message":p,r=!0):f==="data"?(o.push(p),r=!0):f==="id"&&(p!==""&&(s=p),r=!0)}return r?{...s!==void 0?{id:s}:{},event:t,data:o.join(`
`)}:null}function qs(e){let t=typeof e=="string"?e:String(e??""),s=[],o=t,r=/\r?\n\r?\n/;for(;;){let n=r.exec(o);if(!n)break;let l=o.slice(0,n.index);o=o.slice(n.index+n[0].length);let f=Ws(l);f&&s.push(f)}return{frames:s,rest:o}}function Us(e){if(typeof e!="string")return e;if(e.trim()==="")return"";try{return JSON.parse(e)}catch{return e}}function Nt({fetchImpl:e=globalThis.fetch,url:t="/api/bot/feed",onEvent:s,onStatus:o,refresh:r,pollMs:n=2e3,helloTimeoutMs:l=5e3,reconnectMs:f=1e3}={}){let p="idle",b=!0,S="sse",B=0,d=null,v=null,x=null,j=null,M=null,g=null,C=null,k={onEvent:s,onStatus:o,refresh:r},h=w=>{if(p!==w){p=w;try{k.onStatus?.(w)}catch{}}},z=(w,...L)=>{if(typeof w=="function")try{let I=w(...L);I!==null&&typeof I=="object"&&typeof I.then=="function"&&I.catch(()=>{})}catch{}},H=()=>{v!==null&&(clearTimeout(v),v=null)},V=()=>{x!==null&&(clearTimeout(x),x=null)},U=()=>{g!==null&&(clearTimeout(g),g=null),C=null},G=()=>{j!==null&&(clearInterval(j),j=null),M!==null&&(clearInterval(M),M=null)},Q=()=>{if(d!==null){try{d.abort()}catch{}d=null}},ee=w=>{let L=w.event||"message",I=Us(w.data);if(Vs.has(L)){C={event:L,data:I},g===null&&(g=setTimeout(()=>{g=null;let E=C;C=null,!(b||E===null)&&z(k.onEvent,E.event,E.data)},$s));return}z(k.onEvent,L,I)},q=()=>{b||S!=="polling"||globalThis.document?.hidden!==!0&&z(k.refresh)},se=()=>{b||S!=="polling"||y()},W=()=>{b||(S!=="polling"&&(S="polling",h("polling")),j===null&&(j=setInterval(q,n)),M===null&&(M=setInterval(se,_s)))},m=()=>{H(),S==="polling"&&G(),S="sse",h("streaming")},i=()=>{b||(H(),B+=1,h("connecting"),V(),x=setTimeout(()=>{x=null,!b&&y()},f))};function y(){if(b)return;let w=++B;H(),V(),Q();let L=new AbortController;d=L;let I=!1,E=!1;v=setTimeout(()=>{if(v=null,!(b||w!==B||I)){B+=1;try{L.abort()}catch{}d===L&&(d=null),W()}},l),(async()=>{try{let te=await e(t,{method:"GET",credentials:"same-origin",cache:"no-store",headers:{accept:"text/event-stream"},signal:L.signal});if(b||w!==B)return;if(!te||te.ok===!1||!te.body||typeof te.body.getReader!="function")throw new Error("Bot feed stream is unavailable.");E=!0;let R=te.body.getReader(),P=new TextDecoder,F="";for(;;){let{done:Z,value:$}=await R.read();if(b||w!==B){try{await R.cancel()}catch{}return}if(Z)break;F+=P.decode($,{stream:!0});let ae=qs(F);F=ae.rest;for(let me of ae.frames){if(b||w!==B)return;if(me.event==="hello"){if(I)continue;I=!0,m();continue}ee(me)}}if(b||w!==B||S==="polling"&&!I)return;i()}catch{if(b||w!==B||L.signal.aborted&&S==="polling"||(H(),S==="polling"&&!I))return;E||I?i():W()}})().catch(()=>{})}function N(){b&&(b=!1,S="sse",H(),V(),G(),U(),h("connecting"),y())}function T(){b=!0,B+=1,H(),V(),G(),U(),Q(),S="sse",p="stopped"}return{start:N,stop:T,status(){return p},setHandlers(w={}){k={...k,...w}}}}var At="/api/desktop-bots",Ne=class extends Error{constructor(t,s,o){if(typeof t=="number"){let r=t,n=typeof s=="string"?s:"";super(n),this.status=r,typeof o=="string"&&o!==""&&(this.code=o)}else super(typeof t=="string"?t:""),this.status=typeof s=="number"&&Number.isFinite(s)?s:0,typeof o=="string"&&o!==""&&(this.code=o);this.name="BotsApiError"}};function Ys(e,t){let s=new URLSearchParams;for(let[r,n]of Object.entries(t??{}))n!=null&&s.append(r,String(n));let o=s.toString();return`${At}${e}${o===""?"":`?${o}`}`}function Ct({fetchImpl:e=globalThis.fetch}={}){async function t(s,{method:o="GET",query:r,body:n}={}){if(typeof e!="function")throw new Ne("fetch is unavailable",0);let l={method:o,credentials:"same-origin",cache:"no-store"};n!==void 0&&(l.headers={"content-type":"application/json"},l.body=JSON.stringify(n));let f=await e(Ys(s,r),l),p=null,b=!0;try{if(typeof f?.text=="function"){let S=await f.text();S!==""&&(p=JSON.parse(S))}else typeof f?.json=="function"&&(p=await f.json())}catch{b=!1,p=null}if(f?.ok!==!0){let S=typeof p?.error=="string"&&p.error.trim()!==""?p.error:typeof p?.message=="string"&&p.message.trim()!==""?p.message:typeof f?.statusText=="string"&&f.statusText!==""?f.statusText:"Bots API request failed.";throw new Ne(S,typeof f?.status=="number"?f.status:0,typeof p?.code=="string"?p.code:void 0)}if(!b)throw new Ne("Invalid Bots API response.",typeof f?.status=="number"?f.status:0);return p}return{health(){return t("/health")},catalog({force:s=!1,cache:o=!1}={}){return t("/catalog",{query:s?{force:"1"}:o?{cache:"1"}:void 0})},audience(){return t("/audience")},manage(s="mine"){return t("/manage",{query:{scope:s??"mine"}})},versions(s){return t("/versions",{query:{id:s}})},iconUrl(s,o){return`${At}/icon?id=${encodeURIComponent(s)}&version=${encodeURIComponent(o??"")}`},download({id:s,version:o}={}){return t("/download",{method:"POST",body:{id:s,...o===void 0?{}:{version:o}}})},templates(){return t("/templates")},rollback(s){return t("/rollback",{method:"POST",body:{botId:s}})},publish({template:s,meta:o}={}){return t("/publish",{method:"POST",body:{template:s,meta:o}})},withdraw({id:s,reason:o}={}){return t("/withdraw",{method:"POST",body:{id:s,...o===void 0?{}:{reason:o}}})},setStatus({id:s,status:o,reason:r}={}){return t("/status",{method:"POST",body:{id:s,status:o,...r===void 0?{}:{reason:r}}})},deleteVersion({id:s,version:o}={}){return t("/delete-version",{method:"POST",body:{id:s,version:o}})},plugins(){return t("/plugins")},sessions(){return t("/sessions")},assignSession({sessionId:s,botId:o,source:r}={}){return t("/sessions",{method:"POST",body:{sessionId:s,botId:o,source:r}})},removeSessions({sessionId:s,botId:o}={}){return t("/sessions",{method:"DELETE",query:{sessionId:s,botId:o}})},pruneSessions(s){return t("/sessions/prune",{method:"POST",body:{keep:s}})},onboarding(){return t("/onboarding")},setGuideSeen(s){return t("/onboarding",{method:"POST",body:{guideSeen:!!s}})},bindings(){return t("/bindings")},bindBot(s,o){return t("/bindings",{method:"POST",body:{botId:s,binding:o}})},unbindBot(s){return t("/bindings/unbind",{method:"POST",body:{botId:s}})}}}var je=class extends Error{constructor(t="bot/error",s="",o=0){super(typeof s=="string"&&s!==""?s:String(t??"bot/error")),this.name="BotRpcError",this.code=typeof t=="string"&&t!==""?t:"bot/error",this.status=typeof o=="number"&&Number.isFinite(o)?o:0}};function Tt({fetchImpl:e=globalThis.fetch,baseUrl:t="/api/bot"}={}){async function s(o,r={}){if(typeof e!="function")throw new je("bot/error","fetch is unavailable",0);let n=await e(t,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({endpoint:o,payload:r})}),l;try{l=await n?.json?.()}catch{l=void 0}if(n?.ok!==!0||l===null||typeof l!="object"||l.ok!==!0){let f=l!==null&&typeof l=="object"&&l.error!==null&&typeof l.error=="object"?l.error:{};throw new je(typeof f.code=="string"&&f.code!==""?f.code:"bot/error",typeof f.message=="string"?f.message:"",typeof n?.status=="number"?n.status:0)}return l.value}return{hello(){return s("hello",{})},state({avatars:o="ref"}={}){return s("state",{avatars:o})},models(){return s("models",{})},presets(){return s("presets",{})},efforts(o){return s("efforts",{ref:o})},createBot(o){return s("create-bot",o??{})},updateBot(o,r){return s("update-bot",{...r??{},id:o})},deleteBot(o){return s("delete-bot",{id:o})},exportTemplate(o){return s("bot-template-export",{botId:o})},importTemplate(o){return s("bot-template-import",o??{})},linkSession({botId:o,sessionId:r,makeCurrent:n}={}){return s("bot-link-session",{botId:o,sessionId:r,...n===void 0?{}:{makeCurrent:!!n}})},answerApproval({id:o,choice:r}={}){return s("approval-answer",{id:o,choice:r})},avatar(o){return s("avatar",{botId:o})},chat(o,r){return s("chat",{botId:o,...r===void 0?{}:{cursor:r}})}}}var de="pengbao-desktop-bots",ke={zh:{"nav.bots":"Bot","nav.market":"Bot \u5E02\u573A","common.loading":"\u6B63\u5728\u52A0\u8F7D\u2026","common.retry":"\u91CD\u8BD5","common.cancel":"\u53D6\u6D88","common.close":"\u5173\u95ED","common.confirm":"\u786E\u8BA4","common.save":"\u4FDD\u5B58","common.delete":"\u5220\u9664","common.refresh":"\u5237\u65B0","common.selected":"\u5DF2\u9009\u62E9 {count} \u9879","home.title":"\u6211\u7684 Bot","home.subtitle":"\u7BA1\u7406\u4F60\u7684 Bot\u3001\u67E5\u770B\u5DE5\u4F5C\u72B6\u6001\uFF0C\u6216\u4ECE\u5E02\u573A\u6DFB\u52A0\u65B0\u7684 Bot\u3002","home.newBot":"\u65B0\u5EFA Bot","home.market":"Bot \u5E02\u573A","home.comingSoon":"\u8BE5\u529F\u80FD\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","home.myBots":"\u6211\u7684 Bot","home.myBotsEmpty":"\u8FD8\u6CA1\u6709 Bot\uFF0C\u70B9\u51FB\u300C\u65B0\u5EFA Bot\u300D\u5F00\u59CB\u3002","home.loadFailed":"Bot \u5217\u8868\u52A0\u8F7D\u5931\u8D25\u3002","home.enterpriseBots":"\u6765\u81EA\u4F01\u4E1A\u7684 Bot","home.emptyEnterprise":"\u4F01\u4E1A\u6682\u672A\u53D1\u5E03 Bot\u3002","home.teamBots":"\u56E2\u961F\u5206\u4EAB\u7684 Bot","home.emptyTeam":"\u56E2\u961F\u6682\u672A\u5206\u4EAB Bot\u3002","home.catalogFailed":"Bot \u5E02\u573A\u76EE\u5F55\u52A0\u8F7D\u5931\u8D25\u3002","home.created":"\u5DF2\u521B\u5EFA","home.view":"\u67E5\u770B","home.create":"\u521B\u5EFA","home.publisherLabel":"\u53D1\u5E03\u8005\uFF1A{owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} \u4E2A\u6280\u80FD","home.connectorsLabel":"{count} \u4E2A\u8FDE\u63A5\u5668","home.history":"\u5386\u53F2\u5BF9\u8BDD","home.historyPlaceholder":"\u5386\u53F2\u5BF9\u8BDD\u5C06\u5728\u540E\u7EED\u7248\u672C\u663E\u793A\u3002","home.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","home.tempHint":"\u5F00\u542F\u4E00\u6BB5\u4E0D\u5C5E\u4E8E\u4EFB\u4F55 Bot \u7684\u4E34\u65F6\u5BF9\u8BDD\uFF0C\u804A\u5929\u8BB0\u5F55\u7559\u5728\u5386\u53F2\u4E2D\u3002","home.open":"\u6253\u5F00\u5BF9\u8BDD","home.settings":"\u8BBE\u7F6E","home.share":"\u5206\u4EAB","home.handleApproval":"\u5904\u7406\u5BA1\u6279","home.mainBadge":"\u4E3B\u7406","home.marketVersion":"\u5E02\u573A\u7248 v{version}","home.lastAt":"\u6700\u8FD1\u6D3B\u8DC3\uFF1A{time}","home.marketPlaceholder":"Bot \u5E02\u573A\u9875\u9762\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","status.running":"\u5DE5\u4F5C\u4E2D","status.runningDetail":"\u5DE5\u4F5C\u4E2D \xB7 {detail}","status.approval":"\u7B49\u4F60\u5BA1\u6279","status.idle":"\u7A7A\u95F2","guide.title":"\u628A\u6700\u8FD1\u7684\u5BF9\u8BDD\u5F52\u7ED9\u9E4F\u5B9D","guide.description":"\u9E4F\u5B9D\u53EF\u4EE5\u63A5\u7740\u4F60\u6700\u8FD1\u7684\u5BF9\u8BDD\u7EE7\u7EED\u5DE5\u4F5C\u3002\u52FE\u9009\u8981\u5F52\u5C5E\u7684\u5BF9\u8BDD\uFF0C\u6216\u8BA9\u5B83\u4EEC\u7559\u5728\u5386\u53F2\u4E2D\u3002","guide.assign":"\u5F52\u5230\u9E4F\u5B9D","guide.dismiss":"\u4E0D\u7528\u4E86\uFF0C\u7559\u5728\u5386\u53F2","guide.selectLabel":"\u9009\u62E9\u5BF9\u8BDD\u300C{title}\u300D","guide.none":"\u6700\u8FD1\u6CA1\u6709\u53EF\u5F52\u5C5E\u7684\u5BF9\u8BDD\u3002","guide.partialError":"\u6709 {count} \u6761\u5BF9\u8BDD\u672A\u80FD\u5F52\u5230\u9E4F\u5B9D\uFF1A{message}","guide.noMain":"\u5C1A\u672A\u521B\u5EFA\u4E3B\u7406 Bot\uFF0C\u6682\u65F6\u65E0\u6CD5\u5F52\u5C5E\u3002","guide.working":"\u6B63\u5728\u5F52\u5C5E\u2026","approval.title":"\u5F85\u5904\u7406\u5BA1\u6279","approval.allow":"\u5141\u8BB8\u4E00\u6B21","approval.always":"\u603B\u662F\u5141\u8BB8","approval.reject":"\u62D2\u7EDD","approval.toolLabel":"\u5DE5\u5177\uFF1A{tool}","approval.reasonLabel":"\u539F\u56E0\uFF1A{reason}","approval.refusedAlways":"\u8BE5\u8BF7\u6C42\u4E0D\u652F\u6301\u603B\u662F\u5141\u8BB8","approval.unknownBot":"\u672A\u77E5 Bot","sidebar.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","sidebar.history":"\u5386\u53F2\u5BF9\u8BDD","sidebar.workspaces":"\u5DE5\u4F5C\u533A","sidebar.today":"\u4ECA\u5929","sidebar.yesterday":"\u6628\u5929","sidebar.week":"\u8FD1 7 \u5929","sidebar.earlier":"\u66F4\u65E9","sidebar.empty":"\u8FD8\u6CA1\u6709\u5BF9\u8BDD\uFF0C\u70B9\u51FB\u4E0A\u65B9\u300C\u4E34\u65F6\u5BF9\u8BDD\u300D\u5F00\u59CB\u4E00\u6BB5\u65B0\u5BF9\u8BDD\u3002","sidebar.searchEmpty":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u5BF9\u8BDD\u3002","sidebar.createFromSession":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","sidebar.linkToBot":"\u5E76\u5165\u67D0\u4E2A Bot","history.title":"\u5386\u53F2\u5BF9\u8BDD","history.search":"\u641C\u7D22\u5386\u53F2\u5BF9\u8BDD","history.searchPlaceholder":"\u641C\u7D22\u5BF9\u8BDD\u5185\u5BB9\u2026","history.searchEmpty":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u5BF9\u8BDD\u3002","history.searchError":"\u641C\u7D22\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","history.searchMore":"\u7ED3\u679C\u8F83\u591A\uFF0C\u4EC5\u663E\u793A\u524D {count} \u6761\uFF0C\u8BF7\u8F93\u5165\u66F4\u7CBE\u786E\u7684\u5173\u952E\u8BCD\u3002","history.empty":"\u8FD8\u6CA1\u6709\u5386\u53F2\u5BF9\u8BDD\u3002","history.untitled":"\u672A\u547D\u540D\u5BF9\u8BDD","history.open":"\u6253\u5F00","history.createFromSession":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","history.linkToBot":"\u5E76\u5165\u67D0\u4E2A Bot","history.createTitle":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","history.linkTitle":"\u5E76\u5165\u67D0\u4E2A Bot","history.name":"\u540D\u79F0","history.role":"\u89D2\u8272","history.instructions":"\u6307\u4EE4","history.submit":"\u786E\u5B9A","history.busy":"\u5904\u7406\u4E2D\u2026","history.linked":"\u5DF2\u5E76\u5165 {name}","history.noBots":"\u8FD8\u6CA1\u6709\u53EF\u5E76\u5165\u7684 Bot\uFF0C\u8BF7\u5148\u521B\u5EFA\u4E00\u4E2A Bot\u3002","history.cancel":"\u53D6\u6D88","create.title":"\u65B0\u5EFA Bot","create.tabBlank":"\u7A7A\u767D\u521B\u5EFA","create.tabMarket":"\u4ECE\u5E02\u573A\u521B\u5EFA","create.name":"\u540D\u79F0","create.namePlaceholder":"\u8F93\u5165 Bot \u540D\u79F0","create.role":"\u89D2\u8272","create.rolePlaceholder":"\u6700\u591A 24 \u4E2A\u5B57","create.avatar":"\u5934\u50CF","create.avatarHint":"\u652F\u6301 PNG\u3001JPEG\u3001WebP\uFF0C\u5927\u5C0F\u4E0D\u8D85\u8FC7 512 KiB\u3002","create.avatarTooLarge":"\u5934\u50CF\u6587\u4EF6\u8D85\u8FC7 512 KiB\uFF0C\u8BF7\u9009\u62E9\u66F4\u5C0F\u7684\u56FE\u7247\u3002","create.avatarInvalidType":"\u4EC5\u652F\u6301 PNG\u3001JPEG\u3001WebP \u56FE\u7247\u3002","create.avatarReadFailed":"\u5934\u50CF\u8BFB\u53D6\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u56FE\u7247\u3002","create.instructions":"\u8EAB\u4EFD\u8BF4\u660E","create.instructionsPlaceholder":"\u63CF\u8FF0\u8FD9\u4E2A Bot \u7684\u8EAB\u4EFD\u548C\u804C\u8D23","create.workDir":"\u5DE5\u4F5C\u76EE\u5F55","create.pickDirectory":"\u9009\u62E9\u76EE\u5F55","create.cancel":"\u53D6\u6D88","create.submit":"\u521B\u5EFA","create.busy":"\u521B\u5EFA\u4E2D\u2026","create.tooOld":"\u5F53\u524D\u684C\u9762\u7AEF\u7248\u672C\u8FC7\u4F4E\uFF0C\u8BF7\u5347\u7EA7\u540E\u518D\u521B\u5EFA\u6B64 Bot\u3002","create.credentialsHint":"\u8FDE\u63A5\u5668\u51ED\u636E\u53EF\u5728 Bot \u8BBE\u7F6E\u67E5\u770B\uFF0C\u8FDE\u63A5\u529F\u80FD\u5C06\u5728\u540E\u7EED\u7248\u672C\u63A5\u5165\u3002","create.search":"\u641C\u7D22\u5E02\u573A Bot","create.searchPlaceholder":"\u641C\u7D22\u5E02\u573A Bot\u2026","create.allCategories":"\u5168\u90E8","create.emptyCatalog":"\u5E02\u573A\u6682\u65E0\u53EF\u7528 Bot\u3002","create.emptySearch":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684 Bot\u3002","create.viewDetail":"\u67E5\u770B\u8BE6\u60C5","create.backToList":"\u8FD4\u56DE\u5217\u8868","create.publisher":"\u53D1\u5E03\u8005\uFF1A{owner}","create.sourceEnterprise":"\u4F01\u4E1A","create.sourceTeam":"\u56E2\u961F","create.sourceTeamWithName":"\u56E2\u961F \xB7 {team}","create.versionLabel":"v{version}","create.updatedAtLabel":"\u66F4\u65B0\u65F6\u95F4\uFF1A{time}","create.skills":"\u6280\u80FD","create.skillsEmpty":"\u6682\u65E0\u6280\u80FD\u3002","create.connectors":"\u8FDE\u63A5\u5668","create.connectorsEmpty":"\u65E0\u8FDE\u63A5\u5668\u3002","create.secretsLabel":"\u51ED\u636E\uFF1A{names}","create.tasks":"\u793A\u4F8B\u4EFB\u52A1","create.tasksDefaultOff":"\u9ED8\u8BA4\u5173\u95ED","create.tasksEmpty":"\u65E0\u793A\u4F8B\u4EFB\u52A1\u3002","create.minDesktopVersion":"\u6700\u4F4E\u684C\u9762\u7AEF\u7248\u672C\uFF1A{version}","create.workdirInitCount":"\u521D\u59CB\u5316\u6587\u4EF6\uFF1A{count} \u4E2A","error.invalid":"\u8BF7\u6C42\u65E0\u6548\uFF0C\u8BF7\u91CD\u8BD5\u3002","error.notFound":"\u6CA1\u6709\u627E\u5230\u5BF9\u5E94\u7684\u5185\u5BB9\u3002","error.stale":"\u5185\u5BB9\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u518D\u8BD5\u4E00\u6B21\u3002","error.refused":"\u8BE5\u64CD\u4F5C\u672A\u88AB\u5141\u8BB8\u3002","error.desktopTooOld":"\u6B64 Bot \u9700\u8981\u66F4\u65B0\u7248\u672C\u7684\u9E4F\u5B9D AI \u684C\u9762\u7AEF\u3002","error.relogin":"\u8BF7\u91CD\u65B0\u767B\u5F55\u9E4F\u5B9D\u8D26\u53F7\u540E\u518D\u8BD5\u3002","error.forbidden":"\u4F60\u6CA1\u6709\u6743\u9650\u6267\u884C\u6B64\u64CD\u4F5C\u3002","error.tooLarge":"\u5185\u5BB9\u8FC7\u5927\uFF0C\u65E0\u6CD5\u4E0A\u4F20\u3002","error.unavailable":"\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","error.failed":"\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002"},en:{"nav.bots":"Bots","nav.market":"Bot Market","common.loading":"Loading\u2026","common.retry":"Retry","common.cancel":"Cancel","common.close":"Close","common.confirm":"Confirm","common.save":"Save","common.delete":"Delete","common.refresh":"Refresh","common.selected":"{count} selected","home.title":"My Bots","home.subtitle":"Manage your Bots, check what they are doing, and add new ones from the market.","home.newBot":"New Bot","home.market":"Bot Market","home.comingSoon":"This feature will be available in a later version.","home.myBots":"My Bots","home.myBotsEmpty":'No Bots yet. Click "New Bot" to get started.',"home.loadFailed":"Could not load your Bots.","home.enterpriseBots":"Bots from your organization","home.emptyEnterprise":"Your organization has not published any Bots.","home.teamBots":"Bots shared by your team","home.emptyTeam":"No Bots have been shared by your team yet.","home.catalogFailed":"Could not load the Bot catalog.","home.created":"Created","home.view":"View","home.create":"Create","home.publisherLabel":"By {owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} skills","home.connectorsLabel":"{count} connectors","home.history":"Conversation history","home.historyPlaceholder":"Conversation history will appear in a later version.","home.tempChat":"Temporary chat","home.tempHint":"Start a temporary conversation that is not linked to any Bot; it stays in History.","home.open":"Open chat","home.settings":"Settings","home.share":"Share","home.handleApproval":"Handle approvals","home.mainBadge":"Main","home.marketVersion":"Market v{version}","home.lastAt":"Last active: {time}","home.marketPlaceholder":"The Bot Market page will be available in a later version.","status.running":"Working","status.runningDetail":"Working \xB7 {detail}","status.approval":"Awaiting your approval","status.idle":"Idle","guide.title":"Bring recent chats to Pengbao","guide.description":"Pengbao can continue from your recent conversations. Select the ones to link, or leave them in History.","guide.assign":"Assign to Pengbao","guide.dismiss":"No thanks, keep in History","guide.selectLabel":'Select conversation "{title}"',"guide.none":"No recent conversations to assign.","guide.partialError":"{count} conversations could not be assigned to Pengbao: {message}","guide.noMain":"No main Bot is available yet, so nothing can be assigned.","guide.working":"Assigning\u2026","approval.title":"Pending approvals","approval.allow":"Allow once","approval.always":"Always allow","approval.reject":"Reject","approval.toolLabel":"Tool: {tool}","approval.reasonLabel":"Reason: {reason}","approval.refusedAlways":"This request cannot be always allowed","approval.unknownBot":"Unknown Bot","sidebar.tempChat":"Temporary chat","sidebar.history":"Conversation history","sidebar.workspaces":"Workspaces","sidebar.today":"Today","sidebar.yesterday":"Yesterday","sidebar.week":"Last 7 days","sidebar.earlier":"Earlier","sidebar.empty":'No conversations yet. Click "Temporary chat" above to start one.',"sidebar.searchEmpty":"No matching conversations.","sidebar.createFromSession":"Create Bot from this chat","sidebar.linkToBot":"Add to a Bot","history.title":"Conversation history","history.search":"Search conversations","history.searchPlaceholder":"Search conversation content\u2026","history.searchEmpty":"No matching conversations.","history.searchError":"Search failed. Please try again.","history.searchMore":"Too many results; showing the first {count}. Enter a more specific query.","history.empty":"No conversations in history yet.","history.untitled":"Untitled conversation","history.open":"Open","history.createFromSession":"Create Bot from this chat","history.linkToBot":"Add to a Bot","history.createTitle":"Create Bot from this chat","history.linkTitle":"Add to a Bot","history.name":"Name","history.role":"Role","history.instructions":"Instructions","history.submit":"Confirm","history.busy":"Working\u2026","history.linked":"Added to {name}","history.noBots":"No Bots available to add this chat to. Create a Bot first.","history.cancel":"Cancel","create.title":"New Bot","create.tabBlank":"Create blank","create.tabMarket":"Create from market","create.name":"Name","create.namePlaceholder":"Enter a Bot name","create.role":"Role","create.rolePlaceholder":"Up to 24 characters","create.avatar":"Avatar","create.avatarHint":"PNG, JPEG, or WebP, up to 512 KiB.","create.avatarTooLarge":"The avatar is larger than 512 KiB. Choose a smaller image.","create.avatarInvalidType":"Only PNG, JPEG, and WebP images are supported.","create.avatarReadFailed":"Could not read the avatar. Choose the image again.","create.instructions":"Identity instructions","create.instructionsPlaceholder":"Describe this Bot's identity and responsibilities","create.workDir":"Working directory","create.pickDirectory":"Choose folder","create.cancel":"Cancel","create.submit":"Create","create.busy":"Creating\u2026","create.tooOld":"This desktop version is too old. Update Pengbao AI Desktop to create this Bot.","create.credentialsHint":"Connector credentials can be viewed in Bot settings; connector support will arrive in a later version.","create.search":"Search market Bots","create.searchPlaceholder":"Search market Bots\u2026","create.allCategories":"All","create.emptyCatalog":"No Bots are available in the market yet.","create.emptySearch":"No matching Bots.","create.viewDetail":"View details","create.backToList":"Back to list","create.publisher":"By {owner}","create.sourceEnterprise":"Enterprise","create.sourceTeam":"Team","create.sourceTeamWithName":"Team \xB7 {team}","create.versionLabel":"v{version}","create.updatedAtLabel":"Updated {time}","create.skills":"Skills","create.skillsEmpty":"No skills.","create.connectors":"Connectors","create.connectorsEmpty":"No connectors.","create.secretsLabel":"Credentials: {names}","create.tasks":"Example tasks","create.tasksDefaultOff":"Off by default","create.tasksEmpty":"No example tasks.","create.minDesktopVersion":"Minimum desktop version: {version}","create.workdirInitCount":"Init files: {count}","error.invalid":"The request is invalid. Please retry.","error.notFound":"The requested item was not found.","error.stale":"The content has changed. Please try again.","error.refused":"This action is not allowed.","error.desktopTooOld":"This Bot requires a newer version of Pengbao AI Desktop.","error.relogin":"Sign in to your Pengbao account again and retry.","error.forbidden":"You do not have permission to do this.","error.tooLarge":"The content is too large to upload.","error.unavailable":"The service is temporarily unavailable. Please retry later.","error.failed":"The operation did not complete. Please retry."}},It={"bot/invalid":"error.invalid","bot/not-found":"error.notFound","bot/stale":"error.stale","bot/refused":"error.refused","bot/desktop-too-old":"error.desktopTooOld"},Mt={401:"error.relogin",403:"error.forbidden",404:"error.notFound",413:"error.tooLarge",502:"error.unavailable",503:"error.unavailable"};function Ks(e,t){return t==null?e:e.replace(/\{([a-zA-Z0-9_]+)\}/g,(s,o)=>{if(!Object.prototype.hasOwnProperty.call(t,o))return s;let r=t[o];return r==null?s:String(r)})}function ce(e,t,s){let o=/^zh/i.test(String(e??""))?"zh":"en",r=ke[o]??ke.en,n=typeof r[t]=="string"?r[t]:typeof ke.en[t]=="string"?ke.en[t]:t;return Ks(n,s)}function Pe(e,t){return typeof e=="function"?e(t):ce("en",t)}function fe(e,t){if(t!==null&&typeof t=="object"){let s=typeof t.code=="string"?t.code:void 0;if(s!==void 0&&Object.prototype.hasOwnProperty.call(It,s))return Pe(e,It[s]);if(t.name!=="BotRpcError"&&typeof t.status=="number"){let o=t.status;if(o===409)return(typeof t.serverError=="string"&&t.serverError.trim()!==""?t.serverError:typeof t.error=="string"&&t.error.trim()!==""?t.error:typeof t.message=="string"&&t.message.trim()!==""?t.message:"")||Pe(e,"error.failed");if(Object.prototype.hasOwnProperty.call(Mt,o))return Pe(e,Mt[o])}}return Pe(e,"error.failed")}var Zs=["today","yesterday","week","earlier"];function le(e){return typeof e=="string"&&e!==""?e:void 0}function We(e){if(typeof e=="string")return e===""?void 0:e;if(e!==null&&typeof e=="object"&&typeof e.botId=="string"&&e.botId!=="")return e.botId}function Js(e){let t=[],s=le(e?.sessionId);if(s!==void 0&&t.push(s),Array.isArray(e?.parts)){for(let o of e.parts)if(typeof o=="string"&&o!=="")t.push(o);else if(o!==null&&typeof o=="object"){let r=le(o.sessionId);r!==void 0&&t.push(r)}}return t}function ue({bots:e=[],mappings:t={}}={}){let s=new Map;if(t instanceof Map)for(let[o,r]of t){let n=le(o),l=We(r);n!==void 0&&l!==void 0&&s.set(n,l)}else if(t!==null&&typeof t=="object")for(let[o,r]of Object.entries(t)){let n=le(o),l=We(r);n!==void 0&&l!==void 0&&s.set(n,l)}for(let o of Array.isArray(e)?e:[]){let r=le(o?.id);if(r!==void 0)for(let n of Js(o))s.set(n,r)}return{map:s,botOf(o){return typeof o=="string"?s.get(o):void 0},isBotSession(o){return typeof o=="string"&&s.has(o)}}}function Se(e,t,s){if(Array.isArray(s)&&s.some(r=>r!==null&&typeof r=="object"&&r.botId===e))return{status:"approval"};let o=t!==null&&typeof t=="object"&&t.bots!==null&&typeof t.bots=="object"?t.bots[e]:void 0;if(o!=null){let r={status:"running"};return typeof o.tool=="string"&&o.tool!==""&&(r.tool=o.tool),typeof o.said=="string"&&o.said!==""&&(r.said=o.said),r}return{status:"idle"}}function Et(e){return e!==null&&typeof e=="object"&&typeof e.botOf=="function"?t=>e.botOf(t):e instanceof Map?t=>e.get(t):e!==null&&typeof e=="object"?t=>We(e[t]):()=>{}}function Xs(e,t){let s=(Array.isArray(e)?e:[]).filter(n=>n!==null&&typeof n=="object"&&le(n.id)!==void 0),o=le(t),r=o===void 0?-1:s.findIndex(n=>n.id===o);return r<0&&(r=s.findIndex(n=>n.isMain===!0||n.main===!0||n.role==="\u4E3B\u7406 Bot")),r<=0?s:[s[r],...s.slice(0,r),...s.slice(r+1)]}function Qs(e){if(typeof e=="function"){let t=e();return typeof t=="number"&&Number.isFinite(t)?t:Date.now()}return e instanceof Date?e.getTime():typeof e=="number"&&Number.isFinite(e)?e:Date.now()}function Rs(e,t){return e>=t.today?"today":e>=t.yesterday?"yesterday":e>=t.week?"week":"earlier"}function jt(e,t){let s=[],o=new Map;for(let r of Xs(e,t)){if(o.has(r.id))continue;let n={bot:r,items:[]};o.set(r.id,n),s.push(n)}return{order:s,byId:o}}function Le({items:e,botSessionMap:t,bots:s,now:o,t:r,mainBotId:n}={}){let l=Et(t),{order:f,byId:p}=jt(s,n),b=Qs(o),S=new Date(b),B=S.getFullYear(),d=S.getMonth(),v=S.getDate(),x={today:new Date(B,d,v).getTime(),yesterday:new Date(B,d,v-1).getTime(),week:new Date(B,d,v-6).getTime()},j={today:[],yesterday:[],week:[],earlier:[]},M=[];for(let g of Array.isArray(e)?e:[])g===null||typeof g!="object"||g.blank===!0||M.push(g);M.sort((g,C)=>{let k=Number(g.updatedAt),h=Number(C.updatedAt);return(Number.isFinite(h)?h:0)-(Number.isFinite(k)?k:0)});for(let g of M){let C=l(g.id),k=C===void 0?void 0:p.get(C);if(k!==void 0){k.items.push(g);continue}let h=Number(g.updatedAt);j[Rs(Number.isFinite(h)?h:0,x)].push(g)}return{botGroups:f.filter(g=>g.items.length>0),history:Zs.map(g=>({bucket:g,items:j[g]})).filter(g=>g.items.length>0)}}function De({items:e,sessionsById:t,botSessionMap:s,bots:o,mainBotId:r}={}){let n=Et(s),{order:l,byId:f}=jt(o,r),p=[];for(let b of Array.isArray(e)?e:[]){if(b===null||typeof b!="object")continue;let S=le(b.sessionId)??le(b.id),B=S!==void 0&&b.id===void 0?{...b,id:S}:{...b},d=S===void 0?void 0:n(S),v=d===void 0?void 0:f.get(d);v!==void 0?v.items.push(B):p.push(B)}return{botGroups:l.filter(b=>b.items.length>0),history:p.length>0?[{items:p}]:[]}}async function ge({bot:e,ui:t,sessions:s}={}){let o=le(e?.sessionId);if(o!==void 0&&(typeof s?.refresh=="function"&&await s.refresh(),typeof t?.openSession=="function"))return t.openSession(o,"explicit-session")}function qe(e){return e instanceof Error&&e.message!==""?e.message:typeof e=="string"&&e!==""?e:e!==null&&typeof e=="object"&&typeof e.message=="string"&&e.message!==""?e.message:"Request failed."}function Ue(e){try{let t=e?.status?.();return typeof t=="string"?t:"idle"}catch{return"idle"}}function eo(e){return{bots:{status:"idle",value:null},catalog:{status:"idle",entries:[],categories:[],stale:!1},desktop:{status:"idle",sessions:{},onboarding:{guideSeen:!1},bindings:{},templates:[]},feedStatus:Ue(e)}}function Pt({runtime:e,feed:t,api:s,sessions:o,now:r=()=>Date.now()}={}){let n=eo(t),l=new Set,f=!1,p=null,b=0,S=0,B=0;function d(m){if(m!==n){n=m;for(let i of[...l])try{i()}catch{}}}function v(m){d(typeof m=="function"?m(n):m)}async function x(){let m=++b;v(i=>{let{error:y,...N}=i.bots;return{...i,bots:{...N,status:"loading"}}});try{let i=await e.state({avatars:"ref"});return m!==b||v(y=>({...y,bots:{status:"ready",value:i}})),i}catch(i){if(m!==b)return;v(y=>({...y,bots:{...y.bots,status:"error",error:qe(i)}}));return}}async function j(m={}){let i=++S;v(y=>{let{error:N,...T}=y.catalog;return{...y,catalog:{...T,status:"loading"}}});try{let y=await s.catalog({force:m?.force===!0,cache:m?.cache===!0});if(i!==S)return y;let N=y!==null&&typeof y=="object"?y.catalog:null;return v(T=>({...T,catalog:{status:"ready",entries:Array.isArray(N?.bots)?N.bots:[],categories:Array.isArray(N?.categories)?N.categories:[],stale:y?.stale===!0}})),y}catch(y){if(i!==S)return;v(N=>({...N,catalog:{...N.catalog,status:"error",error:qe(y)}}));return}}async function M(){let m=++B;v(I=>{let{error:E,...O}=I.desktop;return{...I,desktop:{...O,status:"loading"}}});let i=await Promise.allSettled([s.sessions(),s.onboarding(),s.bindings(),s.templates()]);if(m!==B)return;let[y,N,T,w]=i,L=i.filter(I=>I.status==="rejected");v(I=>{let E={...I.desktop,status:L.length>0?"error":"ready"};if(delete E.error,L.length>0&&(E.error=qe(L[0].reason)),y.status==="fulfilled"){let O=y.value?.sessions;O!==null&&typeof O=="object"&&!Array.isArray(O)&&(E.sessions=O)}if(N.status==="fulfilled"){let O=N.value,te=typeof O?.guideSeen=="boolean"?O.guideSeen:typeof O=="boolean"?O:void 0;te!==void 0&&(E.onboarding={...I.desktop.onboarding,guideSeen:te})}if(T.status==="fulfilled"){let O=T.value?.bindings;O!==null&&typeof O=="object"&&!Array.isArray(O)&&(E.bindings=O)}if(w.status==="fulfilled"){let O=w.value?.templates??w.value;Array.isArray(O)&&(E.templates=O)}return{...I,desktop:E}})}async function g(){await Promise.allSettled([x(),M(),j()])}function C(m){let i=m?.sessions;i===null||typeof i!="object"||Array.isArray(i)||v(y=>({...y,desktop:{...y.desktop,sessions:i}}))}async function k(m){let i=await s.assignSession(m);return C(i),i}async function h(m){let i=await s.removeSessions(m);return C(i),i}async function z(m){let i=await s.pruneSessions(m);return C(i),i}async function H(m){let i=await s.setGuideSeen(m),y=typeof i?.guideSeen=="boolean"?i.guideSeen:!!m;return v(N=>({...N,desktop:{...N.desktop,onboarding:{...N.desktop.onboarding,guideSeen:y}}})),i}function V(m){let i=m?.bindings;i===null||typeof i!="object"||Array.isArray(i)||v(y=>({...y,desktop:{...y.desktop,bindings:i}}))}async function U(m,i){let y=await s.bindBot(m,i);return V(y),y}async function G(m){let i=await s.unbindBot(m);return V(i),i}async function Q(m){let i=await e.answerApproval(m);return await x(),i}function ee(){f&&(p!==null&&clearTimeout(p),p=setTimeout(()=>{p=null,f&&x()},150))}function q(m){typeof m!="string"||m===""||v(i=>i.feedStatus===m?i:{...i,feedStatus:m})}async function se(){if(!f){f=!0;try{t?.start?.()}catch{}v(m=>({...m,feedStatus:Ue(t)})),await Promise.allSettled([x(),M(),j()])}}function W(){f=!1,p!==null&&(clearTimeout(p),p=null);try{t?.stop?.()}catch{}v(m=>({...m,feedStatus:Ue(t)}))}return typeof t?.setHandlers=="function"&&t.setHandlers({onEvent:()=>{ee()},onStatus:m=>{q(m)},refresh:()=>{x()}}),{getSnapshot(){return n},subscribe(m){return typeof m!="function"?()=>{}:(l.add(m),()=>{l.delete(m)})},start:se,stop:W,refreshAll:g,refreshBots:x,refreshCatalog:j,refreshDesktop:M,assignSession:k,removeSessions:h,pruneMappings:z,setGuideSeen:H,bindBot:U,unbindBot:G,answerApproval:Q,handleFeedEvent:ee,setFeedStatus:q,botSessionMap(){let m=n.bots.value?.bots;return ue({bots:Array.isArray(m)?m:[],mappings:n.desktop.sessions})},botStatus(m){let i=n.bots.value?.work??{},y=Array.isArray(i.approvals)?i.approvals:[];return Se(m,i,y)}}}var Ye="dsh-bots-style",Lt=`
.dshBotsPage {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-height: 100%;
  padding: 20px 24px 32px;
  color: var(--dsw-alias-label-primary);
  background: transparent;
  font-size: 14px;
  line-height: 1.5;
}
.dshBotsPage *,
.dshBotsModal * {
  box-sizing: border-box;
}
.dshBotsHeader {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.dshBotsTitle {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsSubtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsSection {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dshBotsSectionHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.dshBotsSectionTitle {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
}
.dshBotsRow {
  display: flex;
  align-items: center;
  gap: 10px;
}
.dshBotsSpacer {
  flex: 1;
}
.dshBotsCard {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  transition: border-color 0.16s ease, background-color 0.16s ease;
}
.dshBotsCardMain {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 40%, var(--dsw-alias-border-l2));
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsCardHead {
  display: flex;
  align-items: center;
  gap: 12px;
}
.dshBotsCardTitle {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsCardMeta {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsCardDesc {
  margin: 0;
  font-size: 13px;
  color: var(--dsw-alias-label-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dshBotsCardActions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBadge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.6;
  white-space: nowrap;
}
.dshBotsBadgeMain {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: var(--dsw-alias-state-business-primary);
}
.dshBotsBadgeApproval {
  border-color: color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-600) 12%, transparent);
  color: var(--dsw-static-amber-600);
}
.dshBotsBadgeSource {
  color: var(--dsw-alias-label-secondary);
}
.dshBotsStatus {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsStatus::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dsw-alias-state-idle-primary);
}
.dshBotsStatusRunning {
  color: var(--dsw-alias-state-business-primary);
}
.dshBotsStatusRunning::before {
  background: var(--dsw-alias-state-business-primary);
}
.dshBotsStatusApproval {
  color: var(--dsw-static-amber-600);
}
.dshBotsStatusApproval::before {
  background: var(--dsw-static-amber-600);
}
.dshBotsStatusIdle {
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsBtn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}
.dshBotsBtnPrimary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}
.dshBotsBtnDanger {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
  color: var(--dsw-alias-state-error-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
}
.dshBotsBtnSmall {
  padding: 3px 8px;
  border-radius: 8px;
  font-size: 12px;
}
.dshBotsBtn:disabled {
  cursor: default;
  opacity: 0.55;
}
.dshBotsModalBackdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-mask-1) 72%, transparent);
}
.dshBotsModal {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: min(560px, calc(100vw - 48px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 20px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 12px 32px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent);
}
.dshBotsModalHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.dshBotsModalTitle {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsModalBody {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsModalFooter {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}
.dshBotsField {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsField > label {
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsField input:not([type=checkbox]),
.dshBotsField textarea,
.dshBotsField select {
  box-sizing: border-box;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsField textarea {
  min-height: 96px;
  resize: vertical;
}
.dshBotsField input::placeholder,
.dshBotsField textarea::placeholder {
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsHint {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsError {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-state-error-primary);
}
.dshBotsChips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsChip {
  appearance: none;
  padding: 3px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.dshBotsChipActive {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: var(--dsw-alias-state-business-primary);
}
.dshBotsList {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsListItem {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 8px;
  border-radius: 10px;
  color: var(--dsw-alias-label-primary);
  transition: background-color 0.16s ease;
}
.dshBotsGroup {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px 0;
}
.dshBotsGroupTitle {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsAvatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 36px;
  height: 36px;
  overflow: hidden;
  border-radius: 50%;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  font-weight: 600;
}
.dshBotsAvatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.dshBotsAvatarFallback {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, var(--dsw-alias-bg-layer-3));
  color: var(--dsw-alias-state-business-primary);
}
.dshBotsNavIcon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsNavIconActive {
  color: var(--dsw-alias-state-business-primary);
}
.dshBotsSidebar {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 4px 0 8px;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsSidebar * {
  box-sizing: border-box;
}
.dshBotsSidebarTemp {
  padding: 2px 4px 6px;
}
.dshBotsSidebarTempBtn {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}
.dshBotsSidebarTempIcon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);
  color: var(--dsw-alias-state-business-primary);
  font-size: 14px;
  line-height: 1;
}
.dshBotsSidebarGroup {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dshBotsSidebarBotHead {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 5px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.dshBotsAvatar.dshBotsSidebarBotAvatar {
  width: 22px;
  height: 22px;
  font-size: 11px;
}
.dshBotsSidebarBotName {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dshBotsSidebarStatus {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dsw-alias-state-idle-primary);
}
.dshBotsSidebarStatusIdle {
  background: var(--dsw-alias-state-idle-primary);
}
.dshBotsSidebarStatusRunning {
  background: var(--dsw-alias-state-business-primary);
}
.dshBotsSidebarStatusApproval {
  background: var(--dsw-static-amber-600);
}
body[data-ds-dark-theme] .dshBotsSidebarStatusApproval {
  background: var(--dsw-static-amber-400);
}
.dshBotsSidebarItems {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.dshBotsSidebarSection {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-top: 6px;
}
.dshBotsSidebarSectionTitle {
  padding: 4px 8px 2px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsSidebarBucket {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.dshBotsSidebarBucketTitle {
  padding: 4px 8px 2px;
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsSidebarEmpty {
  margin: 6px 4px;
  padding: 12px 10px;
  border: 1px dashed var(--dsw-alias-border-l3);
  border-radius: 10px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
}
.dshBotsSidebarLoading {
  padding: 10px 8px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
}
.dshBotsMenuItem {
  appearance: none;
  display: flex;
  align-items: center;
  width: 100%;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease;
}
.dshBotsEmpty {
  padding: 20px;
  border: 1px dashed var(--dsw-alias-border-l3);
  border-radius: 14px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 13px;
  text-align: center;
}
.dshBotsLoading {
  color: var(--dsw-alias-label-tertiary);
  font-size: 13px;
}
.dshBotsPage :focus-visible,
.dshBotsModal :focus-visible,
.dshBotsBtn:focus-visible,
.dshBotsChip:focus-visible,
.dshBotsSidebarTempBtn:focus-visible,
.dshBotsSidebarBotHead:focus-visible,
.dshBotsMenuItem:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
body[data-ds-dark-theme] .dshBotsStatusApproval,
body[data-ds-dark-theme] .dshBotsBadgeApproval {
  color: var(--dsw-static-amber-400);
}
body[data-ds-dark-theme] .dshBotsStatusApproval::before {
  background: var(--dsw-static-amber-400);
}
body[data-ds-dark-theme] .dshBotsBadgeApproval {
  border-color: color-mix(in srgb, var(--dsw-static-amber-400) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-400) 14%, transparent);
}
.dshBotsHistory {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dshBotsHistorySearchRow {
  display: flex;
}
.dshBotsHistorySearchInput {
  box-sizing: border-box;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsHistorySearchInput::placeholder {
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsHistorySearchInput:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dshBotsHistoryBuckets,
.dshBotsHistorySearch {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dshBotsHistoryBucket,
.dshBotsHistorySearchGroup {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dshBotsHistoryBucketTitle,
.dshBotsHistorySearchBot {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsHistoryList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsHistoryRow {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  transition: border-color 0.16s ease, background-color 0.16s ease;
}
.dshBotsHistoryMain {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.dshBotsHistoryTitle {
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dshBotsHistoryTime {
  flex: none;
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsHistorySnippet {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsHistoryActions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsHistoryEmpty,
.dshBotsHistoryLoading {
  padding: 12px 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  text-align: center;
}
.dshBotsModalForm {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.dshBotsHistoryRadio {
  cursor: pointer;
}
.dshBotsHistoryRadioName {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* .dshBotsBtnPrimary uses --dsw-alias-label-primary-foreground: the theme
   defines it as light text in light mode (dark fill) and dark text in dark
   mode (light fill), so no dark-theme override is needed. */
@media (hover: hover) {
  .dshBotsCard:hover {
    border-color: var(--dsw-alias-border-l4);
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsBtn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
  .dshBotsBtnPrimary:hover:not(:disabled) {
    background: var(--dsw-alias-button-primary-hover);
  }
  .dshBotsChip:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
  .dshBotsListItem:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsSidebarTempBtn:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
  .dshBotsSidebarBotHead:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
  .dshBotsMenuItem:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsHistoryRow:hover {
    border-color: var(--dsw-alias-border-l4);
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dshBotsCard,
  .dshBotsBtn,
  .dshBotsChip,
  .dshBotsListItem,
  .dshBotsSidebarTempBtn,
  .dshBotsSidebarBotHead,
  .dshBotsMenuItem,
  .dshBotsHistoryRow {
    transition: none;
  }
}
`;var a=xe(require("react"),1);var u=xe(require("react"),1);var Dt=Object.freeze({ids:[],byId:{}}),to=Object.freeze({}),Je=40,Ht=24,so=250;function Xe(){}function zt(e){if(typeof e=="string"&&e!=="")return e;try{if(e&&typeof e.getSnapshot=="function"){let t=e.getSnapshot();if(typeof t=="string"&&t!=="")return t;if(t&&typeof t.active=="string"&&t.active!=="")return t.active}}catch{}return typeof navigator<"u"&&typeof navigator.language=="string"&&navigator.language!==""?navigator.language:"en"}function Qe(e,t){let s=zt(t);return(o,r)=>{if(typeof e=="function")try{let n=e(o,r);if(typeof n=="string"&&n!==""&&n!==o)return n}catch{}return ce(s,o,r)}}function oo(e){if(!e||typeof e.getSnapshot!="function")return null;try{let t=e.getSnapshot();return t&&typeof t=="object"?t:null}catch{return null}}function Gt(e){let t=u.default.useCallback(o=>{if(e&&typeof e.subscribe=="function"){let r=e.subscribe(o);return typeof r=="function"?r:Xe}return Xe},[e]),s=u.default.useCallback(()=>oo(e),[e]);return u.default.useSyncExternalStore(t,s,s)}function Ke(e){if(!e||typeof e.getSnapshot!="function")return Dt;try{let t=e.getSnapshot();if(t&&typeof t=="object")return t}catch{}return Dt}function ro(e){let t=e&&e.list,[s,o]=u.default.useState(()=>Ke(t));return u.default.useEffect(()=>{if(o(Ke(t)),!t||typeof t.subscribe!="function")return;let r=!0,n=()=>{if(r)try{o(Ke(t))}catch{}},l;try{l=t.subscribe(n)}catch{l=void 0}return()=>{r=!1,typeof l=="function"&&l()}},[t]),s}function no(e){if(!e||typeof e!="object")return[];if(Array.isArray(e))return e.filter(n=>n&&typeof n=="object");if(Array.isArray(e.items))return e.items.filter(n=>n&&typeof n=="object");let t=e.byId;if(!t||typeof t!="object")return[];let s=Array.isArray(e.ids)?e.ids:Object.keys(t),o=[],r=new Set;for(let n of s){if(typeof n!="string"||n===""||r.has(n))continue;let l=t[n];!l||typeof l!="object"||(r.add(n),o.push({...l,id:typeof l.id=="string"&&l.id!==""?l.id:n}))}return o}function Ot(e,t=""){for(let s of["title","displayTitle","name"])if(typeof e?.[s]=="string"&&e[s].trim()!=="")return e[s].trim();return typeof t=="string"&&t!==""?t:""}function Vt(e,t){if(e&&typeof e.mainBotId=="string"&&e.mainBotId!=="")return e.mainBotId;if(Array.isArray(e?.mainBotIds)){let o=e.mainBotIds.find(r=>typeof r=="string"&&r!=="");if(o!==void 0)return o}let s=t.find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:null}function $t(e,t){let s=Array.isArray(e)?e:[];if(t==null)return s;let o=s.findIndex(r=>r.id===t);return o<=0?s:[s[o],...s.slice(0,o),...s.slice(o+1)]}function ao(e,t){return!e||typeof e!="object"?!1:t!=null&&e.id===t?!0:e.isMain===!0||e.main===!0||e.role==="\u4E3B\u7406 Bot"}function io(e){if(typeof e=="function")try{let t=e();if(typeof t=="number"&&Number.isFinite(t))return t}catch{}return e instanceof Date&&Number.isFinite(e.getTime())?e.getTime():typeof e=="number"&&Number.isFinite(e)?e:Date.now()}function lo(e,t,s){let o=Number(e);if(!Number.isFinite(o))return"";let r=Math.round((o-t)/1e3),n=Math.abs(r);try{let l=new Intl.RelativeTimeFormat(s||void 0,{numeric:"auto"});return n<45?l.format(0,"second"):n<3600?l.format(Math.round(r/60),"minute"):n<86400?l.format(Math.round(r/3600),"hour"):n<86400*30?l.format(Math.round(r/86400),"day"):n<86400*365?l.format(Math.round(r/(86400*30)),"month"):l.format(Math.round(r/(86400*365)),"year")}catch{return new Date(o).toISOString()}}function co(e,t){return t==="today"?e("sidebar.today"):t==="yesterday"?e("sidebar.yesterday"):t==="week"?e("sidebar.week"):t==="earlier"?e("sidebar.earlier"):""}function Ft(e){let t=typeof e=="string"?e.trim():"";return Array.from(t).slice(0,Je).join("")}function Ze(e){return Array.from(e).length}async function _t(e){if(!e)return;let t=[];if(typeof e.refreshBots=="function")try{t.push(Promise.resolve(e.refreshBots()))}catch(s){t.push(Promise.reject(s))}if(typeof e.refreshDesktop=="function")try{t.push(Promise.resolve(e.refreshDesktop()))}catch(s){t.push(Promise.reject(s))}t.length>0&&await Promise.allSettled(t)}function Wt({store:e,sessions:t,runtime:s,api:o,ui:r,t:n,locale:l,now:f,onCreateFromSession:p,onLinkSession:b,onOpenSession:S}){let B=u.default.useMemo(()=>Qe(n,l),[n,l]),d=zt(l),v=Gt(e),x=ro(t),[j,M]=u.default.useState(""),g=j.trim(),[C,k]=u.default.useState({status:"idle",items:[],hasMore:!1,query:""});u.default.useEffect(()=>{if(g===""){k(T=>T.status==="idle"&&T.items.length===0?T:{status:"idle",items:[],hasMore:!1,query:""});return}let i=typeof AbortController=="function"?new AbortController:{signal:void 0,abort(){}};k({status:"loading",items:[],hasMore:!1,query:g});let y=!1,N=setTimeout(()=>{if(y)return;let T;try{if(typeof t?.search!="function")throw new Error("search unavailable");T=t.search(g,i.signal)}catch(w){T=Promise.reject(w)}Promise.resolve(T).then(w=>{if(y||i.signal?.aborted===!0)return;if(w!==null&&typeof w=="object"&&w.ok===!1){k({status:"error",items:[],hasMore:!1,query:g});return}let L=w!==null&&typeof w=="object"&&w.ok===!0?w.value:w,I=Array.isArray(L?.items)?L.items.filter(E=>E!==null&&typeof E=="object"):[];k({status:"ready",items:I,hasMore:L?.hasMore===!0,query:g})},()=>{y||i.signal?.aborted===!0||k({status:"error",items:[],hasMore:!1,query:g})})},so);return()=>{y=!0,clearTimeout(N),i.abort()}},[g,t]);let h=u.default.useMemo(()=>{let i=v?.bots?.value??null,y=Array.isArray(i?.bots)?i.bots.filter(w=>w&&typeof w=="object"&&typeof w.id=="string"&&w.id!==""):[],N=Vt(i,y),T;if(e&&typeof e.botSessionMap=="function")try{T=e.botSessionMap()}catch{T=void 0}if(!T){let w=v?.desktop?.sessions&&typeof v.desktop.sessions=="object"?v.desktop.sessions:{};T=ue({bots:y,mappings:w})}return{bots:y,orderedBots:$t(y,N),mainBotId:N,botSessionMap:T}},[v,e]),z=u.default.useMemo(()=>no(x),[x]),H=u.default.useMemo(()=>{let i=Le({items:z,botSessionMap:h.botSessionMap,bots:h.bots,mainBotId:h.mainBotId,...f===void 0?{}:{now:f}});return Array.isArray(i?.history)?i.history:[]},[z,h,f]),V=x&&typeof x=="object"&&x.byId&&typeof x.byId=="object"?x.byId:to,U=u.default.useMemo(()=>(Array.isArray(C.items)?C.items:[]).map((i,y)=>{let N=typeof i.sessionId=="string"&&i.sessionId!==""?i.sessionId:typeof i.id=="string"&&i.id!==""?i.id:`result-${y}`;return{id:N,sessionId:N,snippet:typeof i.snippet=="string"?i.snippet:"",title:Ot(V[N],"")}}),[C.items,V]),G=u.default.useMemo(()=>De({items:U,sessionsById:V,botSessionMap:h.botSessionMap,bots:h.bots,mainBotId:h.mainBotId}),[U,V,h]),Q=io(f),ee=g!=="",q=ee&&C.query!==g?"loading":C.status,se=i=>{if(typeof i!="string"||i==="")return;if(typeof S=="function"){try{Promise.resolve(S(i)).catch(Xe)}catch{}return}if(!r||typeof r.openSession!="function")return;let y=()=>{try{r.openSession(i,"explicit-session")}catch{}};t&&typeof t.refresh=="function"?Promise.resolve().then(()=>t.refresh()).then(y,y):y()},W=(i,y,{unassigned:N})=>{let T=typeof i.id=="string"&&i.id!==""?i.id:typeof i.sessionId=="string"&&i.sessionId!==""?i.sessionId:"";if(T==="")return null;let w=y==="search",L=Ot(i,"")||(w?B("history.untitled"):T),I=Number(i.updatedAt),E=Number.isFinite(I)&&!Number.isNaN(new Date(I).getTime()),O=E?lo(I,Q,d):"",te=w&&typeof i.snippet=="string"?i.snippet:"";return u.default.createElement("li",{key:T,className:"dshBotsHistoryRow",...w?{"data-bot-search-row":""}:{"data-bot-history-row":""},"data-session-id":T},u.default.createElement("div",{className:"dshBotsHistoryMain"},u.default.createElement("span",{className:"dshBotsHistoryTitle"},L),!w&&E?u.default.createElement("time",{className:"dshBotsHistoryTime",dateTime:new Date(I).toISOString()},O):null),te!==""?u.default.createElement("p",{className:"dshBotsHistorySnippet"},te):null,u.default.createElement("div",{className:"dshBotsHistoryActions"},u.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-bot-history-action":"open",onClick:()=>se(T)},B("history.open")),N?u.default.createElement(u.default.Fragment,null,u.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-bot-history-action":"create",onClick:()=>{typeof p=="function"&&p(T,L)}},B("history.createFromSession")),u.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-bot-history-action":"link",onClick:()=>{typeof b=="function"&&b(T,L)}},B("history.linkToBot"))):null))},m;if(ee)if(q==="loading")m=u.default.createElement("div",{className:"dshBotsHistorySearch","data-bot-history-results":!0},u.default.createElement("div",{className:"dshBotsHistoryLoading","data-bot-history-loading":!0},B("common.loading")));else if(q==="error")m=u.default.createElement("div",{className:"dshBotsHistorySearch","data-bot-history-results":!0},u.default.createElement("p",{className:"dshBotsError",role:"alert","data-bot-history-error":!0},B("history.searchError")));else{let i=Array.isArray(G.botGroups)?G.botGroups:[],y=Array.isArray(G.history)?G.history:[],N=i.length===0&&y.length===0;m=u.default.createElement("div",{className:"dshBotsHistorySearch","data-bot-history-results":!0},N?u.default.createElement("div",{className:"dshBotsHistoryEmpty","data-bot-history-search-empty":!0},B("history.searchEmpty")):u.default.createElement(u.default.Fragment,null,i.map(T=>{let w=T?.bot??{},L=typeof w.id=="string"?w.id:"",I=typeof w.name=="string"&&w.name.trim()!==""?w.name.trim():L,E=Array.isArray(T?.items)?T.items:[];return u.default.createElement("div",{className:"dshBotsHistorySearchGroup","data-search-bot-group":L,key:`bot-${L}`},u.default.createElement("div",{className:"dshBotsHistorySearchBot"},I),u.default.createElement("ul",{className:"dshBotsHistoryList"},E.map(O=>W(O,"search",{unassigned:!1}))))}),y.map((T,w)=>{let L=Array.isArray(T?.items)?T.items:[];return u.default.createElement("div",{className:"dshBotsHistorySearchGroup","data-search-history-group":!0,key:`history-${w}`},u.default.createElement("div",{className:"dshBotsHistorySearchBot"},B("sidebar.history")),u.default.createElement("ul",{className:"dshBotsHistoryList"},L.map(I=>W(I,"search",{unassigned:!0}))))})),C.hasMore?u.default.createElement("p",{className:"dshBotsHint","data-bot-history-more":!0},B("history.searchMore",{count:U.length})):null)}else H.length===0?m=u.default.createElement("div",{className:"dshBotsHistoryBuckets","data-bot-history-list":!0},u.default.createElement("div",{className:"dshBotsHistoryEmpty","data-bot-history-empty":!0},B("history.empty"))):m=u.default.createElement("div",{className:"dshBotsHistoryBuckets","data-bot-history-list":!0},H.map((i,y)=>{let N=typeof i?.bucket=="string"?i.bucket:void 0,T=co(B,N),w=Array.isArray(i?.items)?i.items:[];return u.default.createElement("div",{className:"dshBotsHistoryBucket","data-history-bucket":N,key:N??`history-${y}`},T!==""?u.default.createElement("div",{className:"dshBotsHistoryBucketTitle"},T):null,u.default.createElement("ul",{className:"dshBotsHistoryList"},w.map(L=>W(L,"history",{unassigned:!0}))))}));return u.default.createElement("div",{className:"dshBotsHistory","data-dsh-bots":"history"},u.default.createElement("div",{className:"dshBotsHistorySearchRow"},u.default.createElement("input",{type:"search",className:"dshBotsHistorySearchInput","data-bot-history-search":!0,"aria-label":B("history.search"),placeholder:B("history.searchPlaceholder"),value:j,onChange:i=>M(i.target.value)})),m)}function qt({open:e=!1,sessionId:t,displayTitle:s,bots:o,store:r,runtime:n,api:l,ui:f,t:p,locale:b,onClose:S,onDone:B}){let d=u.default.useMemo(()=>Qe(p,b),[p,b]),[v,x]=u.default.useState(()=>Ft(s)),[j,M]=u.default.useState(""),[g,C]=u.default.useState(""),[k,h]=u.default.useState(!1),[z,H]=u.default.useState(""),[V,U]=u.default.useState(null),[G,Q]=u.default.useState(null),[ee,q]=u.default.useState(!1),[se,W]=u.default.useState(!1),m=u.default.useCallback(()=>{U(null),Q(null),q(!1),W(!1)},[]);if(u.default.useEffect(()=>{e&&(x(Ft(s)),M(""),C(""),h(!1),H(""),m())},[e,t,s,m]),!e)return null;let i=v.trim(),y=j.trim(),N=g.trim(),T=Ze(i)>=1&&Ze(i)<=Je&&Ze(y)<=Ht&&typeof t=="string"&&t!=="";function w(){k||(m(),S?.())}async function L(I){if(I&&typeof I.preventDefault=="function"&&I.preventDefault(),k||!T)return;h(!0),H("");let E=V,O=G,te=ee,R=se;try{if(!E){let Z=await n.createBot({name:i,role:y,instructions:N,workDir:`~/\u9E4F\u5B9D Bot/${i}`});E={id:Z.id,sessionId:Z.sessionId},U(E)}O||(O={sessionId:(await n.linkSession({botId:E.id,sessionId:t,makeCurrent:!0})??{}).sessionId},Q(O));let P=O.sessionId,F=P??E.sessionId;te||(await l.assignSession({sessionId:F,botId:E.id,source:"history-create"}),te=!0,q(!0)),P!==t&&!R&&(await l.assignSession({sessionId:t,botId:E.id,source:"history-create"}),R=!0,W(!0)),await _t(r),m(),h(!1),typeof B=="function"&&B(P)}catch(P){h(!1),H(fe(d,P))}}return u.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"history-dialog",role:"presentation"},u.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-create-from-session-title","data-bot-dialog":"create-from-session"},u.default.createElement("div",{className:"dshBotsModalHead"},u.default.createElement("h3",{id:"dsh-bots-create-from-session-title",className:"dshBotsModalTitle"},d("history.createTitle")),u.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:k,onClick:w},d("history.cancel"))),u.default.createElement("form",{className:"dshBotsModalForm",onSubmit:L},u.default.createElement("div",{className:"dshBotsModalBody"},typeof s=="string"&&s.trim()!==""?u.default.createElement("p",{className:"dshBotsHint","data-bot-dialog-session-title":!0},s.trim()):null,u.default.createElement("div",{className:"dshBotsField"},u.default.createElement("label",{htmlFor:"dsh-bots-create-name"},d("history.name")),u.default.createElement("input",{id:"dsh-bots-create-name","data-bot-field":"name",type:"text",value:v,maxLength:Je,required:!0,autoFocus:!0,onChange:I=>x(I.target.value)})),u.default.createElement("div",{className:"dshBotsField"},u.default.createElement("label",{htmlFor:"dsh-bots-create-role"},d("history.role")),u.default.createElement("input",{id:"dsh-bots-create-role","data-bot-field":"role",type:"text",value:j,maxLength:Ht,onChange:I=>M(I.target.value)})),u.default.createElement("div",{className:"dshBotsField"},u.default.createElement("label",{htmlFor:"dsh-bots-create-instructions"},d("history.instructions")),u.default.createElement("textarea",{id:"dsh-bots-create-instructions","data-bot-field":"instructions",value:g,onChange:I=>C(I.target.value)})),z!==""?u.default.createElement("p",{className:"dshBotsError",role:"alert","data-bot-dialog-error":!0},z):null),u.default.createElement("div",{className:"dshBotsModalFooter"},u.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:k,onClick:w},d("history.cancel")),u.default.createElement("button",{type:"submit",className:"dshBotsBtn dshBotsBtnPrimary","data-bot-dialog-submit":!0,disabled:k||!T},d(k?"history.busy":"history.submit"))))))}function Ut({open:e=!1,sessionId:t,displayTitle:s,bots:o,store:r,runtime:n,api:l,t:f,locale:p,onClose:b,onDone:S}){let B=u.default.useMemo(()=>Qe(f,p),[f,p]),d=Gt(r),v=Array.isArray(o)?o.filter(i=>i&&typeof i=="object"&&typeof i.id=="string"&&i.id!==""):[],x=Vt(d?.bots?.value??null,v),j=$t(v,x),M=j.map(i=>i.id).join("|"),[g,C]=u.default.useState(""),[k,h]=u.default.useState(!1),[z,H]=u.default.useState(""),[V,U]=u.default.useState(""),[G,Q]=u.default.useState(null);if(u.default.useEffect(()=>{e&&(h(!1),H(""),U(""),Q(null),C(i=>typeof i=="string"&&i!==""&&j.some(y=>y.id===i)?i:j.length>0?j[0].id:""))},[e,t,M]),!e)return null;let ee=typeof t=="string"&&t!==""&&j.length>0&&g!=="",q=G!==null;function se(){k||(U(""),Q(null),b?.())}function W(){k||G===null||typeof S=="function"&&S(G)}async function m(i){if(i&&typeof i.preventDefault=="function"&&i.preventDefault(),!(k||!ee||q)){h(!0),H(""),U(""),Q(null);try{let y=j.find(T=>T.id===g);await n.linkSession({botId:g,sessionId:t,makeCurrent:!1}),await l.assignSession({sessionId:t,botId:g,source:"bot-link"}),await _t(r),h(!1);let N=y&&typeof y.name=="string"&&y.name.trim()!==""?y.name.trim():g;U(B("history.linked",{name:N})),Q(g)}catch(y){h(!1),H(fe(B,y))}}}return u.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"history-dialog",role:"presentation"},u.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-link-session-title","data-bot-dialog":"link-session"},u.default.createElement("div",{className:"dshBotsModalHead"},u.default.createElement("h3",{id:"dsh-bots-link-session-title",className:"dshBotsModalTitle"},B("history.linkTitle")),u.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:k,onClick:se},B("history.cancel"))),u.default.createElement("form",{className:"dshBotsModalForm",onSubmit:m},u.default.createElement("div",{className:"dshBotsModalBody"},typeof s=="string"&&s.trim()!==""?u.default.createElement("p",{className:"dshBotsHint","data-bot-dialog-session-title":!0},s.trim()):null,j.length===0?u.default.createElement("p",{className:"dshBotsHint","data-bot-link-no-bots":!0},B("history.noBots")):u.default.createElement("div",{className:"dshBotsList",role:"radiogroup","aria-label":B("history.linkTitle")},j.map(i=>{let y=typeof i.name=="string"&&i.name.trim()!==""?i.name.trim():i.id;return u.default.createElement("label",{key:i.id,className:"dshBotsListItem dshBotsHistoryRadio","data-link-bot":i.id},u.default.createElement("input",{type:"radio",name:"dsh-bots-link-bot",value:i.id,checked:g===i.id,disabled:q||k,onChange:()=>C(i.id)}),u.default.createElement("span",{className:"dshBotsHistoryRadioName"},y),ao(i,x)?u.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},B("home.mainBadge")):null)})),V!==""?u.default.createElement("p",{className:"dshBotsHint",role:"status","data-bot-dialog-linked":!0},V):null,z!==""?u.default.createElement("p",{className:"dshBotsError",role:"alert","data-bot-dialog-error":!0},z):null),u.default.createElement("div",{className:"dshBotsModalFooter"},u.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:k,onClick:se},B("history.cancel")),q?u.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary","data-bot-dialog-confirm":!0,disabled:k,onClick:W},B("common.confirm")):u.default.createElement("button",{type:"submit",className:"dshBotsBtn dshBotsBtnPrimary","data-bot-dialog-submit":!0,disabled:k||!ee},B(k?"history.busy":"history.submit"))))))}var c=xe(require("react"),1);var uo=512*1024,Yt=Object.freeze(["image/png","image/jpeg","image/webp"]),st=40,Kt=24;function K(e){return e!==null&&typeof e=="object"&&!Array.isArray(e)}function po(){return typeof navigator<"u"&&typeof navigator.language=="string"&&navigator.language!==""?navigator.language:"zh"}function fo(e){return(t,s)=>{if(typeof e=="function")try{let o=e(t,s);if(typeof o=="string"&&o!==""&&o!==t)return o}catch{}return ce(po(),t,s)}}function Re(e){return Array.from(e).length}function et(e){return Array.from(typeof e=="string"?e:"").slice(0,st).join("")}function He(e){return`~/\u9E4F\u5B9D Bot/${typeof e=="string"?e.trim():""}`}function X(...e){for(let t of e)if(typeof t=="string"&&t.trim()!=="")return t.trim();return""}function Zt(e){if(typeof e!="string")return null;let t=e.trim();if(t==="")return null;let s=t.indexOf("+"),o=s>=0?t.slice(0,s):t,r=o.indexOf("-"),n=r>=0?o.slice(0,r):o,l=r>=0?o.slice(r+1):"",f=n.split(".");if(f.length!==3)return null;let p=[];for(let b of f){if(!/^\d+$/.test(b))return null;let S=Number(b);if(!Number.isSafeInteger(S))return null;p.push(S)}return{major:p[0],minor:p[1],patch:p[2],prerelease:l}}function mo(e,t){if(e===t)return 0;if(e==="")return 1;if(t==="")return-1;let s=e.split("."),o=t.split("."),r=Math.max(s.length,o.length);for(let n=0;n<r;n+=1){let l=s[n],f=o[n];if(l===void 0)return-1;if(f===void 0)return 1;let p=/^\d+$/.test(l),b=/^\d+$/.test(f);if(p&&b){let S=Number(l)-Number(f);if(S!==0)return S<0?-1:1}else{if(p)return-1;if(b)return 1;if(l!==f)return l<f?-1:1}}return 0}function ho(e,t){let s=Zt(e),o=Zt(t);return s===null||o===null?!1:s.major!==o.major?s.major<o.major:s.minor!==o.minor?s.minor<o.minor:s.patch!==o.patch?s.patch<o.patch:mo(s.prerelease,o.prerelease)<0}function yo(e){if(Array.isArray(e))return e.filter(K);if(K(e)){if(Array.isArray(e.entries))return e.entries.filter(K);if(Array.isArray(e.bots))return e.bots.filter(K)}return[]}function bo(e){return K(e)&&Array.isArray(e.categories)?e.categories:[]}function go(e){return typeof e=="string"?e:K(e)&&typeof e.id=="string"?e.id:""}function Bo(e){if(typeof e=="string")return e;if(!K(e))return"";if(typeof e.name=="string"&&e.name.trim()!=="")return e.name.trim();if(K(e.name)){let t=X(e.name.zh,e.name.en);if(t!=="")return t}return X(e.label,e.id)}function we(e){return K(e)?X(e.title,e.name,e.packageId,e.id):""}function tt(e){return K(e)?X(e.descriptionZh,e.descriptionEn,e.description):""}function Ae(...e){for(let t of e)if(Array.isArray(t))return t.filter(K);return[]}function Oe(e,t){let s=Number(e?.[t]);return Number.isFinite(s)&&s>0?Math.floor(s):0}function vo(e){if(!K(e))return{skills:[],connectors:[],tasks:[],workdirInit:[],summary:{},minDesktopVersion:"",teamName:"",updatedAt:void 0,owner:""};let t=K(e.detail)?e.detail:{},s=K(e.manifest)?e.manifest:K(t.manifest)?t.manifest:{},o=K(e.summary)?e.summary:{},r=Ae(e.skills,t.skills,s.skills),n=Ae(e.connectors,t.connectors,s.connectors),l=Ae(e.tasks,e.exampleTasks,t.tasks,s.tasks),f=Ae(e.workdirInit,t.workdirInit,s.workdirInit);return{skills:r,connectors:n,tasks:l,workdirInit:f,summary:o,minDesktopVersion:X(e.minDesktopVersion,t.minDesktopVersion,s.minDesktopVersion),teamName:X(e.teamName,t.teamName,s.teamName),updatedAt:e.updatedAt??t.updatedAt??s.updatedAt,owner:X(e.owner,e.publisher,t.owner)}}function ko(e){if(e==null||e==="")return"";let t=new Date(typeof e=="number"?e:String(e));if(Number.isNaN(t.getTime()))return typeof e=="string"?e:"";try{return new Intl.DateTimeFormat("zh-CN",{year:"numeric",month:"short",day:"numeric"}).format(t)}catch{return t.toISOString()}}function So(e){if(typeof e=="string"&&e.trim()!=="")return e.trim();if(!K(e))return null;let t=e.desktopVersion;return typeof t=="string"&&t.trim()!==""?t.trim():K(e.value)&&typeof e.value.desktopVersion=="string"&&e.value.desktopVersion.trim()!==""?e.value.desktopVersion.trim():null}function wo(e){return new Promise((t,s)=>{let o=typeof globalThis<"u"?globalThis.window:void 0,r=typeof o?.FileReader=="function"?o.FileReader:typeof FileReader=="function"?FileReader:null;if(r!==null){let n=new r;n.onload=()=>t(typeof n.result=="string"?n.result:""),n.onerror=()=>s(n.error??new Error("avatar read failed")),n.onabort=()=>s(new Error("avatar read aborted")),n.readAsDataURL(e);return}if(e&&typeof e.arrayBuffer=="function"){Promise.resolve(e.arrayBuffer()).then(n=>{let l=new Uint8Array(n),f="",p=32768;for(let B=0;B<l.length;B+=p)f+=String.fromCharCode(...l.subarray(B,B+p));let b=typeof globalThis.btoa=="function"?globalThis.btoa:void 0;if(typeof b!="function"){s(new Error("base64 unavailable"));return}let S=typeof e.type=="string"&&e.type!==""?e.type:"image/png";t(`data:${S};base64,${b(f)}`)},s);return}s(new Error("FileReader unavailable"))})}async function Jt(e){if(!(!e||typeof e.refreshBots!="function"))try{await e.refreshBots()}catch{}}function xo(e){return typeof e=="string"?e.trim():K(e)?X(e.path,e.directory,e.dir,e.value,e.folder):""}function Xt({open:e=!1,mode:t="blank",entry:s=null,bots:o,catalog:r,store:n,runtime:l,api:f,ui:p,t:b,onClose:S,onCreated:B}){let d=c.default.useMemo(()=>fo(b),[b]),v=t==="market"?"market":"blank",x=t==="market"&&K(s)?s:null,j=x!==null?et(we(x)):"",M=K(s)?X(s.id,s.packageId,s.title):"",[g,C]=c.default.useState(v),[k,h]=c.default.useState(x),[z,H]=c.default.useState(j),[V,U]=c.default.useState(""),[G,Q]=c.default.useState(""),[ee,q]=c.default.useState(()=>He(j)),[se,W]=c.default.useState(!1),[m,i]=c.default.useState(""),[y,N]=c.default.useState(""),[T,w]=c.default.useState(""),[L,I]=c.default.useState("all"),[E,O]=c.default.useState(!1),[te,R]=c.default.useState(""),[P,F]=c.default.useState(null),Z=c.default.useRef(0),$=c.default.useRef(s);$.current=s;let ae=c.default.useCallback(()=>{Z.current+=1,H(""),U(""),Q(""),i(""),N(""),q(""),W(!1),w(""),I("all"),O(!1),R(""),F(null),h(null)},[]);c.default.useEffect(()=>{if(!e){ae();return}let A=t==="market"?"market":"blank",D=$.current,Y=t==="market"&&K(D)?D:null,oe=Y!==null?et(we(Y)):"";Z.current+=1,C(A),h(Y),H(oe),U(""),Q(""),q(He(oe)),W(!1),i(""),N(""),w(""),I("all"),O(!1),R(""),F(null)},[e,t,M,ae]);let me=c.default.useMemo(()=>yo(r),[r]),Ss=c.default.useMemo(()=>{let A=bo(r);if(A.length>0)return A;let D=new Set,Y=[];for(let oe of me){let re=typeof oe.category=="string"?oe.category.trim():"";re===""||D.has(re)||(D.add(re),Y.push({id:re,name:re}))}return Y},[r,me]),dt=k!==null?X(k.id,k.packageId):"";if(c.default.useEffect(()=>{if(!e||g!=="market"||!f||typeof f.health!="function")return;let A=!1;return Promise.resolve().then(()=>f.health()).then(D=>{A||F(So(D))},()=>{A||F(null)}),()=>{A=!0}},[e,g,f,dt]),!e)return null;let Ie=z.trim(),ct=V.trim(),ws=G.trim(),Ve=ee.trim(),ut=Re(Ie)>=1&&Re(Ie)<=st,xs=Re(ct)<=Kt,pt=Ve!=="",ft=ut&&xs&&pt&&y==="",J=vo(k),mt=P!==null&&J.minDesktopVersion!==""&&ho(P,J.minDesktopVersion),ht=k!==null&&ut&&pt&&!mt,Ns=!E&&(g==="blank"?ft:ht);function As(A){H(A),R(""),se||q(He(A))}function Cs(A){q(A),W(!0),R("")}function yt(A){E||A===g||(C(A),R(""),N(""))}function bt(){E||(ae(),C(t==="market"?"market":"blank"),S?.())}function $e(A){if(!K(A))return;let D=et(we(A));h(A),H(D),q(He(D)),W(!1),R(""),N("")}async function Ts(){if(!(E||!p||typeof p.pickDirectory!="function"))try{let A=xo(await p.pickDirectory());A!==""&&(q(A),W(!0),R(""))}catch{}}function Is(A){let D=A?.target,Y=D&&D.files&&D.files.length>0?D.files[0]:null;Z.current+=1;let oe=Z.current;if(N(""),R(""),!Y){i("");return}let re=Number(Y.size);if(Number.isFinite(re)&&re>uo){i(""),N(d("create.avatarTooLarge"));return}let he=typeof Y.type=="string"?Y.type.toLowerCase():"",ye=typeof Y.name=="string"?Y.name.toLowerCase():"";if(!(Yt.includes(he)||he===""&&/\.(png|jpe?g|webp)$/.test(ye))){i(""),N(d("create.avatarInvalidType"));return}wo(Y).then(ve=>{Z.current===oe&&(typeof ve=="string"&&ve.startsWith("data:image/")?(i(ve),N("")):(i(""),N(d("create.avatarInvalidType"))))},()=>{Z.current===oe&&(i(""),N(d("create.avatarReadFailed")))})}async function Ms(A){if(A&&typeof A.preventDefault=="function"&&A.preventDefault(),!E){if(g==="blank"){if(!ft)return;O(!0),R("");try{let D={name:Ie,role:ct,instructions:ws,workDir:Ve};m!==""&&(D.avatar={image:m});let Y=await l.createBot(D),oe=K(Y)&&K(Y.bot)?Y.bot:Y;await Jt(n),O(!1),ae();try{await B?.(oe)}catch{}}catch(D){O(!1),R(fe(d,D))}return}if(!(!ht||k===null)){O(!0),R("");try{let D=await f.download({id:k.id,version:k.version}),Y=await l.importTemplate({mode:"create",manifest:D.manifest,files:D.files,overrides:{name:Ie,workDir:Ve},source:D.source}),oe=K(Y)&&K(Y.bot)?Y.bot:Y,re=K(oe)?oe.id:void 0;await f.bindBot(re,{...K(D.source)?D.source:{},generationId:D.generationId}),await Jt(n);let ye=(Array.isArray(D.manifest?.connectors)?D.manifest.connectors:[]).length>0;O(!1),ae();try{await B?.(oe,{credentialsHint:ye})}catch{}}catch(D){O(!1),R(fe(d,D))}}}}let gt=me.filter(A=>{if(L!=="all"&&(typeof A.category=="string"?A.category:"")!==L)return!1;let D=T.trim().toLowerCase();return D===""?!0:[we(A),tt(A),X(A.owner,A.publisher),X(A.packageId,A.id),X(A.teamName),X(A.category)].join(" ").toLowerCase().includes(D)});function Bt(){return c.default.createElement("div",{className:"dshBotsField"},c.default.createElement("label",{htmlFor:"dsh-bots-create-name"},d("create.name")),c.default.createElement("input",{id:"dsh-bots-create-name","data-create-field":"name",type:"text",value:z,maxLength:st,placeholder:d("create.namePlaceholder"),required:!0,disabled:E,onChange:A=>As(A.target.value)}))}function vt(){return c.default.createElement("div",{className:"dshBotsField"},c.default.createElement("label",{htmlFor:"dsh-bots-create-workdir"},d("create.workDir")),c.default.createElement("div",{className:"dshBotsRow"},c.default.createElement("input",{id:"dsh-bots-create-workdir","data-create-field":"workDir",type:"text",value:ee,placeholder:"~/\u9E4F\u5B9D Bot/",disabled:E,onChange:A=>Cs(A.target.value)}),c.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-pick-dir":!0,disabled:E,onClick:()=>{Ts()}},d("create.pickDirectory"))))}function Es(){return c.default.createElement("div",{"data-create-blank":!0},Bt(),c.default.createElement("div",{className:"dshBotsField"},c.default.createElement("label",{htmlFor:"dsh-bots-create-role"},d("create.role")),c.default.createElement("input",{id:"dsh-bots-create-role","data-create-field":"role",type:"text",value:V,maxLength:Kt,placeholder:d("create.rolePlaceholder"),disabled:E,onChange:A=>{U(A.target.value),R("")}})),c.default.createElement("div",{className:"dshBotsField"},c.default.createElement("label",{htmlFor:"dsh-bots-create-avatar"},d("create.avatar")),c.default.createElement("div",{className:"dshBotsRow"},m!==""?c.default.createElement("span",{className:"dshBotsAvatar"},c.default.createElement("img",{src:m,alt:""})):null,c.default.createElement("input",{id:"dsh-bots-create-avatar","data-create-field":"avatar",type:"file",accept:Yt.join(","),disabled:E,onChange:Is})),c.default.createElement("span",{className:"dshBotsHint"},d("create.avatarHint")),y!==""?c.default.createElement("p",{className:"dshBotsError",role:"alert","data-create-avatar-error":!0},y):null),c.default.createElement("div",{className:"dshBotsField"},c.default.createElement("label",{htmlFor:"dsh-bots-create-instructions"},d("create.instructions")),c.default.createElement("textarea",{id:"dsh-bots-create-instructions","data-create-field":"instructions",value:G,placeholder:d("create.instructionsPlaceholder"),disabled:E,onChange:A=>{Q(A.target.value),R("")}})),vt())}function js(){return c.default.createElement("div",{"data-create-market-list":!0},c.default.createElement("div",{className:"dshBotsField"},c.default.createElement("label",{htmlFor:"dsh-bots-create-search"},d("create.search")),c.default.createElement("input",{id:"dsh-bots-create-search","data-create-search":!0,type:"search",className:"dshBotsHistorySearchInput",value:T,placeholder:d("create.searchPlaceholder"),disabled:E,onChange:A=>w(A.target.value)})),c.default.createElement("div",{className:"dshBotsChips"},c.default.createElement("button",{type:"button",className:`dshBotsChip${L==="all"?" dshBotsChipActive":""}`,"data-create-category":"all",disabled:E,onClick:()=>I("all")},d("create.allCategories")),Ss.map(A=>{let D=go(A);return D===""?null:c.default.createElement("button",{key:D,type:"button",className:`dshBotsChip${L===D?" dshBotsChipActive":""}`,"data-create-category":D,disabled:E,onClick:()=>I(D)},Bo(A))})),gt.length===0?c.default.createElement("p",{className:"dshBotsHint","data-create-catalog-empty":!0},me.length===0?d("create.emptyCatalog"):d("create.emptySearch")):c.default.createElement("div",{className:"dshBotsGrid","data-create-catalog-list":!0},gt.map(A=>{let D=X(A.id,A.packageId),Y=we(A)||D,oe=tt(A),re=X(A.owner,A.publisher),he=X(A.version),ye=[re!==""?d("create.publisher",{owner:re}):"",he!==""?d("create.versionLabel",{version:he}):"",A.sourceType==="team"?X(A.teamName)!==""?d("create.sourceTeamWithName",{team:X(A.teamName)}):d("create.sourceTeam"):d("create.sourceEnterprise")].filter(Boolean).join(" \xB7 ");return c.default.createElement("div",{key:D,className:"dshBotsCard","data-create-entry":D,onClick:()=>$e(A)},c.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-entry-open":D,disabled:E,onClick:be=>{be.stopPropagation(),$e(A)}},Y),c.default.createElement("p",{className:"dshBotsCardDesc"},oe),c.default.createElement("p",{className:"dshBotsCardMeta"},ye),c.default.createElement("div",{className:"dshBotsCardActions"},c.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall","data-create-entry-view":D,disabled:E,onClick:be=>{be.stopPropagation(),$e(A)}},d("create.viewDetail"))))})))}function Ps(){let A=we(k)||dt,D=tt(k),Y=J.owner,oe=X(k.version),re=ko(J.updatedAt),ye=k.sourceType==="enterprise"?d("create.sourceEnterprise"):J.teamName!==""?d("create.sourceTeamWithName",{team:J.teamName}):d("create.sourceTeam"),be=J.skills.length>0?J.skills.length:Oe(J.summary,"skills"),ve=J.connectors.length>0?J.connectors.length:Oe(J.summary,"connectors"),kt=J.tasks.length>0?J.tasks.length:Oe(J.summary,"tasks"),St=J.workdirInit.length>0?J.workdirInit.length:Oe(J.summary,"workdirInit");return c.default.createElement("div",{className:"dshBotsModalBody","data-create-detail":!0},c.default.createElement("div",{className:"dshBotsRow"},c.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-back":!0,disabled:E,onClick:()=>{h(null),R("")}},d("create.backToList")),c.default.createElement("span",{className:"dshBotsBadge","data-create-source":!0},ye),oe!==""?c.default.createElement("span",{className:"dshBotsBadge","data-create-version":!0},d("create.versionLabel",{version:oe})):null),c.default.createElement("h4",{className:"dshBotsCardTitle","data-create-detail-title":!0},A),c.default.createElement("div",{className:"dshBotsRow"},Y!==""?c.default.createElement("span",{className:"dshBotsCardMeta"},d("create.publisher",{owner:Y})):null,re!==""?c.default.createElement("span",{className:"dshBotsCardMeta","data-create-updated-at":!0},c.default.createElement("time",{dateTime:String(J.updatedAt??"")},d("create.updatedAtLabel",{time:re}))):null),D!==""?c.default.createElement("p",{className:"dshBotsCardDesc"},D):null,c.default.createElement("div",{className:"dshBotsRow"},J.minDesktopVersion!==""?c.default.createElement("span",{className:"dshBotsCardMeta","data-create-min-version":J.minDesktopVersion},d("create.minDesktopVersion",{version:J.minDesktopVersion})):null,c.default.createElement("span",{className:"dshBotsCardMeta","data-create-workdir-init":String(St)},d("create.workdirInitCount",{count:St}))),c.default.createElement("div",{className:"dshBotsGroup","data-create-skills":!0},c.default.createElement("div",{className:"dshBotsGroupTitle"},d("create.skills")," \xB7 ",d("home.skillsLabel",{count:be})),J.skills.length>0?c.default.createElement("ul",{className:"dshBotsList"},J.skills.map((ne,pe)=>{let ie=X(ne.name,ne.title)||`#${pe+1}`,_e=X(ne.description);return c.default.createElement("li",{key:`${ie}-${pe}`,className:"dshBotsListItem","data-create-skill":ie},c.default.createElement("span",null,ie),_e!==""?c.default.createElement("span",{className:"dshBotsCardMeta"},_e):null)})):be===0?c.default.createElement("p",{className:"dshBotsHint"},d("create.skillsEmpty")):null),c.default.createElement("div",{className:"dshBotsGroup","data-create-connectors":!0},c.default.createElement("div",{className:"dshBotsGroupTitle"},d("create.connectors")," \xB7 ",d("home.connectorsLabel",{count:ve})),J.connectors.length>0?c.default.createElement("ul",{className:"dshBotsList"},J.connectors.map((ne,pe)=>{let ie=X(ne.name,ne.id)||`#${pe+1}`,wt=Ae(ne.requiredSecrets).map(Me=>X(Me.name,Me.label)).filter(Me=>Me!=="");return c.default.createElement("li",{key:`${ie}-${pe}`,className:"dshBotsListItem","data-create-connector":X(ne.id,ie)},c.default.createElement("span",null,ie),wt.length>0?c.default.createElement("span",{className:"dshBotsCardMeta","data-create-secrets":!0},d("create.secretsLabel",{names:wt.join(", ")})):null)})):ve===0?c.default.createElement("p",{className:"dshBotsHint"},d("create.connectorsEmpty")):null),c.default.createElement("div",{className:"dshBotsGroup","data-create-tasks":!0},c.default.createElement("div",{className:"dshBotsGroupTitle"},d("create.tasks")),J.tasks.length>0?c.default.createElement("ul",{className:"dshBotsList"},J.tasks.map((ne,pe)=>{let ie=X(ne.title,ne.name,ne.key)||`#${pe+1}`;return c.default.createElement("li",{key:`${X(ne.key)||ie}-${pe}`,className:"dshBotsListItem","data-create-task":X(ne.key)||ie},c.default.createElement("span",null,ie),c.default.createElement("span",{className:"dshBotsBadge","data-create-task-off":!0},d("create.tasksDefaultOff")))})):kt>0?c.default.createElement("p",{className:"dshBotsHint"},d("create.tasksDefaultOff")," \xB7 ",kt):c.default.createElement("p",{className:"dshBotsHint"},d("create.tasksEmpty"))),Bt(),vt(),mt?c.default.createElement("p",{className:"dshBotsError",role:"alert","data-create-too-old":!0},d("create.tooOld")):null)}return c.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"create-wizard",role:"presentation"},c.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-create-title","data-bot-dialog":"create"},c.default.createElement("div",{className:"dshBotsModalHead"},c.default.createElement("h3",{id:"dsh-bots-create-title",className:"dshBotsModalTitle"},d("create.title")),c.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-close":!0,disabled:E,onClick:bt},d("common.close"))),c.default.createElement("div",{className:"dshBotsChips",role:"tablist","aria-label":d("create.title")},c.default.createElement("button",{type:"button",role:"tab","aria-selected":g==="blank",className:`dshBotsChip${g==="blank"?" dshBotsChipActive":""}`,"data-create-tab":"blank",disabled:E,onClick:()=>yt("blank")},d("create.tabBlank")),c.default.createElement("button",{type:"button",role:"tab","aria-selected":g==="market",className:`dshBotsChip${g==="market"?" dshBotsChipActive":""}`,"data-create-tab":"market",disabled:E,onClick:()=>yt("market")},d("create.tabMarket"))),c.default.createElement("form",{className:"dshBotsModalForm",onSubmit:Ms,noValidate:!0},c.default.createElement("div",{className:"dshBotsModalBody"},g==="blank"?Es():k!==null?Ps():js(),te!==""?c.default.createElement("p",{className:"dshBotsError",role:"alert","data-create-error":!0},te):null),c.default.createElement("div",{className:"dshBotsModalFooter"},c.default.createElement("button",{type:"button",className:"dshBotsBtn","data-create-cancel":!0,disabled:E,onClick:bt},d("create.cancel")),c.default.createElement("button",{type:"submit",className:"dshBotsBtn dshBotsBtnPrimary","data-create-submit":!0,disabled:E||!Ns},d(E?"create.busy":"create.submit"))))))}var Qt=Object.freeze({ids:[],byId:{}});function rt(e){let t=a.default.useCallback(o=>{if(e&&typeof e.subscribe=="function"){let r=e.subscribe(o);return typeof r=="function"?r:()=>{}}return()=>{}},[e]),s=a.default.useCallback(()=>{try{let o=e&&typeof e.getSnapshot=="function"?e.getSnapshot():null;if(typeof o=="string")return o;if(o&&typeof o=="object"&&typeof o.active=="string")return o.active}catch{}return null},[e]);return a.default.useSyncExternalStore(t,s,s)}function nt(e,t){let s=rt(e);return a.default.useCallback((o,r)=>{if(typeof t=="function")try{let n=t(o,r);if(typeof n=="string"&&n!==""&&n!==o)return n}catch{}return ce(s,o,r)},[t,s])}function Fe(e,t){return typeof t=="string"&&t.trim()!==""?t:fe(e,t)}function ot(e){if(!e||typeof e.getSnapshot!="function")return Qt;try{let t=e.getSnapshot();if(t&&typeof t=="object")return t}catch{}return Qt}function No(e){let t=e&&e.list,[s,o]=a.default.useState(()=>ot(t));return a.default.useEffect(()=>{if(o(ot(t)),!t||typeof t.subscribe!="function")return;let r=!0,n=()=>{if(r)try{o(ot(t))}catch{}},l;try{l=t.subscribe(n)}catch{l=void 0}return()=>{r=!1,typeof l=="function"&&l()}},[t]),s}function Ao(e){if(!e||typeof e!="object")return[];if(Array.isArray(e))return e.filter(n=>n&&typeof n=="object");if(Array.isArray(e.items))return e.items.filter(n=>n&&typeof n=="object");let t=e.byId;if(!t||typeof t!="object")return[];let s=Array.isArray(e.ids)?e.ids:Object.keys(t),o=[],r=new Set;for(let n of s){if(typeof n!="string"||n===""||r.has(n))continue;let l=t[n];!l||typeof l!="object"||(r.add(n),o.push({...l,id:typeof l.id=="string"&&l.id!==""?l.id:n}))}return o}function Co(e){for(let t of["title","displayTitle","name"])if(typeof e?.[t]=="string"&&e[t].trim()!=="")return e[t].trim();return typeof e?.id=="string"?e.id:""}function Rt(e){let t=Number(e?.updatedAt);return Number.isFinite(t)?t:0}function To(e,t){return typeof t!="string"||t===""?!0:e&&typeof e.botOf=="function"?e.botOf(t)!==void 0:e&&e.map instanceof Map?e.map.has(t):!1}function at(e,t){if(e&&typeof e.mainBotId=="string"&&e.mainBotId!=="")return e.mainBotId;if(Array.isArray(e?.mainBotIds)){let o=e.mainBotIds.find(r=>typeof r=="string"&&r!=="");if(o!==void 0)return o}let s=(Array.isArray(t)?t:[]).find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:null}function ts(e,t){let s=Array.isArray(e)?e:[];if(t==null)return s;let o=s.findIndex(r=>r.id===t);return o<=0?s:[s[o],...s.slice(0,o),...s.slice(o+1)]}function Io(e,t){if(!e||typeof e!="object"||typeof t!="string")return null;let s=e[t];return s&&typeof s=="object"?s:null}function Mo(e,t){return!e||typeof e!="object"||typeof t!="string"||t===""?!1:Object.values(e).some(s=>s!==null&&typeof s=="object"&&s.packageId===t)}function ss(e){if(typeof e=="string"&&e.trim()!=="")return e.startsWith("data:")?e:`data:image/png;base64,${e}`;if(e&&typeof e=="object"){for(let t of["dataUrl","dataURL","url","src"])if(typeof e[t]=="string"&&e[t]!=="")return e[t].startsWith("data:")?e[t]:`data:image/png;base64,${e[t]}`;for(let t of["base64","data"])if(typeof e[t]=="string"&&e[t]!=="")return`data:${typeof e.mime=="string"&&e.mime!==""?e.mime:typeof e.contentType=="string"&&e.contentType!==""?e.contentType:"image/png"};base64,${e[t]}`;if(e.avatar&&typeof e.avatar=="object")return ss(e.avatar)}return null}function Eo(e){let t=typeof e=="string"?e.trim():"";if(t==="")return"?";let s=Array.from(t)[0];return/^[a-z]$/i.test(s)?s.toUpperCase():s}function jo(e,t){if(e==null||e==="")return"";let s=e instanceof Date?e:new Date(typeof e=="number"?e:String(e));if(Number.isNaN(s.getTime()))return typeof e=="string"?e:"";try{return new Intl.DateTimeFormat(/^zh/i.test(String(t??""))?"zh-CN":"en",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(s)}catch{return s.toISOString()}}function Po(e,t){if(t?.status==="approval")return e("status.approval");if(t?.status==="running"){let s=typeof t.tool=="string"&&t.tool!==""?t.tool:typeof t.said=="string"&&t.said!==""?t.said:"";return s===""?e("status.running"):e("status.runningDetail",{detail:s})}return e("status.idle")}function Lo(e){return e?.status==="approval"?"dshBotsStatus dshBotsStatusApproval":e?.status==="running"?"dshBotsStatus dshBotsStatusRunning":"dshBotsStatus dshBotsStatusIdle"}function Do(e,t){return/^zh/i.test(String(t??""))?typeof e.descriptionZh=="string"&&e.descriptionZh.trim()!==""?e.descriptionZh:typeof e.descriptionEn=="string"?e.descriptionEn:"":typeof e.descriptionEn=="string"&&e.descriptionEn.trim()!==""?e.descriptionEn:typeof e.descriptionZh=="string"?e.descriptionZh:""}function it({size:e=18,active:t=!1,variant:s="bot",className:o}){let r=["dshBotsNavIcon",t?"dshBotsNavIconActive":"",typeof o=="string"?o:""].filter(Boolean).join(" "),n=s==="market";return a.default.createElement("svg",{className:r,width:e,height:e,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:t?2:1.7,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",focusable:"false","data-variant":n?"market":"bot"},n?a.default.createElement(a.default.Fragment,null,a.default.createElement("path",{d:"M4.5 9.5 5.8 6a2 2 0 0 1 1.9-1.3h8.6A2 2 0 0 1 18.2 6l1.3 3.5"}),a.default.createElement("rect",{x:"4",y:"9.5",width:"16",height:"9.5",rx:"3"}),a.default.createElement("circle",{cx:"9",cy:"14",r:"1",fill:"currentColor",stroke:"none"}),a.default.createElement("circle",{cx:"15",cy:"14",r:"1",fill:"currentColor",stroke:"none"}),a.default.createElement("path",{d:"M9.5 16.8h5"})):a.default.createElement(a.default.Fragment,null,a.default.createElement("rect",{x:"4",y:"8",width:"16",height:"11",rx:"3.5"}),a.default.createElement("path",{d:"M12 8V4.5"}),a.default.createElement("circle",{cx:"12",cy:"3.4",r:"1"}),a.default.createElement("circle",{cx:"9",cy:"13",r:"1",fill:"currentColor",stroke:"none"}),a.default.createElement("circle",{cx:"15",cy:"13",r:"1",fill:"currentColor",stroke:"none"}),a.default.createElement("path",{d:"M9.5 16.2h5"})))}function Ho({bot:e,runtime:t}){let s=e&&e.avatar&&typeof e.avatar=="object"&&typeof e.avatar.ref=="string"?e.avatar.ref:"",[o,r]=a.default.useState(null);return a.default.useEffect(()=>{if(s===""||!t||typeof t.avatar!="function"){r(null);return}let n=!1;return r(null),Promise.resolve().then(()=>t.avatar(e.id)).then(l=>{n||r(ss(l))}).catch(()=>{n||r(null)}),()=>{n=!0}},[s,e?.id,t]),typeof o=="string"&&o!==""?a.default.createElement("span",{className:"dshBotsAvatar"},a.default.createElement("img",{src:o,alt:""})):a.default.createElement("span",{className:"dshBotsAvatar dshBotsAvatarFallback"},a.default.createElement("span",{"aria-hidden":"true"},Eo(e?.name)))}function Oo({bot:e,mainBotId:t,status:s,binding:o,hasApproval:r,runtime:n,sessions:l,ui:f,locale:p,t:b,onOpenSettings:S,onOpenPublish:B,onOpenApprovals:d}){let v=rt(p),x=t!=null&&e.id===t,j=typeof e.preview=="string"&&e.preview.trim()!==""?e.preview.trim():"",M=e.lastAt!==void 0&&e.lastAt!==null?jo(e.lastAt,v):"";async function g(){try{await ge({bot:e,ui:f,sessions:l})}catch{}}return a.default.createElement("div",{className:`dshBotsCard${x?" dshBotsCardMain":""}`,"data-bot-card":e.id,"data-main-bot":x?"true":void 0},a.default.createElement("div",{className:"dshBotsCardHead"},a.default.createElement(Ho,{bot:e,runtime:n}),a.default.createElement("div",null,a.default.createElement("div",{className:"dshBotsRow"},a.default.createElement("h4",{className:"dshBotsCardTitle"},typeof e.name=="string"&&e.name.trim()!==""?e.name:e.id),x?a.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},b("home.mainBadge")):null,a.default.createElement("span",{className:Lo(s),"data-bot-status":s?.status??"idle"},Po(b,s))),typeof e.role=="string"&&e.role.trim()!==""?a.default.createElement("p",{className:"dshBotsCardMeta"},e.role):null,o!==null?a.default.createElement("div",{className:"dshBotsRow"},a.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeSource"},b("home.marketVersion",{version:typeof o.version=="string"?o.version:""}))):null)),j!==""?a.default.createElement("p",{className:"dshBotsCardDesc"},j):null,M!==""?a.default.createElement("p",{className:"dshBotsCardMeta"},b("home.lastAt",{time:M})):null,a.default.createElement("div",{className:"dshBotsCardActions"},a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall",onClick:()=>{g()}},b("home.open")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>S?.(e)},b("home.settings")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>B?.(e)},b("home.share")),r?a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger",onClick:()=>d?.()},b("home.handleApproval")):null))}function Fo({entry:e,created:t,active:s,onOpenCreate:o,t:r}){let n=typeof e.title=="string"&&e.title.trim()!==""?e.title:typeof e.packageId=="string"&&e.packageId!==""?e.packageId:e.id,l=typeof e.owner=="string"?e.owner:"",f=typeof e.version=="string"?e.version:"",p=Number.isFinite(Number(e.summary?.skills))?Number(e.summary.skills):0,b=Number.isFinite(Number(e.summary?.connectors))?Number(e.summary.connectors):0,S=Do(e,s),B=[r("home.publisherLabel",{owner:l}),r("home.versionLabel",{version:f}),r("home.skillsLabel",{count:p}),r("home.connectorsLabel",{count:b})].join(" \xB7 ");return a.default.createElement("div",{className:"dshBotsCard","data-catalog-card":e.id??e.packageId},a.default.createElement("div",{className:"dshBotsRow"},a.default.createElement("h4",{className:"dshBotsCardTitle"},n),t?a.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},r("home.created")):null),a.default.createElement("p",{className:"dshBotsCardDesc"},S),a.default.createElement("p",{className:"dshBotsCardMeta"},B),a.default.createElement("div",{className:"dshBotsCardActions"},a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>o?.("market",e)},r("home.view")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall",onClick:()=>o?.("market",e)},r("home.create"))))}function es({sourceType:e,title:t,entries:s,catalog:o,bindings:r,onOpenCreate:n,onRetry:l,locale:f,t:p}){let b=rt(f),S=o?.status??"idle",B=typeof o?.error=="string"&&o.error.trim()!==""?o.error:"",d=Array.isArray(s)?s:[],v;return d.length>0?v=a.default.createElement("div",{className:"dshBotsGrid"},d.map(x=>a.default.createElement(Fo,{key:x.id??x.packageId,entry:x,created:Mo(r,x.packageId),active:b,onOpenCreate:n,t:p}))):S==="loading"||S==="idle"?v=a.default.createElement("div",{className:"dshBotsLoading"},p("common.loading")):S==="error"?v=a.default.createElement("div",{className:"dshBotsEmpty"},a.default.createElement("p",{className:"dshBotsError",role:"alert"},B!==""?B:p("home.catalogFailed")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>{Promise.resolve(l?.()).catch(()=>{})}},p("common.retry"))):v=a.default.createElement("div",{className:"dshBotsEmpty"},p(e==="enterprise"?"home.emptyEnterprise":"home.emptyTeam")),a.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":e},a.default.createElement("div",{className:"dshBotsSectionHead"},a.default.createElement("h3",{className:"dshBotsSectionTitle"},t)),v)}function zo({snapshot:e,store:t,runtime:s,sessions:o,t:r,error:n,onError:l}){let f=No(o),[p,b]=a.default.useState(()=>new Set),[S,B]=a.default.useState(!1),d=Array.isArray(e.bots?.value?.bots)?e.bots.value.bots:[],v=at(e.bots?.value??null,d),x=a.default.useMemo(()=>typeof t.botSessionMap=="function"?t.botSessionMap():ue({bots:d,mappings:e.desktop?.sessions??{}}),[t,e.bots?.value,e.desktop?.sessions]),j=a.default.useMemo(()=>Ao(f).filter(h=>h&&h.blank!==!0&&typeof h.id=="string"&&h.id!==""&&!To(x,h.id)).sort((h,z)=>Rt(z)-Rt(h)).slice(0,5),[f,x]),M=j.filter(h=>p.has(h.id)).map(h=>h.id);function g(h){b(z=>{let H=new Set(z);return H.has(h)?H.delete(h):H.add(h),H})}async function C(){if(S||v===null||M.length===0)return;B(!0),l?.("");let h=0,z="";for(let H of M)try{await s.linkSession({botId:v,sessionId:H,makeCurrent:!1}),await t.assignSession({sessionId:H,botId:v,source:"guide"})}catch(V){h+=1,z=Fe(r,V)}try{await t.setGuideSeen(!0)}catch(H){h===0&&(h=1,z=Fe(r,H))}B(!1),h>0?l?.(r("guide.partialError",{count:h,message:z})):b(new Set)}async function k(){if(!S){B(!0),l?.("");try{await t.setGuideSeen(!0)}catch(h){l?.(Fe(r,h))}B(!1)}}return a.default.createElement("section",{className:"dshBotsCard","data-dsh-bots":"guide","aria-label":r("guide.title")},a.default.createElement("h3",{className:"dshBotsCardTitle"},r("guide.title")),a.default.createElement("p",{className:"dshBotsCardDesc"},r("guide.description")),v===null?a.default.createElement("p",{className:"dshBotsHint"},r("guide.noMain")):null,j.length===0?a.default.createElement("p",{className:"dshBotsHint"},r("guide.none")):a.default.createElement("ul",{className:"dshBotsList"},j.map(h=>{let z=Co(h);return a.default.createElement("li",{key:h.id},a.default.createElement("label",{className:"dshBotsListItem"},a.default.createElement("input",{type:"checkbox",checked:p.has(h.id),onChange:()=>g(h.id),"aria-label":r("guide.selectLabel",{title:z})}),a.default.createElement("span",null,z)))})),typeof n=="string"&&n!==""?a.default.createElement("p",{className:"dshBotsError",role:"alert"},n):null,a.default.createElement("div",{className:"dshBotsCardActions"},a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary",disabled:S||v===null||M.length===0,onClick:()=>{C()}},r(S?"guide.working":"guide.assign")),a.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:S,onClick:()=>{k()}},r("guide.dismiss"))))}function Go({approvals:e,bots:t,onAnswer:s,onClose:o,t:r,locale:n}){let l=nt(n,r),[f,p]=a.default.useState(null),[b,S]=a.default.useState({}),B=Array.isArray(e)?e.filter(M=>M&&typeof M=="object"&&typeof M.id=="string"&&M.id!==""):[],d=Array.isArray(t)?t:[],v=[],x=new Map;for(let M of B){let g=typeof M.botId=="string"?M.botId:"",C=x.get(g);if(C===void 0){let k=d.find(h=>h&&h.id===g);C={botId:g,name:k&&typeof k.name=="string"&&k.name.trim()!==""?k.name:l("approval.unknownBot"),items:[]},x.set(g,C),v.push(C)}C.items.push(M)}async function j(M,g){if(f===null){p({id:M.id,choice:g}),S(C=>{if(C[M.id]===void 0)return C;let k={...C};return delete k[M.id],k});try{await s?.({id:M.id,choice:g})}catch(C){let k=C&&typeof C=="object"&&C.code==="bot/refused"?l("approval.refusedAlways"):Fe(l,C);S(h=>({...h,[M.id]:k}))}finally{p(null)}}}return a.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"approvals",role:"presentation"},a.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-approvals-title"},a.default.createElement("div",{className:"dshBotsModalHead"},a.default.createElement("h3",{id:"dsh-bots-approvals-title",className:"dshBotsModalTitle"},l("approval.title")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>o?.()},l("common.close"))),a.default.createElement("div",{className:"dshBotsModalBody"},v.map(M=>a.default.createElement("div",{key:M.botId!==""?M.botId:"unknown",className:"dshBotsGroup"},a.default.createElement("div",{className:"dshBotsGroupTitle"},M.name),a.default.createElement("ul",{className:"dshBotsList"},M.items.map(g=>{let C=f!==null&&f.id===g.id;return a.default.createElement("li",{key:g.id,className:"dshBotsGroup","data-approval-id":g.id},a.default.createElement("div",{className:"dshBotsRow"},g.tool?a.default.createElement("span",{className:"dshBotsBadge"},l("approval.toolLabel",{tool:g.tool})):null,g.reason?a.default.createElement("span",{className:"dshBotsCardMeta"},l("approval.reasonLabel",{reason:g.reason})):null),a.default.createElement("div",{className:"dshBotsCardActions"},a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary",disabled:C,onClick:()=>{j(g,"allow")}},l("approval.allow")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:C,onClick:()=>{j(g,"always")}},l("approval.always")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger",disabled:C,onClick:()=>{j(g,"reject")}},l("approval.reject"))),b[g.id]?a.default.createElement("p",{className:"dshBotsError",role:"alert"},b[g.id]):null)})))))))}function Vo({store:e,api:t,runtime:s,sessions:o,ui:r,locale:n,t:l,onOpenCreate:f,onOpenSettings:p,onOpenPublish:b,onOpenMarket:S,historySlot:B,pendingMenuAction:d,onClearMenuAction:v,now:x,onCreateFromSession:j,onLinkSession:M,onOpenSession:g,notice:C}){let k=a.default.useSyncExternalStore(e.subscribe,e.getSnapshot,e.getSnapshot),h=nt(n,l),[z,H]=a.default.useState(!1),[V,U]=a.default.useState(""),G=k.bots?.value??null,Q=Array.isArray(G?.bots)?G.bots.filter($=>$&&typeof $=="object"&&typeof $.id=="string"&&$.id!==""):[],ee=at(G,Q),q=ts(Q,ee),se=G&&G.work&&typeof G.work=="object"?G.work:{},W=Array.isArray(se.approvals)?se.approvals.filter($=>$&&typeof $=="object"):[],m=k.desktop?.bindings&&typeof k.desktop.bindings=="object"?k.desktop.bindings:{},i=k.desktop?.status,y=i===void 0||i==="ready",N=k.desktop?.onboarding?.guideSeen===!1&&y,T=k.bots?.status??"idle",w=typeof k.bots?.error=="string"&&k.bots.error.trim()!==""?k.bots.error:"",L=k.catalog??{},I=Array.isArray(L.entries)?L.entries:[],E=I.filter($=>$&&$.sourceType==="enterprise"),O=I.filter($=>$&&$.sourceType==="team"),te=typeof B=="function"?B():B;a.default.useEffect(()=>{z&&W.length===0&&H(!1)},[z,W.length]);let R=a.default.useCallback(()=>{if(typeof e.refreshCatalog=="function")return e.refreshCatalog({force:!0})},[e]),P=a.default.useCallback(()=>{if(typeof e.refreshBots=="function")return e.refreshBots()},[e]),F=a.default.useCallback(async $=>{if(typeof e.answerApproval=="function")return e.answerApproval($);let ae=await s?.answerApproval?.($);return typeof e.refreshBots=="function"&&await e.refreshBots(),ae},[e,s]),Z;return q.length>0?Z=a.default.createElement("div",{className:"dshBotsGrid"},q.map($=>a.default.createElement(Oo,{key:$.id,bot:$,mainBotId:ee,status:Se($.id,se,W),binding:Io(m,$.id),hasApproval:W.some(ae=>ae.botId===$.id),runtime:s,sessions:o,ui:r,locale:n,t:h,onOpenSettings:p,onOpenPublish:b,onOpenApprovals:()=>H(!0)}))):T==="loading"||T==="idle"?Z=a.default.createElement("div",{className:"dshBotsLoading"},h("common.loading")):T==="error"?Z=a.default.createElement("div",{className:"dshBotsEmpty"},a.default.createElement("p",{className:"dshBotsError",role:"alert"},w!==""?w:h("home.loadFailed")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>{Promise.resolve(P()).catch(()=>{})}},h("common.retry"))):Z=a.default.createElement("div",{className:"dshBotsEmpty"},h("home.myBotsEmpty")),a.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"home"},a.default.createElement("header",{className:"dshBotsHeader"},a.default.createElement("div",null,a.default.createElement("h2",{className:"dshBotsTitle"},h("home.title")),a.default.createElement("p",{className:"dshBotsSubtitle"},h("home.subtitle"))),a.default.createElement("div",{className:"dshBotsRow"},a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary",onClick:()=>f?.("blank")},h("home.newBot")),a.default.createElement("button",{type:"button",className:"dshBotsBtn",onClick:()=>S?.()},h("home.market")))),typeof C=="string"&&C!==""?a.default.createElement("p",{className:"dshBotsHint",role:"status","data-bot-create-notice":!0},C):null,N?a.default.createElement(zo,{snapshot:k,store:e,runtime:s,sessions:o,t:h,error:V,onError:U}):null,!N&&V!==""?a.default.createElement("p",{className:"dshBotsError",role:"alert"},V):null,a.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"my-bots"},a.default.createElement("div",{className:"dshBotsSectionHead"},a.default.createElement("h3",{className:"dshBotsSectionTitle"},h("home.myBots"))),Z),a.default.createElement(es,{sourceType:"enterprise",title:h("home.enterpriseBots"),entries:E,catalog:L,bindings:m,onOpenCreate:f,onRetry:R,locale:n,t:h}),a.default.createElement(es,{sourceType:"team",title:h("home.teamBots"),entries:O,catalog:L,bindings:m,onOpenCreate:f,onRetry:R,locale:n,t:h}),a.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"history"},a.default.createElement("div",{className:"dshBotsSectionHead"},a.default.createElement("h3",{className:"dshBotsSectionTitle"},h("home.history"))),te??a.default.createElement(Wt,{store:e,sessions:o,runtime:s,api:t,ui:r,t:h,locale:n,now:x,onCreateFromSession:j,onLinkSession:M,onOpenSession:g})),a.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"temp-chat"},a.default.createElement("div",{className:"dshBotsRow"},a.default.createElement("button",{type:"button",className:"dshBotsBtn",onClick:()=>r?.startSession?.()},h("home.tempChat")),a.default.createElement("span",{className:"dshBotsHint"},h("home.tempHint")))),z?a.default.createElement(Go,{approvals:W,bots:q,onAnswer:F,onClose:()=>H(!1),t:h,locale:n}):null)}function os(e={}){let{store:t,api:s,runtime:o,sessions:r,ui:n,locale:l,t:f,layout:p,onOpenCreate:b,onOpenSettings:S,onOpenPublish:B,onOpenMarket:d,historySlot:v,menuActionStore:x,now:j}=e,M=a.default.useCallback(P=>{if(x&&typeof x.subscribe=="function"){let F=x.subscribe(P);return typeof F=="function"?F:()=>{}}return()=>{}},[x]),g=a.default.useCallback(()=>x&&typeof x.getSnapshot=="function"?x.getSnapshot():null,[x]),C=a.default.useSyncExternalStore(M,g,g),k=a.default.useCallback(P=>{if(t&&typeof t.subscribe=="function"){let F=t.subscribe(P);return typeof F=="function"?F:()=>{}}return()=>{}},[t]),h=a.default.useCallback(()=>{if(t&&typeof t.getSnapshot=="function")try{let P=t.getSnapshot();return P&&typeof P=="object"?P:null}catch{return null}return null},[t]),z=a.default.useSyncExternalStore(k,h,h),H=a.default.useMemo(()=>{let P=z?.bots?.value??null,F=Array.isArray(P?.bots)?P.bots.filter($=>$&&typeof $=="object"&&typeof $.id=="string"&&$.id!==""):[],Z=at(P,F);return ts(F,Z)},[z]),V=a.default.useCallback(()=>{x&&typeof x.clear=="function"&&x.clear()},[x]),U=nt(l,f),[G,Q]=a.default.useState(null),[ee,q]=a.default.useState({open:!1,mode:"blank",entry:null}),[se,W]=a.default.useState(""),m=a.default.useCallback((P,F)=>{let Z=P==="market"?"market":"blank";W(""),q({open:!0,mode:Z,entry:F??null}),typeof b=="function"&&b(Z,F)},[b]),i=a.default.useCallback(()=>{q(P=>({...P,open:!1}))},[]),y=a.default.useCallback(async(P,F)=>{if(q($=>({...$,open:!1})),F&&F.credentialsHint===!0&&W(U("create.credentialsHint")),(P&&typeof P.sessionId=="string"?P.sessionId:"")!==""){try{await ge({bot:P,ui:n,sessions:r})}catch{}return}try{p?.selectPanel?.("bots")}catch{}},[U,n,r,p]);a.default.useEffect(()=>{if(C==null)return;let P=C.sessionId;if(typeof P!="string"||P.trim()===""){V();return}let F=C.kind==="link-session"?"link-session":"create-from-session";Q({kind:F,sessionId:P,displayTitle:C.displayTitle})},[C,V]);let N=a.default.useCallback(()=>{Q(null),V()},[V]),T=a.default.useCallback((P,F,Z)=>{typeof F!="string"||F===""||Q({kind:P,sessionId:F,displayTitle:Z})},[]),w=a.default.useCallback((P,F)=>{T("create-from-session",P,F)},[T]),L=a.default.useCallback((P,F)=>{T("link-session",P,F)},[T]),I=a.default.useCallback(async P=>{if(!(typeof P!="string"||P===""))try{typeof r?.refresh=="function"&&await r.refresh(),typeof n?.openSession=="function"&&n.openSession(P,"explicit-session")}catch{}},[r,n]),E=a.default.useCallback(async P=>{if(N(),typeof P=="string"&&P!==""){try{await ge({bot:{sessionId:P},ui:n,sessions:r})}catch{}return}try{p?.selectPanel?.("bots")}catch{}},[N,n,r,p]),O=a.default.useCallback(async P=>{let F=H.find(Z=>Z.id===P);if(N(),F&&typeof F.sessionId=="string"&&F.sessionId!==""){try{await ge({bot:F,ui:n,sessions:r})}catch{}return}try{p?.selectPanel?.("bots")}catch{}},[H,N,n,r,p]),te=a.default.useCallback(()=>{if(typeof d=="function"){d();return}try{p?.selectPanel?.("bot-market")}catch{}},[p,d]),R=a.default.useCallback(()=>{},[]);return a.default.createElement(a.default.Fragment,null,a.default.createElement(Vo,{store:t,api:s,runtime:o,sessions:r,ui:n,locale:l,t:f,now:j,notice:se,onOpenCreate:m,onOpenSettings:typeof S=="function"?S:R,onOpenPublish:typeof B=="function"?B:R,onOpenMarket:te,historySlot:v,pendingMenuAction:C,onClearMenuAction:V,onCreateFromSession:w,onLinkSession:L,onOpenSession:I}),a.default.createElement(Xt,{open:ee.open,mode:ee.mode,entry:ee.entry,bots:H,catalog:z?.catalog??null,store:t,runtime:o,api:s,ui:n,t:U,onClose:i,onCreated:y}),G!==null&&G.kind==="create-from-session"?a.default.createElement(qt,{open:!0,sessionId:G.sessionId,displayTitle:G.displayTitle,bots:H,store:t,runtime:o,api:s,ui:n,locale:l,t:f,onClose:N,onDone:E}):null,G!==null&&G.kind==="link-session"?a.default.createElement(Ut,{open:!0,sessionId:G.sessionId,displayTitle:G.displayTitle,bots:H,store:t,runtime:o,api:s,locale:l,t:f,onClose:N,onDone:O}):null)}var _=xe(require("react"),1);function $o(e){if(typeof e=="string"&&e!=="")return e;try{if(e&&typeof e.getSnapshot=="function"){let t=e.getSnapshot();if(typeof t=="string"&&t!=="")return t;if(t&&typeof t.active=="string"&&t.active!=="")return t.active}}catch{}return typeof navigator<"u"&&typeof navigator.language=="string"&&navigator.language!==""?navigator.language:"en"}function lt(e,t){let s=$o(t);return(o,r)=>{if(typeof e=="function")try{let n=e(o,r);if(typeof n=="string"&&n!==""&&n!==o)return n}catch{}return ce(s,o,r)}}var _o=Object.freeze([]);function Ce(){}function Wo(){return[!1,Ce]}function is(e){if(!e||typeof e.getSnapshot!="function")return null;try{let t=e.getSnapshot();return t&&typeof t=="object"?t:null}catch{return null}}function ls(e){let t=_.default.useCallback(o=>{if(e&&typeof e.subscribe=="function"){let r=e.subscribe(o);return typeof r=="function"?r:Ce}return Ce},[e]),s=_.default.useCallback(()=>is(e),[e]);return _.default.useSyncExternalStore(t,s,s)}function qo(e,t){if(e&&typeof e.mainBotId=="string"&&e.mainBotId!=="")return e.mainBotId;if(Array.isArray(e?.mainBotIds)){let o=e.mainBotIds.find(r=>typeof r=="string"&&r!=="");if(o!==void 0)return o}let s=t.find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:void 0}function Uo(e){let t=typeof e=="string"?e.trim():"";if(t==="")return"?";let s=Array.from(t)[0];return/^[a-z]$/i.test(s)?s.toUpperCase():s}function Yo(e,t){if(t?.status==="approval")return e("status.approval");if(t?.status==="running"){let s=typeof t.tool=="string"&&t.tool!==""?t.tool:typeof t.said=="string"&&t.said!==""?t.said:"";return s===""?e("status.running"):e("status.runningDetail",{detail:s})}return e("status.idle")}function Ko(e){return e==="approval"?"dshBotsSidebarStatus dshBotsSidebarStatusApproval":e==="running"?"dshBotsSidebarStatus dshBotsSidebarStatusRunning":"dshBotsSidebarStatus dshBotsSidebarStatusIdle"}function Zo(e,t){return t==="today"?e("sidebar.today"):t==="yesterday"?e("sidebar.yesterday"):t==="week"?e("sidebar.week"):t==="earlier"?e("sidebar.earlier"):""}function Jo(e){try{let t=e?.list,s=t&&typeof t.getSnapshot=="function"?t.getSnapshot():null;if(s&&typeof s=="object"&&s.byId&&typeof s.byId=="object")return s.byId}catch{}return{}}function Xo(e){return e==null||e===!1||e===""?!1:Array.isArray(e)?e.length>0:!0}function Qo(e,t){return e&&typeof e.id=="string"&&e.id!==""?e.id:e&&typeof e.sessionId=="string"&&e.sessionId!==""?e.sessionId:`item-${t}`}function rs(e,t){return(Array.isArray(e)?e:[]).map((s,o)=>_.default.createElement(_.default.Fragment,{key:Qo(s,o)},s&&typeof s.render=="function"?s.render(t):null))}function ds({mode:e="flat",query:t="",archivedOnly:s,searchPending:o,projects:r,items:n=_o,store:l,sessions:f,ui:p,t:b,locale:S,usePanelInfo:B,now:d}){let v=_.default.useMemo(()=>lt(b,S),[b,S]),x=B?B(m=>m.activePanelId===null):!0,j=ls(l),M=e==="search",g=_.default.useMemo(()=>{let m=j?.bots?.value??null,i=Array.isArray(m?.bots)?m.bots.filter(I=>I&&typeof I=="object"&&typeof I.id=="string"&&I.id!==""):[],y=m&&m.work&&typeof m.work=="object"?m.work:{},N=Array.isArray(y.approvals)?y.approvals.filter(I=>I&&typeof I=="object"):[],T=qo(m,i),w;if(l&&typeof l.botSessionMap=="function")try{w=l.botSessionMap()}catch{w=void 0}w||(w=ue({bots:i,mappings:j?.desktop?.sessions&&typeof j.desktop.sessions=="object"?j.desktop.sessions:{}}));let L=M?De({items:n,sessionsById:Jo(f),botSessionMap:w,bots:i,mainBotId:T}):Le({items:n,botSessionMap:w,bots:i,mainBotId:T,...d===void 0?{}:{now:d}});return{work:y,approvals:N,botGroups:Array.isArray(L?.botGroups)?L.botGroups:[],history:Array.isArray(L?.history)?L.history:[]}},[j,l,e,n,f,d,M]),{work:C,approvals:k,botGroups:h,history:z}=g,H=typeof r=="function"?r(x):null,V=Xo(H),U=M&&o===!0,G=h.length===0&&z.length===0,Q=M&&!U&&G,ee=!U&&!V&&!M&&G,q=()=>{p&&typeof p.startSession=="function"&&p.startSession()},se=m=>{Promise.resolve(ge({bot:m,ui:p,sessions:f})).catch(()=>{})},W;return U?W=_.default.createElement("div",{className:"dshBotsSidebarLoading","data-bots-loading":"search"},v("common.loading")):W=_.default.createElement(_.default.Fragment,null,h.map(m=>{let i=m?.bot;if(!i||typeof i!="object")return null;let y=typeof i.id=="string"?i.id:"",N=Se(i.id,C,k),T=N?.status==="approval"||N?.status==="running"?N.status:"idle",w=Yo(v,N);return _.default.createElement("div",{className:"dshBotsSidebarGroup","data-bot-group":y,key:y},_.default.createElement("button",{type:"button",className:"dshBotsSidebarBotHead","data-bot-group-title":y,onClick:()=>se(i)},_.default.createElement("span",{className:"dshBotsAvatar dshBotsAvatarFallback dshBotsSidebarBotAvatar","aria-hidden":"true"},Uo(i.name)),_.default.createElement("span",{className:"dshBotsSidebarBotName"},typeof i.name=="string"?i.name:""),_.default.createElement("span",{className:Ko(T),"data-bot-status":T,role:"img","aria-label":w,title:w})),_.default.createElement("div",{className:"dshBotsSidebarItems"},rs(m.items,x)))}),z.length>0?_.default.createElement("div",{className:"dshBotsSidebarSection","data-bot-history":!0},_.default.createElement("div",{className:"dshBotsSidebarSectionTitle"},v("sidebar.history")),z.map((m,i)=>{let y=typeof m?.bucket=="string"?m.bucket:void 0,N=y===void 0?"":Zo(v,y);return _.default.createElement("div",{className:"dshBotsSidebarBucket","data-history-bucket":y,key:y??`history-${i}`},N!==""?_.default.createElement("div",{className:"dshBotsSidebarBucketTitle"},N):null,rs(m?.items,x))})):null,Q?_.default.createElement("div",{className:"dshBotsSidebarEmpty","data-bots-search-empty":!0},v("sidebar.searchEmpty")):null,ee?_.default.createElement("div",{className:"dshBotsSidebarEmpty","data-bots-empty":!0},v("sidebar.empty")):null),_.default.createElement("div",{className:"dshBotsSidebar","data-dsh-bots":"sidebar"},_.default.createElement("div",{className:"dshBotsSidebarTemp"},_.default.createElement("button",{type:"button",className:"dshBotsSidebarTempBtn","data-bots-temp-chat":!0,onClick:q},_.default.createElement("span",{className:"dshBotsSidebarTempIcon","aria-hidden":"true"},"+"),_.default.createElement("span",null,v("sidebar.tempChat")))),W,V?_.default.createElement("div",{className:"dshBotsSidebarSection","data-bot-workspaces":!0},_.default.createElement("div",{className:"dshBotsSidebarSectionTitle"},v("sidebar.workspaces")),H):null)}function Ro(e){let t=!1;return function(){if(!e||typeof e.refreshDesktop!="function"||t)return;let r=is(e)?.desktop?.status;if(r==="ready"||r==="loading")return;t=!0;let n;try{n=e.refreshDesktop()}catch{t=!1;return}Promise.resolve(n).catch(()=>{}).finally(()=>{t=!1})}}function ns(e){let s=(typeof e=="function"?e:Wo)();return Array.isArray(s)&&typeof s[1]=="function"?s[1]:s&&typeof s=="object"&&typeof s.setMenuOpen=="function"?s.setMenuOpen:Ce}function as({sessionId:e,isUnassigned:t,store:s}){let o=ls(s);if(typeof t=="boolean")return t;if(typeof e!="string"||e.trim()==="")return!1;try{if(s&&typeof s.botSessionMap=="function"){let r=s.botSessionMap();if(r&&typeof r.isBotSession=="function")return!r.isBotSession(e);if(r&&typeof r.botOf=="function")return r.botOf(e)===void 0}if(o!==null){let r=Array.isArray(o.bots?.value?.bots)?o.bots.value.bots:[],n=o.desktop?.sessions&&typeof o.desktop.sessions=="object"?o.desktop.sessions:{};return!ue({bots:r,mappings:n}).isBotSession(e)}}catch{}return!0}function cs({store:e,onAction:t}={}){let s=Ro(e);function o(n){let{sessionId:l,displayTitle:f,useMenuOpenState:p,t:b,locale:S}=n,B=lt(b,S),d=ns(p);return _.default.useEffect(()=>{s()},[]),as({sessionId:l,isUnassigned:n.isUnassigned,store:e})?_.default.createElement("button",{type:"button",role:"menuitem",className:"dshBotsMenuItem","data-bot-menu-item":"create-from-session",onClick:()=>{d(!1),typeof t=="function"&&t("create-from-session",{sessionId:l,displayTitle:f})}},B("sidebar.createFromSession")):null}function r(n){let{sessionId:l,displayTitle:f,useMenuOpenState:p,t:b,locale:S}=n,B=lt(b,S),d=ns(p);return _.default.useEffect(()=>{s()},[]),as({sessionId:l,isUnassigned:n.isUnassigned,store:e})?_.default.createElement("button",{type:"button",role:"menuitem",className:"dshBotsMenuItem","data-bot-menu-item":"link-session",onClick:()=>{d(!1),typeof t=="function"&&t("link-session",{sessionId:l,displayTitle:f})}},B("sidebar.linkToBot")):null}return[{id:"bot-create-from-session",order:700,component:o},{id:"bot-link-session",order:710,component:r}]}function us(){let e=null,t=new Set,s=()=>{for(let o of[...t])try{o()}catch{}};return{getSnapshot(){return e},subscribe(o){return typeof o!="function"?Ce:(t.add(o),()=>{t.delete(o)})},dispatch(o,r){typeof o!="string"||o===""||(e={kind:o,...r&&typeof r=="object"?r:{}},s())},clear(){e!==null&&(e=null,s())}}}var er=["slots","locale","sessions","uiWorkspace","layout"],ps=null,Te=null,ze=null,fs=null,ms=null,Ge=null,hs=null;function tr(){if(typeof document>"u")return()=>{};let e=document.getElementById(Ye);if(e!=null)return()=>{try{e.remove()}catch{}};let t=document.createElement("style");return t.id=Ye,t.textContent=Lt,document.head.appendChild(t),()=>{try{t.remove()}catch{}}}function sr(e){ps=e.locale,Te=e.layout??null,ze=e.uiWorkspace??null,e.effect(()=>e.locale.register(de,ke)),e.effect(()=>tr());let t=Tt(),s=Ct(),o=Nt(),r=Pt({runtime:t,feed:o,api:s,sessions:e.sessions,now:Date.now}),n=us();fs=t,ms=s,Ge=r,hs=n,e.effect(()=>(r.start(),()=>{r.stop(),Ge===r&&(Ge=null)}));let l=e.locale.bind(de),f=e.sessions,p=!1,b=!1,S=!1,B=()=>{S||!p||!b||(S=!0,queueMicrotask(()=>{try{Te&&typeof Te.selectPanel=="function"&&Te.selectPanel("bots")}catch{}}))};e.slots.inject("sidebar.panellist",()=>{let d=e.slots.register({name:"sidebar.panellist",id:"bots",order:-20,label:()=>l("nav.bots"),locale:de},it),v=e.slots.register({name:"sidebar.panellist",id:"bot-market",order:-19,label:()=>l("nav.market"),locale:de},bs);return p=!0,B(),()=>{p=!1,typeof d=="function"&&d(),typeof v=="function"&&v()}}),e.slots.inject("main",()=>{let d=e.slots.register({name:"main",key:"bots",locale:de,inject:()=>({store:r,api:s,runtime:t,sessions:f,ui:ze,t:l})},ys),v=e.slots.register({name:"main",key:"bot-market",locale:de,inject:()=>({t:l})},gs);return b=!0,B(),()=>{b=!1,typeof d=="function"&&d(),typeof v=="function"&&v()}}),e.slots.inject("sidebar.workspaces.collection",()=>{let d=e.slots.register({name:"sidebar.workspaces.collection",id:"desktop-bots-collection",locale:de,inject:()=>({store:r,sessions:f,ui:ze,t:l,locale:e.locale})},ds);return()=>{typeof d=="function"&&d()}}),e.slots.inject("sidebar.workspaces.session.menu.item",()=>{let v=cs({store:r,onAction:(x,j)=>{n.dispatch(x,j)}}).map(x=>e.slots.register({name:"sidebar.workspaces.session.menu.item",id:x.id,order:x.order,locale:de,inject:()=>({locale:e.locale})},x.component));return()=>{for(let x of v)typeof x=="function"&&x()}})}function ys(e){return Be.default.createElement(os,{...e,locale:Bs(),layout:vs(),menuActionStore:ks()})}function bs(e){return Be.default.createElement(it,{...e,variant:"market"})}function gs({t:e}){let t=typeof e=="function"?e:s=>s;return Be.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"market"},Be.default.createElement("h2",{className:"dshBotsTitle"},t("home.market")),Be.default.createElement("p",{className:"dshBotsHint"},t("home.marketPlaceholder")))}function or({children:e}){return Be.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"root"},e)}function rr(){return Ge}function nr(){return fs}function ar(){return ms}function Bs(){return ps}function vs(){return Te}function ir(){return ze}function ks(){return hs}
if (typeof module.exports.apply !== "function") {
  throw new Error("pengbao-desktop-bots client bundle is missing apply");
}
if (exports !== module.exports) { exports.apply = module.exports.apply; exports.inject = module.exports.inject; }

    return module.exports;
  }
})
