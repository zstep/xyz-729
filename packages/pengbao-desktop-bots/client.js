window.__ModuleLoader__.load({
  id: 'pengbao-desktop-bots',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";var Ce=Object.create;var at=Object.defineProperty;var Te=Object.getOwnPropertyDescriptor;var Me=Object.getOwnPropertyNames;var Ie=Object.getPrototypeOf,je=Object.prototype.hasOwnProperty;var Ee=(t,e)=>{for(var s in e)at(t,s,{get:e[s],enumerable:!0})},Ht=(t,e,s,o)=>{if(e&&typeof e=="object"||typeof e=="function")for(let r of Me(e))!je.call(t,r)&&r!==s&&at(t,r,{get:()=>e[r],enumerable:!(o=Te(e,r))||o.enumerable});return t};var lt=(t,e,s)=>(s=t!=null?Ce(Ie(t)):{},Ht(e||!t||!t.__esModule?at(s,"default",{value:t,enumerable:!0}):s,t)),He=t=>Ht(at({},"__esModule",{value:!0}),t);var Gs={};Ee(Gs,{BotHomePanel:()=>Se,BotMarketGlyph:()=>we,BotMarketPlaceholder:()=>ke,BotsRoot:()=>Ps,apply:()=>Os,currentBotsApi:()=>Ds,currentBotsMenuAction:()=>Ae,currentBotsRuntime:()=>Fs,currentBotsStore:()=>Ls,currentHostLocale:()=>xe,currentLayout:()=>Ne,currentWorkspaceUi:()=>zs,inject:()=>Es});module.exports=He(Gs);var Q=lt(require("react"),1);var Oe=new Set(["revision","live","message","send-confirmed"]),Pe=300,Le=3e4;function Fe(t){if(!t)return null;let e="message",s,o=[],r=!1;for(let n of t.split(/\r?\n/)){if(n===""||n.startsWith(":"))continue;let l=n.indexOf(":"),m=l===-1?n:n.slice(0,l),p=l===-1?"":n.slice(l+1);p.startsWith(" ")&&(p=p.slice(1)),m==="event"?(e=p===""?"message":p,r=!0):m==="data"?(o.push(p),r=!0):m==="id"&&(p!==""&&(s=p),r=!0)}return r?{...s!==void 0?{id:s}:{},event:e,data:o.join(`
`)}:null}function De(t){let e=typeof t=="string"?t:String(t??""),s=[],o=e,r=/\r?\n\r?\n/;for(;;){let n=r.exec(o);if(!n)break;let l=o.slice(0,n.index);o=o.slice(n.index+n[0].length);let m=Fe(l);m&&s.push(m)}return{frames:s,rest:o}}function ze(t){if(typeof t!="string")return t;if(t.trim()==="")return"";try{return JSON.parse(t)}catch{return t}}function Ot({fetchImpl:t=globalThis.fetch,url:e="/api/bot/feed",onEvent:s,onStatus:o,refresh:r,pollMs:n=2e3,helloTimeoutMs:l=5e3,reconnectMs:m=1e3}={}){let p="idle",y=!0,w="sse",g=0,N=null,b=null,S=null,T=null,A=null,h=null,k=null,x={onEvent:s,onStatus:o,refresh:r},v=u=>{if(p!==u){p=u;try{x.onStatus?.(u)}catch{}}},H=(u,...j)=>{if(typeof u=="function")try{let M=u(...j);M!==null&&typeof M=="object"&&typeof M.then=="function"&&M.catch(()=>{})}catch{}},E=()=>{b!==null&&(clearTimeout(b),b=null)},F=()=>{S!==null&&(clearTimeout(S),S=null)},O=()=>{h!==null&&(clearTimeout(h),h=null),k=null},z=()=>{T!==null&&(clearInterval(T),T=null),A!==null&&(clearInterval(A),A=null)},$=()=>{if(N!==null){try{N.abort()}catch{}N=null}},I=u=>{let j=u.event||"message",M=ze(u.data);if(Oe.has(j)){k={event:j,data:M},h===null&&(h=setTimeout(()=>{h=null;let G=k;k=null,!(y||G===null)&&H(x.onEvent,G.event,G.data)},Pe));return}H(x.onEvent,j,M)},P=()=>{y||w!=="polling"||globalThis.document?.hidden!==!0&&H(x.refresh)},_=()=>{y||w!=="polling"||B()},U=()=>{y||(w!=="polling"&&(w="polling",v("polling")),T===null&&(T=setInterval(P,n)),A===null&&(A=setInterval(_,Le)))},c=()=>{E(),w==="polling"&&z(),w="sse",v("streaming")},a=()=>{y||(E(),g+=1,v("connecting"),F(),S=setTimeout(()=>{S=null,!y&&B()},m))};function B(){if(y)return;let u=++g;E(),F(),$();let j=new AbortController;N=j;let M=!1,G=!1;b=setTimeout(()=>{if(b=null,!(y||u!==g||M)){g+=1;try{j.abort()}catch{}N===j&&(N=null),U()}},l),(async()=>{try{let W=await t(e,{method:"GET",credentials:"same-origin",cache:"no-store",headers:{accept:"text/event-stream"},signal:j.signal});if(y||u!==g)return;if(!W||W.ok===!1||!W.body||typeof W.body.getReader!="function")throw new Error("Bot feed stream is unavailable.");G=!0;let it=W.body.getReader(),yt=new TextDecoder,V="";for(;;){let{done:q,value:et}=await it.read();if(y||u!==g){try{await it.cancel()}catch{}return}if(q)break;V+=yt.decode(et,{stream:!0});let jt=De(V);V=jt.rest;for(let Et of jt.frames){if(y||u!==g)return;if(Et.event==="hello"){if(M)continue;M=!0,c();continue}I(Et)}}if(y||u!==g||w==="polling"&&!M)return;a()}catch{if(y||u!==g||j.signal.aborted&&w==="polling"||(E(),w==="polling"&&!M))return;G||M?a():U()}})().catch(()=>{})}function C(){y&&(y=!1,w="sse",E(),F(),z(),O(),v("connecting"),B())}function f(){y=!0,g+=1,E(),F(),z(),O(),$(),w="sse",p="stopped"}return{start:C,stop:f,status(){return p},setHandlers(u={}){x={...x,...u}}}}var Pt="/api/desktop-bots",st=class extends Error{constructor(e,s,o){if(typeof e=="number"){let r=e,n=typeof s=="string"?s:"";super(n),this.status=r,typeof o=="string"&&o!==""&&(this.code=o)}else super(typeof e=="string"?e:""),this.status=typeof s=="number"&&Number.isFinite(s)?s:0,typeof o=="string"&&o!==""&&(this.code=o);this.name="BotsApiError"}};function Ge(t,e){let s=new URLSearchParams;for(let[r,n]of Object.entries(e??{}))n!=null&&s.append(r,String(n));let o=s.toString();return`${Pt}${t}${o===""?"":`?${o}`}`}function Lt({fetchImpl:t=globalThis.fetch}={}){async function e(s,{method:o="GET",query:r,body:n}={}){if(typeof t!="function")throw new st("fetch is unavailable",0);let l={method:o,credentials:"same-origin",cache:"no-store"};n!==void 0&&(l.headers={"content-type":"application/json"},l.body=JSON.stringify(n));let m=await t(Ge(s,r),l),p=null,y=!0;try{if(typeof m?.text=="function"){let w=await m.text();w!==""&&(p=JSON.parse(w))}else typeof m?.json=="function"&&(p=await m.json())}catch{y=!1,p=null}if(m?.ok!==!0){let w=typeof p?.error=="string"&&p.error.trim()!==""?p.error:typeof p?.message=="string"&&p.message.trim()!==""?p.message:typeof m?.statusText=="string"&&m.statusText!==""?m.statusText:"Bots API request failed.";throw new st(w,typeof m?.status=="number"?m.status:0,typeof p?.code=="string"?p.code:void 0)}if(!y)throw new st("Invalid Bots API response.",typeof m?.status=="number"?m.status:0);return p}return{health(){return e("/health")},catalog({force:s=!1,cache:o=!1}={}){return e("/catalog",{query:s?{force:"1"}:o?{cache:"1"}:void 0})},audience(){return e("/audience")},manage(s="mine"){return e("/manage",{query:{scope:s??"mine"}})},versions(s){return e("/versions",{query:{id:s}})},iconUrl(s,o){return`${Pt}/icon?id=${encodeURIComponent(s)}&version=${encodeURIComponent(o??"")}`},download({id:s,version:o}={}){return e("/download",{method:"POST",body:{id:s,...o===void 0?{}:{version:o}}})},templates(){return e("/templates")},rollback(s){return e("/rollback",{method:"POST",body:{botId:s}})},publish({template:s,meta:o}={}){return e("/publish",{method:"POST",body:{template:s,meta:o}})},withdraw({id:s,reason:o}={}){return e("/withdraw",{method:"POST",body:{id:s,...o===void 0?{}:{reason:o}}})},setStatus({id:s,status:o,reason:r}={}){return e("/status",{method:"POST",body:{id:s,status:o,...r===void 0?{}:{reason:r}}})},deleteVersion({id:s,version:o}={}){return e("/delete-version",{method:"POST",body:{id:s,version:o}})},plugins(){return e("/plugins")},sessions(){return e("/sessions")},assignSession({sessionId:s,botId:o,source:r}={}){return e("/sessions",{method:"POST",body:{sessionId:s,botId:o,source:r}})},removeSessions({sessionId:s,botId:o}={}){return e("/sessions",{method:"DELETE",query:{sessionId:s,botId:o}})},pruneSessions(s){return e("/sessions/prune",{method:"POST",body:{keep:s}})},onboarding(){return e("/onboarding")},setGuideSeen(s){return e("/onboarding",{method:"POST",body:{guideSeen:!!s}})},bindings(){return e("/bindings")},bindBot(s,o){return e("/bindings",{method:"POST",body:{botId:s,binding:o}})},unbindBot(s){return e("/bindings/unbind",{method:"POST",body:{botId:s}})}}}var dt=class extends Error{constructor(e="bot/error",s="",o=0){super(typeof s=="string"&&s!==""?s:String(e??"bot/error")),this.name="BotRpcError",this.code=typeof e=="string"&&e!==""?e:"bot/error",this.status=typeof o=="number"&&Number.isFinite(o)?o:0}};function Ft({fetchImpl:t=globalThis.fetch,baseUrl:e="/api/bot"}={}){async function s(o,r={}){if(typeof t!="function")throw new dt("bot/error","fetch is unavailable",0);let n=await t(e,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({endpoint:o,payload:r})}),l;try{l=await n?.json?.()}catch{l=void 0}if(n?.ok!==!0||l===null||typeof l!="object"||l.ok!==!0){let m=l!==null&&typeof l=="object"&&l.error!==null&&typeof l.error=="object"?l.error:{};throw new dt(typeof m.code=="string"&&m.code!==""?m.code:"bot/error",typeof m.message=="string"?m.message:"",typeof n?.status=="number"?n.status:0)}return l.value}return{hello(){return s("hello",{})},state({avatars:o="ref"}={}){return s("state",{avatars:o})},models(){return s("models",{})},presets(){return s("presets",{})},efforts(o){return s("efforts",{ref:o})},createBot(o){return s("create-bot",o??{})},updateBot(o,r){return s("update-bot",{...r??{},id:o})},deleteBot(o){return s("delete-bot",{id:o})},exportTemplate(o){return s("bot-template-export",{botId:o})},importTemplate(o){return s("bot-template-import",o??{})},linkSession({botId:o,sessionId:r,makeCurrent:n}={}){return s("bot-link-session",{botId:o,sessionId:r,...n===void 0?{}:{makeCurrent:!!n}})},answerApproval({id:o,choice:r}={}){return s("approval-answer",{id:o,choice:r})},avatar(o){return s("avatar",{botId:o})},chat(o,r){return s("chat",{botId:o,...r===void 0?{}:{cursor:r}})}}}var Z="pengbao-desktop-bots",X={zh:{"nav.bots":"Bot","nav.market":"Bot \u5E02\u573A","common.loading":"\u6B63\u5728\u52A0\u8F7D\u2026","common.retry":"\u91CD\u8BD5","common.cancel":"\u53D6\u6D88","common.close":"\u5173\u95ED","common.confirm":"\u786E\u8BA4","common.save":"\u4FDD\u5B58","common.delete":"\u5220\u9664","common.refresh":"\u5237\u65B0","common.selected":"\u5DF2\u9009\u62E9 {count} \u9879","home.title":"\u6211\u7684 Bot","home.subtitle":"\u7BA1\u7406\u4F60\u7684 Bot\u3001\u67E5\u770B\u5DE5\u4F5C\u72B6\u6001\uFF0C\u6216\u4ECE\u5E02\u573A\u6DFB\u52A0\u65B0\u7684 Bot\u3002","home.newBot":"\u65B0\u5EFA Bot","home.market":"Bot \u5E02\u573A","home.comingSoon":"\u8BE5\u529F\u80FD\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","home.myBots":"\u6211\u7684 Bot","home.myBotsEmpty":"\u8FD8\u6CA1\u6709 Bot\uFF0C\u70B9\u51FB\u300C\u65B0\u5EFA Bot\u300D\u5F00\u59CB\u3002","home.loadFailed":"Bot \u5217\u8868\u52A0\u8F7D\u5931\u8D25\u3002","home.enterpriseBots":"\u6765\u81EA\u4F01\u4E1A\u7684 Bot","home.emptyEnterprise":"\u4F01\u4E1A\u6682\u672A\u53D1\u5E03 Bot\u3002","home.teamBots":"\u56E2\u961F\u5206\u4EAB\u7684 Bot","home.emptyTeam":"\u56E2\u961F\u6682\u672A\u5206\u4EAB Bot\u3002","home.catalogFailed":"Bot \u5E02\u573A\u76EE\u5F55\u52A0\u8F7D\u5931\u8D25\u3002","home.created":"\u5DF2\u521B\u5EFA","home.view":"\u67E5\u770B","home.create":"\u521B\u5EFA","home.publisherLabel":"\u53D1\u5E03\u8005\uFF1A{owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} \u4E2A\u6280\u80FD","home.connectorsLabel":"{count} \u4E2A\u8FDE\u63A5\u5668","home.history":"\u5386\u53F2\u5BF9\u8BDD","home.historyPlaceholder":"\u5386\u53F2\u5BF9\u8BDD\u5C06\u5728\u540E\u7EED\u7248\u672C\u663E\u793A\u3002","home.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","home.tempHint":"\u5F00\u542F\u4E00\u6BB5\u4E0D\u5C5E\u4E8E\u4EFB\u4F55 Bot \u7684\u4E34\u65F6\u5BF9\u8BDD\uFF0C\u804A\u5929\u8BB0\u5F55\u7559\u5728\u5386\u53F2\u4E2D\u3002","home.open":"\u6253\u5F00\u5BF9\u8BDD","home.settings":"\u8BBE\u7F6E","home.share":"\u5206\u4EAB","home.handleApproval":"\u5904\u7406\u5BA1\u6279","home.mainBadge":"\u4E3B\u7406","home.marketVersion":"\u5E02\u573A\u7248 v{version}","home.lastAt":"\u6700\u8FD1\u6D3B\u8DC3\uFF1A{time}","home.marketPlaceholder":"Bot \u5E02\u573A\u9875\u9762\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","status.running":"\u5DE5\u4F5C\u4E2D","status.runningDetail":"\u5DE5\u4F5C\u4E2D \xB7 {detail}","status.approval":"\u7B49\u4F60\u5BA1\u6279","status.idle":"\u7A7A\u95F2","guide.title":"\u628A\u6700\u8FD1\u7684\u5BF9\u8BDD\u5F52\u7ED9\u9E4F\u5B9D","guide.description":"\u9E4F\u5B9D\u53EF\u4EE5\u63A5\u7740\u4F60\u6700\u8FD1\u7684\u5BF9\u8BDD\u7EE7\u7EED\u5DE5\u4F5C\u3002\u52FE\u9009\u8981\u5F52\u5C5E\u7684\u5BF9\u8BDD\uFF0C\u6216\u8BA9\u5B83\u4EEC\u7559\u5728\u5386\u53F2\u4E2D\u3002","guide.assign":"\u5F52\u5230\u9E4F\u5B9D","guide.dismiss":"\u4E0D\u7528\u4E86\uFF0C\u7559\u5728\u5386\u53F2","guide.selectLabel":"\u9009\u62E9\u5BF9\u8BDD\u300C{title}\u300D","guide.none":"\u6700\u8FD1\u6CA1\u6709\u53EF\u5F52\u5C5E\u7684\u5BF9\u8BDD\u3002","guide.partialError":"\u6709 {count} \u6761\u5BF9\u8BDD\u672A\u80FD\u5F52\u5230\u9E4F\u5B9D\uFF1A{message}","guide.noMain":"\u5C1A\u672A\u521B\u5EFA\u4E3B\u7406 Bot\uFF0C\u6682\u65F6\u65E0\u6CD5\u5F52\u5C5E\u3002","guide.working":"\u6B63\u5728\u5F52\u5C5E\u2026","approval.title":"\u5F85\u5904\u7406\u5BA1\u6279","approval.allow":"\u5141\u8BB8\u4E00\u6B21","approval.always":"\u603B\u662F\u5141\u8BB8","approval.reject":"\u62D2\u7EDD","approval.toolLabel":"\u5DE5\u5177\uFF1A{tool}","approval.reasonLabel":"\u539F\u56E0\uFF1A{reason}","approval.refusedAlways":"\u8BE5\u8BF7\u6C42\u4E0D\u652F\u6301\u603B\u662F\u5141\u8BB8","approval.unknownBot":"\u672A\u77E5 Bot","sidebar.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","sidebar.history":"\u5386\u53F2\u5BF9\u8BDD","sidebar.workspaces":"\u5DE5\u4F5C\u533A","sidebar.today":"\u4ECA\u5929","sidebar.yesterday":"\u6628\u5929","sidebar.week":"\u8FD1 7 \u5929","sidebar.earlier":"\u66F4\u65E9","sidebar.empty":"\u8FD8\u6CA1\u6709\u5BF9\u8BDD\uFF0C\u70B9\u51FB\u4E0A\u65B9\u300C\u4E34\u65F6\u5BF9\u8BDD\u300D\u5F00\u59CB\u4E00\u6BB5\u65B0\u5BF9\u8BDD\u3002","sidebar.searchEmpty":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u5BF9\u8BDD\u3002","sidebar.createFromSession":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","sidebar.linkToBot":"\u5E76\u5165\u67D0\u4E2A Bot","history.title":"\u5386\u53F2\u5BF9\u8BDD","history.search":"\u641C\u7D22\u5386\u53F2\u5BF9\u8BDD","history.searchPlaceholder":"\u641C\u7D22\u5BF9\u8BDD\u5185\u5BB9\u2026","history.searchEmpty":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u5BF9\u8BDD\u3002","history.searchError":"\u641C\u7D22\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","history.searchMore":"\u7ED3\u679C\u8F83\u591A\uFF0C\u4EC5\u663E\u793A\u524D {count} \u6761\uFF0C\u8BF7\u8F93\u5165\u66F4\u7CBE\u786E\u7684\u5173\u952E\u8BCD\u3002","history.empty":"\u8FD8\u6CA1\u6709\u5386\u53F2\u5BF9\u8BDD\u3002","history.open":"\u6253\u5F00","history.createFromSession":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","history.linkToBot":"\u5E76\u5165\u67D0\u4E2A Bot","history.createTitle":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","history.linkTitle":"\u5E76\u5165\u67D0\u4E2A Bot","history.name":"\u540D\u79F0","history.role":"\u89D2\u8272","history.instructions":"\u6307\u4EE4","history.submit":"\u786E\u5B9A","history.busy":"\u5904\u7406\u4E2D\u2026","history.linked":"\u5DF2\u5E76\u5165 {name}","history.noBots":"\u8FD8\u6CA1\u6709\u53EF\u5E76\u5165\u7684 Bot\uFF0C\u8BF7\u5148\u521B\u5EFA\u4E00\u4E2A Bot\u3002","history.cancel":"\u53D6\u6D88","error.invalid":"\u8BF7\u6C42\u65E0\u6548\uFF0C\u8BF7\u91CD\u8BD5\u3002","error.notFound":"\u6CA1\u6709\u627E\u5230\u5BF9\u5E94\u7684\u5185\u5BB9\u3002","error.stale":"\u5185\u5BB9\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u518D\u8BD5\u4E00\u6B21\u3002","error.refused":"\u8BE5\u64CD\u4F5C\u672A\u88AB\u5141\u8BB8\u3002","error.desktopTooOld":"\u6B64 Bot \u9700\u8981\u66F4\u65B0\u7248\u672C\u7684\u9E4F\u5B9D AI \u684C\u9762\u7AEF\u3002","error.relogin":"\u8BF7\u91CD\u65B0\u767B\u5F55\u9E4F\u5B9D\u8D26\u53F7\u540E\u518D\u8BD5\u3002","error.forbidden":"\u4F60\u6CA1\u6709\u6743\u9650\u6267\u884C\u6B64\u64CD\u4F5C\u3002","error.tooLarge":"\u5185\u5BB9\u8FC7\u5927\uFF0C\u65E0\u6CD5\u4E0A\u4F20\u3002","error.unavailable":"\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","error.failed":"\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002"},en:{"nav.bots":"Bots","nav.market":"Bot Market","common.loading":"Loading\u2026","common.retry":"Retry","common.cancel":"Cancel","common.close":"Close","common.confirm":"Confirm","common.save":"Save","common.delete":"Delete","common.refresh":"Refresh","common.selected":"{count} selected","home.title":"My Bots","home.subtitle":"Manage your Bots, check what they are doing, and add new ones from the market.","home.newBot":"New Bot","home.market":"Bot Market","home.comingSoon":"This feature will be available in a later version.","home.myBots":"My Bots","home.myBotsEmpty":'No Bots yet. Click "New Bot" to get started.',"home.loadFailed":"Could not load your Bots.","home.enterpriseBots":"Bots from your organization","home.emptyEnterprise":"Your organization has not published any Bots.","home.teamBots":"Bots shared by your team","home.emptyTeam":"No Bots have been shared by your team yet.","home.catalogFailed":"Could not load the Bot catalog.","home.created":"Created","home.view":"View","home.create":"Create","home.publisherLabel":"By {owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} skills","home.connectorsLabel":"{count} connectors","home.history":"Conversation history","home.historyPlaceholder":"Conversation history will appear in a later version.","home.tempChat":"Temporary chat","home.tempHint":"Start a temporary conversation that is not linked to any Bot; it stays in History.","home.open":"Open chat","home.settings":"Settings","home.share":"Share","home.handleApproval":"Handle approvals","home.mainBadge":"Main","home.marketVersion":"Market v{version}","home.lastAt":"Last active: {time}","home.marketPlaceholder":"The Bot Market page will be available in a later version.","status.running":"Working","status.runningDetail":"Working \xB7 {detail}","status.approval":"Awaiting your approval","status.idle":"Idle","guide.title":"Bring recent chats to Pengbao","guide.description":"Pengbao can continue from your recent conversations. Select the ones to link, or leave them in History.","guide.assign":"Assign to Pengbao","guide.dismiss":"No thanks, keep in History","guide.selectLabel":'Select conversation "{title}"',"guide.none":"No recent conversations to assign.","guide.partialError":"{count} conversations could not be assigned to Pengbao: {message}","guide.noMain":"No main Bot is available yet, so nothing can be assigned.","guide.working":"Assigning\u2026","approval.title":"Pending approvals","approval.allow":"Allow once","approval.always":"Always allow","approval.reject":"Reject","approval.toolLabel":"Tool: {tool}","approval.reasonLabel":"Reason: {reason}","approval.refusedAlways":"This request cannot be always allowed","approval.unknownBot":"Unknown Bot","sidebar.tempChat":"Temporary chat","sidebar.history":"Conversation history","sidebar.workspaces":"Workspaces","sidebar.today":"Today","sidebar.yesterday":"Yesterday","sidebar.week":"Last 7 days","sidebar.earlier":"Earlier","sidebar.empty":'No conversations yet. Click "Temporary chat" above to start one.',"sidebar.searchEmpty":"No matching conversations.","sidebar.createFromSession":"Create Bot from this chat","sidebar.linkToBot":"Add to a Bot","history.title":"Conversation history","history.search":"Search conversations","history.searchPlaceholder":"Search conversation content\u2026","history.searchEmpty":"No matching conversations.","history.searchError":"Search failed. Please try again.","history.searchMore":"Too many results; showing the first {count}. Enter a more specific query.","history.empty":"No conversations in history yet.","history.open":"Open","history.createFromSession":"Create Bot from this chat","history.linkToBot":"Add to a Bot","history.createTitle":"Create Bot from this chat","history.linkTitle":"Add to a Bot","history.name":"Name","history.role":"Role","history.instructions":"Instructions","history.submit":"Confirm","history.busy":"Working\u2026","history.linked":"Added to {name}","history.noBots":"No Bots available to add this chat to. Create a Bot first.","history.cancel":"Cancel","error.invalid":"The request is invalid. Please retry.","error.notFound":"The requested item was not found.","error.stale":"The content has changed. Please try again.","error.refused":"This action is not allowed.","error.desktopTooOld":"This Bot requires a newer version of Pengbao AI Desktop.","error.relogin":"Sign in to your Pengbao account again and retry.","error.forbidden":"You do not have permission to do this.","error.tooLarge":"The content is too large to upload.","error.unavailable":"The service is temporarily unavailable. Please retry later.","error.failed":"The operation did not complete. Please retry."}},Dt={"bot/invalid":"error.invalid","bot/not-found":"error.notFound","bot/stale":"error.stale","bot/refused":"error.refused","bot/desktop-too-old":"error.desktopTooOld"},zt={401:"error.relogin",403:"error.forbidden",404:"error.notFound",413:"error.tooLarge",502:"error.unavailable",503:"error.unavailable"};function _e(t,e){return e==null?t:t.replace(/\{([a-zA-Z0-9_]+)\}/g,(s,o)=>{if(!Object.prototype.hasOwnProperty.call(e,o))return s;let r=e[o];return r==null?s:String(r)})}function J(t,e,s){let o=/^zh/i.test(String(t??""))?"zh":"en",r=X[o]??X.en,n=typeof r[e]=="string"?r[e]:typeof X.en[e]=="string"?X.en[e]:e;return _e(n,s)}function ut(t,e){return typeof t=="function"?t(e):J("en",e)}function ot(t,e){if(e!==null&&typeof e=="object"){let s=typeof e.code=="string"?e.code:void 0;if(s!==void 0&&Object.prototype.hasOwnProperty.call(Dt,s))return ut(t,Dt[s]);if(e.name!=="BotRpcError"&&typeof e.status=="number"){let o=e.status;if(o===409)return(typeof e.serverError=="string"&&e.serverError.trim()!==""?e.serverError:typeof e.error=="string"&&e.error.trim()!==""?e.error:typeof e.message=="string"&&e.message.trim()!==""?e.message:"")||ut(t,"error.failed");if(Object.prototype.hasOwnProperty.call(zt,o))return ut(t,zt[o])}}return ut(t,"error.failed")}var qe=["today","yesterday","week","earlier"];function Y(t){return typeof t=="string"&&t!==""?t:void 0}function bt(t){if(typeof t=="string")return t===""?void 0:t;if(t!==null&&typeof t=="object"&&typeof t.botId=="string"&&t.botId!=="")return t.botId}function $e(t){let e=[],s=Y(t?.sessionId);if(s!==void 0&&e.push(s),Array.isArray(t?.parts)){for(let o of t.parts)if(typeof o=="string"&&o!=="")e.push(o);else if(o!==null&&typeof o=="object"){let r=Y(o.sessionId);r!==void 0&&e.push(r)}}return e}function K({bots:t=[],mappings:e={}}={}){let s=new Map;if(e instanceof Map)for(let[o,r]of e){let n=Y(o),l=bt(r);n!==void 0&&l!==void 0&&s.set(n,l)}else if(e!==null&&typeof e=="object")for(let[o,r]of Object.entries(e)){let n=Y(o),l=bt(r);n!==void 0&&l!==void 0&&s.set(n,l)}for(let o of Array.isArray(t)?t:[]){let r=Y(o?.id);if(r!==void 0)for(let n of $e(o))s.set(n,r)}return{map:s,botOf(o){return typeof o=="string"?s.get(o):void 0},isBotSession(o){return typeof o=="string"&&s.has(o)}}}function R(t,e,s){if(Array.isArray(s)&&s.some(r=>r!==null&&typeof r=="object"&&r.botId===t))return{status:"approval"};let o=e!==null&&typeof e=="object"&&e.bots!==null&&typeof e.bots=="object"?e.bots[t]:void 0;if(o!=null){let r={status:"running"};return typeof o.tool=="string"&&o.tool!==""&&(r.tool=o.tool),typeof o.said=="string"&&o.said!==""&&(r.said=o.said),r}return{status:"idle"}}function Gt(t){return t!==null&&typeof t=="object"&&typeof t.botOf=="function"?e=>t.botOf(e):t instanceof Map?e=>t.get(e):t!==null&&typeof t=="object"?e=>bt(t[e]):()=>{}}function Ue(t,e){let s=(Array.isArray(t)?t:[]).filter(n=>n!==null&&typeof n=="object"&&Y(n.id)!==void 0),o=Y(e),r=o===void 0?-1:s.findIndex(n=>n.id===o);return r<0&&(r=s.findIndex(n=>n.isMain===!0||n.main===!0||n.role==="\u4E3B\u7406 Bot")),r<=0?s:[s[r],...s.slice(0,r),...s.slice(r+1)]}function We(t){if(typeof t=="function"){let e=t();return typeof e=="number"&&Number.isFinite(e)?e:Date.now()}return t instanceof Date?t.getTime():typeof t=="number"&&Number.isFinite(t)?t:Date.now()}function Ye(t,e){return t>=e.today?"today":t>=e.yesterday?"yesterday":t>=e.week?"week":"earlier"}function _t(t,e){let s=[],o=new Map;for(let r of Ue(t,e)){if(o.has(r.id))continue;let n={bot:r,items:[]};o.set(r.id,n),s.push(n)}return{order:s,byId:o}}function ct({items:t,botSessionMap:e,bots:s,now:o,t:r,mainBotId:n}={}){let l=Gt(e),{order:m,byId:p}=_t(s,n),y=We(o),w=new Date(y),g=w.getFullYear(),N=w.getMonth(),b=w.getDate(),S={today:new Date(g,N,b).getTime(),yesterday:new Date(g,N,b-1).getTime(),week:new Date(g,N,b-6).getTime()},T={today:[],yesterday:[],week:[],earlier:[]},A=[];for(let h of Array.isArray(t)?t:[])h===null||typeof h!="object"||h.blank===!0||A.push(h);A.sort((h,k)=>{let x=Number(h.updatedAt),v=Number(k.updatedAt);return(Number.isFinite(v)?v:0)-(Number.isFinite(x)?x:0)});for(let h of A){let k=l(h.id),x=k===void 0?void 0:p.get(k);if(x!==void 0){x.items.push(h);continue}let v=Number(h.updatedAt);T[Ye(Number.isFinite(v)?v:0,S)].push(h)}return{botGroups:m.filter(h=>h.items.length>0),history:qe.map(h=>({bucket:h,items:T[h]})).filter(h=>h.items.length>0)}}function pt({items:t,sessionsById:e,botSessionMap:s,bots:o,mainBotId:r}={}){let n=Gt(s),{order:l,byId:m}=_t(o,r),p=[];for(let y of Array.isArray(t)?t:[]){if(y===null||typeof y!="object")continue;let w=Y(y.sessionId)??Y(y.id),g=w!==void 0&&y.id===void 0?{...y,id:w}:{...y},N=w===void 0?void 0:n(w),b=N===void 0?void 0:m.get(N);b!==void 0?b.items.push(g):p.push(g)}return{botGroups:l.filter(y=>y.items.length>0),history:p.length>0?[{items:p}]:[]}}async function tt({bot:t,ui:e,sessions:s}={}){let o=Y(t?.sessionId);if(o!==void 0&&(typeof s?.refresh=="function"&&await s.refresh(),typeof e?.openSession=="function"))return e.openSession(o,"explicit-session")}function gt(t){return t instanceof Error&&t.message!==""?t.message:typeof t=="string"&&t!==""?t:t!==null&&typeof t=="object"&&typeof t.message=="string"&&t.message!==""?t.message:"Request failed."}function Bt(t){try{let e=t?.status?.();return typeof e=="string"?e:"idle"}catch{return"idle"}}function Ve(t){return{bots:{status:"idle",value:null},catalog:{status:"idle",entries:[],categories:[],stale:!1},desktop:{status:"idle",sessions:{},onboarding:{guideSeen:!1},bindings:{},templates:[]},feedStatus:Bt(t)}}function qt({runtime:t,feed:e,api:s,sessions:o,now:r=()=>Date.now()}={}){let n=Ve(e),l=new Set,m=!1,p=null,y=0,w=0,g=0;function N(c){if(c!==n){n=c;for(let a of[...l])try{a()}catch{}}}function b(c){N(typeof c=="function"?c(n):c)}async function S(){let c=++y;b(a=>{let{error:B,...C}=a.bots;return{...a,bots:{...C,status:"loading"}}});try{let a=await t.state({avatars:"ref"});return c!==y||b(B=>({...B,bots:{status:"ready",value:a}})),a}catch(a){if(c!==y)return;b(B=>({...B,bots:{...B.bots,status:"error",error:gt(a)}}));return}}async function T(c={}){let a=++w;b(B=>{let{error:C,...f}=B.catalog;return{...B,catalog:{...f,status:"loading"}}});try{let B=await s.catalog({force:c?.force===!0,cache:c?.cache===!0});if(a!==w)return B;let C=B!==null&&typeof B=="object"?B.catalog:null;return b(f=>({...f,catalog:{status:"ready",entries:Array.isArray(C?.bots)?C.bots:[],categories:Array.isArray(C?.categories)?C.categories:[],stale:B?.stale===!0}})),B}catch(B){if(a!==w)return;b(C=>({...C,catalog:{...C.catalog,status:"error",error:gt(B)}}));return}}async function A(){let c=++g;b(M=>{let{error:G,...D}=M.desktop;return{...M,desktop:{...D,status:"loading"}}});let a=await Promise.allSettled([s.sessions(),s.onboarding(),s.bindings(),s.templates()]);if(c!==g)return;let[B,C,f,u]=a,j=a.filter(M=>M.status==="rejected");b(M=>{let G={...M.desktop,status:j.length>0?"error":"ready"};if(delete G.error,j.length>0&&(G.error=gt(j[0].reason)),B.status==="fulfilled"){let D=B.value?.sessions;D!==null&&typeof D=="object"&&!Array.isArray(D)&&(G.sessions=D)}if(C.status==="fulfilled"){let D=C.value,W=typeof D?.guideSeen=="boolean"?D.guideSeen:typeof D=="boolean"?D:void 0;W!==void 0&&(G.onboarding={...M.desktop.onboarding,guideSeen:W})}if(f.status==="fulfilled"){let D=f.value?.bindings;D!==null&&typeof D=="object"&&!Array.isArray(D)&&(G.bindings=D)}if(u.status==="fulfilled"){let D=u.value?.templates??u.value;Array.isArray(D)&&(G.templates=D)}return{...M,desktop:G}})}async function h(){await Promise.allSettled([S(),A(),T()])}function k(c){let a=c?.sessions;a===null||typeof a!="object"||Array.isArray(a)||b(B=>({...B,desktop:{...B.desktop,sessions:a}}))}async function x(c){let a=await s.assignSession(c);return k(a),a}async function v(c){let a=await s.removeSessions(c);return k(a),a}async function H(c){let a=await s.pruneSessions(c);return k(a),a}async function E(c){let a=await s.setGuideSeen(c),B=typeof a?.guideSeen=="boolean"?a.guideSeen:!!c;return b(C=>({...C,desktop:{...C.desktop,onboarding:{...C.desktop.onboarding,guideSeen:B}}})),a}function F(c){let a=c?.bindings;a===null||typeof a!="object"||Array.isArray(a)||b(B=>({...B,desktop:{...B.desktop,bindings:a}}))}async function O(c,a){let B=await s.bindBot(c,a);return F(B),B}async function z(c){let a=await s.unbindBot(c);return F(a),a}async function $(c){let a=await t.answerApproval(c);return await S(),a}function I(){m&&(p!==null&&clearTimeout(p),p=setTimeout(()=>{p=null,m&&S()},150))}function P(c){typeof c!="string"||c===""||b(a=>a.feedStatus===c?a:{...a,feedStatus:c})}async function _(){if(!m){m=!0;try{e?.start?.()}catch{}b(c=>({...c,feedStatus:Bt(e)})),await Promise.allSettled([S(),A(),T()])}}function U(){m=!1,p!==null&&(clearTimeout(p),p=null);try{e?.stop?.()}catch{}b(c=>({...c,feedStatus:Bt(e)}))}return typeof e?.setHandlers=="function"&&e.setHandlers({onEvent:()=>{I()},onStatus:c=>{P(c)},refresh:()=>{S()}}),{getSnapshot(){return n},subscribe(c){return typeof c!="function"?()=>{}:(l.add(c),()=>{l.delete(c)})},start:_,stop:U,refreshAll:h,refreshBots:S,refreshCatalog:T,refreshDesktop:A,assignSession:x,removeSessions:v,pruneMappings:H,setGuideSeen:E,bindBot:O,unbindBot:z,answerApproval:$,handleFeedEvent:I,setFeedStatus:P,botSessionMap(){let c=n.bots.value?.bots;return K({bots:Array.isArray(c)?c:[],mappings:n.desktop.sessions})},botStatus(c){let a=n.bots.value?.work??{},B=Array.isArray(a.approvals)?a.approvals:[];return R(c,a,B)}}}var vt="dsh-bots-style",$t=`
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
`;var i=lt(require("react"),1);var d=lt(require("react"),1);var Ut=Object.freeze({ids:[],byId:{}}),Ze=Object.freeze({}),kt=40,Wt=24,Ke=250;function xt(){}function Zt(t){if(typeof t=="string"&&t!=="")return t;try{if(t&&typeof t.getSnapshot=="function"){let e=t.getSnapshot();if(typeof e=="string"&&e!=="")return e;if(e&&typeof e.active=="string"&&e.active!=="")return e.active}}catch{}return typeof navigator<"u"&&typeof navigator.language=="string"&&navigator.language!==""?navigator.language:"en"}function Nt(t,e){let s=Zt(e);return(o,r)=>{if(typeof t=="function")try{let n=t(o,r);if(typeof n=="string"&&n!==""&&n!==o)return n}catch{}return J(s,o,r)}}function Je(t){if(!t||typeof t.getSnapshot!="function")return null;try{let e=t.getSnapshot();return e&&typeof e=="object"?e:null}catch{return null}}function Kt(t){let e=d.default.useCallback(o=>{if(t&&typeof t.subscribe=="function"){let r=t.subscribe(o);return typeof r=="function"?r:xt}return xt},[t]),s=d.default.useCallback(()=>Je(t),[t]);return d.default.useSyncExternalStore(e,s,s)}function St(t){if(!t||typeof t.getSnapshot!="function")return Ut;try{let e=t.getSnapshot();if(e&&typeof e=="object")return e}catch{}return Ut}function Qe(t){let e=t&&t.list,[s,o]=d.default.useState(()=>St(e));return d.default.useEffect(()=>{if(o(St(e)),!e||typeof e.subscribe!="function")return;let r=!0,n=()=>{if(r)try{o(St(e))}catch{}},l;try{l=e.subscribe(n)}catch{l=void 0}return()=>{r=!1,typeof l=="function"&&l()}},[e]),s}function Xe(t){if(!t||typeof t!="object")return[];if(Array.isArray(t))return t.filter(n=>n&&typeof n=="object");if(Array.isArray(t.items))return t.items.filter(n=>n&&typeof n=="object");let e=t.byId;if(!e||typeof e!="object")return[];let s=Array.isArray(t.ids)?t.ids:Object.keys(e),o=[],r=new Set;for(let n of s){if(typeof n!="string"||n===""||r.has(n))continue;let l=e[n];!l||typeof l!="object"||(r.add(n),o.push({...l,id:typeof l.id=="string"&&l.id!==""?l.id:n}))}return o}function Yt(t,e=""){for(let s of["title","displayTitle","name"])if(typeof t?.[s]=="string"&&t[s].trim()!=="")return t[s].trim();return typeof e=="string"&&e!==""?e:""}function Jt(t,e){if(t&&typeof t.mainBotId=="string"&&t.mainBotId!=="")return t.mainBotId;if(Array.isArray(t?.mainBotIds)){let o=t.mainBotIds.find(r=>typeof r=="string"&&r!=="");if(o!==void 0)return o}let s=e.find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:null}function Qt(t,e){let s=Array.isArray(t)?t:[];if(e==null)return s;let o=s.findIndex(r=>r.id===e);return o<=0?s:[s[o],...s.slice(0,o),...s.slice(o+1)]}function Re(t,e){return!t||typeof t!="object"?!1:e!=null&&t.id===e?!0:t.isMain===!0||t.main===!0||t.role==="\u4E3B\u7406 Bot"}function ts(t){if(typeof t=="function")try{let e=t();if(typeof e=="number"&&Number.isFinite(e))return e}catch{}return t instanceof Date&&Number.isFinite(t.getTime())?t.getTime():typeof t=="number"&&Number.isFinite(t)?t:Date.now()}function es(t,e,s){let o=Number(t);if(!Number.isFinite(o))return"";let r=Math.round((o-e)/1e3),n=Math.abs(r);try{let l=new Intl.RelativeTimeFormat(s||void 0,{numeric:"auto"});return n<45?l.format(0,"second"):n<3600?l.format(Math.round(r/60),"minute"):n<86400?l.format(Math.round(r/3600),"hour"):n<86400*30?l.format(Math.round(r/86400),"day"):n<86400*365?l.format(Math.round(r/(86400*30)),"month"):l.format(Math.round(r/(86400*365)),"year")}catch{return new Date(o).toISOString()}}function ss(t,e){return e==="today"?t("sidebar.today"):e==="yesterday"?t("sidebar.yesterday"):e==="week"?t("sidebar.week"):e==="earlier"?t("sidebar.earlier"):""}function Vt(t){let e=typeof t=="string"?t.trim():"";return Array.from(e).slice(0,kt).join("")}function wt(t){return Array.from(t).length}async function Xt(t){if(!t)return;let e=[];if(typeof t.refreshBots=="function")try{e.push(Promise.resolve(t.refreshBots()))}catch(s){e.push(Promise.reject(s))}if(typeof t.refreshDesktop=="function")try{e.push(Promise.resolve(t.refreshDesktop()))}catch(s){e.push(Promise.reject(s))}e.length>0&&await Promise.allSettled(e)}function Rt({store:t,sessions:e,runtime:s,api:o,ui:r,t:n,locale:l,now:m,onCreateFromSession:p,onLinkSession:y,onOpenSession:w}){let g=d.default.useMemo(()=>Nt(n,l),[n,l]),N=Zt(l),b=Kt(t),S=Qe(e),[T,A]=d.default.useState(""),h=T.trim(),[k,x]=d.default.useState({status:"idle",items:[],hasMore:!1,query:""});d.default.useEffect(()=>{if(h===""){x(f=>f.status==="idle"&&f.items.length===0?f:{status:"idle",items:[],hasMore:!1,query:""});return}let a=typeof AbortController=="function"?new AbortController:{signal:void 0,abort(){}};x({status:"loading",items:[],hasMore:!1,query:h});let B=!1,C=setTimeout(()=>{if(B)return;let f;try{if(typeof e?.search!="function")throw new Error("search unavailable");f=e.search(h,a.signal)}catch(u){f=Promise.reject(u)}Promise.resolve(f).then(u=>{if(B||a.signal?.aborted===!0)return;if(u!==null&&typeof u=="object"&&u.ok===!1){x({status:"error",items:[],hasMore:!1,query:h});return}let j=u!==null&&typeof u=="object"&&u.ok===!0?u.value:u,M=Array.isArray(j?.items)?j.items.filter(G=>G!==null&&typeof G=="object"):[];x({status:"ready",items:M,hasMore:j?.hasMore===!0,query:h})},()=>{B||a.signal?.aborted===!0||x({status:"error",items:[],hasMore:!1,query:h})})},Ke);return()=>{B=!0,clearTimeout(C),a.abort()}},[h,e]);let v=d.default.useMemo(()=>{let a=b?.bots?.value??null,B=Array.isArray(a?.bots)?a.bots.filter(u=>u&&typeof u=="object"&&typeof u.id=="string"&&u.id!==""):[],C=Jt(a,B),f;if(t&&typeof t.botSessionMap=="function")try{f=t.botSessionMap()}catch{f=void 0}if(!f){let u=b?.desktop?.sessions&&typeof b.desktop.sessions=="object"?b.desktop.sessions:{};f=K({bots:B,mappings:u})}return{bots:B,orderedBots:Qt(B,C),mainBotId:C,botSessionMap:f}},[b,t]),H=d.default.useMemo(()=>Xe(S),[S]),E=d.default.useMemo(()=>{let a=ct({items:H,botSessionMap:v.botSessionMap,bots:v.bots,mainBotId:v.mainBotId,...m===void 0?{}:{now:m}});return Array.isArray(a?.history)?a.history:[]},[H,v,m]),F=S&&typeof S=="object"&&S.byId&&typeof S.byId=="object"?S.byId:Ze,O=d.default.useMemo(()=>(Array.isArray(k.items)?k.items:[]).map((a,B)=>{let C=typeof a.sessionId=="string"&&a.sessionId!==""?a.sessionId:typeof a.id=="string"&&a.id!==""?a.id:`result-${B}`;return{id:C,sessionId:C,snippet:typeof a.snippet=="string"?a.snippet:"",title:Yt(F[C],C)}}),[k.items,F]),z=d.default.useMemo(()=>pt({items:O,sessionsById:F,botSessionMap:v.botSessionMap,bots:v.bots,mainBotId:v.mainBotId}),[O,F,v]),$=ts(m),I=h!=="",P=I&&k.query!==h?"loading":k.status,_=a=>{if(typeof a!="string"||a==="")return;if(typeof w=="function"){try{Promise.resolve(w(a)).catch(xt)}catch{}return}if(!r||typeof r.openSession!="function")return;let B=()=>{try{r.openSession(a,"explicit-session")}catch{}};e&&typeof e.refresh=="function"?Promise.resolve().then(()=>e.refresh()).then(B,B):B()},U=(a,B,{unassigned:C})=>{let f=typeof a.id=="string"&&a.id!==""?a.id:typeof a.sessionId=="string"&&a.sessionId!==""?a.sessionId:"";if(f==="")return null;let u=Yt(a,f),j=B==="search",M=Number(a.updatedAt),G=Number.isFinite(M)&&!Number.isNaN(new Date(M).getTime()),D=G?es(M,$,N):"",W=j&&typeof a.snippet=="string"?a.snippet:"";return d.default.createElement("li",{key:f,className:"dshBotsHistoryRow",...j?{"data-bot-search-row":""}:{"data-bot-history-row":""},"data-session-id":f},d.default.createElement("div",{className:"dshBotsHistoryMain"},d.default.createElement("span",{className:"dshBotsHistoryTitle"},u),!j&&G?d.default.createElement("time",{className:"dshBotsHistoryTime",dateTime:new Date(M).toISOString()},D):null),W!==""?d.default.createElement("p",{className:"dshBotsHistorySnippet"},W):null,d.default.createElement("div",{className:"dshBotsHistoryActions"},d.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-bot-history-action":"open",onClick:()=>_(f)},g("history.open")),C?d.default.createElement(d.default.Fragment,null,d.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-bot-history-action":"create",onClick:()=>{typeof p=="function"&&p(f,u)}},g("history.createFromSession")),d.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-bot-history-action":"link",onClick:()=>{typeof y=="function"&&y(f,u)}},g("history.linkToBot"))):null))},c;if(I)if(P==="loading")c=d.default.createElement("div",{className:"dshBotsHistorySearch","data-bot-history-results":!0},d.default.createElement("div",{className:"dshBotsHistoryLoading","data-bot-history-loading":!0},g("common.loading")));else if(P==="error")c=d.default.createElement("div",{className:"dshBotsHistorySearch","data-bot-history-results":!0},d.default.createElement("p",{className:"dshBotsError",role:"alert","data-bot-history-error":!0},g("history.searchError")));else{let a=Array.isArray(z.botGroups)?z.botGroups:[],B=Array.isArray(z.history)?z.history:[],C=a.length===0&&B.length===0;c=d.default.createElement("div",{className:"dshBotsHistorySearch","data-bot-history-results":!0},C?d.default.createElement("div",{className:"dshBotsHistoryEmpty","data-bot-history-search-empty":!0},g("history.searchEmpty")):d.default.createElement(d.default.Fragment,null,a.map(f=>{let u=f?.bot??{},j=typeof u.id=="string"?u.id:"",M=typeof u.name=="string"&&u.name.trim()!==""?u.name.trim():j,G=Array.isArray(f?.items)?f.items:[];return d.default.createElement("div",{className:"dshBotsHistorySearchGroup","data-search-bot-group":j,key:`bot-${j}`},d.default.createElement("div",{className:"dshBotsHistorySearchBot"},M),d.default.createElement("ul",{className:"dshBotsHistoryList"},G.map(D=>U(D,"search",{unassigned:!1}))))}),B.map((f,u)=>{let j=Array.isArray(f?.items)?f.items:[];return d.default.createElement("div",{className:"dshBotsHistorySearchGroup","data-search-history-group":!0,key:`history-${u}`},d.default.createElement("div",{className:"dshBotsHistorySearchBot"},g("sidebar.history")),d.default.createElement("ul",{className:"dshBotsHistoryList"},j.map(M=>U(M,"search",{unassigned:!0}))))})),k.hasMore?d.default.createElement("p",{className:"dshBotsHint","data-bot-history-more":!0},g("history.searchMore",{count:O.length})):null)}else E.length===0?c=d.default.createElement("div",{className:"dshBotsHistoryBuckets","data-bot-history-list":!0},d.default.createElement("div",{className:"dshBotsHistoryEmpty","data-bot-history-empty":!0},g("history.empty"))):c=d.default.createElement("div",{className:"dshBotsHistoryBuckets","data-bot-history-list":!0},E.map((a,B)=>{let C=typeof a?.bucket=="string"?a.bucket:void 0,f=ss(g,C),u=Array.isArray(a?.items)?a.items:[];return d.default.createElement("div",{className:"dshBotsHistoryBucket","data-history-bucket":C,key:C??`history-${B}`},f!==""?d.default.createElement("div",{className:"dshBotsHistoryBucketTitle"},f):null,d.default.createElement("ul",{className:"dshBotsHistoryList"},u.map(j=>U(j,"history",{unassigned:!0}))))}));return d.default.createElement("div",{className:"dshBotsHistory","data-dsh-bots":"history"},d.default.createElement("div",{className:"dshBotsHistorySearchRow"},d.default.createElement("input",{type:"search",className:"dshBotsHistorySearchInput","data-bot-history-search":!0,"aria-label":g("history.search"),placeholder:g("history.searchPlaceholder"),value:T,onChange:a=>A(a.target.value)})),c)}function te({open:t=!1,sessionId:e,displayTitle:s,bots:o,store:r,runtime:n,api:l,ui:m,t:p,locale:y,onClose:w,onDone:g}){let N=d.default.useMemo(()=>Nt(p,y),[p,y]),[b,S]=d.default.useState(()=>Vt(s)),[T,A]=d.default.useState(""),[h,k]=d.default.useState(""),[x,v]=d.default.useState(!1),[H,E]=d.default.useState("");if(d.default.useEffect(()=>{t&&(S(Vt(s)),A(""),k(""),v(!1),E(""))},[t,e,s]),!t)return null;let F=b.trim(),O=T.trim(),z=h.trim(),$=wt(F)>=1&&wt(F)<=kt&&wt(O)<=Wt&&typeof e=="string"&&e!=="";async function I(P){if(P&&typeof P.preventDefault=="function"&&P.preventDefault(),!(x||!$)){v(!0),E("");try{let _=await n.createBot({name:F,role:O,instructions:z,workDir:`~/\u9E4F\u5B9D Bot/${F}`}),c=(await n.linkSession({botId:_.id,sessionId:e,makeCurrent:!0})??{}).sessionId,a=c??_.sessionId;await l.assignSession({sessionId:a,botId:_.id,source:"history-create"}),c!==e&&await l.assignSession({sessionId:e,botId:_.id,source:"history-create"}),await Xt(r),v(!1),typeof g=="function"&&g(c)}catch(_){v(!1),E(ot(N,_))}}}return d.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"history-dialog",role:"presentation"},d.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-create-from-session-title","data-bot-dialog":"create-from-session"},d.default.createElement("div",{className:"dshBotsModalHead"},d.default.createElement("h3",{id:"dsh-bots-create-from-session-title",className:"dshBotsModalTitle"},N("history.createTitle")),d.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:x,onClick:()=>w?.()},N("history.cancel"))),d.default.createElement("form",{className:"dshBotsModalForm",onSubmit:I},d.default.createElement("div",{className:"dshBotsModalBody"},typeof s=="string"&&s.trim()!==""?d.default.createElement("p",{className:"dshBotsHint","data-bot-dialog-session-title":!0},s.trim()):null,d.default.createElement("div",{className:"dshBotsField"},d.default.createElement("label",{htmlFor:"dsh-bots-create-name"},N("history.name")),d.default.createElement("input",{id:"dsh-bots-create-name","data-bot-field":"name",type:"text",value:b,maxLength:kt,required:!0,autoFocus:!0,onChange:P=>S(P.target.value)})),d.default.createElement("div",{className:"dshBotsField"},d.default.createElement("label",{htmlFor:"dsh-bots-create-role"},N("history.role")),d.default.createElement("input",{id:"dsh-bots-create-role","data-bot-field":"role",type:"text",value:T,maxLength:Wt,onChange:P=>A(P.target.value)})),d.default.createElement("div",{className:"dshBotsField"},d.default.createElement("label",{htmlFor:"dsh-bots-create-instructions"},N("history.instructions")),d.default.createElement("textarea",{id:"dsh-bots-create-instructions","data-bot-field":"instructions",value:h,onChange:P=>k(P.target.value)})),H!==""?d.default.createElement("p",{className:"dshBotsError",role:"alert","data-bot-dialog-error":!0},H):null),d.default.createElement("div",{className:"dshBotsModalFooter"},d.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:x,onClick:()=>w?.()},N("history.cancel")),d.default.createElement("button",{type:"submit",className:"dshBotsBtn dshBotsBtnPrimary","data-bot-dialog-submit":!0,disabled:x||!$},N(x?"history.busy":"history.submit"))))))}function ee({open:t=!1,sessionId:e,displayTitle:s,bots:o,store:r,runtime:n,api:l,t:m,locale:p,onClose:y,onDone:w}){let g=d.default.useMemo(()=>Nt(m,p),[m,p]),N=Kt(r),b=Array.isArray(o)?o.filter(I=>I&&typeof I=="object"&&typeof I.id=="string"&&I.id!==""):[],S=Jt(N?.bots?.value??null,b),T=Qt(b,S),A=T.map(I=>I.id).join("|"),[h,k]=d.default.useState(""),[x,v]=d.default.useState(!1),[H,E]=d.default.useState(""),[F,O]=d.default.useState("");if(d.default.useEffect(()=>{t&&(v(!1),E(""),O(""),k(I=>typeof I=="string"&&I!==""&&T.some(P=>P.id===I)?I:T.length>0?T[0].id:""))},[t,e,A]),!t)return null;let z=typeof e=="string"&&e!==""&&T.length>0&&h!=="";async function $(I){if(I&&typeof I.preventDefault=="function"&&I.preventDefault(),!(x||!z)){v(!0),E(""),O("");try{let P=T.find(U=>U.id===h);await n.linkSession({botId:h,sessionId:e,makeCurrent:!1}),await l.assignSession({sessionId:e,botId:h,source:"bot-link"}),await Xt(r),v(!1);let _=P&&typeof P.name=="string"&&P.name.trim()!==""?P.name.trim():h;O(g("history.linked",{name:_})),typeof w=="function"&&w(h)}catch(P){v(!1),E(ot(g,P))}}}return d.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"history-dialog",role:"presentation"},d.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-link-session-title","data-bot-dialog":"link-session"},d.default.createElement("div",{className:"dshBotsModalHead"},d.default.createElement("h3",{id:"dsh-bots-link-session-title",className:"dshBotsModalTitle"},g("history.linkTitle")),d.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:x,onClick:()=>y?.()},g("history.cancel"))),d.default.createElement("form",{className:"dshBotsModalForm",onSubmit:$},d.default.createElement("div",{className:"dshBotsModalBody"},typeof s=="string"&&s.trim()!==""?d.default.createElement("p",{className:"dshBotsHint","data-bot-dialog-session-title":!0},s.trim()):null,T.length===0?d.default.createElement("p",{className:"dshBotsHint","data-bot-link-no-bots":!0},g("history.noBots")):d.default.createElement("div",{className:"dshBotsList",role:"radiogroup","aria-label":g("history.linkTitle")},T.map(I=>{let P=typeof I.name=="string"&&I.name.trim()!==""?I.name.trim():I.id;return d.default.createElement("label",{key:I.id,className:"dshBotsListItem dshBotsHistoryRadio","data-link-bot":I.id},d.default.createElement("input",{type:"radio",name:"dsh-bots-link-bot",value:I.id,checked:h===I.id,onChange:()=>k(I.id)}),d.default.createElement("span",{className:"dshBotsHistoryRadioName"},P),Re(I,S)?d.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},g("home.mainBadge")):null)})),F!==""?d.default.createElement("p",{className:"dshBotsHint",role:"status","data-bot-dialog-linked":!0},F):null,H!==""?d.default.createElement("p",{className:"dshBotsError",role:"alert","data-bot-dialog-error":!0},H):null),d.default.createElement("div",{className:"dshBotsModalFooter"},d.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:x,onClick:()=>y?.()},g("history.cancel")),d.default.createElement("button",{type:"submit",className:"dshBotsBtn dshBotsBtnPrimary","data-bot-dialog-submit":!0,disabled:x||!z},g(x?"history.busy":"history.submit"))))))}var se=Object.freeze({ids:[],byId:{}});function Ct(t){let e=i.default.useCallback(o=>{if(t&&typeof t.subscribe=="function"){let r=t.subscribe(o);return typeof r=="function"?r:()=>{}}return()=>{}},[t]),s=i.default.useCallback(()=>{try{let o=t&&typeof t.getSnapshot=="function"?t.getSnapshot():null;if(typeof o=="string")return o;if(o&&typeof o=="object"&&typeof o.active=="string")return o.active}catch{}return null},[t]);return i.default.useSyncExternalStore(e,s,s)}function ne(t,e){let s=Ct(t);return i.default.useCallback((o,r)=>{if(typeof e=="function")try{let n=e(o,r);if(typeof n=="string"&&n!==""&&n!==o)return n}catch{}return J(s,o,r)},[e,s])}function ft(t,e){return typeof e=="string"&&e.trim()!==""?e:ot(t,e)}function At(t){if(!t||typeof t.getSnapshot!="function")return se;try{let e=t.getSnapshot();if(e&&typeof e=="object")return e}catch{}return se}function os(t){let e=t&&t.list,[s,o]=i.default.useState(()=>At(e));return i.default.useEffect(()=>{if(o(At(e)),!e||typeof e.subscribe!="function")return;let r=!0,n=()=>{if(r)try{o(At(e))}catch{}},l;try{l=e.subscribe(n)}catch{l=void 0}return()=>{r=!1,typeof l=="function"&&l()}},[e]),s}function rs(t){if(!t||typeof t!="object")return[];if(Array.isArray(t))return t.filter(n=>n&&typeof n=="object");if(Array.isArray(t.items))return t.items.filter(n=>n&&typeof n=="object");let e=t.byId;if(!e||typeof e!="object")return[];let s=Array.isArray(t.ids)?t.ids:Object.keys(e),o=[],r=new Set;for(let n of s){if(typeof n!="string"||n===""||r.has(n))continue;let l=e[n];!l||typeof l!="object"||(r.add(n),o.push({...l,id:typeof l.id=="string"&&l.id!==""?l.id:n}))}return o}function ns(t){for(let e of["title","displayTitle","name"])if(typeof t?.[e]=="string"&&t[e].trim()!=="")return t[e].trim();return typeof t?.id=="string"?t.id:""}function oe(t){let e=Number(t?.updatedAt);return Number.isFinite(e)?e:0}function is(t,e){return typeof e!="string"||e===""?!0:t&&typeof t.botOf=="function"?t.botOf(e)!==void 0:t&&t.map instanceof Map?t.map.has(e):!1}function Tt(t,e){if(t&&typeof t.mainBotId=="string"&&t.mainBotId!=="")return t.mainBotId;if(Array.isArray(t?.mainBotIds)){let o=t.mainBotIds.find(r=>typeof r=="string"&&r!=="");if(o!==void 0)return o}let s=(Array.isArray(e)?e:[]).find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:null}function ie(t,e){let s=Array.isArray(t)?t:[];if(e==null)return s;let o=s.findIndex(r=>r.id===e);return o<=0?s:[s[o],...s.slice(0,o),...s.slice(o+1)]}function as(t,e){if(!t||typeof t!="object"||typeof e!="string")return null;let s=t[e];return s&&typeof s=="object"?s:null}function ls(t,e){return!t||typeof t!="object"||typeof e!="string"||e===""?!1:Object.values(t).some(s=>s!==null&&typeof s=="object"&&s.packageId===e)}function ae(t){if(typeof t=="string"&&t.trim()!=="")return t.startsWith("data:")?t:`data:image/png;base64,${t}`;if(t&&typeof t=="object"){for(let e of["dataUrl","dataURL","url","src"])if(typeof t[e]=="string"&&t[e]!=="")return t[e].startsWith("data:")?t[e]:`data:image/png;base64,${t[e]}`;for(let e of["base64","data"])if(typeof t[e]=="string"&&t[e]!=="")return`data:${typeof t.mime=="string"&&t.mime!==""?t.mime:typeof t.contentType=="string"&&t.contentType!==""?t.contentType:"image/png"};base64,${t[e]}`;if(t.avatar&&typeof t.avatar=="object")return ae(t.avatar)}return null}function ds(t){let e=typeof t=="string"?t.trim():"";if(e==="")return"?";let s=Array.from(e)[0];return/^[a-z]$/i.test(s)?s.toUpperCase():s}function us(t,e){if(t==null||t==="")return"";let s=t instanceof Date?t:new Date(typeof t=="number"?t:String(t));if(Number.isNaN(s.getTime()))return typeof t=="string"?t:"";try{return new Intl.DateTimeFormat(/^zh/i.test(String(e??""))?"zh-CN":"en",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(s)}catch{return s.toISOString()}}function cs(t,e){if(e?.status==="approval")return t("status.approval");if(e?.status==="running"){let s=typeof e.tool=="string"&&e.tool!==""?e.tool:typeof e.said=="string"&&e.said!==""?e.said:"";return s===""?t("status.running"):t("status.runningDetail",{detail:s})}return t("status.idle")}function ps(t){return t?.status==="approval"?"dshBotsStatus dshBotsStatusApproval":t?.status==="running"?"dshBotsStatus dshBotsStatusRunning":"dshBotsStatus dshBotsStatusIdle"}function fs(t,e){return/^zh/i.test(String(e??""))?typeof t.descriptionZh=="string"&&t.descriptionZh.trim()!==""?t.descriptionZh:typeof t.descriptionEn=="string"?t.descriptionEn:"":typeof t.descriptionEn=="string"&&t.descriptionEn.trim()!==""?t.descriptionEn:typeof t.descriptionZh=="string"?t.descriptionZh:""}function Mt({size:t=18,active:e=!1,variant:s="bot",className:o}){let r=["dshBotsNavIcon",e?"dshBotsNavIconActive":"",typeof o=="string"?o:""].filter(Boolean).join(" "),n=s==="market";return i.default.createElement("svg",{className:r,width:t,height:t,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:e?2:1.7,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",focusable:"false","data-variant":n?"market":"bot"},n?i.default.createElement(i.default.Fragment,null,i.default.createElement("path",{d:"M4.5 9.5 5.8 6a2 2 0 0 1 1.9-1.3h8.6A2 2 0 0 1 18.2 6l1.3 3.5"}),i.default.createElement("rect",{x:"4",y:"9.5",width:"16",height:"9.5",rx:"3"}),i.default.createElement("circle",{cx:"9",cy:"14",r:"1",fill:"currentColor",stroke:"none"}),i.default.createElement("circle",{cx:"15",cy:"14",r:"1",fill:"currentColor",stroke:"none"}),i.default.createElement("path",{d:"M9.5 16.8h5"})):i.default.createElement(i.default.Fragment,null,i.default.createElement("rect",{x:"4",y:"8",width:"16",height:"11",rx:"3.5"}),i.default.createElement("path",{d:"M12 8V4.5"}),i.default.createElement("circle",{cx:"12",cy:"3.4",r:"1"}),i.default.createElement("circle",{cx:"9",cy:"13",r:"1",fill:"currentColor",stroke:"none"}),i.default.createElement("circle",{cx:"15",cy:"13",r:"1",fill:"currentColor",stroke:"none"}),i.default.createElement("path",{d:"M9.5 16.2h5"})))}function hs({bot:t,runtime:e}){let s=t&&t.avatar&&typeof t.avatar=="object"&&typeof t.avatar.ref=="string"?t.avatar.ref:"",[o,r]=i.default.useState(null);return i.default.useEffect(()=>{if(s===""||!e||typeof e.avatar!="function"){r(null);return}let n=!1;return r(null),Promise.resolve().then(()=>e.avatar(t.id)).then(l=>{n||r(ae(l))}).catch(()=>{n||r(null)}),()=>{n=!0}},[s,t?.id,e]),typeof o=="string"&&o!==""?i.default.createElement("span",{className:"dshBotsAvatar"},i.default.createElement("img",{src:o,alt:""})):i.default.createElement("span",{className:"dshBotsAvatar dshBotsAvatarFallback"},i.default.createElement("span",{"aria-hidden":"true"},ds(t?.name)))}function ms({bot:t,mainBotId:e,status:s,binding:o,hasApproval:r,runtime:n,sessions:l,ui:m,locale:p,t:y,onOpenSettings:w,onOpenPublish:g,onOpenApprovals:N}){let b=Ct(p),S=e!=null&&t.id===e,T=typeof t.preview=="string"&&t.preview.trim()!==""?t.preview.trim():"",A=t.lastAt!==void 0&&t.lastAt!==null?us(t.lastAt,b):"";async function h(){try{await tt({bot:t,ui:m,sessions:l})}catch{}}return i.default.createElement("div",{className:`dshBotsCard${S?" dshBotsCardMain":""}`,"data-bot-card":t.id,"data-main-bot":S?"true":void 0},i.default.createElement("div",{className:"dshBotsCardHead"},i.default.createElement(hs,{bot:t,runtime:n}),i.default.createElement("div",null,i.default.createElement("div",{className:"dshBotsRow"},i.default.createElement("h4",{className:"dshBotsCardTitle"},typeof t.name=="string"&&t.name.trim()!==""?t.name:t.id),S?i.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},y("home.mainBadge")):null,i.default.createElement("span",{className:ps(s),"data-bot-status":s?.status??"idle"},cs(y,s))),typeof t.role=="string"&&t.role.trim()!==""?i.default.createElement("p",{className:"dshBotsCardMeta"},t.role):null,o!==null?i.default.createElement("div",{className:"dshBotsRow"},i.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeSource"},y("home.marketVersion",{version:typeof o.version=="string"?o.version:""}))):null)),T!==""?i.default.createElement("p",{className:"dshBotsCardDesc"},T):null,A!==""?i.default.createElement("p",{className:"dshBotsCardMeta"},y("home.lastAt",{time:A})):null,i.default.createElement("div",{className:"dshBotsCardActions"},i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall",onClick:()=>{h()}},y("home.open")),i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>w?.(t)},y("home.settings")),i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>g?.(t)},y("home.share")),r?i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger",onClick:()=>N?.()},y("home.handleApproval")):null))}function ys({entry:t,created:e,active:s,onOpenCreate:o,t:r}){let n=typeof t.title=="string"&&t.title.trim()!==""?t.title:typeof t.packageId=="string"&&t.packageId!==""?t.packageId:t.id,l=typeof t.owner=="string"?t.owner:"",m=typeof t.version=="string"?t.version:"",p=Number.isFinite(Number(t.summary?.skills))?Number(t.summary.skills):0,y=Number.isFinite(Number(t.summary?.connectors))?Number(t.summary.connectors):0,w=fs(t,s),g=[r("home.publisherLabel",{owner:l}),r("home.versionLabel",{version:m}),r("home.skillsLabel",{count:p}),r("home.connectorsLabel",{count:y})].join(" \xB7 ");return i.default.createElement("div",{className:"dshBotsCard","data-catalog-card":t.id??t.packageId},i.default.createElement("div",{className:"dshBotsRow"},i.default.createElement("h4",{className:"dshBotsCardTitle"},n),e?i.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},r("home.created")):null),i.default.createElement("p",{className:"dshBotsCardDesc"},w),i.default.createElement("p",{className:"dshBotsCardMeta"},g),i.default.createElement("div",{className:"dshBotsCardActions"},i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>o?.("market",t)},r("home.view")),i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall",onClick:()=>o?.("market",t)},r("home.create"))))}function re({sourceType:t,title:e,entries:s,catalog:o,bindings:r,onOpenCreate:n,onRetry:l,locale:m,t:p}){let y=Ct(m),w=o?.status??"idle",g=typeof o?.error=="string"&&o.error.trim()!==""?o.error:"",N=Array.isArray(s)?s:[],b;return N.length>0?b=i.default.createElement("div",{className:"dshBotsGrid"},N.map(S=>i.default.createElement(ys,{key:S.id??S.packageId,entry:S,created:ls(r,S.packageId),active:y,onOpenCreate:n,t:p}))):w==="loading"||w==="idle"?b=i.default.createElement("div",{className:"dshBotsLoading"},p("common.loading")):w==="error"?b=i.default.createElement("div",{className:"dshBotsEmpty"},i.default.createElement("p",{className:"dshBotsError",role:"alert"},g!==""?g:p("home.catalogFailed")),i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>{Promise.resolve(l?.()).catch(()=>{})}},p("common.retry"))):b=i.default.createElement("div",{className:"dshBotsEmpty"},p(t==="enterprise"?"home.emptyEnterprise":"home.emptyTeam")),i.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":t},i.default.createElement("div",{className:"dshBotsSectionHead"},i.default.createElement("h3",{className:"dshBotsSectionTitle"},e)),b)}function bs({snapshot:t,store:e,runtime:s,sessions:o,t:r,error:n,onError:l}){let m=os(o),[p,y]=i.default.useState(()=>new Set),[w,g]=i.default.useState(!1),N=Array.isArray(t.bots?.value?.bots)?t.bots.value.bots:[],b=Tt(t.bots?.value??null,N),S=i.default.useMemo(()=>typeof e.botSessionMap=="function"?e.botSessionMap():K({bots:N,mappings:t.desktop?.sessions??{}}),[e,t.bots?.value,t.desktop?.sessions]),T=i.default.useMemo(()=>rs(m).filter(v=>v&&v.blank!==!0&&typeof v.id=="string"&&v.id!==""&&!is(S,v.id)).sort((v,H)=>oe(H)-oe(v)).slice(0,5),[m,S]),A=T.filter(v=>p.has(v.id)).map(v=>v.id);function h(v){y(H=>{let E=new Set(H);return E.has(v)?E.delete(v):E.add(v),E})}async function k(){if(w||b===null||A.length===0)return;g(!0),l?.("");let v=0,H="";for(let E of A)try{await s.linkSession({botId:b,sessionId:E,makeCurrent:!1}),await e.assignSession({sessionId:E,botId:b,source:"guide"})}catch(F){v+=1,H=ft(r,F)}try{await e.setGuideSeen(!0)}catch(E){v===0&&(v=1,H=ft(r,E))}g(!1),v>0?l?.(r("guide.partialError",{count:v,message:H})):y(new Set)}async function x(){if(!w){g(!0),l?.("");try{await e.setGuideSeen(!0)}catch(v){l?.(ft(r,v))}g(!1)}}return i.default.createElement("section",{className:"dshBotsCard","data-dsh-bots":"guide","aria-label":r("guide.title")},i.default.createElement("h3",{className:"dshBotsCardTitle"},r("guide.title")),i.default.createElement("p",{className:"dshBotsCardDesc"},r("guide.description")),b===null?i.default.createElement("p",{className:"dshBotsHint"},r("guide.noMain")):null,T.length===0?i.default.createElement("p",{className:"dshBotsHint"},r("guide.none")):i.default.createElement("ul",{className:"dshBotsList"},T.map(v=>{let H=ns(v);return i.default.createElement("li",{key:v.id},i.default.createElement("label",{className:"dshBotsListItem"},i.default.createElement("input",{type:"checkbox",checked:p.has(v.id),onChange:()=>h(v.id),"aria-label":r("guide.selectLabel",{title:H})}),i.default.createElement("span",null,H)))})),typeof n=="string"&&n!==""?i.default.createElement("p",{className:"dshBotsError",role:"alert"},n):null,i.default.createElement("div",{className:"dshBotsCardActions"},i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary",disabled:w||b===null||A.length===0,onClick:()=>{k()}},r(w?"guide.working":"guide.assign")),i.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:w,onClick:()=>{x()}},r("guide.dismiss"))))}function gs({approvals:t,bots:e,onAnswer:s,onClose:o,t:r,locale:n}){let l=ne(n,r),[m,p]=i.default.useState(null),[y,w]=i.default.useState({}),g=Array.isArray(t)?t.filter(A=>A&&typeof A=="object"&&typeof A.id=="string"&&A.id!==""):[],N=Array.isArray(e)?e:[],b=[],S=new Map;for(let A of g){let h=typeof A.botId=="string"?A.botId:"",k=S.get(h);if(k===void 0){let x=N.find(v=>v&&v.id===h);k={botId:h,name:x&&typeof x.name=="string"&&x.name.trim()!==""?x.name:l("approval.unknownBot"),items:[]},S.set(h,k),b.push(k)}k.items.push(A)}async function T(A,h){if(m===null){p({id:A.id,choice:h}),w(k=>{if(k[A.id]===void 0)return k;let x={...k};return delete x[A.id],x});try{await s?.({id:A.id,choice:h})}catch(k){let x=k&&typeof k=="object"&&k.code==="bot/refused"?l("approval.refusedAlways"):ft(l,k);w(v=>({...v,[A.id]:x}))}finally{p(null)}}}return i.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"approvals",role:"presentation"},i.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-approvals-title"},i.default.createElement("div",{className:"dshBotsModalHead"},i.default.createElement("h3",{id:"dsh-bots-approvals-title",className:"dshBotsModalTitle"},l("approval.title")),i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>o?.()},l("common.close"))),i.default.createElement("div",{className:"dshBotsModalBody"},b.map(A=>i.default.createElement("div",{key:A.botId!==""?A.botId:"unknown",className:"dshBotsGroup"},i.default.createElement("div",{className:"dshBotsGroupTitle"},A.name),i.default.createElement("ul",{className:"dshBotsList"},A.items.map(h=>{let k=m!==null&&m.id===h.id;return i.default.createElement("li",{key:h.id,className:"dshBotsGroup","data-approval-id":h.id},i.default.createElement("div",{className:"dshBotsRow"},h.tool?i.default.createElement("span",{className:"dshBotsBadge"},l("approval.toolLabel",{tool:h.tool})):null,h.reason?i.default.createElement("span",{className:"dshBotsCardMeta"},l("approval.reasonLabel",{reason:h.reason})):null),i.default.createElement("div",{className:"dshBotsCardActions"},i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary",disabled:k,onClick:()=>{T(h,"allow")}},l("approval.allow")),i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:k,onClick:()=>{T(h,"always")}},l("approval.always")),i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger",disabled:k,onClick:()=>{T(h,"reject")}},l("approval.reject"))),y[h.id]?i.default.createElement("p",{className:"dshBotsError",role:"alert"},y[h.id]):null)})))))))}function Bs({store:t,api:e,runtime:s,sessions:o,ui:r,locale:n,t:l,onOpenCreate:m,onOpenSettings:p,onOpenPublish:y,onOpenMarket:w,historySlot:g,pendingMenuAction:N,onClearMenuAction:b,now:S,onCreateFromSession:T,onLinkSession:A,onOpenSession:h}){let k=i.default.useSyncExternalStore(t.subscribe,t.getSnapshot,t.getSnapshot),x=ne(n,l),[v,H]=i.default.useState(!1),[E,F]=i.default.useState(""),O=k.bots?.value??null,z=Array.isArray(O?.bots)?O.bots.filter(q=>q&&typeof q=="object"&&typeof q.id=="string"&&q.id!==""):[],$=Tt(O,z),I=ie(z,$),P=O&&O.work&&typeof O.work=="object"?O.work:{},_=Array.isArray(P.approvals)?P.approvals.filter(q=>q&&typeof q=="object"):[],U=k.desktop?.bindings&&typeof k.desktop.bindings=="object"?k.desktop.bindings:{},c=k.desktop?.status,a=c===void 0||c==="ready",B=k.desktop?.onboarding?.guideSeen===!1&&a,C=k.bots?.status??"idle",f=typeof k.bots?.error=="string"&&k.bots.error.trim()!==""?k.bots.error:"",u=k.catalog??{},j=Array.isArray(u.entries)?u.entries:[],M=j.filter(q=>q&&q.sourceType==="enterprise"),G=j.filter(q=>q&&q.sourceType==="team"),D=typeof g=="function"?g():g;i.default.useEffect(()=>{v&&_.length===0&&H(!1)},[v,_.length]);let W=i.default.useCallback(()=>{if(typeof t.refreshCatalog=="function")return t.refreshCatalog({force:!0})},[t]),it=i.default.useCallback(()=>{if(typeof t.refreshBots=="function")return t.refreshBots()},[t]),yt=i.default.useCallback(async q=>{if(typeof t.answerApproval=="function")return t.answerApproval(q);let et=await s?.answerApproval?.(q);return typeof t.refreshBots=="function"&&await t.refreshBots(),et},[t,s]),V;return I.length>0?V=i.default.createElement("div",{className:"dshBotsGrid"},I.map(q=>i.default.createElement(ms,{key:q.id,bot:q,mainBotId:$,status:R(q.id,P,_),binding:as(U,q.id),hasApproval:_.some(et=>et.botId===q.id),runtime:s,sessions:o,ui:r,locale:n,t:x,onOpenSettings:p,onOpenPublish:y,onOpenApprovals:()=>H(!0)}))):C==="loading"||C==="idle"?V=i.default.createElement("div",{className:"dshBotsLoading"},x("common.loading")):C==="error"?V=i.default.createElement("div",{className:"dshBotsEmpty"},i.default.createElement("p",{className:"dshBotsError",role:"alert"},f!==""?f:x("home.loadFailed")),i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>{Promise.resolve(it()).catch(()=>{})}},x("common.retry"))):V=i.default.createElement("div",{className:"dshBotsEmpty"},x("home.myBotsEmpty")),i.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"home"},i.default.createElement("header",{className:"dshBotsHeader"},i.default.createElement("div",null,i.default.createElement("h2",{className:"dshBotsTitle"},x("home.title")),i.default.createElement("p",{className:"dshBotsSubtitle"},x("home.subtitle"))),i.default.createElement("div",{className:"dshBotsRow"},i.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary",onClick:()=>m?.("blank")},x("home.newBot")),i.default.createElement("button",{type:"button",className:"dshBotsBtn",onClick:()=>w?.()},x("home.market")))),B?i.default.createElement(bs,{snapshot:k,store:t,runtime:s,sessions:o,t:x,error:E,onError:F}):null,!B&&E!==""?i.default.createElement("p",{className:"dshBotsError",role:"alert"},E):null,i.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"my-bots"},i.default.createElement("div",{className:"dshBotsSectionHead"},i.default.createElement("h3",{className:"dshBotsSectionTitle"},x("home.myBots"))),V),i.default.createElement(re,{sourceType:"enterprise",title:x("home.enterpriseBots"),entries:M,catalog:u,bindings:U,onOpenCreate:m,onRetry:W,locale:n,t:x}),i.default.createElement(re,{sourceType:"team",title:x("home.teamBots"),entries:G,catalog:u,bindings:U,onOpenCreate:m,onRetry:W,locale:n,t:x}),i.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"history"},i.default.createElement("div",{className:"dshBotsSectionHead"},i.default.createElement("h3",{className:"dshBotsSectionTitle"},x("home.history"))),D??i.default.createElement(Rt,{store:t,sessions:o,runtime:s,api:e,ui:r,t:x,locale:n,now:S,onCreateFromSession:T,onLinkSession:A,onOpenSession:h})),i.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"temp-chat"},i.default.createElement("div",{className:"dshBotsRow"},i.default.createElement("button",{type:"button",className:"dshBotsBtn",onClick:()=>r?.startSession?.()},x("home.tempChat")),i.default.createElement("span",{className:"dshBotsHint"},x("home.tempHint")))),v?i.default.createElement(gs,{approvals:_,bots:I,onAnswer:yt,onClose:()=>H(!1),t:x,locale:n}):null)}function le(t={}){let{store:e,api:s,runtime:o,sessions:r,ui:n,locale:l,t:m,layout:p,onOpenCreate:y,onOpenSettings:w,onOpenPublish:g,onOpenMarket:N,historySlot:b,menuActionStore:S,now:T}=t,A=i.default.useCallback(f=>{if(S&&typeof S.subscribe=="function"){let u=S.subscribe(f);return typeof u=="function"?u:()=>{}}return()=>{}},[S]),h=i.default.useCallback(()=>S&&typeof S.getSnapshot=="function"?S.getSnapshot():null,[S]),k=i.default.useSyncExternalStore(A,h,h),x=i.default.useCallback(f=>{if(e&&typeof e.subscribe=="function"){let u=e.subscribe(f);return typeof u=="function"?u:()=>{}}return()=>{}},[e]),v=i.default.useCallback(()=>{if(e&&typeof e.getSnapshot=="function")try{let f=e.getSnapshot();return f&&typeof f=="object"?f:null}catch{return null}return null},[e]),H=i.default.useSyncExternalStore(x,v,v),E=i.default.useMemo(()=>{let f=H?.bots?.value??null,u=Array.isArray(f?.bots)?f.bots.filter(M=>M&&typeof M=="object"&&typeof M.id=="string"&&M.id!==""):[],j=Tt(f,u);return ie(u,j)},[H]),F=i.default.useCallback(()=>{S&&typeof S.clear=="function"&&S.clear()},[S]),[O,z]=i.default.useState(null);i.default.useEffect(()=>{if(k==null)return;let f=k.sessionId;if(typeof f!="string"||f==="")return;let u=k.kind==="link-session"?"link-session":"create-from-session";z({kind:u,sessionId:f,displayTitle:k.displayTitle})},[k]);let $=i.default.useCallback(()=>{z(null),F()},[F]),I=i.default.useCallback((f,u,j)=>{typeof u!="string"||u===""||z({kind:f,sessionId:u,displayTitle:j})},[]),P=i.default.useCallback((f,u)=>{I("create-from-session",f,u)},[I]),_=i.default.useCallback((f,u)=>{I("link-session",f,u)},[I]),U=i.default.useCallback(async f=>{if(!(typeof f!="string"||f===""))try{typeof r?.refresh=="function"&&await r.refresh(),typeof n?.openSession=="function"&&n.openSession(f,"explicit-session")}catch{}},[r,n]),c=i.default.useCallback(async f=>{if($(),typeof f=="string"&&f!==""){try{await tt({bot:{sessionId:f},ui:n,sessions:r})}catch{}return}try{p?.selectPanel?.("bots")}catch{}},[$,n,r,p]),a=i.default.useCallback(async f=>{let u=E.find(j=>j.id===f);if($(),u&&typeof u.sessionId=="string"&&u.sessionId!==""){try{await tt({bot:u,ui:n,sessions:r})}catch{}return}try{p?.selectPanel?.("bots")}catch{}},[E,$,n,r,p]),B=i.default.useCallback(()=>{if(typeof N=="function"){N();return}try{p?.selectPanel?.("bot-market")}catch{}},[p,N]),C=i.default.useCallback(()=>{},[]);return i.default.createElement(i.default.Fragment,null,i.default.createElement(Bs,{store:e,api:s,runtime:o,sessions:r,ui:n,locale:l,t:m,now:T,onOpenCreate:typeof y=="function"?y:C,onOpenSettings:typeof w=="function"?w:C,onOpenPublish:typeof g=="function"?g:C,onOpenMarket:B,historySlot:b,pendingMenuAction:k,onClearMenuAction:F,onCreateFromSession:P,onLinkSession:_,onOpenSession:U}),O!==null&&O.kind==="create-from-session"?i.default.createElement(te,{open:!0,sessionId:O.sessionId,displayTitle:O.displayTitle,bots:E,store:e,runtime:o,api:s,ui:n,locale:l,t:m,onClose:$,onDone:c}):null,O!==null&&O.kind==="link-session"?i.default.createElement(ee,{open:!0,sessionId:O.sessionId,displayTitle:O.displayTitle,bots:E,store:e,runtime:o,api:s,locale:l,t:m,onClose:$,onDone:a}):null)}var L=lt(require("react"),1);function vs(t){if(typeof t=="string"&&t!=="")return t;try{if(t&&typeof t.getSnapshot=="function"){let e=t.getSnapshot();if(typeof e=="string"&&e!=="")return e;if(e&&typeof e.active=="string"&&e.active!=="")return e.active}}catch{}return typeof navigator<"u"&&typeof navigator.language=="string"&&navigator.language!==""?navigator.language:"en"}function It(t,e){let s=vs(e);return(o,r)=>{if(typeof t=="function")try{let n=t(o,r);if(typeof n=="string"&&n!==""&&n!==o)return n}catch{}return J(s,o,r)}}var Ss=Object.freeze([]);function rt(){}function ws(){return[!1,rt]}function pe(t){if(!t||typeof t.getSnapshot!="function")return null;try{let e=t.getSnapshot();return e&&typeof e=="object"?e:null}catch{return null}}function fe(t){let e=L.default.useCallback(o=>{if(t&&typeof t.subscribe=="function"){let r=t.subscribe(o);return typeof r=="function"?r:rt}return rt},[t]),s=L.default.useCallback(()=>pe(t),[t]);return L.default.useSyncExternalStore(e,s,s)}function ks(t,e){if(t&&typeof t.mainBotId=="string"&&t.mainBotId!=="")return t.mainBotId;if(Array.isArray(t?.mainBotIds)){let o=t.mainBotIds.find(r=>typeof r=="string"&&r!=="");if(o!==void 0)return o}let s=e.find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:void 0}function xs(t){let e=typeof t=="string"?t.trim():"";if(e==="")return"?";let s=Array.from(e)[0];return/^[a-z]$/i.test(s)?s.toUpperCase():s}function Ns(t,e){if(e?.status==="approval")return t("status.approval");if(e?.status==="running"){let s=typeof e.tool=="string"&&e.tool!==""?e.tool:typeof e.said=="string"&&e.said!==""?e.said:"";return s===""?t("status.running"):t("status.runningDetail",{detail:s})}return t("status.idle")}function As(t){return t==="approval"?"dshBotsSidebarStatus dshBotsSidebarStatusApproval":t==="running"?"dshBotsSidebarStatus dshBotsSidebarStatusRunning":"dshBotsSidebarStatus dshBotsSidebarStatusIdle"}function Cs(t,e){return e==="today"?t("sidebar.today"):e==="yesterday"?t("sidebar.yesterday"):e==="week"?t("sidebar.week"):e==="earlier"?t("sidebar.earlier"):""}function Ts(t){try{let e=t?.list,s=e&&typeof e.getSnapshot=="function"?e.getSnapshot():null;if(s&&typeof s=="object"&&s.byId&&typeof s.byId=="object")return s.byId}catch{}return{}}function Ms(t){return t==null||t===!1||t===""?!1:Array.isArray(t)?t.length>0:!0}function Is(t,e){return t&&typeof t.id=="string"&&t.id!==""?t.id:t&&typeof t.sessionId=="string"&&t.sessionId!==""?t.sessionId:`item-${e}`}function de(t,e){return(Array.isArray(t)?t:[]).map((s,o)=>L.default.createElement(L.default.Fragment,{key:Is(s,o)},s&&typeof s.render=="function"?s.render(e):null))}function he({mode:t="flat",query:e="",archivedOnly:s,searchPending:o,projects:r,items:n=Ss,store:l,sessions:m,ui:p,t:y,locale:w,usePanelInfo:g,now:N}){let b=L.default.useMemo(()=>It(y,w),[y,w]),S=g?g(c=>c.activePanelId===null):!0,T=fe(l),A=t==="search",h=L.default.useMemo(()=>{let c=T?.bots?.value??null,a=Array.isArray(c?.bots)?c.bots.filter(M=>M&&typeof M=="object"&&typeof M.id=="string"&&M.id!==""):[],B=c&&c.work&&typeof c.work=="object"?c.work:{},C=Array.isArray(B.approvals)?B.approvals.filter(M=>M&&typeof M=="object"):[],f=ks(c,a),u;if(l&&typeof l.botSessionMap=="function")try{u=l.botSessionMap()}catch{u=void 0}u||(u=K({bots:a,mappings:T?.desktop?.sessions&&typeof T.desktop.sessions=="object"?T.desktop.sessions:{}}));let j=A?pt({items:n,sessionsById:Ts(m),botSessionMap:u,bots:a,mainBotId:f}):ct({items:n,botSessionMap:u,bots:a,mainBotId:f,...N===void 0?{}:{now:N}});return{work:B,approvals:C,botGroups:Array.isArray(j?.botGroups)?j.botGroups:[],history:Array.isArray(j?.history)?j.history:[]}},[T,l,t,n,m,N,A]),{work:k,approvals:x,botGroups:v,history:H}=h,E=typeof r=="function"?r(S):null,F=Ms(E),O=A&&o===!0,z=v.length===0&&H.length===0,$=A&&!O&&z,I=!O&&!F&&!A&&z,P=()=>{p&&typeof p.startSession=="function"&&p.startSession()},_=c=>{Promise.resolve(tt({bot:c,ui:p,sessions:m})).catch(()=>{})},U;return O?U=L.default.createElement("div",{className:"dshBotsSidebarLoading","data-bots-loading":"search"},b("common.loading")):U=L.default.createElement(L.default.Fragment,null,v.map(c=>{let a=c?.bot;if(!a||typeof a!="object")return null;let B=typeof a.id=="string"?a.id:"",C=R(a.id,k,x),f=C?.status==="approval"||C?.status==="running"?C.status:"idle",u=Ns(b,C);return L.default.createElement("div",{className:"dshBotsSidebarGroup","data-bot-group":B,key:B},L.default.createElement("button",{type:"button",className:"dshBotsSidebarBotHead","data-bot-group-title":B,onClick:()=>_(a)},L.default.createElement("span",{className:"dshBotsAvatar dshBotsAvatarFallback dshBotsSidebarBotAvatar","aria-hidden":"true"},xs(a.name)),L.default.createElement("span",{className:"dshBotsSidebarBotName"},typeof a.name=="string"?a.name:""),L.default.createElement("span",{className:As(f),"data-bot-status":f,role:"img","aria-label":u,title:u})),L.default.createElement("div",{className:"dshBotsSidebarItems"},de(c.items,S)))}),H.length>0?L.default.createElement("div",{className:"dshBotsSidebarSection","data-bot-history":!0},L.default.createElement("div",{className:"dshBotsSidebarSectionTitle"},b("sidebar.history")),H.map((c,a)=>{let B=typeof c?.bucket=="string"?c.bucket:void 0,C=B===void 0?"":Cs(b,B);return L.default.createElement("div",{className:"dshBotsSidebarBucket","data-history-bucket":B,key:B??`history-${a}`},C!==""?L.default.createElement("div",{className:"dshBotsSidebarBucketTitle"},C):null,de(c?.items,S))})):null,$?L.default.createElement("div",{className:"dshBotsSidebarEmpty","data-bots-search-empty":!0},b("sidebar.searchEmpty")):null,I?L.default.createElement("div",{className:"dshBotsSidebarEmpty","data-bots-empty":!0},b("sidebar.empty")):null),L.default.createElement("div",{className:"dshBotsSidebar","data-dsh-bots":"sidebar"},L.default.createElement("div",{className:"dshBotsSidebarTemp"},L.default.createElement("button",{type:"button",className:"dshBotsSidebarTempBtn","data-bots-temp-chat":!0,onClick:P},L.default.createElement("span",{className:"dshBotsSidebarTempIcon","aria-hidden":"true"},"+"),L.default.createElement("span",null,b("sidebar.tempChat")))),U,F?L.default.createElement("div",{className:"dshBotsSidebarSection","data-bot-workspaces":!0},L.default.createElement("div",{className:"dshBotsSidebarSectionTitle"},b("sidebar.workspaces")),E):null)}function js(t){let e=!1;return function(){if(!t||typeof t.refreshDesktop!="function"||e)return;let r=pe(t)?.desktop?.status;if(r==="ready"||r==="loading")return;e=!0;let n;try{n=t.refreshDesktop()}catch{e=!1;return}Promise.resolve(n).catch(()=>{}).finally(()=>{e=!1})}}function ue(t){let s=(typeof t=="function"?t:ws)();return Array.isArray(s)&&typeof s[1]=="function"?s[1]:s&&typeof s=="object"&&typeof s.setMenuOpen=="function"?s.setMenuOpen:rt}function ce({sessionId:t,isUnassigned:e,store:s}){let o=fe(s);if(typeof e=="boolean")return e;if(typeof t!="string"||t.trim()==="")return!1;try{if(s&&typeof s.botSessionMap=="function"){let r=s.botSessionMap();if(r&&typeof r.isBotSession=="function")return!r.isBotSession(t);if(r&&typeof r.botOf=="function")return r.botOf(t)===void 0}if(o!==null){let r=Array.isArray(o.bots?.value?.bots)?o.bots.value.bots:[],n=o.desktop?.sessions&&typeof o.desktop.sessions=="object"?o.desktop.sessions:{};return!K({bots:r,mappings:n}).isBotSession(t)}}catch{}return!0}function me({store:t,onAction:e}={}){let s=js(t);function o(n){let{sessionId:l,displayTitle:m,useMenuOpenState:p,t:y,locale:w}=n,g=It(y,w),N=ue(p);return L.default.useEffect(()=>{s()},[]),ce({sessionId:l,isUnassigned:n.isUnassigned,store:t})?L.default.createElement("button",{type:"button",role:"menuitem",className:"dshBotsMenuItem","data-bot-menu-item":"create-from-session",onClick:()=>{N(!1),typeof e=="function"&&e("create-from-session",{sessionId:l,displayTitle:m})}},g("sidebar.createFromSession")):null}function r(n){let{sessionId:l,displayTitle:m,useMenuOpenState:p,t:y,locale:w}=n,g=It(y,w),N=ue(p);return L.default.useEffect(()=>{s()},[]),ce({sessionId:l,isUnassigned:n.isUnassigned,store:t})?L.default.createElement("button",{type:"button",role:"menuitem",className:"dshBotsMenuItem","data-bot-menu-item":"link-session",onClick:()=>{N(!1),typeof e=="function"&&e("link-session",{sessionId:l,displayTitle:m})}},g("sidebar.linkToBot")):null}return[{id:"bot-create-from-session",order:700,component:o},{id:"bot-link-session",order:710,component:r}]}function ye(){let t=null,e=new Set,s=()=>{for(let o of[...e])try{o()}catch{}};return{getSnapshot(){return t},subscribe(o){return typeof o!="function"?rt:(e.add(o),()=>{e.delete(o)})},dispatch(o,r){typeof o!="string"||o===""||(t={kind:o,...r&&typeof r=="object"?r:{}},s())},clear(){t!==null&&(t=null,s())}}}var Es=["slots","locale","sessions","uiWorkspace","layout"],be=null,nt=null,ht=null,ge=null,Be=null,mt=null,ve=null;function Hs(){if(typeof document>"u")return()=>{};let t=document.getElementById(vt);if(t!=null)return()=>{try{t.remove()}catch{}};let e=document.createElement("style");return e.id=vt,e.textContent=$t,document.head.appendChild(e),()=>{try{e.remove()}catch{}}}function Os(t){be=t.locale,nt=t.layout??null,ht=t.uiWorkspace??null,t.effect(()=>t.locale.register(Z,X)),t.effect(()=>Hs());let e=Ft(),s=Lt(),o=Ot(),r=qt({runtime:e,feed:o,api:s,sessions:t.sessions,now:Date.now}),n=ye();ge=e,Be=s,mt=r,ve=n,t.effect(()=>(r.start(),()=>{r.stop(),mt===r&&(mt=null)}));let l=t.locale.bind(Z),m=t.sessions,p=!1,y=!1,w=!1,g=()=>{w||!p||!y||(w=!0,queueMicrotask(()=>{try{nt&&typeof nt.selectPanel=="function"&&nt.selectPanel("bots")}catch{}}))};t.slots.inject("sidebar.panellist",()=>{let N=t.slots.register({name:"sidebar.panellist",id:"bots",order:-20,label:()=>l("nav.bots"),locale:Z},Mt),b=t.slots.register({name:"sidebar.panellist",id:"bot-market",order:-19,label:()=>l("nav.market"),locale:Z},we);return p=!0,g(),()=>{p=!1,typeof N=="function"&&N(),typeof b=="function"&&b()}}),t.slots.inject("main",()=>{let N=t.slots.register({name:"main",key:"bots",locale:Z,inject:()=>({store:r,api:s,runtime:e,sessions:m,ui:ht,t:l})},Se),b=t.slots.register({name:"main",key:"bot-market",locale:Z,inject:()=>({t:l})},ke);return y=!0,g(),()=>{y=!1,typeof N=="function"&&N(),typeof b=="function"&&b()}}),t.slots.inject("sidebar.workspaces.collection",()=>{let N=t.slots.register({name:"sidebar.workspaces.collection",id:"desktop-bots-collection",locale:Z,inject:()=>({store:r,sessions:m,ui:ht,t:l,locale:t.locale})},he);return()=>{typeof N=="function"&&N()}}),t.slots.inject("sidebar.workspaces.session.menu.item",()=>{let b=me({store:r,onAction:(S,T)=>{n.dispatch(S,T)}}).map(S=>t.slots.register({name:"sidebar.workspaces.session.menu.item",id:S.id,order:S.order,locale:Z,inject:()=>({locale:t.locale})},S.component));return()=>{for(let S of b)typeof S=="function"&&S()}})}function Se(t){return Q.default.createElement(le,{...t,locale:xe(),layout:Ne(),menuActionStore:Ae()})}function we(t){return Q.default.createElement(Mt,{...t,variant:"market"})}function ke({t}){let e=typeof t=="function"?t:s=>s;return Q.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"market"},Q.default.createElement("h2",{className:"dshBotsTitle"},e("home.market")),Q.default.createElement("p",{className:"dshBotsHint"},e("home.marketPlaceholder")))}function Ps({children:t}){return Q.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"root"},t)}function Ls(){return mt}function Fs(){return ge}function Ds(){return Be}function xe(){return be}function Ne(){return nt}function zs(){return ht}function Ae(){return ve}
if (typeof module.exports.apply !== "function") {
  throw new Error("pengbao-desktop-bots client bundle is missing apply");
}
if (exports !== module.exports) { exports.apply = module.exports.apply; exports.inject = module.exports.inject; }

    return module.exports;
  }
})
