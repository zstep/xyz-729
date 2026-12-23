window.__ModuleLoader__.load({
  id: 'pengbao-desktop-bots',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";var ao=Object.create;var _t=Object.defineProperty;var io=Object.getOwnPropertyDescriptor;var lo=Object.getOwnPropertyNames;var co=Object.getPrototypeOf,uo=Object.prototype.hasOwnProperty;var fo=(t,e)=>{for(var s in e)_t(t,s,{get:e[s],enumerable:!0})},Ge=(t,e,s,o)=>{if(e&&typeof e=="object"||typeof e=="function")for(let r of lo(e))!uo.call(t,r)&&r!==s&&_t(t,r,{get:()=>e[r],enumerable:!(o=io(e,r))||o.enumerable});return t};var Pt=(t,e,s)=>(s=t!=null?ao(co(t)):{},Ge(e||!t||!t.__esModule?_t(s,"default",{value:t,enumerable:!0}):s,t)),po=t=>Ge(_t({},"__esModule",{value:!0}),t);var _r={};fo(_r,{BotHomePanel:()=>Fs,BotMarketGlyph:()=>Hs,BotMarketPlaceholder:()=>Os,BotsRoot:()=>Or,apply:()=>Hr,currentBotsApi:()=>$r,currentBotsMenuAction:()=>$s,currentBotsRuntime:()=>Gr,currentBotsStore:()=>zr,currentHostLocale:()=>zs,currentLayout:()=>Gs,currentWorkspaceUi:()=>Vr,inject:()=>Pr});module.exports=po(_r);var At=Pt(require("react"),1);var mo=new Set(["revision","live","message","send-confirmed"]),ho=300,yo=3e4;function bo(t){if(!t)return null;let e="message",s,o=[],r=!1;for(let n of t.split(/\r?\n/)){if(n===""||n.startsWith(":"))continue;let l=n.indexOf(":"),u=l===-1?n:n.slice(0,l),f=l===-1?"":n.slice(l+1);f.startsWith(" ")&&(f=f.slice(1)),u==="event"?(e=f===""?"message":f,r=!0):u==="data"?(o.push(f),r=!0):u==="id"&&(f!==""&&(s=f),r=!0)}return r?{...s!==void 0?{id:s}:{},event:e,data:o.join(`
`)}:null}function go(t){let e=typeof t=="string"?t:String(t??""),s=[],o=e,r=/\r?\n\r?\n/;for(;;){let n=r.exec(o);if(!n)break;let l=o.slice(0,n.index);o=o.slice(n.index+n[0].length);let u=bo(l);u&&s.push(u)}return{frames:s,rest:o}}function Bo(t){if(typeof t!="string")return t;if(t.trim()==="")return"";try{return JSON.parse(t)}catch{return t}}function $e({fetchImpl:t=globalThis.fetch,url:e="/api/bot/feed",onEvent:s,onStatus:o,refresh:r,pollMs:n=2e3,helloTimeoutMs:l=5e3,reconnectMs:u=1e3}={}){let f="idle",b=!0,k="sse",g=0,I=null,S=null,x=null,D=null,c=null,B=null,E=null,C={onEvent:s,onStatus:o,refresh:r},h=v=>{if(f!==v){f=v;try{C.onStatus?.(v)}catch{}}},P=(v,...F)=>{if(typeof v=="function")try{let T=v(...F);T!==null&&typeof T=="object"&&typeof T.then=="function"&&T.catch(()=>{})}catch{}},O=()=>{S!==null&&(clearTimeout(S),S=null)},L=()=>{x!==null&&(clearTimeout(x),x=null)},Y=()=>{B!==null&&(clearTimeout(B),B=null),E=null},$=()=>{D!==null&&(clearInterval(D),D=null),c!==null&&(clearInterval(c),c=null)},X=()=>{if(I!==null){try{I.abort()}catch{}I=null}},et=v=>{let F=v.event||"message",T=Bo(v.data);if(mo.has(F)){E={event:F,data:T},B===null&&(B=setTimeout(()=>{B=null;let V=E;E=null,!(b||V===null)&&P(C.onEvent,V.event,V.data)},ho));return}P(C.onEvent,F,T)},Q=()=>{b||k!=="polling"||globalThis.document?.hidden!==!0&&P(C.refresh)},ot=()=>{b||k!=="polling"||y()},K=()=>{b||(k!=="polling"&&(k="polling",h("polling")),D===null&&(D=setInterval(Q,n)),c===null&&(c=setInterval(ot,yo)))},m=()=>{O(),k==="polling"&&$(),k="sse",h("streaming")},i=()=>{b||(O(),g+=1,h("connecting"),L(),x=setTimeout(()=>{x=null,!b&&y()},u))};function y(){if(b)return;let v=++g;O(),L(),X();let F=new AbortController;I=F;let T=!1,V=!1;S=setTimeout(()=>{if(S=null,!(b||v!==g||T)){g+=1;try{F.abort()}catch{}I===F&&(I=null),K()}},l),(async()=>{try{let tt=await t(e,{method:"GET",credentials:"same-origin",cache:"no-store",headers:{accept:"text/event-stream"},signal:F.signal});if(b||v!==g)return;if(!tt||tt.ok===!1||!tt.body||typeof tt.body.getReader!="function")throw new Error("Bot feed stream is unavailable.");V=!0;let nt=tt.body.getReader(),N=new TextDecoder,z="";for(;;){let{done:Z,value:H}=await nt.read();if(b||v!==g){try{await nt.cancel()}catch{}return}if(Z)break;z+=N.decode(H,{stream:!0});let ct=go(z);z=ct.rest;for(let pt of ct.frames){if(b||v!==g)return;if(pt.event==="hello"){if(T)continue;T=!0,m();continue}et(pt)}}if(b||v!==g||k==="polling"&&!T)return;i()}catch{if(b||v!==g||F.signal.aborted&&k==="polling"||(O(),k==="polling"&&!T))return;V||T?i():K()}})().catch(()=>{})}function M(){b&&(b=!1,k="sse",O(),L(),$(),Y(),h("connecting"),y())}function j(){b=!0,g+=1,O(),L(),$(),Y(),X(),k="sse",f="stopped"}return{start:M,stop:j,status(){return f},setHandlers(v={}){C={...C,...v}}}}var Ve="/api/desktop-bots",Ft=class extends Error{constructor(e,s,o){if(typeof e=="number"){let r=e,n=typeof s=="string"?s:"";super(n),this.status=r,typeof o=="string"&&o!==""&&(this.code=o)}else super(typeof e=="string"?e:""),this.status=typeof s=="number"&&Number.isFinite(s)?s:0,typeof o=="string"&&o!==""&&(this.code=o);this.name="BotsApiError"}};function vo(t,e){let s=new URLSearchParams;for(let[r,n]of Object.entries(e??{}))n!=null&&s.append(r,String(n));let o=s.toString();return`${Ve}${t}${o===""?"":`?${o}`}`}function _e({fetchImpl:t=globalThis.fetch}={}){async function e(s,{method:o="GET",query:r,body:n}={}){if(typeof t!="function")throw new Ft("fetch is unavailable",0);let l={method:o,credentials:"same-origin",cache:"no-store"};n!==void 0&&(l.headers={"content-type":"application/json"},l.body=JSON.stringify(n));let u=await t(vo(s,r),l),f=null,b=!0;try{if(typeof u?.text=="function"){let k=await u.text();k!==""&&(f=JSON.parse(k))}else typeof u?.json=="function"&&(f=await u.json())}catch{b=!1,f=null}if(u?.ok!==!0){let k=typeof f?.error=="string"&&f.error.trim()!==""?f.error:typeof f?.message=="string"&&f.message.trim()!==""?f.message:typeof u?.statusText=="string"&&u.statusText!==""?u.statusText:"Bots API request failed.";throw new Ft(k,typeof u?.status=="number"?u.status:0,typeof f?.code=="string"?f.code:void 0)}if(!b)throw new Ft("Invalid Bots API response.",typeof u?.status=="number"?u.status:0);return f}return{health(){return e("/health")},catalog({force:s=!1,cache:o=!1}={}){return e("/catalog",{query:s?{force:"1"}:o?{cache:"1"}:void 0})},audience(){return e("/audience")},manage(s="mine"){return e("/manage",{query:{scope:s??"mine"}})},versions(s){return e("/versions",{query:{id:s}})},iconUrl(s,o){return`${Ve}/icon?id=${encodeURIComponent(s)}&version=${encodeURIComponent(o??"")}`},download({id:s,version:o}={}){return e("/download",{method:"POST",body:{id:s,...o===void 0?{}:{version:o}}})},templates(){return e("/templates")},rollback(s){return e("/rollback",{method:"POST",body:{botId:s}})},publish({template:s,meta:o}={}){return e("/publish",{method:"POST",body:{template:s,meta:o}})},withdraw({id:s,reason:o}={}){return e("/withdraw",{method:"POST",body:{id:s,...o===void 0?{}:{reason:o}}})},setStatus({id:s,status:o,reason:r}={}){return e("/status",{method:"POST",body:{id:s,status:o,...r===void 0?{}:{reason:r}}})},deleteVersion({id:s,version:o}={}){return e("/delete-version",{method:"POST",body:{id:s,version:o}})},plugins(){return e("/plugins")},sessions(){return e("/sessions")},assignSession({sessionId:s,botId:o,source:r}={}){return e("/sessions",{method:"POST",body:{sessionId:s,botId:o,source:r}})},removeSessions({sessionId:s,botId:o}={}){return e("/sessions",{method:"DELETE",query:{sessionId:s,botId:o}})},pruneSessions(s){return e("/sessions/prune",{method:"POST",body:{keep:s}})},onboarding(){return e("/onboarding")},setGuideSeen(s){return e("/onboarding",{method:"POST",body:{guideSeen:!!s}})},bindings(){return e("/bindings")},bindBot(s,o){return e("/bindings",{method:"POST",body:{botId:s,binding:o}})},unbindBot(s){return e("/bindings/unbind",{method:"POST",body:{botId:s}})}}}var Wt=class extends Error{constructor(e="bot/error",s="",o=0){super(typeof s=="string"&&s!==""?s:String(e??"bot/error")),this.name="BotRpcError",this.code=typeof e=="string"&&e!==""?e:"bot/error",this.status=typeof o=="number"&&Number.isFinite(o)?o:0}};function We({fetchImpl:t=globalThis.fetch,baseUrl:e="/api/bot"}={}){async function s(o,r={}){if(typeof t!="function")throw new Wt("bot/error","fetch is unavailable",0);let n=await t(e,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({endpoint:o,payload:r})}),l;try{l=await n?.json?.()}catch{l=void 0}if(n?.ok!==!0||l===null||typeof l!="object"||l.ok!==!0){let u=l!==null&&typeof l=="object"&&l.error!==null&&typeof l.error=="object"?l.error:{};throw new Wt(typeof u.code=="string"&&u.code!==""?u.code:"bot/error",typeof u.message=="string"?u.message:"",typeof n?.status=="number"?n.status:0)}return l.value}return{hello(){return s("hello",{})},state({avatars:o="ref"}={}){return s("state",{avatars:o})},models(){return s("models",{})},presets(){return s("presets",{})},efforts(o){return s("efforts",{ref:o})},createBot(o){return s("create-bot",o??{})},updateBot(o,r){return s("update-bot",{...r??{},id:o})},deleteBot(o){return s("delete-bot",{id:o})},exportTemplate(o){return s("bot-template-export",{botId:o})},importTemplate(o){return s("bot-template-import",o??{})},linkSession({botId:o,sessionId:r,makeCurrent:n}={}){return s("bot-link-session",{botId:o,sessionId:r,...n===void 0?{}:{makeCurrent:!!n}})},answerApproval({id:o,choice:r}={}){return s("approval-answer",{id:o,choice:r})},avatar(o){return s("avatar",{botId:o})},chat(o,r){return s("chat",{botId:o,...r===void 0?{}:{cursor:r}})}}}var bt="pengbao-desktop-bots",It={zh:{"nav.bots":"Bot","nav.market":"Bot \u5E02\u573A","common.loading":"\u6B63\u5728\u52A0\u8F7D\u2026","common.retry":"\u91CD\u8BD5","common.cancel":"\u53D6\u6D88","common.close":"\u5173\u95ED","common.confirm":"\u786E\u8BA4","common.save":"\u4FDD\u5B58","common.delete":"\u5220\u9664","common.refresh":"\u5237\u65B0","common.selected":"\u5DF2\u9009\u62E9 {count} \u9879","home.title":"\u6211\u7684 Bot","home.subtitle":"\u7BA1\u7406\u4F60\u7684 Bot\u3001\u67E5\u770B\u5DE5\u4F5C\u72B6\u6001\uFF0C\u6216\u4ECE\u5E02\u573A\u6DFB\u52A0\u65B0\u7684 Bot\u3002","home.newBot":"\u65B0\u5EFA Bot","home.market":"Bot \u5E02\u573A","home.comingSoon":"\u8BE5\u529F\u80FD\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","home.myBots":"\u6211\u7684 Bot","home.myBotsEmpty":"\u8FD8\u6CA1\u6709 Bot\uFF0C\u70B9\u51FB\u300C\u65B0\u5EFA Bot\u300D\u5F00\u59CB\u3002","home.loadFailed":"Bot \u5217\u8868\u52A0\u8F7D\u5931\u8D25\u3002","home.enterpriseBots":"\u6765\u81EA\u4F01\u4E1A\u7684 Bot","home.emptyEnterprise":"\u4F01\u4E1A\u6682\u672A\u53D1\u5E03 Bot\u3002","home.teamBots":"\u56E2\u961F\u5206\u4EAB\u7684 Bot","home.emptyTeam":"\u56E2\u961F\u6682\u672A\u5206\u4EAB Bot\u3002","home.catalogFailed":"Bot \u5E02\u573A\u76EE\u5F55\u52A0\u8F7D\u5931\u8D25\u3002","home.created":"\u5DF2\u521B\u5EFA","home.view":"\u67E5\u770B","home.create":"\u521B\u5EFA","home.publisherLabel":"\u53D1\u5E03\u8005\uFF1A{owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} \u4E2A\u6280\u80FD","home.connectorsLabel":"{count} \u4E2A\u8FDE\u63A5\u5668","home.history":"\u5386\u53F2\u5BF9\u8BDD","home.historyPlaceholder":"\u5386\u53F2\u5BF9\u8BDD\u5C06\u5728\u540E\u7EED\u7248\u672C\u663E\u793A\u3002","home.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","home.tempHint":"\u5F00\u542F\u4E00\u6BB5\u4E0D\u5C5E\u4E8E\u4EFB\u4F55 Bot \u7684\u4E34\u65F6\u5BF9\u8BDD\uFF0C\u804A\u5929\u8BB0\u5F55\u7559\u5728\u5386\u53F2\u4E2D\u3002","home.open":"\u6253\u5F00\u5BF9\u8BDD","home.settings":"\u8BBE\u7F6E","home.share":"\u5206\u4EAB","home.handleApproval":"\u5904\u7406\u5BA1\u6279","home.mainBadge":"\u4E3B\u7406","home.marketVersion":"\u5E02\u573A\u7248 v{version}","home.lastAt":"\u6700\u8FD1\u6D3B\u8DC3\uFF1A{time}","home.marketPlaceholder":"Bot \u5E02\u573A\u9875\u9762\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","status.running":"\u5DE5\u4F5C\u4E2D","status.runningDetail":"\u5DE5\u4F5C\u4E2D \xB7 {detail}","status.approval":"\u7B49\u4F60\u5BA1\u6279","status.idle":"\u7A7A\u95F2","guide.title":"\u628A\u6700\u8FD1\u7684\u5BF9\u8BDD\u5F52\u7ED9\u9E4F\u5B9D","guide.description":"\u9E4F\u5B9D\u53EF\u4EE5\u63A5\u7740\u4F60\u6700\u8FD1\u7684\u5BF9\u8BDD\u7EE7\u7EED\u5DE5\u4F5C\u3002\u52FE\u9009\u8981\u5F52\u5C5E\u7684\u5BF9\u8BDD\uFF0C\u6216\u8BA9\u5B83\u4EEC\u7559\u5728\u5386\u53F2\u4E2D\u3002","guide.assign":"\u5F52\u5230\u9E4F\u5B9D","guide.dismiss":"\u4E0D\u7528\u4E86\uFF0C\u7559\u5728\u5386\u53F2","guide.selectLabel":"\u9009\u62E9\u5BF9\u8BDD\u300C{title}\u300D","guide.none":"\u6700\u8FD1\u6CA1\u6709\u53EF\u5F52\u5C5E\u7684\u5BF9\u8BDD\u3002","guide.partialError":"\u6709 {count} \u6761\u5BF9\u8BDD\u672A\u80FD\u5F52\u5230\u9E4F\u5B9D\uFF1A{message}","guide.noMain":"\u5C1A\u672A\u521B\u5EFA\u4E3B\u7406 Bot\uFF0C\u6682\u65F6\u65E0\u6CD5\u5F52\u5C5E\u3002","guide.working":"\u6B63\u5728\u5F52\u5C5E\u2026","approval.title":"\u5F85\u5904\u7406\u5BA1\u6279","approval.allow":"\u5141\u8BB8\u4E00\u6B21","approval.always":"\u603B\u662F\u5141\u8BB8","approval.reject":"\u62D2\u7EDD","approval.toolLabel":"\u5DE5\u5177\uFF1A{tool}","approval.reasonLabel":"\u539F\u56E0\uFF1A{reason}","approval.refusedAlways":"\u8BE5\u8BF7\u6C42\u4E0D\u652F\u6301\u603B\u662F\u5141\u8BB8","approval.unknownBot":"\u672A\u77E5 Bot","sidebar.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","sidebar.history":"\u5386\u53F2\u5BF9\u8BDD","sidebar.workspaces":"\u5DE5\u4F5C\u533A","sidebar.today":"\u4ECA\u5929","sidebar.yesterday":"\u6628\u5929","sidebar.week":"\u8FD1 7 \u5929","sidebar.earlier":"\u66F4\u65E9","sidebar.empty":"\u8FD8\u6CA1\u6709\u5BF9\u8BDD\uFF0C\u70B9\u51FB\u4E0A\u65B9\u300C\u4E34\u65F6\u5BF9\u8BDD\u300D\u5F00\u59CB\u4E00\u6BB5\u65B0\u5BF9\u8BDD\u3002","sidebar.searchEmpty":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u5BF9\u8BDD\u3002","sidebar.createFromSession":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","sidebar.linkToBot":"\u5E76\u5165\u67D0\u4E2A Bot","history.title":"\u5386\u53F2\u5BF9\u8BDD","history.search":"\u641C\u7D22\u5386\u53F2\u5BF9\u8BDD","history.searchPlaceholder":"\u641C\u7D22\u5BF9\u8BDD\u5185\u5BB9\u2026","history.searchEmpty":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u5BF9\u8BDD\u3002","history.searchError":"\u641C\u7D22\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","history.searchMore":"\u7ED3\u679C\u8F83\u591A\uFF0C\u4EC5\u663E\u793A\u524D {count} \u6761\uFF0C\u8BF7\u8F93\u5165\u66F4\u7CBE\u786E\u7684\u5173\u952E\u8BCD\u3002","history.empty":"\u8FD8\u6CA1\u6709\u5386\u53F2\u5BF9\u8BDD\u3002","history.untitled":"\u672A\u547D\u540D\u5BF9\u8BDD","history.open":"\u6253\u5F00","history.createFromSession":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","history.linkToBot":"\u5E76\u5165\u67D0\u4E2A Bot","history.createTitle":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","history.linkTitle":"\u5E76\u5165\u67D0\u4E2A Bot","history.name":"\u540D\u79F0","history.role":"\u89D2\u8272","history.instructions":"\u6307\u4EE4","history.submit":"\u786E\u5B9A","history.busy":"\u5904\u7406\u4E2D\u2026","history.linked":"\u5DF2\u5E76\u5165 {name}","history.noBots":"\u8FD8\u6CA1\u6709\u53EF\u5E76\u5165\u7684 Bot\uFF0C\u8BF7\u5148\u521B\u5EFA\u4E00\u4E2A Bot\u3002","history.cancel":"\u53D6\u6D88","create.title":"\u65B0\u5EFA Bot","create.tabBlank":"\u7A7A\u767D\u521B\u5EFA","create.tabMarket":"\u4ECE\u5E02\u573A\u521B\u5EFA","create.name":"\u540D\u79F0","create.namePlaceholder":"\u8F93\u5165 Bot \u540D\u79F0","create.role":"\u89D2\u8272","create.rolePlaceholder":"\u6700\u591A 24 \u4E2A\u5B57","create.avatar":"\u5934\u50CF","create.avatarHint":"\u652F\u6301 PNG\u3001JPEG\u3001WebP\uFF0C\u5927\u5C0F\u4E0D\u8D85\u8FC7 512 KiB\u3002","create.avatarTooLarge":"\u5934\u50CF\u6587\u4EF6\u8D85\u8FC7 512 KiB\uFF0C\u8BF7\u9009\u62E9\u66F4\u5C0F\u7684\u56FE\u7247\u3002","create.avatarInvalidType":"\u4EC5\u652F\u6301 PNG\u3001JPEG\u3001WebP \u56FE\u7247\u3002","create.avatarReadFailed":"\u5934\u50CF\u8BFB\u53D6\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u56FE\u7247\u3002","create.instructions":"\u8EAB\u4EFD\u8BF4\u660E","create.instructionsPlaceholder":"\u63CF\u8FF0\u8FD9\u4E2A Bot \u7684\u8EAB\u4EFD\u548C\u804C\u8D23","create.workDir":"\u5DE5\u4F5C\u76EE\u5F55","create.pickDirectory":"\u9009\u62E9\u76EE\u5F55","create.cancel":"\u53D6\u6D88","create.submit":"\u521B\u5EFA","create.busy":"\u521B\u5EFA\u4E2D\u2026","create.tooOld":"\u5F53\u524D\u684C\u9762\u7AEF\u7248\u672C\u8FC7\u4F4E\uFF0C\u8BF7\u5347\u7EA7\u540E\u518D\u521B\u5EFA\u6B64 Bot\u3002","create.credentialsHint":"\u8FDE\u63A5\u5668\u51ED\u636E\u53EF\u5728 Bot \u8BBE\u7F6E\u67E5\u770B\uFF0C\u8FDE\u63A5\u529F\u80FD\u5C06\u5728\u540E\u7EED\u7248\u672C\u63A5\u5165\u3002","create.search":"\u641C\u7D22\u5E02\u573A Bot","create.searchPlaceholder":"\u641C\u7D22\u5E02\u573A Bot\u2026","create.allCategories":"\u5168\u90E8","create.emptyCatalog":"\u5E02\u573A\u6682\u65E0\u53EF\u7528 Bot\u3002","create.emptySearch":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684 Bot\u3002","create.viewDetail":"\u67E5\u770B\u8BE6\u60C5","create.backToList":"\u8FD4\u56DE\u5217\u8868","create.publisher":"\u53D1\u5E03\u8005\uFF1A{owner}","create.sourceEnterprise":"\u4F01\u4E1A","create.sourceTeam":"\u56E2\u961F","create.sourceTeamWithName":"\u56E2\u961F \xB7 {team}","create.versionLabel":"v{version}","create.updatedAtLabel":"\u66F4\u65B0\u65F6\u95F4\uFF1A{time}","create.skills":"\u6280\u80FD","create.skillsEmpty":"\u6682\u65E0\u6280\u80FD\u3002","create.connectors":"\u8FDE\u63A5\u5668","create.connectorsEmpty":"\u65E0\u8FDE\u63A5\u5668\u3002","create.secretsLabel":"\u51ED\u636E\uFF1A{names}","create.tasks":"\u793A\u4F8B\u4EFB\u52A1","create.tasksDefaultOff":"\u9ED8\u8BA4\u5173\u95ED","create.tasksEmpty":"\u65E0\u793A\u4F8B\u4EFB\u52A1\u3002","create.minDesktopVersion":"\u6700\u4F4E\u684C\u9762\u7AEF\u7248\u672C\uFF1A{version}","create.workdirInitCount":"\u521D\u59CB\u5316\u6587\u4EF6\uFF1A{count} \u4E2A","create.detailAfterCreate":"\u521B\u5EFA\u540E\u53EF\u5728\u8BBE\u7F6E\u67E5\u770B","create.versionUnverified":"\u65E0\u6CD5\u786E\u8BA4\u5F53\u524D\u684C\u9762\u7AEF\u7248\u672C\uFF0C\u521B\u5EFA\u65F6\u4F1A\u7531\u670D\u52A1\u7AEF\u6821\u9A8C\u6700\u4F4E\u7248\u672C\u8981\u6C42\u3002","create.botNotFound":"Bot \u5DF2\u521B\u5EFA\uFF0C\u4F46\u672A\u627E\u5230\u5B83\u7684\u5BF9\u8BDD\uFF0C\u53EF\u5728\u300C\u6211\u7684 Bot\u300D\u4E2D\u6253\u5F00\u3002","error.invalid":"\u8BF7\u6C42\u65E0\u6548\uFF0C\u8BF7\u91CD\u8BD5\u3002","error.notFound":"\u6CA1\u6709\u627E\u5230\u5BF9\u5E94\u7684\u5185\u5BB9\u3002","error.stale":"\u5185\u5BB9\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u518D\u8BD5\u4E00\u6B21\u3002","error.refused":"\u8BE5\u64CD\u4F5C\u672A\u88AB\u5141\u8BB8\u3002","error.desktopTooOld":"\u6B64 Bot \u9700\u8981\u66F4\u65B0\u7248\u672C\u7684\u9E4F\u5B9D AI \u684C\u9762\u7AEF\u3002","error.relogin":"\u8BF7\u91CD\u65B0\u767B\u5F55\u9E4F\u5B9D\u8D26\u53F7\u540E\u518D\u8BD5\u3002","error.forbidden":"\u4F60\u6CA1\u6709\u6743\u9650\u6267\u884C\u6B64\u64CD\u4F5C\u3002","error.tooLarge":"\u5185\u5BB9\u8FC7\u5927\uFF0C\u65E0\u6CD5\u4E0A\u4F20\u3002","error.unavailable":"\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","error.failed":"\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002"},en:{"nav.bots":"Bots","nav.market":"Bot Market","common.loading":"Loading\u2026","common.retry":"Retry","common.cancel":"Cancel","common.close":"Close","common.confirm":"Confirm","common.save":"Save","common.delete":"Delete","common.refresh":"Refresh","common.selected":"{count} selected","home.title":"My Bots","home.subtitle":"Manage your Bots, check what they are doing, and add new ones from the market.","home.newBot":"New Bot","home.market":"Bot Market","home.comingSoon":"This feature will be available in a later version.","home.myBots":"My Bots","home.myBotsEmpty":'No Bots yet. Click "New Bot" to get started.',"home.loadFailed":"Could not load your Bots.","home.enterpriseBots":"Bots from your organization","home.emptyEnterprise":"Your organization has not published any Bots.","home.teamBots":"Bots shared by your team","home.emptyTeam":"No Bots have been shared by your team yet.","home.catalogFailed":"Could not load the Bot catalog.","home.created":"Created","home.view":"View","home.create":"Create","home.publisherLabel":"By {owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} skills","home.connectorsLabel":"{count} connectors","home.history":"Conversation history","home.historyPlaceholder":"Conversation history will appear in a later version.","home.tempChat":"Temporary chat","home.tempHint":"Start a temporary conversation that is not linked to any Bot; it stays in History.","home.open":"Open chat","home.settings":"Settings","home.share":"Share","home.handleApproval":"Handle approvals","home.mainBadge":"Main","home.marketVersion":"Market v{version}","home.lastAt":"Last active: {time}","home.marketPlaceholder":"The Bot Market page will be available in a later version.","status.running":"Working","status.runningDetail":"Working \xB7 {detail}","status.approval":"Awaiting your approval","status.idle":"Idle","guide.title":"Bring recent chats to Pengbao","guide.description":"Pengbao can continue from your recent conversations. Select the ones to link, or leave them in History.","guide.assign":"Assign to Pengbao","guide.dismiss":"No thanks, keep in History","guide.selectLabel":'Select conversation "{title}"',"guide.none":"No recent conversations to assign.","guide.partialError":"{count} conversations could not be assigned to Pengbao: {message}","guide.noMain":"No main Bot is available yet, so nothing can be assigned.","guide.working":"Assigning\u2026","approval.title":"Pending approvals","approval.allow":"Allow once","approval.always":"Always allow","approval.reject":"Reject","approval.toolLabel":"Tool: {tool}","approval.reasonLabel":"Reason: {reason}","approval.refusedAlways":"This request cannot be always allowed","approval.unknownBot":"Unknown Bot","sidebar.tempChat":"Temporary chat","sidebar.history":"Conversation history","sidebar.workspaces":"Workspaces","sidebar.today":"Today","sidebar.yesterday":"Yesterday","sidebar.week":"Last 7 days","sidebar.earlier":"Earlier","sidebar.empty":'No conversations yet. Click "Temporary chat" above to start one.',"sidebar.searchEmpty":"No matching conversations.","sidebar.createFromSession":"Create Bot from this chat","sidebar.linkToBot":"Add to a Bot","history.title":"Conversation history","history.search":"Search conversations","history.searchPlaceholder":"Search conversation content\u2026","history.searchEmpty":"No matching conversations.","history.searchError":"Search failed. Please try again.","history.searchMore":"Too many results; showing the first {count}. Enter a more specific query.","history.empty":"No conversations in history yet.","history.untitled":"Untitled conversation","history.open":"Open","history.createFromSession":"Create Bot from this chat","history.linkToBot":"Add to a Bot","history.createTitle":"Create Bot from this chat","history.linkTitle":"Add to a Bot","history.name":"Name","history.role":"Role","history.instructions":"Instructions","history.submit":"Confirm","history.busy":"Working\u2026","history.linked":"Added to {name}","history.noBots":"No Bots available to add this chat to. Create a Bot first.","history.cancel":"Cancel","create.title":"New Bot","create.tabBlank":"Create blank","create.tabMarket":"Create from market","create.name":"Name","create.namePlaceholder":"Enter a Bot name","create.role":"Role","create.rolePlaceholder":"Up to 24 characters","create.avatar":"Avatar","create.avatarHint":"PNG, JPEG, or WebP, up to 512 KiB.","create.avatarTooLarge":"The avatar is larger than 512 KiB. Choose a smaller image.","create.avatarInvalidType":"Only PNG, JPEG, and WebP images are supported.","create.avatarReadFailed":"Could not read the avatar. Choose the image again.","create.instructions":"Identity instructions","create.instructionsPlaceholder":"Describe this Bot's identity and responsibilities","create.workDir":"Working directory","create.pickDirectory":"Choose folder","create.cancel":"Cancel","create.submit":"Create","create.busy":"Creating\u2026","create.tooOld":"This desktop version is too old. Update Pengbao AI Desktop to create this Bot.","create.credentialsHint":"Connector credentials can be viewed in Bot settings; connector support will arrive in a later version.","create.search":"Search market Bots","create.searchPlaceholder":"Search market Bots\u2026","create.allCategories":"All","create.emptyCatalog":"No Bots are available in the market yet.","create.emptySearch":"No matching Bots.","create.viewDetail":"View details","create.backToList":"Back to list","create.publisher":"By {owner}","create.sourceEnterprise":"Enterprise","create.sourceTeam":"Team","create.sourceTeamWithName":"Team \xB7 {team}","create.versionLabel":"v{version}","create.updatedAtLabel":"Updated {time}","create.skills":"Skills","create.skillsEmpty":"No skills.","create.connectors":"Connectors","create.connectorsEmpty":"No connectors.","create.secretsLabel":"Credentials: {names}","create.tasks":"Example tasks","create.tasksDefaultOff":"Off by default","create.tasksEmpty":"No example tasks.","create.minDesktopVersion":"Minimum desktop version: {version}","create.workdirInitCount":"Init files: {count}","create.detailAfterCreate":"Available in Bot settings after creation","create.versionUnverified":"Could not verify the desktop version; the server will check the minimum version requirement on creation.","create.botNotFound":"The Bot was created, but its conversation could not be found. Open it from My Bots.","error.invalid":"The request is invalid. Please retry.","error.notFound":"The requested item was not found.","error.stale":"The content has changed. Please try again.","error.refused":"This action is not allowed.","error.desktopTooOld":"This Bot requires a newer version of Pengbao AI Desktop.","error.relogin":"Sign in to your Pengbao account again and retry.","error.forbidden":"You do not have permission to do this.","error.tooLarge":"The content is too large to upload.","error.unavailable":"The service is temporarily unavailable. Please retry later.","error.failed":"The operation did not complete. Please retry."}},qe={"bot/invalid":"error.invalid","bot/not-found":"error.notFound","bot/stale":"error.stale","bot/refused":"error.refused","bot/desktop-too-old":"error.desktopTooOld"},Ue={401:"error.relogin",403:"error.forbidden",404:"error.notFound",413:"error.tooLarge",502:"error.unavailable",503:"error.unavailable"};function ko(t,e){return e==null?t:t.replace(/\{([a-zA-Z0-9_]+)\}/g,(s,o)=>{if(!Object.prototype.hasOwnProperty.call(e,o))return s;let r=e[o];return r==null?s:String(r)})}function dt(t,e,s){let o=/^zh/i.test(String(t??""))?"zh":"en",r=It[o]??It.en,n=typeof r[e]=="string"?r[e]:typeof It.en[e]=="string"?It.en[e]:e;return ko(n,s)}function qt(t,e){return typeof t=="function"?t(e):dt("en",e)}function St(t,e){if(e!==null&&typeof e=="object"){let s=typeof e.code=="string"?e.code:void 0;if(s!==void 0&&Object.prototype.hasOwnProperty.call(qe,s))return qt(t,qe[s]);if(e.name!=="BotRpcError"&&typeof e.status=="number"){let o=e.status;if(o===409)return(typeof e.serverError=="string"&&e.serverError.trim()!==""?e.serverError:typeof e.error=="string"&&e.error.trim()!==""?e.error:typeof e.message=="string"&&e.message.trim()!==""?e.message:"")||qt(t,"error.failed");if(Object.prototype.hasOwnProperty.call(Ue,o))return qt(t,Ue[o])}}return qt(t,"error.failed")}var So=["today","yesterday","week","earlier"];function ft(t){return typeof t=="string"&&t!==""?t:void 0}function se(t){if(typeof t=="string")return t===""?void 0:t;if(t!==null&&typeof t=="object"&&typeof t.botId=="string"&&t.botId!=="")return t.botId}function wo(t){let e=[],s=ft(t?.sessionId);if(s!==void 0&&e.push(s),Array.isArray(t?.parts)){for(let o of t.parts)if(typeof o=="string"&&o!=="")e.push(o);else if(o!==null&&typeof o=="object"){let r=ft(o.sessionId);r!==void 0&&e.push(r)}}return e}function gt({bots:t=[],mappings:e={}}={}){let s=new Map;if(e instanceof Map)for(let[o,r]of e){let n=ft(o),l=se(r);n!==void 0&&l!==void 0&&s.set(n,l)}else if(e!==null&&typeof e=="object")for(let[o,r]of Object.entries(e)){let n=ft(o),l=se(r);n!==void 0&&l!==void 0&&s.set(n,l)}for(let o of Array.isArray(t)?t:[]){let r=ft(o?.id);if(r!==void 0)for(let n of wo(o))s.set(n,r)}return{map:s,botOf(o){return typeof o=="string"?s.get(o):void 0},isBotSession(o){return typeof o=="string"&&s.has(o)}}}function Mt(t,e,s){if(Array.isArray(s)&&s.some(r=>r!==null&&typeof r=="object"&&r.botId===t))return{status:"approval"};let o=e!==null&&typeof e=="object"&&e.bots!==null&&typeof e.bots=="object"?e.bots[t]:void 0;if(o!=null){let r={status:"running"};return typeof o.tool=="string"&&o.tool!==""&&(r.tool=o.tool),typeof o.said=="string"&&o.said!==""&&(r.said=o.said),r}return{status:"idle"}}function Ye(t){return t!==null&&typeof t=="object"&&typeof t.botOf=="function"?e=>t.botOf(e):t instanceof Map?e=>t.get(e):t!==null&&typeof t=="object"?e=>se(t[e]):()=>{}}function xo(t,e){let s=(Array.isArray(t)?t:[]).filter(n=>n!==null&&typeof n=="object"&&ft(n.id)!==void 0),o=ft(e),r=o===void 0?-1:s.findIndex(n=>n.id===o);return r<0&&(r=s.findIndex(n=>n.isMain===!0||n.main===!0||n.role==="\u4E3B\u7406 Bot")),r<=0?s:[s[r],...s.slice(0,r),...s.slice(r+1)]}function No(t){if(typeof t=="function"){let e=t();return typeof e=="number"&&Number.isFinite(e)?e:Date.now()}return t instanceof Date?t.getTime():typeof t=="number"&&Number.isFinite(t)?t:Date.now()}function Ao(t,e){return t>=e.today?"today":t>=e.yesterday?"yesterday":t>=e.week?"week":"earlier"}function Ke(t,e){let s=[],o=new Map;for(let r of xo(t,e)){if(o.has(r.id))continue;let n={bot:r,items:[]};o.set(r.id,n),s.push(n)}return{order:s,byId:o}}function Ut({items:t,botSessionMap:e,bots:s,now:o,t:r,mainBotId:n}={}){let l=Ye(e),{order:u,byId:f}=Ke(s,n),b=No(o),k=new Date(b),g=k.getFullYear(),I=k.getMonth(),S=k.getDate(),x={today:new Date(g,I,S).getTime(),yesterday:new Date(g,I,S-1).getTime(),week:new Date(g,I,S-6).getTime()},D={today:[],yesterday:[],week:[],earlier:[]},c=[];for(let B of Array.isArray(t)?t:[])B===null||typeof B!="object"||B.blank===!0||c.push(B);c.sort((B,E)=>{let C=Number(B.updatedAt),h=Number(E.updatedAt);return(Number.isFinite(h)?h:0)-(Number.isFinite(C)?C:0)});for(let B of c){let E=l(B.id),C=E===void 0?void 0:f.get(E);if(C!==void 0){C.items.push(B);continue}let h=Number(B.updatedAt);D[Ao(Number.isFinite(h)?h:0,x)].push(B)}return{botGroups:u.filter(B=>B.items.length>0),history:So.map(B=>({bucket:B,items:D[B]})).filter(B=>B.items.length>0)}}function Yt({items:t,sessionsById:e,botSessionMap:s,bots:o,mainBotId:r}={}){let n=Ye(s),{order:l,byId:u}=Ke(o,r),f=[];for(let b of Array.isArray(t)?t:[]){if(b===null||typeof b!="object")continue;let k=ft(b.sessionId)??ft(b.id),g=k!==void 0&&b.id===void 0?{...b,id:k}:{...b},I=k===void 0?void 0:n(k),S=I===void 0?void 0:u.get(I);S!==void 0?S.items.push(g):f.push(g)}return{botGroups:l.filter(b=>b.items.length>0),history:f.length>0?[{items:f}]:[]}}async function Nt({bot:t,ui:e,sessions:s}={}){let o=ft(t?.sessionId);if(o!==void 0&&(typeof s?.refresh=="function"&&await s.refresh(),typeof e?.openSession=="function"))return e.openSession(o,"explicit-session")}function oe(t){return t instanceof Error&&t.message!==""?t.message:typeof t=="string"&&t!==""?t:t!==null&&typeof t=="object"&&typeof t.message=="string"&&t.message!==""?t.message:"Request failed."}function re(t){try{let e=t?.status?.();return typeof e=="string"?e:"idle"}catch{return"idle"}}function Co(t){return{bots:{status:"idle",value:null},catalog:{status:"idle",entries:[],categories:[],stale:!1},desktop:{status:"idle",sessions:{},onboarding:{guideSeen:!1},bindings:{},templates:[]},feedStatus:re(t)}}function Ze({runtime:t,feed:e,api:s,sessions:o,now:r=()=>Date.now()}={}){let n=Co(e),l=new Set,u=!1,f=null,b=0,k=0,g=0;function I(m){if(m!==n){n=m;for(let i of[...l])try{i()}catch{}}}function S(m){I(typeof m=="function"?m(n):m)}async function x(){let m=++b;S(i=>{let{error:y,...M}=i.bots;return{...i,bots:{...M,status:"loading"}}});try{let i=await t.state({avatars:"ref"});return m!==b||S(y=>({...y,bots:{status:"ready",value:i}})),i}catch(i){if(m!==b)return;S(y=>({...y,bots:{...y.bots,status:"error",error:oe(i)}}));return}}async function D(m={}){let i=++k;S(y=>{let{error:M,...j}=y.catalog;return{...y,catalog:{...j,status:"loading"}}});try{let y=await s.catalog({force:m?.force===!0,cache:m?.cache===!0});if(i!==k)return y;let M=y!==null&&typeof y=="object"?y.catalog:null;return S(j=>({...j,catalog:{status:"ready",entries:Array.isArray(M?.bots)?M.bots:[],categories:Array.isArray(M?.categories)?M.categories:[],stale:y?.stale===!0}})),y}catch(y){if(i!==k)return;S(M=>({...M,catalog:{...M.catalog,status:"error",error:oe(y)}}));return}}async function c(){let m=++g;S(T=>{let{error:V,...W}=T.desktop;return{...T,desktop:{...W,status:"loading"}}});let i=await Promise.allSettled([s.sessions(),s.onboarding(),s.bindings(),s.templates()]);if(m!==g)return;let[y,M,j,v]=i,F=i.filter(T=>T.status==="rejected");S(T=>{let V={...T.desktop,status:F.length>0?"error":"ready"};if(delete V.error,F.length>0&&(V.error=oe(F[0].reason)),y.status==="fulfilled"){let W=y.value?.sessions;W!==null&&typeof W=="object"&&!Array.isArray(W)&&(V.sessions=W)}if(M.status==="fulfilled"){let W=M.value,tt=typeof W?.guideSeen=="boolean"?W.guideSeen:typeof W=="boolean"?W:void 0;tt!==void 0&&(V.onboarding={...T.desktop.onboarding,guideSeen:tt})}if(j.status==="fulfilled"){let W=j.value?.bindings;W!==null&&typeof W=="object"&&!Array.isArray(W)&&(V.bindings=W)}if(v.status==="fulfilled"){let W=v.value?.templates??v.value;Array.isArray(W)&&(V.templates=W)}return{...T,desktop:V}})}async function B(){await Promise.allSettled([x(),c(),D()])}function E(m){let i=m?.sessions;i===null||typeof i!="object"||Array.isArray(i)||S(y=>({...y,desktop:{...y.desktop,sessions:i}}))}async function C(m){let i=await s.assignSession(m);return E(i),i}async function h(m){let i=await s.removeSessions(m);return E(i),i}async function P(m){let i=await s.pruneSessions(m);return E(i),i}async function O(m){let i=await s.setGuideSeen(m),y=typeof i?.guideSeen=="boolean"?i.guideSeen:!!m;return S(M=>({...M,desktop:{...M.desktop,onboarding:{...M.desktop.onboarding,guideSeen:y}}})),i}function L(m){let i=m?.bindings;i===null||typeof i!="object"||Array.isArray(i)||S(y=>({...y,desktop:{...y.desktop,bindings:i}}))}async function Y(m,i){let y=await s.bindBot(m,i);return L(y),y}async function $(m){let i=await s.unbindBot(m);return L(i),i}async function X(m){let i=await t.answerApproval(m);return await x(),i}function et(){u&&(f!==null&&clearTimeout(f),f=setTimeout(()=>{f=null,u&&x()},150))}function Q(m){typeof m!="string"||m===""||S(i=>i.feedStatus===m?i:{...i,feedStatus:m})}async function ot(){if(!u){u=!0;try{e?.start?.()}catch{}S(m=>({...m,feedStatus:re(e)})),await Promise.allSettled([x(),c(),D()])}}function K(){u=!1,f!==null&&(clearTimeout(f),f=null);try{e?.stop?.()}catch{}S(m=>({...m,feedStatus:re(e)}))}return typeof e?.setHandlers=="function"&&e.setHandlers({onEvent:()=>{et()},onStatus:m=>{Q(m)},refresh:()=>{x()}}),{getSnapshot(){return n},subscribe(m){return typeof m!="function"?()=>{}:(l.add(m),()=>{l.delete(m)})},start:ot,stop:K,refreshAll:B,refreshBots:x,refreshCatalog:D,refreshDesktop:c,assignSession:C,removeSessions:h,pruneMappings:P,setGuideSeen:O,bindBot:Y,unbindBot:$,answerApproval:X,handleFeedEvent:et,setFeedStatus:Q,botSessionMap(){let m=n.bots.value?.bots;return gt({bots:Array.isArray(m)?m:[],mappings:n.desktop.sessions})},botStatus(m){let i=n.bots.value?.work??{},y=Array.isArray(i.approvals)?i.approvals:[];return Mt(m,i,y)}}}var ne="dsh-bots-style",Je=`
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
`;var a=Pt(require("react"),1);var p=Pt(require("react"),1);var Xe=Object.freeze({ids:[],byId:{}}),To=Object.freeze({}),le=40,Qe=24,Io=250;function de(){}function es(t){if(typeof t=="string"&&t!=="")return t;try{if(t&&typeof t.getSnapshot=="function"){let e=t.getSnapshot();if(typeof e=="string"&&e!=="")return e;if(e&&typeof e.active=="string"&&e.active!=="")return e.active}}catch{}return typeof navigator<"u"&&typeof navigator.language=="string"&&navigator.language!==""?navigator.language:"en"}function ce(t,e){let s=es(e);return(o,r)=>{if(typeof t=="function")try{let n=t(o,r);if(typeof n=="string"&&n!==""&&n!==o)return n}catch{}return dt(s,o,r)}}function Mo(t){if(!t||typeof t.getSnapshot!="function")return null;try{let e=t.getSnapshot();return e&&typeof e=="object"?e:null}catch{return null}}function ss(t){let e=p.default.useCallback(o=>{if(t&&typeof t.subscribe=="function"){let r=t.subscribe(o);return typeof r=="function"?r:de}return de},[t]),s=p.default.useCallback(()=>Mo(t),[t]);return p.default.useSyncExternalStore(e,s,s)}function ae(t){if(!t||typeof t.getSnapshot!="function")return Xe;try{let e=t.getSnapshot();if(e&&typeof e=="object")return e}catch{}return Xe}function Eo(t){let e=t&&t.list,[s,o]=p.default.useState(()=>ae(e));return p.default.useEffect(()=>{if(o(ae(e)),!e||typeof e.subscribe!="function")return;let r=!0,n=()=>{if(r)try{o(ae(e))}catch{}},l;try{l=e.subscribe(n)}catch{l=void 0}return()=>{r=!1,typeof l=="function"&&l()}},[e]),s}function jo(t){if(!t||typeof t!="object")return[];if(Array.isArray(t))return t.filter(n=>n&&typeof n=="object");if(Array.isArray(t.items))return t.items.filter(n=>n&&typeof n=="object");let e=t.byId;if(!e||typeof e!="object")return[];let s=Array.isArray(t.ids)?t.ids:Object.keys(e),o=[],r=new Set;for(let n of s){if(typeof n!="string"||n===""||r.has(n))continue;let l=e[n];!l||typeof l!="object"||(r.add(n),o.push({...l,id:typeof l.id=="string"&&l.id!==""?l.id:n}))}return o}function Re(t,e=""){for(let s of["title","displayTitle","name"])if(typeof t?.[s]=="string"&&t[s].trim()!=="")return t[s].trim();return typeof e=="string"&&e!==""?e:""}function os(t,e){if(t&&typeof t.mainBotId=="string"&&t.mainBotId!=="")return t.mainBotId;if(Array.isArray(t?.mainBotIds)){let o=t.mainBotIds.find(r=>typeof r=="string"&&r!=="");if(o!==void 0)return o}let s=e.find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:null}function rs(t,e){let s=Array.isArray(t)?t:[];if(e==null)return s;let o=s.findIndex(r=>r.id===e);return o<=0?s:[s[o],...s.slice(0,o),...s.slice(o+1)]}function Lo(t,e){return!t||typeof t!="object"?!1:e!=null&&t.id===e?!0:t.isMain===!0||t.main===!0||t.role==="\u4E3B\u7406 Bot"}function Do(t){if(typeof t=="function")try{let e=t();if(typeof e=="number"&&Number.isFinite(e))return e}catch{}return t instanceof Date&&Number.isFinite(t.getTime())?t.getTime():typeof t=="number"&&Number.isFinite(t)?t:Date.now()}function Po(t,e,s){let o=Number(t);if(!Number.isFinite(o))return"";let r=Math.round((o-e)/1e3),n=Math.abs(r);try{let l=new Intl.RelativeTimeFormat(s||void 0,{numeric:"auto"});return n<45?l.format(0,"second"):n<3600?l.format(Math.round(r/60),"minute"):n<86400?l.format(Math.round(r/3600),"hour"):n<86400*30?l.format(Math.round(r/86400),"day"):n<86400*365?l.format(Math.round(r/(86400*30)),"month"):l.format(Math.round(r/(86400*365)),"year")}catch{return new Date(o).toISOString()}}function Fo(t,e){return e==="today"?t("sidebar.today"):e==="yesterday"?t("sidebar.yesterday"):e==="week"?t("sidebar.week"):e==="earlier"?t("sidebar.earlier"):""}function ts(t){let e=typeof t=="string"?t.trim():"";return Array.from(e).slice(0,le).join("")}function ie(t){return Array.from(t).length}async function ns(t){if(!t)return;let e=[];if(typeof t.refreshBots=="function")try{e.push(Promise.resolve(t.refreshBots()))}catch(s){e.push(Promise.reject(s))}if(typeof t.refreshDesktop=="function")try{e.push(Promise.resolve(t.refreshDesktop()))}catch(s){e.push(Promise.reject(s))}e.length>0&&await Promise.allSettled(e)}function as({store:t,sessions:e,runtime:s,api:o,ui:r,t:n,locale:l,now:u,onCreateFromSession:f,onLinkSession:b,onOpenSession:k}){let g=p.default.useMemo(()=>ce(n,l),[n,l]),I=es(l),S=ss(t),x=Eo(e),[D,c]=p.default.useState(""),B=D.trim(),[E,C]=p.default.useState({status:"idle",items:[],hasMore:!1,query:""});p.default.useEffect(()=>{if(B===""){C(j=>j.status==="idle"&&j.items.length===0?j:{status:"idle",items:[],hasMore:!1,query:""});return}let i=typeof AbortController=="function"?new AbortController:{signal:void 0,abort(){}};C({status:"loading",items:[],hasMore:!1,query:B});let y=!1,M=setTimeout(()=>{if(y)return;let j;try{if(typeof e?.search!="function")throw new Error("search unavailable");j=e.search(B,i.signal)}catch(v){j=Promise.reject(v)}Promise.resolve(j).then(v=>{if(y||i.signal?.aborted===!0)return;if(v!==null&&typeof v=="object"&&v.ok===!1){C({status:"error",items:[],hasMore:!1,query:B});return}let F=v!==null&&typeof v=="object"&&v.ok===!0?v.value:v,T=Array.isArray(F?.items)?F.items.filter(V=>V!==null&&typeof V=="object"):[];C({status:"ready",items:T,hasMore:F?.hasMore===!0,query:B})},()=>{y||i.signal?.aborted===!0||C({status:"error",items:[],hasMore:!1,query:B})})},Io);return()=>{y=!0,clearTimeout(M),i.abort()}},[B,e]);let h=p.default.useMemo(()=>{let i=S?.bots?.value??null,y=Array.isArray(i?.bots)?i.bots.filter(v=>v&&typeof v=="object"&&typeof v.id=="string"&&v.id!==""):[],M=os(i,y),j;if(t&&typeof t.botSessionMap=="function")try{j=t.botSessionMap()}catch{j=void 0}if(!j){let v=S?.desktop?.sessions&&typeof S.desktop.sessions=="object"?S.desktop.sessions:{};j=gt({bots:y,mappings:v})}return{bots:y,orderedBots:rs(y,M),mainBotId:M,botSessionMap:j}},[S,t]),P=p.default.useMemo(()=>jo(x),[x]),O=p.default.useMemo(()=>{let i=Ut({items:P,botSessionMap:h.botSessionMap,bots:h.bots,mainBotId:h.mainBotId,...u===void 0?{}:{now:u}});return Array.isArray(i?.history)?i.history:[]},[P,h,u]),L=x&&typeof x=="object"&&x.byId&&typeof x.byId=="object"?x.byId:To,Y=p.default.useMemo(()=>(Array.isArray(E.items)?E.items:[]).map((i,y)=>{let M=typeof i.sessionId=="string"&&i.sessionId!==""?i.sessionId:typeof i.id=="string"&&i.id!==""?i.id:`result-${y}`;return{id:M,sessionId:M,snippet:typeof i.snippet=="string"?i.snippet:"",title:Re(L[M],"")}}),[E.items,L]),$=p.default.useMemo(()=>Yt({items:Y,sessionsById:L,botSessionMap:h.botSessionMap,bots:h.bots,mainBotId:h.mainBotId}),[Y,L,h]),X=Do(u),et=B!=="",Q=et&&E.query!==B?"loading":E.status,ot=i=>{if(typeof i!="string"||i==="")return;if(typeof k=="function"){try{Promise.resolve(k(i)).catch(de)}catch{}return}if(!r||typeof r.openSession!="function")return;let y=()=>{try{r.openSession(i,"explicit-session")}catch{}};e&&typeof e.refresh=="function"?Promise.resolve().then(()=>e.refresh()).then(y,y):y()},K=(i,y,{unassigned:M})=>{let j=typeof i.id=="string"&&i.id!==""?i.id:typeof i.sessionId=="string"&&i.sessionId!==""?i.sessionId:"";if(j==="")return null;let v=y==="search",F=Re(i,"")||(v?g("history.untitled"):j),T=Number(i.updatedAt),V=Number.isFinite(T)&&!Number.isNaN(new Date(T).getTime()),W=V?Po(T,X,I):"",tt=v&&typeof i.snippet=="string"?i.snippet:"";return p.default.createElement("li",{key:j,className:"dshBotsHistoryRow",...v?{"data-bot-search-row":""}:{"data-bot-history-row":""},"data-session-id":j},p.default.createElement("div",{className:"dshBotsHistoryMain"},p.default.createElement("span",{className:"dshBotsHistoryTitle"},F),!v&&V?p.default.createElement("time",{className:"dshBotsHistoryTime",dateTime:new Date(T).toISOString()},W):null),tt!==""?p.default.createElement("p",{className:"dshBotsHistorySnippet"},tt):null,p.default.createElement("div",{className:"dshBotsHistoryActions"},p.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-bot-history-action":"open",onClick:()=>ot(j)},g("history.open")),M?p.default.createElement(p.default.Fragment,null,p.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-bot-history-action":"create",onClick:()=>{typeof f=="function"&&f(j,F)}},g("history.createFromSession")),p.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-bot-history-action":"link",onClick:()=>{typeof b=="function"&&b(j,F)}},g("history.linkToBot"))):null))},m;if(et)if(Q==="loading")m=p.default.createElement("div",{className:"dshBotsHistorySearch","data-bot-history-results":!0},p.default.createElement("div",{className:"dshBotsHistoryLoading","data-bot-history-loading":!0},g("common.loading")));else if(Q==="error")m=p.default.createElement("div",{className:"dshBotsHistorySearch","data-bot-history-results":!0},p.default.createElement("p",{className:"dshBotsError",role:"alert","data-bot-history-error":!0},g("history.searchError")));else{let i=Array.isArray($.botGroups)?$.botGroups:[],y=Array.isArray($.history)?$.history:[],M=i.length===0&&y.length===0;m=p.default.createElement("div",{className:"dshBotsHistorySearch","data-bot-history-results":!0},M?p.default.createElement("div",{className:"dshBotsHistoryEmpty","data-bot-history-search-empty":!0},g("history.searchEmpty")):p.default.createElement(p.default.Fragment,null,i.map(j=>{let v=j?.bot??{},F=typeof v.id=="string"?v.id:"",T=typeof v.name=="string"&&v.name.trim()!==""?v.name.trim():F,V=Array.isArray(j?.items)?j.items:[];return p.default.createElement("div",{className:"dshBotsHistorySearchGroup","data-search-bot-group":F,key:`bot-${F}`},p.default.createElement("div",{className:"dshBotsHistorySearchBot"},T),p.default.createElement("ul",{className:"dshBotsHistoryList"},V.map(W=>K(W,"search",{unassigned:!1}))))}),y.map((j,v)=>{let F=Array.isArray(j?.items)?j.items:[];return p.default.createElement("div",{className:"dshBotsHistorySearchGroup","data-search-history-group":!0,key:`history-${v}`},p.default.createElement("div",{className:"dshBotsHistorySearchBot"},g("sidebar.history")),p.default.createElement("ul",{className:"dshBotsHistoryList"},F.map(T=>K(T,"search",{unassigned:!0}))))})),E.hasMore?p.default.createElement("p",{className:"dshBotsHint","data-bot-history-more":!0},g("history.searchMore",{count:Y.length})):null)}else O.length===0?m=p.default.createElement("div",{className:"dshBotsHistoryBuckets","data-bot-history-list":!0},p.default.createElement("div",{className:"dshBotsHistoryEmpty","data-bot-history-empty":!0},g("history.empty"))):m=p.default.createElement("div",{className:"dshBotsHistoryBuckets","data-bot-history-list":!0},O.map((i,y)=>{let M=typeof i?.bucket=="string"?i.bucket:void 0,j=Fo(g,M),v=Array.isArray(i?.items)?i.items:[];return p.default.createElement("div",{className:"dshBotsHistoryBucket","data-history-bucket":M,key:M??`history-${y}`},j!==""?p.default.createElement("div",{className:"dshBotsHistoryBucketTitle"},j):null,p.default.createElement("ul",{className:"dshBotsHistoryList"},v.map(F=>K(F,"history",{unassigned:!0}))))}));return p.default.createElement("div",{className:"dshBotsHistory","data-dsh-bots":"history"},p.default.createElement("div",{className:"dshBotsHistorySearchRow"},p.default.createElement("input",{type:"search",className:"dshBotsHistorySearchInput","data-bot-history-search":!0,"aria-label":g("history.search"),placeholder:g("history.searchPlaceholder"),value:D,onChange:i=>c(i.target.value)})),m)}function is({open:t=!1,sessionId:e,displayTitle:s,bots:o,store:r,runtime:n,api:l,ui:u,t:f,locale:b,onClose:k,onDone:g}){let I=p.default.useMemo(()=>ce(f,b),[f,b]),[S,x]=p.default.useState(()=>ts(s)),[D,c]=p.default.useState(""),[B,E]=p.default.useState(""),[C,h]=p.default.useState(!1),[P,O]=p.default.useState(""),[L,Y]=p.default.useState(null),[$,X]=p.default.useState(null),[et,Q]=p.default.useState(!1),[ot,K]=p.default.useState(!1),m=p.default.useCallback(()=>{Y(null),X(null),Q(!1),K(!1)},[]);if(p.default.useEffect(()=>{t&&(x(ts(s)),c(""),E(""),h(!1),O(""),m())},[t,e,s,m]),!t)return null;let i=S.trim(),y=D.trim(),M=B.trim(),j=ie(i)>=1&&ie(i)<=le&&ie(y)<=Qe&&typeof e=="string"&&e!=="";function v(){C||(m(),k?.())}async function F(T){if(T&&typeof T.preventDefault=="function"&&T.preventDefault(),C||!j)return;h(!0),O("");let V=L,W=$,tt=et,nt=ot;try{if(!V){let Z=await n.createBot({name:i,role:y,instructions:M,workDir:`~/\u9E4F\u5B9D Bot/${i}`});V={id:Z.id,sessionId:Z.sessionId},Y(V)}W||(W={sessionId:(await n.linkSession({botId:V.id,sessionId:e,makeCurrent:!0})??{}).sessionId},X(W));let N=W.sessionId,z=N??V.sessionId;tt||(await l.assignSession({sessionId:z,botId:V.id,source:"history-create"}),tt=!0,Q(!0)),N!==e&&!nt&&(await l.assignSession({sessionId:e,botId:V.id,source:"history-create"}),nt=!0,K(!0)),await ns(r),m(),h(!1),typeof g=="function"&&g(N)}catch(N){h(!1),O(St(I,N))}}return p.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"history-dialog",role:"presentation"},p.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-create-from-session-title","data-bot-dialog":"create-from-session"},p.default.createElement("div",{className:"dshBotsModalHead"},p.default.createElement("h3",{id:"dsh-bots-create-from-session-title",className:"dshBotsModalTitle"},I("history.createTitle")),p.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:C,onClick:v},I("history.cancel"))),p.default.createElement("form",{className:"dshBotsModalForm",onSubmit:F},p.default.createElement("div",{className:"dshBotsModalBody"},typeof s=="string"&&s.trim()!==""?p.default.createElement("p",{className:"dshBotsHint","data-bot-dialog-session-title":!0},s.trim()):null,p.default.createElement("div",{className:"dshBotsField"},p.default.createElement("label",{htmlFor:"dsh-bots-create-name"},I("history.name")),p.default.createElement("input",{id:"dsh-bots-create-name","data-bot-field":"name",type:"text",value:S,maxLength:le,required:!0,autoFocus:!0,onChange:T=>x(T.target.value)})),p.default.createElement("div",{className:"dshBotsField"},p.default.createElement("label",{htmlFor:"dsh-bots-create-role"},I("history.role")),p.default.createElement("input",{id:"dsh-bots-create-role","data-bot-field":"role",type:"text",value:D,maxLength:Qe,onChange:T=>c(T.target.value)})),p.default.createElement("div",{className:"dshBotsField"},p.default.createElement("label",{htmlFor:"dsh-bots-create-instructions"},I("history.instructions")),p.default.createElement("textarea",{id:"dsh-bots-create-instructions","data-bot-field":"instructions",value:B,onChange:T=>E(T.target.value)})),P!==""?p.default.createElement("p",{className:"dshBotsError",role:"alert","data-bot-dialog-error":!0},P):null),p.default.createElement("div",{className:"dshBotsModalFooter"},p.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:C,onClick:v},I("history.cancel")),p.default.createElement("button",{type:"submit",className:"dshBotsBtn dshBotsBtnPrimary","data-bot-dialog-submit":!0,disabled:C||!j},I(C?"history.busy":"history.submit"))))))}function ls({open:t=!1,sessionId:e,displayTitle:s,bots:o,store:r,runtime:n,api:l,t:u,locale:f,onClose:b,onDone:k}){let g=p.default.useMemo(()=>ce(u,f),[u,f]),I=ss(r),S=Array.isArray(o)?o.filter(i=>i&&typeof i=="object"&&typeof i.id=="string"&&i.id!==""):[],x=os(I?.bots?.value??null,S),D=rs(S,x),c=D.map(i=>i.id).join("|"),[B,E]=p.default.useState(""),[C,h]=p.default.useState(!1),[P,O]=p.default.useState(""),[L,Y]=p.default.useState(""),[$,X]=p.default.useState(null);if(p.default.useEffect(()=>{t&&(h(!1),O(""),Y(""),X(null),E(i=>typeof i=="string"&&i!==""&&D.some(y=>y.id===i)?i:D.length>0?D[0].id:""))},[t,e,c]),!t)return null;let et=typeof e=="string"&&e!==""&&D.length>0&&B!=="",Q=$!==null;function ot(){C||(Y(""),X(null),b?.())}function K(){C||$===null||typeof k=="function"&&k($)}async function m(i){if(i&&typeof i.preventDefault=="function"&&i.preventDefault(),!(C||!et||Q)){h(!0),O(""),Y(""),X(null);try{let y=D.find(j=>j.id===B);await n.linkSession({botId:B,sessionId:e,makeCurrent:!1}),await l.assignSession({sessionId:e,botId:B,source:"bot-link"}),await ns(r),h(!1);let M=y&&typeof y.name=="string"&&y.name.trim()!==""?y.name.trim():B;Y(g("history.linked",{name:M})),X(B)}catch(y){h(!1),O(St(g,y))}}}return p.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"history-dialog",role:"presentation"},p.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-link-session-title","data-bot-dialog":"link-session"},p.default.createElement("div",{className:"dshBotsModalHead"},p.default.createElement("h3",{id:"dsh-bots-link-session-title",className:"dshBotsModalTitle"},g("history.linkTitle")),p.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:C,onClick:ot},g("history.cancel"))),p.default.createElement("form",{className:"dshBotsModalForm",onSubmit:m},p.default.createElement("div",{className:"dshBotsModalBody"},typeof s=="string"&&s.trim()!==""?p.default.createElement("p",{className:"dshBotsHint","data-bot-dialog-session-title":!0},s.trim()):null,D.length===0?p.default.createElement("p",{className:"dshBotsHint","data-bot-link-no-bots":!0},g("history.noBots")):p.default.createElement("div",{className:"dshBotsList",role:"radiogroup","aria-label":g("history.linkTitle")},D.map(i=>{let y=typeof i.name=="string"&&i.name.trim()!==""?i.name.trim():i.id;return p.default.createElement("label",{key:i.id,className:"dshBotsListItem dshBotsHistoryRadio","data-link-bot":i.id},p.default.createElement("input",{type:"radio",name:"dsh-bots-link-bot",value:i.id,checked:B===i.id,disabled:Q||C,onChange:()=>E(i.id)}),p.default.createElement("span",{className:"dshBotsHistoryRadioName"},y),Lo(i,x)?p.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},g("home.mainBadge")):null)})),L!==""?p.default.createElement("p",{className:"dshBotsHint",role:"status","data-bot-dialog-linked":!0},L):null,P!==""?p.default.createElement("p",{className:"dshBotsError",role:"alert","data-bot-dialog-error":!0},P):null),p.default.createElement("div",{className:"dshBotsModalFooter"},p.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:C,onClick:ot},g("history.cancel")),Q?p.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary","data-bot-dialog-confirm":!0,disabled:C,onClick:K},g("common.confirm")):p.default.createElement("button",{type:"submit",className:"dshBotsBtn dshBotsBtnPrimary","data-bot-dialog-submit":!0,disabled:C||!et},g(C?"history.busy":"history.submit"))))))}var d=Pt(require("react"),1);var Ho=512*1024,ds=Object.freeze(["image/png","image/jpeg","image/webp"]),he=40,cs=24;function G(t){return t!==null&&typeof t=="object"&&!Array.isArray(t)}function hs(){if(typeof navigator<"u"&&typeof navigator.language=="string"&&navigator.language.trim()!=="")return navigator.language.trim();let t=typeof globalThis<"u"?globalThis.window:void 0;return t&&t.navigator&&typeof t.navigator.language=="string"&&t.navigator.language.trim()!==""?t.navigator.language.trim():"en"}function Oo(t){if(typeof t=="string"&&t.trim()!=="")return t.trim();if(!G(t))return"";try{if(typeof t.getSnapshot=="function"){let e=t.getSnapshot();if(typeof e=="string"&&e.trim()!=="")return e.trim();if(G(e)&&typeof e.active=="string"&&e.active.trim()!=="")return e.active.trim()}}catch{}return typeof t.active=="string"&&t.active.trim()!==""?t.active.trim():typeof t.language=="string"&&t.language.trim()!==""?t.language.trim():""}function zo(t){if(typeof t!="function")return"";try{let e=t("create.tabBlank");return typeof e!="string"||e===""?"":e===dt("zh","create.tabBlank")?"zh-CN":e===dt("en","create.tabBlank")?"en":/[\u3400-\u9fff]/u.test(e)?"zh-CN":"en"}catch{return""}}function Go(t){let e=d.default.useCallback(o=>{if(t&&typeof t.subscribe=="function"){let r=t.subscribe(o);return typeof r=="function"?r:()=>{}}return()=>{}},[t]),s=d.default.useCallback(()=>Oo(t),[t]);return d.default.useSyncExternalStore(e,s,s)}function $o(t){return/^zh/i.test(String(t??""))}function Vo(t,e){return(s,o)=>{if(typeof t=="function")try{let r=t(s,o);if(typeof r=="string"&&r!==""&&r!==s)return r}catch{}return dt(e||hs(),s,o)}}function ue(t){return Array.from(t).length}function fe(t){return Array.from(typeof t=="string"?t:"").slice(0,he).join("")}function Kt(t){return`~/\u9E4F\u5B9D Bot/${typeof t=="string"?t.trim():""}`}function _(...t){for(let e of t)if(typeof e=="string"&&e.trim()!=="")return e.trim();return""}function us(t){if(typeof t!="string")return null;let e=t.trim();if(e==="")return null;let s=e.indexOf("+"),o=s>=0?e.slice(0,s):e,r=o.indexOf("-"),n=r>=0?o.slice(0,r):o,l=r>=0?o.slice(r+1):"",u=n.split(".");if(u.length!==3)return null;let f=[];for(let b of u){if(!/^\d+$/.test(b))return null;let k=Number(b);if(!Number.isSafeInteger(k))return null;f.push(k)}return{major:f[0],minor:f[1],patch:f[2],prerelease:l}}function _o(t,e){if(t===e)return 0;if(t==="")return 1;if(e==="")return-1;let s=t.split("."),o=e.split("."),r=Math.max(s.length,o.length);for(let n=0;n<r;n+=1){let l=s[n],u=o[n];if(l===void 0)return-1;if(u===void 0)return 1;let f=/^\d+$/.test(l),b=/^\d+$/.test(u);if(f&&b){let k=Number(l)-Number(u);if(k!==0)return k<0?-1:1}else{if(f)return-1;if(b)return 1;if(l!==u)return l<u?-1:1}}return 0}function Wo(t,e){let s=us(t),o=us(e);return s===null||o===null?!1:s.major!==o.major?s.major<o.major:s.minor!==o.minor?s.minor<o.minor:s.patch!==o.patch?s.patch<o.patch:_o(s.prerelease,o.prerelease)<0}function qo(t){if(Array.isArray(t))return t.filter(G);if(G(t)){if(Array.isArray(t.entries))return t.entries.filter(G);if(Array.isArray(t.bots))return t.bots.filter(G)}return[]}function Uo(t){return G(t)&&Array.isArray(t.categories)?t.categories:[]}function Yo(t){return typeof t=="string"?t:G(t)&&typeof t.id=="string"?t.id:""}function Ko(t,e){if(typeof t=="string")return t;if(!G(t))return"";if(typeof t.name=="string"&&t.name.trim()!=="")return t.name.trim();if(G(t.name)){let s=e?_(t.name.zh,t.name.en):_(t.name.en,t.name.zh);if(s!=="")return s}return _(t.label,t.id)}function Et(t){return G(t)?_(t.title,t.name,t.packageId,t.id):""}function pe(t,e=!0){return G(t)?e?_(t.descriptionZh,t.descriptionEn,t.description):_(t.descriptionEn,t.descriptionZh,t.description):""}function Ht(...t){for(let e of t)if(Array.isArray(e)){let s=e.filter(G);if(s.length>0)return s}return[]}function wt(t,e){let s=Number(t?.[e]);return Number.isFinite(s)&&s>0?Math.floor(s):0}function ys(t,e){if(!G(t))return{skills:[],connectors:[],tasks:[],workdirInit:[],summary:{},minDesktopVersion:"",teamName:"",updatedAt:void 0,owner:""};let s=G(t.detail)?t.detail:{},o=G(e)?e:G(t.manifest)?t.manifest:G(s.manifest)?s.manifest:{},r=G(t.summary)?t.summary:{},n=Ht(t.skills,s.skills,o.skills),l=Ht(t.connectors,s.connectors,o.connectors),u=Ht(t.tasks,t.exampleTasks,s.tasks,o.tasks),f=Ht(t.workdirInit,s.workdirInit,o.workdirInit);return{skills:n,connectors:l,tasks:u,workdirInit:f,summary:r,minDesktopVersion:_(t.minDesktopVersion,s.minDesktopVersion,o.minDesktopVersion),teamName:_(t.teamName,s.teamName,o.teamName),updatedAt:t.updatedAt??s.updatedAt??o.updatedAt,owner:_(t.owner,t.publisher,s.owner)}}function Zo(t){if(!G(t))return!1;let e=ys(t);return e.skills.length===0&&wt(e.summary,"skills")>0||e.connectors.length===0&&wt(e.summary,"connectors")>0||e.tasks.length===0&&wt(e.summary,"tasks")>0||e.workdirInit.length===0&&wt(e.summary,"workdirInit")>0}function Jo(t,e){if(t==null||t==="")return"";let s=new Date(typeof t=="number"?t:String(t));if(Number.isNaN(s.getTime()))return typeof t=="string"?t:"";try{return new Intl.DateTimeFormat(e||"en",{year:"numeric",month:"short",day:"numeric"}).format(s)}catch{return s.toISOString()}}function Xo(){if(typeof globalThis.atob=="function")return globalThis.atob.bind(globalThis);let t=typeof globalThis<"u"?globalThis.window:void 0;return t&&typeof t.atob=="function"?t.atob.bind(t):null}function fs(t){if(typeof t!="string")return null;let e=Xo(),s=typeof globalThis.TextDecoder=="function"?globalThis.TextDecoder:typeof TextDecoder=="function"?TextDecoder:null;if(e===null||s===null)return null;try{let o=e(t),r=new Uint8Array(o.length);for(let n=0;n<o.length;n+=1)r[n]=o.charCodeAt(n);return new s("utf-8",{fatal:!0}).decode(r)}catch{return null}}function Qo(t){let e=new Set;if(!G(t)||!Array.isArray(t.skills))return e;for(let s of t.skills){if(!G(s))continue;let o=_(s.name),r=_(s.path)||(o!==""?`skills/${o}/SKILL.md`:"");r!==""&&e.add(r)}return e}function Ro(t,e,s){let o=s.has(t);if(G(e)){if(typeof e.data!="string")return null;if(o&&e.encoding==="base64"){let r=fs(e.data);return r!==null?{encoding:"utf8",data:r}:{encoding:"base64",data:e.data}}return e.encoding==="utf8"||e.encoding==="base64"?{encoding:e.encoding,data:e.data}:{encoding:"base64",data:e.data}}if(typeof e!="string")return null;if(o){let r=fs(e);if(r!==null)return{encoding:"utf8",data:r}}return{encoding:"base64",data:e}}function tr(t,e){if(!G(t))return{};let s=Qo(e),o={};for(let[r,n]of Object.entries(t)){let l=Ro(r,n,s);l!==null&&(o[r]=l)}return o}function er(t){return G(t)?_(t.botId,t.bot?.id,t.created?.bot?.id):""}function sr(t){if(!G(t))return t;let e={...t};return(e.avatar===null||e.avatar===void 0)&&delete e.avatar,e.distribution!==void 0&&delete e.distribution,e}function me(){let t=new Error("The Bot service returned an invalid result.");return t.code="bot/invalid",t}function ps(t){if(typeof t=="string"&&t.trim()!=="")return t.trim();if(!G(t))return null;let e=t.desktopVersion;return typeof e=="string"&&e.trim()!==""?e.trim():G(t.value)&&typeof t.value.desktopVersion=="string"&&t.value.desktopVersion.trim()!==""?t.value.desktopVersion.trim():null}function or(t){return new Promise((e,s)=>{let o=typeof globalThis<"u"?globalThis.window:void 0,r=typeof o?.FileReader=="function"?o.FileReader:typeof FileReader=="function"?FileReader:null;if(r!==null){let n=new r;n.onload=()=>e(typeof n.result=="string"?n.result:""),n.onerror=()=>s(n.error??new Error("avatar read failed")),n.onabort=()=>s(new Error("avatar read aborted")),n.readAsDataURL(t);return}if(t&&typeof t.arrayBuffer=="function"){Promise.resolve(t.arrayBuffer()).then(n=>{let l=new Uint8Array(n),u="",f=32768;for(let g=0;g<l.length;g+=f)u+=String.fromCharCode(...l.subarray(g,g+f));let b=typeof globalThis.btoa=="function"?globalThis.btoa:void 0;if(typeof b!="function"){s(new Error("base64 unavailable"));return}let k=typeof t.type=="string"&&t.type!==""?t.type:"image/png";e(`data:${k};base64,${b(u)}`)},s);return}s(new Error("FileReader unavailable"))})}async function ms(t,{desktop:e=!1}={}){if(t){if(typeof t.refreshBots=="function")try{await t.refreshBots()}catch{}if(e&&typeof t.refreshDesktop=="function")try{await t.refreshDesktop()}catch{}}}function rr(t){return typeof t=="string"?t.trim():G(t)?_(t.path,t.directory,t.dir,t.value,t.folder):""}function bs({open:t=!1,mode:e="blank",entry:s=null,bots:o,catalog:r,store:n,runtime:l,api:u,ui:f,locale:b,t:k,onClose:g,onCreated:I}){let x=Go(b)||zo(k)||hs(),D=$o(x),c=d.default.useMemo(()=>Vo(k,x),[k,x]),B=e==="market"?"market":"blank",E=e==="market"&&G(s)?s:null,C=E!==null?fe(Et(E)):"",h=G(s)?_(s.id,s.packageId,s.title):"",[P,O]=d.default.useState(B),[L,Y]=d.default.useState(E),[$,X]=d.default.useState(C),[et,Q]=d.default.useState(""),[ot,K]=d.default.useState(""),[m,i]=d.default.useState(()=>Kt(C)),[y,M]=d.default.useState(!1),[j,v]=d.default.useState(""),[F,T]=d.default.useState(""),[V,W]=d.default.useState(""),[tt,nt]=d.default.useState("all"),[N,z]=d.default.useState(!1),[Z,H]=d.default.useState(""),[ct,pt]=d.default.useState({status:"idle",version:null}),[jt,mt]=d.default.useState({key:"",status:"idle",manifest:null}),[Vs,Qt]=d.default.useState(0),Ct=d.default.useRef(0),Se=d.default.useRef(s);Se.current=s;let we=d.default.useRef(L);we.current=L;let Lt=d.default.useRef(null),xt=d.default.useRef(null),it=d.default.useRef({key:"",status:"idle"}),Dt=d.default.useCallback(()=>{Ct.current+=1,Lt.current=null,xt.current=null,it.current={key:"",status:"idle"},X(""),Q(""),K(""),v(""),T(""),i(""),M(!1),W(""),nt("all"),z(!1),H(""),pt({status:"idle",version:null}),mt({key:"",status:"idle",manifest:null}),Qt(0),Y(null)},[]);d.default.useEffect(()=>{if(!t){Dt();return}let A=e==="market"?"market":"blank",w=Se.current,q=e==="market"&&G(w)?w:null,st=q!==null?fe(Et(q)):"";Ct.current+=1,Lt.current=null,xt.current=null,it.current={key:"",status:"idle"},O(A),Y(q),X(st),Q(""),K(""),i(Kt(st)),M(!1),v(""),T(""),W(""),nt("all"),z(!1),H(""),pt({status:"idle",version:null}),mt({key:"",status:"idle",manifest:null}),Qt(0)},[t,e,h,Dt]);let Gt=d.default.useMemo(()=>qo(r),[r]),_s=d.default.useMemo(()=>{let A=Uo(r);if(A.length>0)return A;let w=new Set,q=[];for(let st of Gt){let rt=typeof st.category=="string"?st.category.trim():"";rt===""||w.has(rt)||(w.add(rt),q.push({id:rt,name:rt}))}return q},[r,Gt]),Ws=L!==null?_(L.id,L.packageId):"",ht=L!==null?`${_(L.id,L.packageId)}@${_(L.version)}`:"",xe=L!==null&&Zo(L);if(d.default.useEffect(()=>{if(!t||P!=="market")return;if(!u||typeof u.health!="function"){pt({status:"unknown",version:null});return}let A=!1;return pt(w=>w.status==="ok"&&ps(w.version)!==null?w:{status:"loading",version:null}),Promise.resolve().then(()=>u.health()).then(w=>{if(A)return;let q=ps(w);pt(q===null?{status:"unknown",version:null}:{status:"ok",version:q})},()=>{A||pt({status:"unknown",version:null})}),()=>{A=!0}},[t,P,u]),d.default.useEffect(()=>{if(!t||P!=="market")return;let A=we.current;if(!G(A)||xe===!1||ht===""||it.current.key===ht&&it.current.status==="ready")return;let w=ht;if(!u||typeof u.download!="function"){it.current={key:w,status:"error"},mt({key:w,status:"error",manifest:null});return}let q=!1;return it.current={key:w,status:"loading"},mt({key:w,status:"loading",manifest:null}),Promise.resolve().then(()=>u.download({id:A.id,version:A.version})).then(st=>{if(q)return;let rt=G(st?.manifest)?st.manifest:null;if(rt===null){it.current={key:w,status:"error"},mt({key:w,status:"error",manifest:null});return}xt.current={key:w,dl:st},it.current={key:w,status:"ready"},mt({key:w,status:"ready",manifest:rt})},()=>{q||(it.current={key:w,status:"error"},mt({key:w,status:"error",manifest:null}))}),()=>{q=!0}},[t,P,ht,xe,u,Vs]),!t)return null;let ut=$.trim(),Ne=et.trim(),qs=ot.trim(),Rt=m.trim(),Ae=ue(ut)>=1&&ue(ut)<=he,Us=ue(Ne)<=cs,Ce=Rt!=="",Te=Ae&&Us&&Ce&&F==="",Ie=jt.key===ht&&ht!=="",Ys=Ie&&jt.status==="ready"&&G(jt.manifest)?jt.manifest:null,Ks=Ie&&jt.status==="loading",R=ys(L,Ys),Me=ct.status==="ok"?ct.version:null,Zs=ct.status==="unknown",Ee=Me!==null&&R.minDesktopVersion!==""&&Wo(Me,R.minDesktopVersion),je=L!==null&&Ae&&Ce&&!Ee,Js=!N&&(P==="blank"?Te:je);function Xs(A){X(A),H(""),y||i(Kt(A))}function Qs(A){i(A),M(!0),H("")}function Le(A){N||A===P||(O(A),H(""),T(""))}function De(){N||(Dt(),O(e==="market"?"market":"blank"),g?.())}function te(A){if(!G(A)||N)return;let w=fe(Et(A));xt.current=null,it.current={key:"",status:"idle"},mt({key:"",status:"idle",manifest:null}),Qt(q=>q+1),Y(A),X(w),i(Kt(w)),M(!1),H(""),T("")}async function Rs(){if(!(N||!f||typeof f.pickDirectory!="function"))try{let A=rr(await f.pickDirectory());A!==""&&(i(A),M(!0),H(""))}catch{}}function to(A){let w=A?.target,q=w&&w.files&&w.files.length>0?w.files[0]:null;Ct.current+=1;let st=Ct.current;if(T(""),H(""),!q){v("");return}let rt=Number(q.size);if(Number.isFinite(rt)&&rt>Ho){v(""),T(c("create.avatarTooLarge"));return}let J=typeof q.type=="string"?q.type.toLowerCase():"",yt=typeof q.name=="string"?q.name.toLowerCase():"";if(!(ds.includes(J)||J===""&&/\.(png|jpe?g|webp)$/.test(yt))){v(""),T(c("create.avatarInvalidType"));return}or(q).then(vt=>{Ct.current===st&&(typeof vt=="string"&&vt.startsWith("data:image/")?(v(vt),T("")):(v(""),T(c("create.avatarInvalidType"))))},()=>{Ct.current===st&&(v(""),T(c("create.avatarReadFailed")))})}async function eo(A){if(A&&typeof A.preventDefault=="function"&&A.preventDefault(),!N){if(P==="blank"){if(!Te)return;z(!0),H("");try{let w={name:ut,role:Ne,instructions:qs,workDir:Rt};j!==""&&(w.avatar={image:j});let q=await l.createBot(w),st=G(q)&&G(q.bot)?q.bot:q;await ms(n),z(!1),Dt();try{await I?.(st)}catch{}}catch(w){z(!1),H(St(c,w))}return}if(!(!je||L===null)){z(!0),H("");try{let w=Lt.current;if(!G(w)||w.entryKey!==ht){let J=null,yt=xt.current;if(yt&&yt.key===ht&&G(yt.dl)&&(J=yt.dl,xt.current=null),G(J)||(J=await u.download({id:L.id,version:L.version})),!G(J)||!G(J.manifest))throw me();let Bt=sr(J.manifest),vt=await l.importTemplate({manifest:Bt,files:tr(J.files,J.manifest),bot:{workDir:Rt},source:J.source}),Tt=er(vt);if(Tt==="")throw me();let $t=_(J.manifest.name);w={entryKey:ht,botId:Tt,version:_(J.manifest.version,L.version),source:G(J.source)?{...J.source}:{},generationId:_(J.generationId,J.source?.generationId),manifest:J.manifest,appliedName:$t,bot:{id:Tt,name:$t||ut}},Lt.current=w}if(w.appliedName!==ut){if(!l||typeof l.updateBot!="function")throw me();let J=await l.updateBot(w.botId,{name:ut});w.appliedName=ut,w.bot=G(J)?{...J,id:w.botId,name:ut}:{...w.bot,id:w.botId,name:ut}}await u.bindBot(w.botId,{...G(w.source)?w.source:{},generationId:w.generationId});let st=(Array.isArray(w.manifest?.connectors)?w.manifest.connectors:[]).length>0,rt={...w.bot,id:w.botId,name:w.appliedName||ut};await ms(n,{desktop:!0}),Lt.current=null,z(!1),Dt();try{await I?.(rt,{credentialsHint:st})}catch{}}catch(w){z(!1),H(St(c,w))}}}}let Pe=Gt.filter(A=>{if(tt!=="all"&&(typeof A.category=="string"?A.category:"")!==tt)return!1;let w=V.trim().toLowerCase();return w===""?!0:[Et(A),pe(A),_(A.owner,A.publisher),_(A.packageId,A.id),_(A.teamName),_(A.category)].join(" ").toLowerCase().includes(w)});function Fe(){return d.default.createElement("div",{className:"dshBotsField"},d.default.createElement("label",{htmlFor:"dsh-bots-create-name"},c("create.name")),d.default.createElement("input",{id:"dsh-bots-create-name","data-create-field":"name",type:"text",value:$,maxLength:he,placeholder:c("create.namePlaceholder"),required:!0,disabled:N,onChange:A=>Xs(A.target.value)}))}function He(){return d.default.createElement("div",{className:"dshBotsField"},d.default.createElement("label",{htmlFor:"dsh-bots-create-workdir"},c("create.workDir")),d.default.createElement("div",{className:"dshBotsRow"},d.default.createElement("input",{id:"dsh-bots-create-workdir","data-create-field":"workDir",type:"text",value:m,placeholder:"~/\u9E4F\u5B9D Bot/",disabled:N,onChange:A=>Qs(A.target.value)}),d.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-pick-dir":!0,disabled:N,onClick:()=>{Rs()}},c("create.pickDirectory"))))}function so(){return d.default.createElement("div",{"data-create-blank":!0},Fe(),d.default.createElement("div",{className:"dshBotsField"},d.default.createElement("label",{htmlFor:"dsh-bots-create-role"},c("create.role")),d.default.createElement("input",{id:"dsh-bots-create-role","data-create-field":"role",type:"text",value:et,maxLength:cs,placeholder:c("create.rolePlaceholder"),disabled:N,onChange:A=>{Q(A.target.value),H("")}})),d.default.createElement("div",{className:"dshBotsField"},d.default.createElement("label",{htmlFor:"dsh-bots-create-avatar"},c("create.avatar")),d.default.createElement("div",{className:"dshBotsRow"},j!==""?d.default.createElement("span",{className:"dshBotsAvatar"},d.default.createElement("img",{src:j,alt:""})):null,d.default.createElement("input",{id:"dsh-bots-create-avatar","data-create-field":"avatar",type:"file",accept:ds.join(","),disabled:N,onChange:to})),d.default.createElement("span",{className:"dshBotsHint"},c("create.avatarHint")),F!==""?d.default.createElement("p",{className:"dshBotsError",role:"alert","data-create-avatar-error":!0},F):null),d.default.createElement("div",{className:"dshBotsField"},d.default.createElement("label",{htmlFor:"dsh-bots-create-instructions"},c("create.instructions")),d.default.createElement("textarea",{id:"dsh-bots-create-instructions","data-create-field":"instructions",value:ot,placeholder:c("create.instructionsPlaceholder"),disabled:N,onChange:A=>{K(A.target.value),H("")}})),He())}function oo(){return d.default.createElement("div",{"data-create-market-list":!0},d.default.createElement("div",{className:"dshBotsField"},d.default.createElement("label",{htmlFor:"dsh-bots-create-search"},c("create.search")),d.default.createElement("input",{id:"dsh-bots-create-search","data-create-search":!0,type:"search",className:"dshBotsHistorySearchInput",value:V,placeholder:c("create.searchPlaceholder"),disabled:N,onChange:A=>W(A.target.value)})),d.default.createElement("div",{className:"dshBotsChips"},d.default.createElement("button",{type:"button",className:`dshBotsChip${tt==="all"?" dshBotsChipActive":""}`,"data-create-category":"all",disabled:N,onClick:()=>nt("all")},c("create.allCategories")),_s.map(A=>{let w=Yo(A);return w===""?null:d.default.createElement("button",{key:w,type:"button",className:`dshBotsChip${tt===w?" dshBotsChipActive":""}`,"data-create-category":w,disabled:N,onClick:()=>nt(w)},Ko(A,D))})),Pe.length===0?d.default.createElement("p",{className:"dshBotsHint","data-create-catalog-empty":!0},Gt.length===0?c("create.emptyCatalog"):c("create.emptySearch")):d.default.createElement("div",{className:"dshBotsGrid","data-create-catalog-list":!0},Pe.map(A=>{let w=_(A.id,A.packageId),q=Et(A)||w,st=pe(A,D),rt=_(A.owner,A.publisher),J=_(A.version),yt=[rt!==""?c("create.publisher",{owner:rt}):"",J!==""?c("create.versionLabel",{version:J}):"",A.sourceType==="team"?_(A.teamName)!==""?c("create.sourceTeamWithName",{team:_(A.teamName)}):c("create.sourceTeam"):c("create.sourceEnterprise")].filter(Boolean).join(" \xB7 ");return d.default.createElement("div",{key:w,className:"dshBotsCard","data-create-entry":w,onClick:()=>te(A)},d.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-entry-open":w,disabled:N,onClick:Bt=>{Bt.stopPropagation(),te(A)}},q),d.default.createElement("p",{className:"dshBotsCardDesc"},st),d.default.createElement("p",{className:"dshBotsCardMeta"},yt),d.default.createElement("div",{className:"dshBotsCardActions"},d.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall","data-create-entry-view":w,disabled:N,onClick:Bt=>{Bt.stopPropagation(),te(A)}},c("create.viewDetail"))))})))}function ro(){N||(xt.current=null,it.current={key:"",status:"idle"},mt({key:"",status:"idle",manifest:null}),Y(null),H(""))}function no(){let A=Et(L)||Ws,w=pe(L,D),q=R.owner,st=_(L.version),rt=Jo(R.updatedAt,x),J=c(Ks?"common.loading":"create.detailAfterCreate"),Bt=L.sourceType==="enterprise"?c("create.sourceEnterprise"):R.teamName!==""?c("create.sourceTeamWithName",{team:R.teamName}):c("create.sourceTeam"),vt=R.skills.length>0?R.skills.length:wt(R.summary,"skills"),Tt=R.connectors.length>0?R.connectors.length:wt(R.summary,"connectors"),$t=R.tasks.length>0?R.tasks.length:wt(R.summary,"tasks"),Oe=R.workdirInit.length>0?R.workdirInit.length:wt(R.summary,"workdirInit");return d.default.createElement("div",{className:"dshBotsModalBody","data-create-detail":!0},d.default.createElement("div",{className:"dshBotsRow"},d.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-back":!0,disabled:N,onClick:ro},c("create.backToList")),d.default.createElement("span",{className:"dshBotsBadge","data-create-source":!0},Bt),st!==""?d.default.createElement("span",{className:"dshBotsBadge","data-create-version":!0},c("create.versionLabel",{version:st})):null),d.default.createElement("h4",{className:"dshBotsCardTitle","data-create-detail-title":!0},A),d.default.createElement("div",{className:"dshBotsRow"},q!==""?d.default.createElement("span",{className:"dshBotsCardMeta"},c("create.publisher",{owner:q})):null,rt!==""?d.default.createElement("span",{className:"dshBotsCardMeta","data-create-updated-at":!0},d.default.createElement("time",{dateTime:String(R.updatedAt??"")},c("create.updatedAtLabel",{time:rt}))):null),w!==""?d.default.createElement("p",{className:"dshBotsCardDesc"},w):null,d.default.createElement("div",{className:"dshBotsRow"},R.minDesktopVersion!==""?d.default.createElement("span",{className:"dshBotsCardMeta","data-create-min-version":R.minDesktopVersion},c("create.minDesktopVersion",{version:R.minDesktopVersion})):null,d.default.createElement("span",{className:"dshBotsCardMeta","data-create-workdir-init":String(Oe)},c("create.workdirInitCount",{count:Oe}))),Zs?d.default.createElement("p",{className:"dshBotsHint",role:"status","data-create-version-unverified":!0},c("create.versionUnverified")):null,d.default.createElement("div",{className:"dshBotsGroup","data-create-skills":!0},d.default.createElement("div",{className:"dshBotsGroupTitle"},c("create.skills")," \xB7 ",c("home.skillsLabel",{count:vt})),R.skills.length>0?d.default.createElement("ul",{className:"dshBotsList"},R.skills.map((at,kt)=>{let lt=_(at.name,at.title)||`#${kt+1}`,ee=_(at.description);return d.default.createElement("li",{key:`${lt}-${kt}`,className:"dshBotsListItem","data-create-skill":lt},d.default.createElement("span",null,lt),ee!==""?d.default.createElement("span",{className:"dshBotsCardMeta"},ee):null)})):vt===0?d.default.createElement("p",{className:"dshBotsHint"},c("create.skillsEmpty")):d.default.createElement("p",{className:"dshBotsHint","data-create-placeholder":"skills"},J)),d.default.createElement("div",{className:"dshBotsGroup","data-create-connectors":!0},d.default.createElement("div",{className:"dshBotsGroupTitle"},c("create.connectors")," \xB7 ",c("home.connectorsLabel",{count:Tt})),R.connectors.length>0?d.default.createElement("ul",{className:"dshBotsList"},R.connectors.map((at,kt)=>{let lt=_(at.name,at.id)||`#${kt+1}`,ze=Ht(at.requiredSecrets).map(Vt=>_(Vt.name,Vt.label)).filter(Vt=>Vt!=="");return d.default.createElement("li",{key:`${lt}-${kt}`,className:"dshBotsListItem","data-create-connector":_(at.id,lt)},d.default.createElement("span",null,lt),ze.length>0?d.default.createElement("span",{className:"dshBotsCardMeta","data-create-secrets":!0},c("create.secretsLabel",{names:ze.join(", ")})):null)})):Tt===0?d.default.createElement("p",{className:"dshBotsHint"},c("create.connectorsEmpty")):d.default.createElement("p",{className:"dshBotsHint","data-create-placeholder":"connectors"},J)),d.default.createElement("div",{className:"dshBotsGroup","data-create-tasks":!0},d.default.createElement("div",{className:"dshBotsGroupTitle"},c("create.tasks")),R.tasks.length>0?d.default.createElement("ul",{className:"dshBotsList"},R.tasks.map((at,kt)=>{let lt=_(at.title,at.name,at.key)||`#${kt+1}`;return d.default.createElement("li",{key:`${_(at.key)||lt}-${kt}`,className:"dshBotsListItem","data-create-task":_(at.key)||lt},d.default.createElement("span",null,lt),d.default.createElement("span",{className:"dshBotsBadge","data-create-task-off":!0},c("create.tasksDefaultOff")))})):$t>0?d.default.createElement("p",{className:"dshBotsHint","data-create-placeholder":"tasks"},J):d.default.createElement("p",{className:"dshBotsHint"},c("create.tasksEmpty"))),Fe(),He(),Ee?d.default.createElement("p",{className:"dshBotsError",role:"alert","data-create-too-old":!0},c("create.tooOld")):null)}return d.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"create-wizard",role:"presentation"},d.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-create-title","data-bot-dialog":"create"},d.default.createElement("div",{className:"dshBotsModalHead"},d.default.createElement("h3",{id:"dsh-bots-create-title",className:"dshBotsModalTitle"},c("create.title")),d.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-close":!0,disabled:N,onClick:De},c("common.close"))),d.default.createElement("div",{className:"dshBotsChips",role:"tablist","aria-label":c("create.title")},d.default.createElement("button",{type:"button",role:"tab","aria-selected":P==="blank",className:`dshBotsChip${P==="blank"?" dshBotsChipActive":""}`,"data-create-tab":"blank",disabled:N,onClick:()=>Le("blank")},c("create.tabBlank")),d.default.createElement("button",{type:"button",role:"tab","aria-selected":P==="market",className:`dshBotsChip${P==="market"?" dshBotsChipActive":""}`,"data-create-tab":"market",disabled:N,onClick:()=>Le("market")},c("create.tabMarket"))),d.default.createElement("form",{className:"dshBotsModalForm",onSubmit:eo,noValidate:!0},d.default.createElement("div",{className:"dshBotsModalBody"},P==="blank"?so():L!==null?no():oo(),Z!==""?d.default.createElement("p",{className:"dshBotsError",role:"alert","data-create-error":!0},Z):null),d.default.createElement("div",{className:"dshBotsModalFooter"},d.default.createElement("button",{type:"button",className:"dshBotsBtn","data-create-cancel":!0,disabled:N,onClick:De},c("create.cancel")),d.default.createElement("button",{type:"submit",className:"dshBotsBtn dshBotsBtnPrimary","data-create-submit":!0,disabled:N||!Js},c(N?"create.busy":"create.submit"))))))}var gs=Object.freeze({ids:[],byId:{}});function be(t){let e=a.default.useCallback(o=>{if(t&&typeof t.subscribe=="function"){let r=t.subscribe(o);return typeof r=="function"?r:()=>{}}return()=>{}},[t]),s=a.default.useCallback(()=>{try{let o=t&&typeof t.getSnapshot=="function"?t.getSnapshot():null;if(typeof o=="string")return o;if(o&&typeof o=="object"&&typeof o.active=="string")return o.active}catch{}return null},[t]);return a.default.useSyncExternalStore(e,s,s)}function ge(t,e){let s=be(t);return a.default.useCallback((o,r)=>{if(typeof e=="function")try{let n=e(o,r);if(typeof n=="string"&&n!==""&&n!==o)return n}catch{}return dt(s,o,r)},[e,s])}function Zt(t,e){return typeof e=="string"&&e.trim()!==""?e:St(t,e)}function ye(t){if(!t||typeof t.getSnapshot!="function")return gs;try{let e=t.getSnapshot();if(e&&typeof e=="object")return e}catch{}return gs}function nr(t){let e=t&&t.list,[s,o]=a.default.useState(()=>ye(e));return a.default.useEffect(()=>{if(o(ye(e)),!e||typeof e.subscribe!="function")return;let r=!0,n=()=>{if(r)try{o(ye(e))}catch{}},l;try{l=e.subscribe(n)}catch{l=void 0}return()=>{r=!1,typeof l=="function"&&l()}},[e]),s}function ar(t){if(!t||typeof t!="object")return[];if(Array.isArray(t))return t.filter(n=>n&&typeof n=="object");if(Array.isArray(t.items))return t.items.filter(n=>n&&typeof n=="object");let e=t.byId;if(!e||typeof e!="object")return[];let s=Array.isArray(t.ids)?t.ids:Object.keys(e),o=[],r=new Set;for(let n of s){if(typeof n!="string"||n===""||r.has(n))continue;let l=e[n];!l||typeof l!="object"||(r.add(n),o.push({...l,id:typeof l.id=="string"&&l.id!==""?l.id:n}))}return o}function ir(t){for(let e of["title","displayTitle","name"])if(typeof t?.[e]=="string"&&t[e].trim()!=="")return t[e].trim();return typeof t?.id=="string"?t.id:""}function Bs(t){let e=Number(t?.updatedAt);return Number.isFinite(e)?e:0}function lr(t,e){return typeof e!="string"||e===""?!0:t&&typeof t.botOf=="function"?t.botOf(e)!==void 0:t&&t.map instanceof Map?t.map.has(e):!1}function Be(t,e){if(t&&typeof t.mainBotId=="string"&&t.mainBotId!=="")return t.mainBotId;if(Array.isArray(t?.mainBotIds)){let o=t.mainBotIds.find(r=>typeof r=="string"&&r!=="");if(o!==void 0)return o}let s=(Array.isArray(e)?e:[]).find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:null}function ks(t,e){let s=Array.isArray(t)?t:[];if(e==null)return s;let o=s.findIndex(r=>r.id===e);return o<=0?s:[s[o],...s.slice(0,o),...s.slice(o+1)]}function dr(t,e){if(!t||typeof t!="object"||typeof e!="string")return null;let s=t[e];return s&&typeof s=="object"?s:null}function cr(t,e){let s=e&&typeof e.id=="string"?e.id.trim():"",o=e&&typeof e.sessionId=="string"&&e.sessionId.trim()!==""?e.sessionId.trim():"",r=e;if(s!==""){try{let n=t&&typeof t.getSnapshot=="function"?t.getSnapshot():null,u=(n&&n.bots&&n.bots.value&&Array.isArray(n.bots.value.bots)?n.bots.value.bots:[]).find(f=>f&&typeof f=="object"&&f.id===s);u&&(r=u,o===""&&typeof u.sessionId=="string"&&u.sessionId.trim()!==""&&(o=u.sessionId.trim()))}catch{}if(o==="")try{let n=t&&typeof t.botSessionMap=="function"?t.botSessionMap():null,l=n instanceof Map?n:n&&n.map instanceof Map?n.map:null;if(l){for(let[u,f]of l.entries())if(f===s&&typeof u=="string"&&u.trim()!==""){o=u.trim();break}}}catch{}}return{bot:r,sessionId:o}}function ur(t,e){return!t||typeof t!="object"||typeof e!="string"||e===""?!1:Object.values(t).some(s=>s!==null&&typeof s=="object"&&s.packageId===e)}function Ss(t){if(typeof t=="string"&&t.trim()!=="")return t.startsWith("data:")?t:`data:image/png;base64,${t}`;if(t&&typeof t=="object"){for(let e of["dataUrl","dataURL","url","src"])if(typeof t[e]=="string"&&t[e]!=="")return t[e].startsWith("data:")?t[e]:`data:image/png;base64,${t[e]}`;for(let e of["base64","data"])if(typeof t[e]=="string"&&t[e]!=="")return`data:${typeof t.mime=="string"&&t.mime!==""?t.mime:typeof t.contentType=="string"&&t.contentType!==""?t.contentType:"image/png"};base64,${t[e]}`;if(t.avatar&&typeof t.avatar=="object")return Ss(t.avatar)}return null}function fr(t){let e=typeof t=="string"?t.trim():"";if(e==="")return"?";let s=Array.from(e)[0];return/^[a-z]$/i.test(s)?s.toUpperCase():s}function pr(t,e){if(t==null||t==="")return"";let s=t instanceof Date?t:new Date(typeof t=="number"?t:String(t));if(Number.isNaN(s.getTime()))return typeof t=="string"?t:"";try{return new Intl.DateTimeFormat(/^zh/i.test(String(e??""))?"zh-CN":"en",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(s)}catch{return s.toISOString()}}function mr(t,e){if(e?.status==="approval")return t("status.approval");if(e?.status==="running"){let s=typeof e.tool=="string"&&e.tool!==""?e.tool:typeof e.said=="string"&&e.said!==""?e.said:"";return s===""?t("status.running"):t("status.runningDetail",{detail:s})}return t("status.idle")}function hr(t){return t?.status==="approval"?"dshBotsStatus dshBotsStatusApproval":t?.status==="running"?"dshBotsStatus dshBotsStatusRunning":"dshBotsStatus dshBotsStatusIdle"}function yr(t,e){return/^zh/i.test(String(e??""))?typeof t.descriptionZh=="string"&&t.descriptionZh.trim()!==""?t.descriptionZh:typeof t.descriptionEn=="string"?t.descriptionEn:"":typeof t.descriptionEn=="string"&&t.descriptionEn.trim()!==""?t.descriptionEn:typeof t.descriptionZh=="string"?t.descriptionZh:""}function ve({size:t=18,active:e=!1,variant:s="bot",className:o}){let r=["dshBotsNavIcon",e?"dshBotsNavIconActive":"",typeof o=="string"?o:""].filter(Boolean).join(" "),n=s==="market";return a.default.createElement("svg",{className:r,width:t,height:t,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:e?2:1.7,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",focusable:"false","data-variant":n?"market":"bot"},n?a.default.createElement(a.default.Fragment,null,a.default.createElement("path",{d:"M4.5 9.5 5.8 6a2 2 0 0 1 1.9-1.3h8.6A2 2 0 0 1 18.2 6l1.3 3.5"}),a.default.createElement("rect",{x:"4",y:"9.5",width:"16",height:"9.5",rx:"3"}),a.default.createElement("circle",{cx:"9",cy:"14",r:"1",fill:"currentColor",stroke:"none"}),a.default.createElement("circle",{cx:"15",cy:"14",r:"1",fill:"currentColor",stroke:"none"}),a.default.createElement("path",{d:"M9.5 16.8h5"})):a.default.createElement(a.default.Fragment,null,a.default.createElement("rect",{x:"4",y:"8",width:"16",height:"11",rx:"3.5"}),a.default.createElement("path",{d:"M12 8V4.5"}),a.default.createElement("circle",{cx:"12",cy:"3.4",r:"1"}),a.default.createElement("circle",{cx:"9",cy:"13",r:"1",fill:"currentColor",stroke:"none"}),a.default.createElement("circle",{cx:"15",cy:"13",r:"1",fill:"currentColor",stroke:"none"}),a.default.createElement("path",{d:"M9.5 16.2h5"})))}function br({bot:t,runtime:e}){let s=t&&t.avatar&&typeof t.avatar=="object"&&typeof t.avatar.ref=="string"?t.avatar.ref:"",[o,r]=a.default.useState(null);return a.default.useEffect(()=>{if(s===""||!e||typeof e.avatar!="function"){r(null);return}let n=!1;return r(null),Promise.resolve().then(()=>e.avatar(t.id)).then(l=>{n||r(Ss(l))}).catch(()=>{n||r(null)}),()=>{n=!0}},[s,t?.id,e]),typeof o=="string"&&o!==""?a.default.createElement("span",{className:"dshBotsAvatar"},a.default.createElement("img",{src:o,alt:""})):a.default.createElement("span",{className:"dshBotsAvatar dshBotsAvatarFallback"},a.default.createElement("span",{"aria-hidden":"true"},fr(t?.name)))}function gr({bot:t,mainBotId:e,status:s,binding:o,hasApproval:r,runtime:n,sessions:l,ui:u,locale:f,t:b,onOpenSettings:k,onOpenPublish:g,onOpenApprovals:I}){let S=be(f),x=e!=null&&t.id===e,D=typeof t.preview=="string"&&t.preview.trim()!==""?t.preview.trim():"",c=t.lastAt!==void 0&&t.lastAt!==null?pr(t.lastAt,S):"";async function B(){try{await Nt({bot:t,ui:u,sessions:l})}catch{}}return a.default.createElement("div",{className:`dshBotsCard${x?" dshBotsCardMain":""}`,"data-bot-card":t.id,"data-main-bot":x?"true":void 0},a.default.createElement("div",{className:"dshBotsCardHead"},a.default.createElement(br,{bot:t,runtime:n}),a.default.createElement("div",null,a.default.createElement("div",{className:"dshBotsRow"},a.default.createElement("h4",{className:"dshBotsCardTitle"},typeof t.name=="string"&&t.name.trim()!==""?t.name:t.id),x?a.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},b("home.mainBadge")):null,a.default.createElement("span",{className:hr(s),"data-bot-status":s?.status??"idle"},mr(b,s))),typeof t.role=="string"&&t.role.trim()!==""?a.default.createElement("p",{className:"dshBotsCardMeta"},t.role):null,o!==null?a.default.createElement("div",{className:"dshBotsRow"},a.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeSource"},b("home.marketVersion",{version:typeof o.version=="string"?o.version:""}))):null)),D!==""?a.default.createElement("p",{className:"dshBotsCardDesc"},D):null,c!==""?a.default.createElement("p",{className:"dshBotsCardMeta"},b("home.lastAt",{time:c})):null,a.default.createElement("div",{className:"dshBotsCardActions"},a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall",onClick:()=>{B()}},b("home.open")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>k?.(t)},b("home.settings")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>g?.(t)},b("home.share")),r?a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger",onClick:()=>I?.()},b("home.handleApproval")):null))}function Br({entry:t,created:e,active:s,onOpenCreate:o,t:r}){let n=typeof t.title=="string"&&t.title.trim()!==""?t.title:typeof t.packageId=="string"&&t.packageId!==""?t.packageId:t.id,l=typeof t.owner=="string"?t.owner:"",u=typeof t.version=="string"?t.version:"",f=Number.isFinite(Number(t.summary?.skills))?Number(t.summary.skills):0,b=Number.isFinite(Number(t.summary?.connectors))?Number(t.summary.connectors):0,k=yr(t,s),g=[r("home.publisherLabel",{owner:l}),r("home.versionLabel",{version:u}),r("home.skillsLabel",{count:f}),r("home.connectorsLabel",{count:b})].join(" \xB7 ");return a.default.createElement("div",{className:"dshBotsCard","data-catalog-card":t.id??t.packageId},a.default.createElement("div",{className:"dshBotsRow"},a.default.createElement("h4",{className:"dshBotsCardTitle"},n),e?a.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},r("home.created")):null),a.default.createElement("p",{className:"dshBotsCardDesc"},k),a.default.createElement("p",{className:"dshBotsCardMeta"},g),a.default.createElement("div",{className:"dshBotsCardActions"},a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>o?.("market",t)},r("home.view")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall",onClick:()=>o?.("market",t)},r("home.create"))))}function vs({sourceType:t,title:e,entries:s,catalog:o,bindings:r,onOpenCreate:n,onRetry:l,locale:u,t:f}){let b=be(u),k=o?.status??"idle",g=typeof o?.error=="string"&&o.error.trim()!==""?o.error:"",I=Array.isArray(s)?s:[],S;return I.length>0?S=a.default.createElement("div",{className:"dshBotsGrid"},I.map(x=>a.default.createElement(Br,{key:x.id??x.packageId,entry:x,created:ur(r,x.packageId),active:b,onOpenCreate:n,t:f}))):k==="loading"||k==="idle"?S=a.default.createElement("div",{className:"dshBotsLoading"},f("common.loading")):k==="error"?S=a.default.createElement("div",{className:"dshBotsEmpty"},a.default.createElement("p",{className:"dshBotsError",role:"alert"},g!==""?g:f("home.catalogFailed")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>{Promise.resolve(l?.()).catch(()=>{})}},f("common.retry"))):S=a.default.createElement("div",{className:"dshBotsEmpty"},f(t==="enterprise"?"home.emptyEnterprise":"home.emptyTeam")),a.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":t},a.default.createElement("div",{className:"dshBotsSectionHead"},a.default.createElement("h3",{className:"dshBotsSectionTitle"},e)),S)}function vr({snapshot:t,store:e,runtime:s,sessions:o,t:r,error:n,onError:l}){let u=nr(o),[f,b]=a.default.useState(()=>new Set),[k,g]=a.default.useState(!1),I=Array.isArray(t.bots?.value?.bots)?t.bots.value.bots:[],S=Be(t.bots?.value??null,I),x=a.default.useMemo(()=>typeof e.botSessionMap=="function"?e.botSessionMap():gt({bots:I,mappings:t.desktop?.sessions??{}}),[e,t.bots?.value,t.desktop?.sessions]),D=a.default.useMemo(()=>ar(u).filter(h=>h&&h.blank!==!0&&typeof h.id=="string"&&h.id!==""&&!lr(x,h.id)).sort((h,P)=>Bs(P)-Bs(h)).slice(0,5),[u,x]),c=D.filter(h=>f.has(h.id)).map(h=>h.id);function B(h){b(P=>{let O=new Set(P);return O.has(h)?O.delete(h):O.add(h),O})}async function E(){if(k||S===null||c.length===0)return;g(!0),l?.("");let h=0,P="";for(let O of c)try{await s.linkSession({botId:S,sessionId:O,makeCurrent:!1}),await e.assignSession({sessionId:O,botId:S,source:"guide"})}catch(L){h+=1,P=Zt(r,L)}try{await e.setGuideSeen(!0)}catch(O){h===0&&(h=1,P=Zt(r,O))}g(!1),h>0?l?.(r("guide.partialError",{count:h,message:P})):b(new Set)}async function C(){if(!k){g(!0),l?.("");try{await e.setGuideSeen(!0)}catch(h){l?.(Zt(r,h))}g(!1)}}return a.default.createElement("section",{className:"dshBotsCard","data-dsh-bots":"guide","aria-label":r("guide.title")},a.default.createElement("h3",{className:"dshBotsCardTitle"},r("guide.title")),a.default.createElement("p",{className:"dshBotsCardDesc"},r("guide.description")),S===null?a.default.createElement("p",{className:"dshBotsHint"},r("guide.noMain")):null,D.length===0?a.default.createElement("p",{className:"dshBotsHint"},r("guide.none")):a.default.createElement("ul",{className:"dshBotsList"},D.map(h=>{let P=ir(h);return a.default.createElement("li",{key:h.id},a.default.createElement("label",{className:"dshBotsListItem"},a.default.createElement("input",{type:"checkbox",checked:f.has(h.id),onChange:()=>B(h.id),"aria-label":r("guide.selectLabel",{title:P})}),a.default.createElement("span",null,P)))})),typeof n=="string"&&n!==""?a.default.createElement("p",{className:"dshBotsError",role:"alert"},n):null,a.default.createElement("div",{className:"dshBotsCardActions"},a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary",disabled:k||S===null||c.length===0,onClick:()=>{E()}},r(k?"guide.working":"guide.assign")),a.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:k,onClick:()=>{C()}},r("guide.dismiss"))))}function kr({approvals:t,bots:e,onAnswer:s,onClose:o,t:r,locale:n}){let l=ge(n,r),[u,f]=a.default.useState(null),[b,k]=a.default.useState({}),g=Array.isArray(t)?t.filter(c=>c&&typeof c=="object"&&typeof c.id=="string"&&c.id!==""):[],I=Array.isArray(e)?e:[],S=[],x=new Map;for(let c of g){let B=typeof c.botId=="string"?c.botId:"",E=x.get(B);if(E===void 0){let C=I.find(h=>h&&h.id===B);E={botId:B,name:C&&typeof C.name=="string"&&C.name.trim()!==""?C.name:l("approval.unknownBot"),items:[]},x.set(B,E),S.push(E)}E.items.push(c)}async function D(c,B){if(u===null){f({id:c.id,choice:B}),k(E=>{if(E[c.id]===void 0)return E;let C={...E};return delete C[c.id],C});try{await s?.({id:c.id,choice:B})}catch(E){let C=E&&typeof E=="object"&&E.code==="bot/refused"?l("approval.refusedAlways"):Zt(l,E);k(h=>({...h,[c.id]:C}))}finally{f(null)}}}return a.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"approvals",role:"presentation"},a.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-approvals-title"},a.default.createElement("div",{className:"dshBotsModalHead"},a.default.createElement("h3",{id:"dsh-bots-approvals-title",className:"dshBotsModalTitle"},l("approval.title")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>o?.()},l("common.close"))),a.default.createElement("div",{className:"dshBotsModalBody"},S.map(c=>a.default.createElement("div",{key:c.botId!==""?c.botId:"unknown",className:"dshBotsGroup"},a.default.createElement("div",{className:"dshBotsGroupTitle"},c.name),a.default.createElement("ul",{className:"dshBotsList"},c.items.map(B=>{let E=u!==null&&u.id===B.id;return a.default.createElement("li",{key:B.id,className:"dshBotsGroup","data-approval-id":B.id},a.default.createElement("div",{className:"dshBotsRow"},B.tool?a.default.createElement("span",{className:"dshBotsBadge"},l("approval.toolLabel",{tool:B.tool})):null,B.reason?a.default.createElement("span",{className:"dshBotsCardMeta"},l("approval.reasonLabel",{reason:B.reason})):null),a.default.createElement("div",{className:"dshBotsCardActions"},a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary",disabled:E,onClick:()=>{D(B,"allow")}},l("approval.allow")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:E,onClick:()=>{D(B,"always")}},l("approval.always")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger",disabled:E,onClick:()=>{D(B,"reject")}},l("approval.reject"))),b[B.id]?a.default.createElement("p",{className:"dshBotsError",role:"alert"},b[B.id]):null)})))))))}function Sr({store:t,api:e,runtime:s,sessions:o,ui:r,locale:n,t:l,onOpenCreate:u,onOpenSettings:f,onOpenPublish:b,onOpenMarket:k,historySlot:g,pendingMenuAction:I,onClearMenuAction:S,now:x,onCreateFromSession:D,onLinkSession:c,onOpenSession:B,notice:E}){let C=a.default.useSyncExternalStore(t.subscribe,t.getSnapshot,t.getSnapshot),h=ge(n,l),[P,O]=a.default.useState(!1),[L,Y]=a.default.useState(""),$=C.bots?.value??null,X=Array.isArray($?.bots)?$.bots.filter(H=>H&&typeof H=="object"&&typeof H.id=="string"&&H.id!==""):[],et=Be($,X),Q=ks(X,et),ot=$&&$.work&&typeof $.work=="object"?$.work:{},K=Array.isArray(ot.approvals)?ot.approvals.filter(H=>H&&typeof H=="object"):[],m=C.desktop?.bindings&&typeof C.desktop.bindings=="object"?C.desktop.bindings:{},i=C.desktop?.status,y=i===void 0||i==="ready",M=C.desktop?.onboarding?.guideSeen===!1&&y,j=C.bots?.status??"idle",v=typeof C.bots?.error=="string"&&C.bots.error.trim()!==""?C.bots.error:"",F=C.catalog??{},T=Array.isArray(F.entries)?F.entries:[],V=T.filter(H=>H&&H.sourceType==="enterprise"),W=T.filter(H=>H&&H.sourceType==="team"),tt=typeof g=="function"?g():g;a.default.useEffect(()=>{P&&K.length===0&&O(!1)},[P,K.length]);let nt=a.default.useCallback(()=>{if(typeof t.refreshCatalog=="function")return t.refreshCatalog({force:!0})},[t]),N=a.default.useCallback(()=>{if(typeof t.refreshBots=="function")return t.refreshBots()},[t]),z=a.default.useCallback(async H=>{if(typeof t.answerApproval=="function")return t.answerApproval(H);let ct=await s?.answerApproval?.(H);return typeof t.refreshBots=="function"&&await t.refreshBots(),ct},[t,s]),Z;return Q.length>0?Z=a.default.createElement("div",{className:"dshBotsGrid"},Q.map(H=>a.default.createElement(gr,{key:H.id,bot:H,mainBotId:et,status:Mt(H.id,ot,K),binding:dr(m,H.id),hasApproval:K.some(ct=>ct.botId===H.id),runtime:s,sessions:o,ui:r,locale:n,t:h,onOpenSettings:f,onOpenPublish:b,onOpenApprovals:()=>O(!0)}))):j==="loading"||j==="idle"?Z=a.default.createElement("div",{className:"dshBotsLoading"},h("common.loading")):j==="error"?Z=a.default.createElement("div",{className:"dshBotsEmpty"},a.default.createElement("p",{className:"dshBotsError",role:"alert"},v!==""?v:h("home.loadFailed")),a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>{Promise.resolve(N()).catch(()=>{})}},h("common.retry"))):Z=a.default.createElement("div",{className:"dshBotsEmpty"},h("home.myBotsEmpty")),a.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"home"},a.default.createElement("header",{className:"dshBotsHeader"},a.default.createElement("div",null,a.default.createElement("h2",{className:"dshBotsTitle"},h("home.title")),a.default.createElement("p",{className:"dshBotsSubtitle"},h("home.subtitle"))),a.default.createElement("div",{className:"dshBotsRow"},a.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary",onClick:()=>u?.("blank")},h("home.newBot")),a.default.createElement("button",{type:"button",className:"dshBotsBtn",onClick:()=>k?.()},h("home.market")))),typeof E=="string"&&E!==""?a.default.createElement("p",{className:"dshBotsHint",role:"status","data-bot-create-notice":!0},E):null,M?a.default.createElement(vr,{snapshot:C,store:t,runtime:s,sessions:o,t:h,error:L,onError:Y}):null,!M&&L!==""?a.default.createElement("p",{className:"dshBotsError",role:"alert"},L):null,a.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"my-bots"},a.default.createElement("div",{className:"dshBotsSectionHead"},a.default.createElement("h3",{className:"dshBotsSectionTitle"},h("home.myBots"))),Z),a.default.createElement(vs,{sourceType:"enterprise",title:h("home.enterpriseBots"),entries:V,catalog:F,bindings:m,onOpenCreate:u,onRetry:nt,locale:n,t:h}),a.default.createElement(vs,{sourceType:"team",title:h("home.teamBots"),entries:W,catalog:F,bindings:m,onOpenCreate:u,onRetry:nt,locale:n,t:h}),a.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"history"},a.default.createElement("div",{className:"dshBotsSectionHead"},a.default.createElement("h3",{className:"dshBotsSectionTitle"},h("home.history"))),tt??a.default.createElement(as,{store:t,sessions:o,runtime:s,api:e,ui:r,t:h,locale:n,now:x,onCreateFromSession:D,onLinkSession:c,onOpenSession:B})),a.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"temp-chat"},a.default.createElement("div",{className:"dshBotsRow"},a.default.createElement("button",{type:"button",className:"dshBotsBtn",onClick:()=>r?.startSession?.()},h("home.tempChat")),a.default.createElement("span",{className:"dshBotsHint"},h("home.tempHint")))),P?a.default.createElement(kr,{approvals:K,bots:Q,onAnswer:z,onClose:()=>O(!1),t:h,locale:n}):null)}function ws(t={}){let{store:e,api:s,runtime:o,sessions:r,ui:n,locale:l,t:u,layout:f,onOpenCreate:b,onOpenSettings:k,onOpenPublish:g,onOpenMarket:I,historySlot:S,menuActionStore:x,now:D}=t,c=a.default.useCallback(N=>{if(x&&typeof x.subscribe=="function"){let z=x.subscribe(N);return typeof z=="function"?z:()=>{}}return()=>{}},[x]),B=a.default.useCallback(()=>x&&typeof x.getSnapshot=="function"?x.getSnapshot():null,[x]),E=a.default.useSyncExternalStore(c,B,B),C=a.default.useCallback(N=>{if(e&&typeof e.subscribe=="function"){let z=e.subscribe(N);return typeof z=="function"?z:()=>{}}return()=>{}},[e]),h=a.default.useCallback(()=>{if(e&&typeof e.getSnapshot=="function")try{let N=e.getSnapshot();return N&&typeof N=="object"?N:null}catch{return null}return null},[e]),P=a.default.useSyncExternalStore(C,h,h),O=a.default.useMemo(()=>{let N=P?.bots?.value??null,z=Array.isArray(N?.bots)?N.bots.filter(H=>H&&typeof H=="object"&&typeof H.id=="string"&&H.id!==""):[],Z=Be(N,z);return ks(z,Z)},[P]),L=a.default.useCallback(()=>{x&&typeof x.clear=="function"&&x.clear()},[x]),Y=ge(l,u),[$,X]=a.default.useState(null),[et,Q]=a.default.useState({open:!1,mode:"blank",entry:null}),[ot,K]=a.default.useState(""),m=a.default.useCallback((N,z)=>{let Z=N==="market"?"market":"blank";K(""),Q({open:!0,mode:Z,entry:z??null}),typeof b=="function"&&b(Z,z)},[b]),i=a.default.useCallback(()=>{Q(N=>({...N,open:!1}))},[]),y=a.default.useCallback(async(N,z)=>{Q(H=>({...H,open:!1})),z&&z.credentialsHint===!0&&K(Y("create.credentialsHint"));let Z=cr(e,N);if(Z.sessionId!==""){try{await Nt({bot:{...Z.bot&&typeof Z.bot=="object"?Z.bot:{},sessionId:Z.sessionId},ui:n,sessions:r})}catch{K(Y("create.botNotFound"))}return}K(Y("create.botNotFound"));try{f?.selectPanel?.("bots")}catch{}},[Y,e,n,r,f]);a.default.useEffect(()=>{if(E==null)return;let N=E.sessionId;if(typeof N!="string"||N.trim()===""){L();return}let z=E.kind==="link-session"?"link-session":"create-from-session";X({kind:z,sessionId:N,displayTitle:E.displayTitle})},[E,L]);let M=a.default.useCallback(()=>{X(null),L()},[L]),j=a.default.useCallback((N,z,Z)=>{typeof z!="string"||z===""||X({kind:N,sessionId:z,displayTitle:Z})},[]),v=a.default.useCallback((N,z)=>{j("create-from-session",N,z)},[j]),F=a.default.useCallback((N,z)=>{j("link-session",N,z)},[j]),T=a.default.useCallback(async N=>{if(!(typeof N!="string"||N===""))try{typeof r?.refresh=="function"&&await r.refresh(),typeof n?.openSession=="function"&&n.openSession(N,"explicit-session")}catch{}},[r,n]),V=a.default.useCallback(async N=>{if(M(),typeof N=="string"&&N!==""){try{await Nt({bot:{sessionId:N},ui:n,sessions:r})}catch{}return}try{f?.selectPanel?.("bots")}catch{}},[M,n,r,f]),W=a.default.useCallback(async N=>{let z=O.find(Z=>Z.id===N);if(M(),z&&typeof z.sessionId=="string"&&z.sessionId!==""){try{await Nt({bot:z,ui:n,sessions:r})}catch{}return}try{f?.selectPanel?.("bots")}catch{}},[O,M,n,r,f]),tt=a.default.useCallback(()=>{if(typeof I=="function"){I();return}try{f?.selectPanel?.("bot-market")}catch{}},[f,I]),nt=a.default.useCallback(()=>{},[]);return a.default.createElement(a.default.Fragment,null,a.default.createElement(Sr,{store:e,api:s,runtime:o,sessions:r,ui:n,locale:l,t:u,now:D,notice:ot,onOpenCreate:m,onOpenSettings:typeof k=="function"?k:nt,onOpenPublish:typeof g=="function"?g:nt,onOpenMarket:tt,historySlot:S,pendingMenuAction:E,onClearMenuAction:L,onCreateFromSession:v,onLinkSession:F,onOpenSession:T}),a.default.createElement(bs,{open:et.open,mode:et.mode,entry:et.entry,bots:O,catalog:P?.catalog??null,store:e,runtime:o,api:s,ui:n,locale:l,t:Y,onClose:i,onCreated:y}),$!==null&&$.kind==="create-from-session"?a.default.createElement(is,{open:!0,sessionId:$.sessionId,displayTitle:$.displayTitle,bots:O,store:e,runtime:o,api:s,ui:n,locale:l,t:u,onClose:M,onDone:V}):null,$!==null&&$.kind==="link-session"?a.default.createElement(ls,{open:!0,sessionId:$.sessionId,displayTitle:$.displayTitle,bots:O,store:e,runtime:o,api:s,locale:l,t:u,onClose:M,onDone:W}):null)}var U=Pt(require("react"),1);function wr(t){if(typeof t=="string"&&t!=="")return t;try{if(t&&typeof t.getSnapshot=="function"){let e=t.getSnapshot();if(typeof e=="string"&&e!=="")return e;if(e&&typeof e.active=="string"&&e.active!=="")return e.active}}catch{}return typeof navigator<"u"&&typeof navigator.language=="string"&&navigator.language!==""?navigator.language:"en"}function ke(t,e){let s=wr(e);return(o,r)=>{if(typeof t=="function")try{let n=t(o,r);if(typeof n=="string"&&n!==""&&n!==o)return n}catch{}return dt(s,o,r)}}var xr=Object.freeze([]);function Ot(){}function Nr(){return[!1,Ot]}function Cs(t){if(!t||typeof t.getSnapshot!="function")return null;try{let e=t.getSnapshot();return e&&typeof e=="object"?e:null}catch{return null}}function Ts(t){let e=U.default.useCallback(o=>{if(t&&typeof t.subscribe=="function"){let r=t.subscribe(o);return typeof r=="function"?r:Ot}return Ot},[t]),s=U.default.useCallback(()=>Cs(t),[t]);return U.default.useSyncExternalStore(e,s,s)}function Ar(t,e){if(t&&typeof t.mainBotId=="string"&&t.mainBotId!=="")return t.mainBotId;if(Array.isArray(t?.mainBotIds)){let o=t.mainBotIds.find(r=>typeof r=="string"&&r!=="");if(o!==void 0)return o}let s=e.find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:void 0}function Cr(t){let e=typeof t=="string"?t.trim():"";if(e==="")return"?";let s=Array.from(e)[0];return/^[a-z]$/i.test(s)?s.toUpperCase():s}function Tr(t,e){if(e?.status==="approval")return t("status.approval");if(e?.status==="running"){let s=typeof e.tool=="string"&&e.tool!==""?e.tool:typeof e.said=="string"&&e.said!==""?e.said:"";return s===""?t("status.running"):t("status.runningDetail",{detail:s})}return t("status.idle")}function Ir(t){return t==="approval"?"dshBotsSidebarStatus dshBotsSidebarStatusApproval":t==="running"?"dshBotsSidebarStatus dshBotsSidebarStatusRunning":"dshBotsSidebarStatus dshBotsSidebarStatusIdle"}function Mr(t,e){return e==="today"?t("sidebar.today"):e==="yesterday"?t("sidebar.yesterday"):e==="week"?t("sidebar.week"):e==="earlier"?t("sidebar.earlier"):""}function Er(t){try{let e=t?.list,s=e&&typeof e.getSnapshot=="function"?e.getSnapshot():null;if(s&&typeof s=="object"&&s.byId&&typeof s.byId=="object")return s.byId}catch{}return{}}function jr(t){return t==null||t===!1||t===""?!1:Array.isArray(t)?t.length>0:!0}function Lr(t,e){return t&&typeof t.id=="string"&&t.id!==""?t.id:t&&typeof t.sessionId=="string"&&t.sessionId!==""?t.sessionId:`item-${e}`}function xs(t,e){return(Array.isArray(t)?t:[]).map((s,o)=>U.default.createElement(U.default.Fragment,{key:Lr(s,o)},s&&typeof s.render=="function"?s.render(e):null))}function Is({mode:t="flat",query:e="",archivedOnly:s,searchPending:o,projects:r,items:n=xr,store:l,sessions:u,ui:f,t:b,locale:k,usePanelInfo:g,now:I}){let S=U.default.useMemo(()=>ke(b,k),[b,k]),x=g?g(m=>m.activePanelId===null):!0,D=Ts(l),c=t==="search",B=U.default.useMemo(()=>{let m=D?.bots?.value??null,i=Array.isArray(m?.bots)?m.bots.filter(T=>T&&typeof T=="object"&&typeof T.id=="string"&&T.id!==""):[],y=m&&m.work&&typeof m.work=="object"?m.work:{},M=Array.isArray(y.approvals)?y.approvals.filter(T=>T&&typeof T=="object"):[],j=Ar(m,i),v;if(l&&typeof l.botSessionMap=="function")try{v=l.botSessionMap()}catch{v=void 0}v||(v=gt({bots:i,mappings:D?.desktop?.sessions&&typeof D.desktop.sessions=="object"?D.desktop.sessions:{}}));let F=c?Yt({items:n,sessionsById:Er(u),botSessionMap:v,bots:i,mainBotId:j}):Ut({items:n,botSessionMap:v,bots:i,mainBotId:j,...I===void 0?{}:{now:I}});return{work:y,approvals:M,botGroups:Array.isArray(F?.botGroups)?F.botGroups:[],history:Array.isArray(F?.history)?F.history:[]}},[D,l,t,n,u,I,c]),{work:E,approvals:C,botGroups:h,history:P}=B,O=typeof r=="function"?r(x):null,L=jr(O),Y=c&&o===!0,$=h.length===0&&P.length===0,X=c&&!Y&&$,et=!Y&&!L&&!c&&$,Q=()=>{f&&typeof f.startSession=="function"&&f.startSession()},ot=m=>{Promise.resolve(Nt({bot:m,ui:f,sessions:u})).catch(()=>{})},K;return Y?K=U.default.createElement("div",{className:"dshBotsSidebarLoading","data-bots-loading":"search"},S("common.loading")):K=U.default.createElement(U.default.Fragment,null,h.map(m=>{let i=m?.bot;if(!i||typeof i!="object")return null;let y=typeof i.id=="string"?i.id:"",M=Mt(i.id,E,C),j=M?.status==="approval"||M?.status==="running"?M.status:"idle",v=Tr(S,M);return U.default.createElement("div",{className:"dshBotsSidebarGroup","data-bot-group":y,key:y},U.default.createElement("button",{type:"button",className:"dshBotsSidebarBotHead","data-bot-group-title":y,onClick:()=>ot(i)},U.default.createElement("span",{className:"dshBotsAvatar dshBotsAvatarFallback dshBotsSidebarBotAvatar","aria-hidden":"true"},Cr(i.name)),U.default.createElement("span",{className:"dshBotsSidebarBotName"},typeof i.name=="string"?i.name:""),U.default.createElement("span",{className:Ir(j),"data-bot-status":j,role:"img","aria-label":v,title:v})),U.default.createElement("div",{className:"dshBotsSidebarItems"},xs(m.items,x)))}),P.length>0?U.default.createElement("div",{className:"dshBotsSidebarSection","data-bot-history":!0},U.default.createElement("div",{className:"dshBotsSidebarSectionTitle"},S("sidebar.history")),P.map((m,i)=>{let y=typeof m?.bucket=="string"?m.bucket:void 0,M=y===void 0?"":Mr(S,y);return U.default.createElement("div",{className:"dshBotsSidebarBucket","data-history-bucket":y,key:y??`history-${i}`},M!==""?U.default.createElement("div",{className:"dshBotsSidebarBucketTitle"},M):null,xs(m?.items,x))})):null,X?U.default.createElement("div",{className:"dshBotsSidebarEmpty","data-bots-search-empty":!0},S("sidebar.searchEmpty")):null,et?U.default.createElement("div",{className:"dshBotsSidebarEmpty","data-bots-empty":!0},S("sidebar.empty")):null),U.default.createElement("div",{className:"dshBotsSidebar","data-dsh-bots":"sidebar"},U.default.createElement("div",{className:"dshBotsSidebarTemp"},U.default.createElement("button",{type:"button",className:"dshBotsSidebarTempBtn","data-bots-temp-chat":!0,onClick:Q},U.default.createElement("span",{className:"dshBotsSidebarTempIcon","aria-hidden":"true"},"+"),U.default.createElement("span",null,S("sidebar.tempChat")))),K,L?U.default.createElement("div",{className:"dshBotsSidebarSection","data-bot-workspaces":!0},U.default.createElement("div",{className:"dshBotsSidebarSectionTitle"},S("sidebar.workspaces")),O):null)}function Dr(t){let e=!1;return function(){if(!t||typeof t.refreshDesktop!="function"||e)return;let r=Cs(t)?.desktop?.status;if(r==="ready"||r==="loading")return;e=!0;let n;try{n=t.refreshDesktop()}catch{e=!1;return}Promise.resolve(n).catch(()=>{}).finally(()=>{e=!1})}}function Ns(t){let s=(typeof t=="function"?t:Nr)();return Array.isArray(s)&&typeof s[1]=="function"?s[1]:s&&typeof s=="object"&&typeof s.setMenuOpen=="function"?s.setMenuOpen:Ot}function As({sessionId:t,isUnassigned:e,store:s}){let o=Ts(s);if(typeof e=="boolean")return e;if(typeof t!="string"||t.trim()==="")return!1;try{if(s&&typeof s.botSessionMap=="function"){let r=s.botSessionMap();if(r&&typeof r.isBotSession=="function")return!r.isBotSession(t);if(r&&typeof r.botOf=="function")return r.botOf(t)===void 0}if(o!==null){let r=Array.isArray(o.bots?.value?.bots)?o.bots.value.bots:[],n=o.desktop?.sessions&&typeof o.desktop.sessions=="object"?o.desktop.sessions:{};return!gt({bots:r,mappings:n}).isBotSession(t)}}catch{}return!0}function Ms({store:t,onAction:e}={}){let s=Dr(t);function o(n){let{sessionId:l,displayTitle:u,useMenuOpenState:f,t:b,locale:k}=n,g=ke(b,k),I=Ns(f);return U.default.useEffect(()=>{s()},[]),As({sessionId:l,isUnassigned:n.isUnassigned,store:t})?U.default.createElement("button",{type:"button",role:"menuitem",className:"dshBotsMenuItem","data-bot-menu-item":"create-from-session",onClick:()=>{I(!1),typeof e=="function"&&e("create-from-session",{sessionId:l,displayTitle:u})}},g("sidebar.createFromSession")):null}function r(n){let{sessionId:l,displayTitle:u,useMenuOpenState:f,t:b,locale:k}=n,g=ke(b,k),I=Ns(f);return U.default.useEffect(()=>{s()},[]),As({sessionId:l,isUnassigned:n.isUnassigned,store:t})?U.default.createElement("button",{type:"button",role:"menuitem",className:"dshBotsMenuItem","data-bot-menu-item":"link-session",onClick:()=>{I(!1),typeof e=="function"&&e("link-session",{sessionId:l,displayTitle:u})}},g("sidebar.linkToBot")):null}return[{id:"bot-create-from-session",order:700,component:o},{id:"bot-link-session",order:710,component:r}]}function Es(){let t=null,e=new Set,s=()=>{for(let o of[...e])try{o()}catch{}};return{getSnapshot(){return t},subscribe(o){return typeof o!="function"?Ot:(e.add(o),()=>{e.delete(o)})},dispatch(o,r){typeof o!="string"||o===""||(t={kind:o,...r&&typeof r=="object"?r:{}},s())},clear(){t!==null&&(t=null,s())}}}var Pr=["slots","locale","sessions","uiWorkspace","layout"],js=null,zt=null,Jt=null,Ls=null,Ds=null,Xt=null,Ps=null;function Fr(){if(typeof document>"u")return()=>{};let t=document.getElementById(ne);if(t!=null)return()=>{try{t.remove()}catch{}};let e=document.createElement("style");return e.id=ne,e.textContent=Je,document.head.appendChild(e),()=>{try{e.remove()}catch{}}}function Hr(t){js=t.locale,zt=t.layout??null,Jt=t.uiWorkspace??null,t.effect(()=>t.locale.register(bt,It)),t.effect(()=>Fr());let e=We(),s=_e(),o=$e(),r=Ze({runtime:e,feed:o,api:s,sessions:t.sessions,now:Date.now}),n=Es();Ls=e,Ds=s,Xt=r,Ps=n,t.effect(()=>(r.start(),()=>{r.stop(),Xt===r&&(Xt=null)}));let l=t.locale.bind(bt),u=t.sessions,f=!1,b=!1,k=!1,g=()=>{k||!f||!b||(k=!0,queueMicrotask(()=>{try{zt&&typeof zt.selectPanel=="function"&&zt.selectPanel("bots")}catch{}}))};t.slots.inject("sidebar.panellist",()=>{let I=t.slots.register({name:"sidebar.panellist",id:"bots",order:-20,label:()=>l("nav.bots"),locale:bt},ve),S=t.slots.register({name:"sidebar.panellist",id:"bot-market",order:-19,label:()=>l("nav.market"),locale:bt},Hs);return f=!0,g(),()=>{f=!1,typeof I=="function"&&I(),typeof S=="function"&&S()}}),t.slots.inject("main",()=>{let I=t.slots.register({name:"main",key:"bots",locale:bt,inject:()=>({store:r,api:s,runtime:e,sessions:u,ui:Jt,t:l})},Fs),S=t.slots.register({name:"main",key:"bot-market",locale:bt,inject:()=>({t:l})},Os);return b=!0,g(),()=>{b=!1,typeof I=="function"&&I(),typeof S=="function"&&S()}}),t.slots.inject("sidebar.workspaces.collection",()=>{let I=t.slots.register({name:"sidebar.workspaces.collection",id:"desktop-bots-collection",locale:bt,inject:()=>({store:r,sessions:u,ui:Jt,t:l,locale:t.locale})},Is);return()=>{typeof I=="function"&&I()}}),t.slots.inject("sidebar.workspaces.session.menu.item",()=>{let S=Ms({store:r,onAction:(x,D)=>{n.dispatch(x,D)}}).map(x=>t.slots.register({name:"sidebar.workspaces.session.menu.item",id:x.id,order:x.order,locale:bt,inject:()=>({locale:t.locale})},x.component));return()=>{for(let x of S)typeof x=="function"&&x()}})}function Fs(t){return At.default.createElement(ws,{...t,locale:zs(),layout:Gs(),menuActionStore:$s()})}function Hs(t){return At.default.createElement(ve,{...t,variant:"market"})}function Os({t}){let e=typeof t=="function"?t:s=>s;return At.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"market"},At.default.createElement("h2",{className:"dshBotsTitle"},e("home.market")),At.default.createElement("p",{className:"dshBotsHint"},e("home.marketPlaceholder")))}function Or({children:t}){return At.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"root"},t)}function zr(){return Xt}function Gr(){return Ls}function $r(){return Ds}function zs(){return js}function Gs(){return zt}function Vr(){return Jt}function $s(){return Ps}
if (typeof module.exports.apply !== "function") {
  throw new Error("pengbao-desktop-bots client bundle is missing apply");
}
if (exports !== module.exports) { exports.apply = module.exports.apply; exports.inject = module.exports.inject; }

    return module.exports;
  }
})
