window.__ModuleLoader__.load({
  id: 'pengbao-desktop-bots',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";var Ve=Object.create;var J=Object.defineProperty;var We=Object.getOwnPropertyDescriptor;var Ye=Object.getOwnPropertyNames;var Ze=Object.getPrototypeOf,Je=Object.prototype.hasOwnProperty;var Ke=(e,t)=>{for(var o in t)J(e,o,{get:t[o],enumerable:!0})},me=(e,t,o,s)=>{if(t&&typeof t=="object"||typeof t=="function")for(let r of Ye(t))!Je.call(e,r)&&r!==o&&J(e,r,{get:()=>t[r],enumerable:!(s=We(t,r))||s.enumerable});return e};var he=(e,t,o)=>(o=e!=null?Ve(Ze(e)):{},me(t||!e||!e.__esModule?J(o,"default",{value:e,enumerable:!0}):o,e)),Qe=e=>me(J({},"__esModule",{value:!0}),e);var Mt={};Ke(Mt,{BotHomePanel:()=>De,BotMarketGlyph:()=>ze,BotMarketPlaceholder:()=>He,BotsRoot:()=>jt,apply:()=>Ct,currentBotsApi:()=>Pt,currentBotsRuntime:()=>It,currentBotsStore:()=>Et,currentHostLocale:()=>Ge,currentLayout:()=>_e,currentWorkspaceUi:()=>Ot,inject:()=>At});module.exports=Qe(Mt);var q=he(require("react"),1);var Xe=new Set(["revision","live","message","send-confirmed"]),Re=300,et=3e4;function tt(e){if(!e)return null;let t="message",o,s=[],r=!1;for(let a of e.split(/\r?\n/)){if(a===""||a.startsWith(":"))continue;let i=a.indexOf(":"),p=i===-1?a:a.slice(0,i),l=i===-1?"":a.slice(i+1);l.startsWith(" ")&&(l=l.slice(1)),p==="event"?(t=l===""?"message":l,r=!0):p==="data"?(s.push(l),r=!0):p==="id"&&(l!==""&&(o=l),r=!0)}return r?{...o!==void 0?{id:o}:{},event:t,data:s.join(`
`)}:null}function ot(e){let t=typeof e=="string"?e:String(e??""),o=[],s=t,r=/\r?\n\r?\n/;for(;;){let a=r.exec(s);if(!a)break;let i=s.slice(0,a.index);s=s.slice(a.index+a[0].length);let p=tt(i);p&&o.push(p)}return{frames:o,rest:s}}function st(e){if(typeof e!="string")return e;if(e.trim()==="")return"";try{return JSON.parse(e)}catch{return e}}function be({fetchImpl:e=globalThis.fetch,url:t="/api/bot/feed",onEvent:o,onStatus:s,refresh:r,pollMs:a=2e3,helloTimeoutMs:i=5e3,reconnectMs:p=1e3}={}){let l="idle",f=!0,m="sse",y=0,b=null,d=null,k=null,N=null,g=null,x=null,w=null,C={onEvent:o,onStatus:s,refresh:r},h=A=>{if(l!==A){l=A;try{C.onStatus?.(A)}catch{}}},I=(A,...P)=>{if(typeof A=="function")try{let S=A(...P);S!==null&&typeof S=="object"&&typeof S.then=="function"&&S.catch(()=>{})}catch{}},E=()=>{d!==null&&(clearTimeout(d),d=null)},O=()=>{k!==null&&(clearTimeout(k),k=null)},F=()=>{x!==null&&(clearTimeout(x),x=null),w=null},D=()=>{N!==null&&(clearInterval(N),N=null),g!==null&&(clearInterval(g),g=null)},U=()=>{if(b!==null){try{b.abort()}catch{}b=null}},G=A=>{let P=A.event||"message",S=st(A.data);if(Xe.has(P)){w={event:P,data:S},x===null&&(x=setTimeout(()=>{x=null;let v=w;w=null,!(f||v===null)&&I(C.onEvent,v.event,v.data)},Re));return}I(C.onEvent,P,S)},z=()=>{f||m!=="polling"||globalThis.document?.hidden!==!0&&I(C.refresh)},$=()=>{f||m!=="polling"||B()},L=()=>{f||(m!=="polling"&&(m="polling",h("polling")),N===null&&(N=setInterval(z,a)),g===null&&(g=setInterval($,et)))},c=()=>{E(),m==="polling"&&D(),m="sse",h("streaming")},u=()=>{f||(E(),y+=1,h("connecting"),O(),k=setTimeout(()=>{k=null,!f&&B()},p))};function B(){if(f)return;let A=++y;E(),O(),U();let P=new AbortController;b=P;let S=!1,v=!1;d=setTimeout(()=>{if(d=null,!(f||A!==y||S)){y+=1;try{P.abort()}catch{}b===P&&(b=null),L()}},i),(async()=>{try{let H=await e(t,{method:"GET",credentials:"same-origin",cache:"no-store",headers:{accept:"text/event-stream"},signal:P.signal});if(f||A!==y)return;if(!H||H.ok===!1||!H.body||typeof H.body.getReader!="function")throw new Error("Bot feed stream is unavailable.");v=!0;let ce=H.body.getReader(),qe=new TextDecoder,oe="";for(;;){let{done:Ue,value:$e}=await ce.read();if(f||A!==y){try{await ce.cancel()}catch{}return}if(Ue)break;oe+=qe.decode($e,{stream:!0});let pe=ot(oe);oe=pe.rest;for(let fe of pe.frames){if(f||A!==y)return;if(fe.event==="hello"){if(S)continue;S=!0,c();continue}G(fe)}}if(f||A!==y||m==="polling"&&!S)return;u()}catch{if(f||A!==y||P.signal.aborted&&m==="polling"||(E(),m==="polling"&&!S))return;v||S?u():L()}})().catch(()=>{})}function j(){f&&(f=!1,m="sse",E(),O(),D(),F(),h("connecting"),B())}function M(){f=!0,y+=1,E(),O(),D(),F(),U(),m="sse",l="stopped"}return{start:j,stop:M,status(){return l},setHandlers(A={}){C={...C,...A}}}}var ye="/api/desktop-bots",Y=class extends Error{constructor(t,o,s){if(typeof t=="number"){let r=t,a=typeof o=="string"?o:"";super(a),this.status=r,typeof s=="string"&&s!==""&&(this.code=s)}else super(typeof t=="string"?t:""),this.status=typeof o=="number"&&Number.isFinite(o)?o:0,typeof s=="string"&&s!==""&&(this.code=s);this.name="BotsApiError"}};function nt(e,t){let o=new URLSearchParams;for(let[r,a]of Object.entries(t??{}))a!=null&&o.append(r,String(a));let s=o.toString();return`${ye}${e}${s===""?"":`?${s}`}`}function ge({fetchImpl:e=globalThis.fetch}={}){async function t(o,{method:s="GET",query:r,body:a}={}){if(typeof e!="function")throw new Y("fetch is unavailable",0);let i={method:s,credentials:"same-origin",cache:"no-store"};a!==void 0&&(i.headers={"content-type":"application/json"},i.body=JSON.stringify(a));let p=await e(nt(o,r),i),l=null,f=!0;try{if(typeof p?.text=="function"){let m=await p.text();m!==""&&(l=JSON.parse(m))}else typeof p?.json=="function"&&(l=await p.json())}catch{f=!1,l=null}if(p?.ok!==!0){let m=typeof l?.error=="string"&&l.error.trim()!==""?l.error:typeof l?.message=="string"&&l.message.trim()!==""?l.message:typeof p?.statusText=="string"&&p.statusText!==""?p.statusText:"Bots API request failed.";throw new Y(m,typeof p?.status=="number"?p.status:0,typeof l?.code=="string"?l.code:void 0)}if(!f)throw new Y("Invalid Bots API response.",typeof p?.status=="number"?p.status:0);return l}return{health(){return t("/health")},catalog({force:o=!1,cache:s=!1}={}){return t("/catalog",{query:o?{force:"1"}:s?{cache:"1"}:void 0})},audience(){return t("/audience")},manage(o="mine"){return t("/manage",{query:{scope:o??"mine"}})},versions(o){return t("/versions",{query:{id:o}})},iconUrl(o,s){return`${ye}/icon?id=${encodeURIComponent(o)}&version=${encodeURIComponent(s??"")}`},download({id:o,version:s}={}){return t("/download",{method:"POST",body:{id:o,...s===void 0?{}:{version:s}}})},templates(){return t("/templates")},rollback(o){return t("/rollback",{method:"POST",body:{botId:o}})},publish({template:o,meta:s}={}){return t("/publish",{method:"POST",body:{template:o,meta:s}})},withdraw({id:o,reason:s}={}){return t("/withdraw",{method:"POST",body:{id:o,...s===void 0?{}:{reason:s}}})},setStatus({id:o,status:s,reason:r}={}){return t("/status",{method:"POST",body:{id:o,status:s,...r===void 0?{}:{reason:r}}})},deleteVersion({id:o,version:s}={}){return t("/delete-version",{method:"POST",body:{id:o,version:s}})},plugins(){return t("/plugins")},sessions(){return t("/sessions")},assignSession({sessionId:o,botId:s,source:r}={}){return t("/sessions",{method:"POST",body:{sessionId:o,botId:s,source:r}})},removeSessions({sessionId:o,botId:s}={}){return t("/sessions",{method:"DELETE",query:{sessionId:o,botId:s}})},pruneSessions(o){return t("/sessions/prune",{method:"POST",body:{keep:o}})},onboarding(){return t("/onboarding")},setGuideSeen(o){return t("/onboarding",{method:"POST",body:{guideSeen:!!o}})},bindings(){return t("/bindings")},bindBot(o,s){return t("/bindings",{method:"POST",body:{botId:o,binding:s}})},unbindBot(o){return t("/bindings/unbind",{method:"POST",body:{botId:o}})}}}var K=class extends Error{constructor(t="bot/error",o="",s=0){super(typeof o=="string"&&o!==""?o:String(t??"bot/error")),this.name="BotRpcError",this.code=typeof t=="string"&&t!==""?t:"bot/error",this.status=typeof s=="number"&&Number.isFinite(s)?s:0}};function Be({fetchImpl:e=globalThis.fetch,baseUrl:t="/api/bot"}={}){async function o(s,r={}){if(typeof e!="function")throw new K("bot/error","fetch is unavailable",0);let a=await e(t,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({endpoint:s,payload:r})}),i;try{i=await a?.json?.()}catch{i=void 0}if(a?.ok!==!0||i===null||typeof i!="object"||i.ok!==!0){let p=i!==null&&typeof i=="object"&&i.error!==null&&typeof i.error=="object"?i.error:{};throw new K(typeof p.code=="string"&&p.code!==""?p.code:"bot/error",typeof p.message=="string"?p.message:"",typeof a?.status=="number"?a.status:0)}return i.value}return{hello(){return o("hello",{})},state({avatars:s="ref"}={}){return o("state",{avatars:s})},models(){return o("models",{})},presets(){return o("presets",{})},efforts(s){return o("efforts",{ref:s})},createBot(s){return o("create-bot",s??{})},updateBot(s,r){return o("update-bot",{...r??{},id:s})},deleteBot(s){return o("delete-bot",{id:s})},exportTemplate(s){return o("bot-template-export",{botId:s})},importTemplate(s){return o("bot-template-import",s??{})},linkSession({botId:s,sessionId:r,makeCurrent:a}={}){return o("bot-link-session",{botId:s,sessionId:r,...a===void 0?{}:{makeCurrent:!!a}})},answerApproval({id:s,choice:r}={}){return o("approval-answer",{id:s,choice:r})},avatar(s){return o("avatar",{botId:s})},chat(s,r){return o("chat",{botId:s,...r===void 0?{}:{cursor:r}})}}}var _="pengbao-desktop-bots",V={zh:{"nav.bots":"Bot","nav.market":"Bot \u5E02\u573A","common.loading":"\u6B63\u5728\u52A0\u8F7D\u2026","common.retry":"\u91CD\u8BD5","common.cancel":"\u53D6\u6D88","common.close":"\u5173\u95ED","common.confirm":"\u786E\u8BA4","common.save":"\u4FDD\u5B58","common.delete":"\u5220\u9664","common.refresh":"\u5237\u65B0","common.selected":"\u5DF2\u9009\u62E9 {count} \u9879","home.title":"\u6211\u7684 Bot","home.subtitle":"\u7BA1\u7406\u4F60\u7684 Bot\u3001\u67E5\u770B\u5DE5\u4F5C\u72B6\u6001\uFF0C\u6216\u4ECE\u5E02\u573A\u6DFB\u52A0\u65B0\u7684 Bot\u3002","home.newBot":"\u65B0\u5EFA Bot","home.market":"Bot \u5E02\u573A","home.comingSoon":"\u8BE5\u529F\u80FD\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","home.myBots":"\u6211\u7684 Bot","home.myBotsEmpty":"\u8FD8\u6CA1\u6709 Bot\uFF0C\u70B9\u51FB\u300C\u65B0\u5EFA Bot\u300D\u5F00\u59CB\u3002","home.loadFailed":"Bot \u5217\u8868\u52A0\u8F7D\u5931\u8D25\u3002","home.enterpriseBots":"\u6765\u81EA\u4F01\u4E1A\u7684 Bot","home.emptyEnterprise":"\u4F01\u4E1A\u6682\u672A\u53D1\u5E03 Bot\u3002","home.teamBots":"\u56E2\u961F\u5206\u4EAB\u7684 Bot","home.emptyTeam":"\u56E2\u961F\u6682\u672A\u5206\u4EAB Bot\u3002","home.catalogFailed":"Bot \u5E02\u573A\u76EE\u5F55\u52A0\u8F7D\u5931\u8D25\u3002","home.created":"\u5DF2\u521B\u5EFA","home.view":"\u67E5\u770B","home.create":"\u521B\u5EFA","home.publisherLabel":"\u53D1\u5E03\u8005\uFF1A{owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} \u4E2A\u6280\u80FD","home.connectorsLabel":"{count} \u4E2A\u8FDE\u63A5\u5668","home.history":"\u5386\u53F2\u5BF9\u8BDD","home.historyPlaceholder":"\u5386\u53F2\u5BF9\u8BDD\u5C06\u5728\u540E\u7EED\u7248\u672C\u663E\u793A\u3002","home.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","home.tempHint":"\u5F00\u542F\u4E00\u6BB5\u4E0D\u5C5E\u4E8E\u4EFB\u4F55 Bot \u7684\u4E34\u65F6\u5BF9\u8BDD\uFF0C\u804A\u5929\u8BB0\u5F55\u7559\u5728\u5386\u53F2\u4E2D\u3002","home.open":"\u6253\u5F00\u5BF9\u8BDD","home.settings":"\u8BBE\u7F6E","home.share":"\u5206\u4EAB","home.handleApproval":"\u5904\u7406\u5BA1\u6279","home.mainBadge":"\u4E3B\u7406","home.marketVersion":"\u5E02\u573A\u7248 v{version}","home.lastAt":"\u6700\u8FD1\u6D3B\u8DC3\uFF1A{time}","home.marketPlaceholder":"Bot \u5E02\u573A\u9875\u9762\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","status.running":"\u5DE5\u4F5C\u4E2D","status.runningDetail":"\u5DE5\u4F5C\u4E2D \xB7 {detail}","status.approval":"\u7B49\u4F60\u5BA1\u6279","status.idle":"\u7A7A\u95F2","guide.title":"\u628A\u6700\u8FD1\u7684\u5BF9\u8BDD\u5F52\u7ED9\u9E4F\u5B9D","guide.description":"\u9E4F\u5B9D\u53EF\u4EE5\u63A5\u7740\u4F60\u6700\u8FD1\u7684\u5BF9\u8BDD\u7EE7\u7EED\u5DE5\u4F5C\u3002\u52FE\u9009\u8981\u5F52\u5C5E\u7684\u5BF9\u8BDD\uFF0C\u6216\u8BA9\u5B83\u4EEC\u7559\u5728\u5386\u53F2\u4E2D\u3002","guide.assign":"\u5F52\u5230\u9E4F\u5B9D","guide.dismiss":"\u4E0D\u7528\u4E86\uFF0C\u7559\u5728\u5386\u53F2","guide.selectLabel":"\u9009\u62E9\u5BF9\u8BDD\u300C{title}\u300D","guide.none":"\u6700\u8FD1\u6CA1\u6709\u53EF\u5F52\u5C5E\u7684\u5BF9\u8BDD\u3002","guide.partialError":"\u6709 {count} \u6761\u5BF9\u8BDD\u672A\u80FD\u5F52\u5230\u9E4F\u5B9D\uFF1A{message}","guide.noMain":"\u5C1A\u672A\u521B\u5EFA\u4E3B\u7406 Bot\uFF0C\u6682\u65F6\u65E0\u6CD5\u5F52\u5C5E\u3002","guide.working":"\u6B63\u5728\u5F52\u5C5E\u2026","approval.title":"\u5F85\u5904\u7406\u5BA1\u6279","approval.allow":"\u5141\u8BB8\u4E00\u6B21","approval.always":"\u603B\u662F\u5141\u8BB8","approval.reject":"\u62D2\u7EDD","approval.toolLabel":"\u5DE5\u5177\uFF1A{tool}","approval.reasonLabel":"\u539F\u56E0\uFF1A{reason}","approval.refusedAlways":"\u8BE5\u8BF7\u6C42\u4E0D\u652F\u6301\u603B\u662F\u5141\u8BB8","approval.unknownBot":"\u672A\u77E5 Bot","error.invalid":"\u8BF7\u6C42\u65E0\u6548\uFF0C\u8BF7\u91CD\u8BD5\u3002","error.notFound":"\u6CA1\u6709\u627E\u5230\u5BF9\u5E94\u7684\u5185\u5BB9\u3002","error.stale":"\u5185\u5BB9\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u518D\u8BD5\u4E00\u6B21\u3002","error.refused":"\u8BE5\u64CD\u4F5C\u672A\u88AB\u5141\u8BB8\u3002","error.desktopTooOld":"\u6B64 Bot \u9700\u8981\u66F4\u65B0\u7248\u672C\u7684\u9E4F\u5B9D AI \u684C\u9762\u7AEF\u3002","error.relogin":"\u8BF7\u91CD\u65B0\u767B\u5F55\u9E4F\u5B9D\u8D26\u53F7\u540E\u518D\u8BD5\u3002","error.forbidden":"\u4F60\u6CA1\u6709\u6743\u9650\u6267\u884C\u6B64\u64CD\u4F5C\u3002","error.tooLarge":"\u5185\u5BB9\u8FC7\u5927\uFF0C\u65E0\u6CD5\u4E0A\u4F20\u3002","error.unavailable":"\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","error.failed":"\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002"},en:{"nav.bots":"Bots","nav.market":"Bot Market","common.loading":"Loading\u2026","common.retry":"Retry","common.cancel":"Cancel","common.close":"Close","common.confirm":"Confirm","common.save":"Save","common.delete":"Delete","common.refresh":"Refresh","common.selected":"{count} selected","home.title":"My Bots","home.subtitle":"Manage your Bots, check what they are doing, and add new ones from the market.","home.newBot":"New Bot","home.market":"Bot Market","home.comingSoon":"This feature will be available in a later version.","home.myBots":"My Bots","home.myBotsEmpty":'No Bots yet. Click "New Bot" to get started.',"home.loadFailed":"Could not load your Bots.","home.enterpriseBots":"Bots from your organization","home.emptyEnterprise":"Your organization has not published any Bots.","home.teamBots":"Bots shared by your team","home.emptyTeam":"No Bots have been shared by your team yet.","home.catalogFailed":"Could not load the Bot catalog.","home.created":"Created","home.view":"View","home.create":"Create","home.publisherLabel":"By {owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} skills","home.connectorsLabel":"{count} connectors","home.history":"Conversation history","home.historyPlaceholder":"Conversation history will appear in a later version.","home.tempChat":"Temporary chat","home.tempHint":"Start a temporary conversation that is not linked to any Bot; it stays in History.","home.open":"Open chat","home.settings":"Settings","home.share":"Share","home.handleApproval":"Handle approvals","home.mainBadge":"Main","home.marketVersion":"Market v{version}","home.lastAt":"Last active: {time}","home.marketPlaceholder":"The Bot Market page will be available in a later version.","status.running":"Working","status.runningDetail":"Working \xB7 {detail}","status.approval":"Awaiting your approval","status.idle":"Idle","guide.title":"Bring recent chats to Pengbao","guide.description":"Pengbao can continue from your recent conversations. Select the ones to link, or leave them in History.","guide.assign":"Assign to Pengbao","guide.dismiss":"No thanks, keep in History","guide.selectLabel":'Select conversation "{title}"',"guide.none":"No recent conversations to assign.","guide.partialError":"{count} conversations could not be assigned to Pengbao: {message}","guide.noMain":"No main Bot is available yet, so nothing can be assigned.","guide.working":"Assigning\u2026","approval.title":"Pending approvals","approval.allow":"Allow once","approval.always":"Always allow","approval.reject":"Reject","approval.toolLabel":"Tool: {tool}","approval.reasonLabel":"Reason: {reason}","approval.refusedAlways":"This request cannot be always allowed","approval.unknownBot":"Unknown Bot","error.invalid":"The request is invalid. Please retry.","error.notFound":"The requested item was not found.","error.stale":"The content has changed. Please try again.","error.refused":"This action is not allowed.","error.desktopTooOld":"This Bot requires a newer version of Pengbao AI Desktop.","error.relogin":"Sign in to your Pengbao account again and retry.","error.forbidden":"You do not have permission to do this.","error.tooLarge":"The content is too large to upload.","error.unavailable":"The service is temporarily unavailable. Please retry later.","error.failed":"The operation did not complete. Please retry."}},ve={"bot/invalid":"error.invalid","bot/not-found":"error.notFound","bot/stale":"error.stale","bot/refused":"error.refused","bot/desktop-too-old":"error.desktopTooOld"},we={401:"error.relogin",403:"error.forbidden",404:"error.notFound",413:"error.tooLarge",502:"error.unavailable",503:"error.unavailable"};function rt(e,t){return t==null?e:e.replace(/\{([a-zA-Z0-9_]+)\}/g,(o,s)=>{if(!Object.prototype.hasOwnProperty.call(t,s))return o;let r=t[s];return r==null?o:String(r)})}function se(e,t,o){let s=/^zh/i.test(String(e??""))?"zh":"en",r=V[s]??V.en,a=typeof r[t]=="string"?r[t]:typeof V.en[t]=="string"?V.en[t]:t;return rt(a,o)}function Q(e,t){return typeof e=="function"?e(t):se("en",t)}function xe(e,t){if(t!==null&&typeof t=="object"){let o=typeof t.code=="string"?t.code:void 0;if(o!==void 0&&Object.prototype.hasOwnProperty.call(ve,o))return Q(e,ve[o]);if(t.name!=="BotRpcError"&&typeof t.status=="number"){let s=t.status;if(s===409)return(typeof t.serverError=="string"&&t.serverError.trim()!==""?t.serverError:typeof t.error=="string"&&t.error.trim()!==""?t.error:typeof t.message=="string"&&t.message.trim()!==""?t.message:"")||Q(e,"error.failed");if(Object.prototype.hasOwnProperty.call(we,s))return Q(e,we[s])}}return Q(e,"error.failed")}function W(e){return typeof e=="string"&&e!==""?e:void 0}function ke(e){if(typeof e=="string")return e===""?void 0:e;if(e!==null&&typeof e=="object"&&typeof e.botId=="string"&&e.botId!=="")return e.botId}function at(e){let t=[],o=W(e?.sessionId);if(o!==void 0&&t.push(o),Array.isArray(e?.parts)){for(let s of e.parts)if(typeof s=="string"&&s!=="")t.push(s);else if(s!==null&&typeof s=="object"){let r=W(s.sessionId);r!==void 0&&t.push(r)}}return t}function X({bots:e=[],mappings:t={}}={}){let o=new Map;if(t instanceof Map)for(let[s,r]of t){let a=W(s),i=ke(r);a!==void 0&&i!==void 0&&o.set(a,i)}else if(t!==null&&typeof t=="object")for(let[s,r]of Object.entries(t)){let a=W(s),i=ke(r);a!==void 0&&i!==void 0&&o.set(a,i)}for(let s of Array.isArray(e)?e:[]){let r=W(s?.id);if(r!==void 0)for(let a of at(s))o.set(a,r)}return{map:o,botOf(s){return typeof s=="string"?o.get(s):void 0},isBotSession(s){return typeof s=="string"&&o.has(s)}}}function R(e,t,o){if(Array.isArray(o)&&o.some(r=>r!==null&&typeof r=="object"&&r.botId===e))return{status:"approval"};let s=t!==null&&typeof t=="object"&&t.bots!==null&&typeof t.bots=="object"?t.bots[e]:void 0;if(s!=null){let r={status:"running"};return typeof s.tool=="string"&&s.tool!==""&&(r.tool=s.tool),typeof s.said=="string"&&s.said!==""&&(r.said=s.said),r}return{status:"idle"}}async function Se({bot:e,ui:t,sessions:o}={}){let s=W(e?.sessionId);if(s!==void 0&&(typeof o?.refresh=="function"&&await o.refresh(),typeof t?.openSession=="function"))return t.openSession(s,"explicit-session")}function ne(e){return e instanceof Error&&e.message!==""?e.message:typeof e=="string"&&e!==""?e:e!==null&&typeof e=="object"&&typeof e.message=="string"&&e.message!==""?e.message:"Request failed."}function re(e){try{let t=e?.status?.();return typeof t=="string"?t:"idle"}catch{return"idle"}}function it(e){return{bots:{status:"idle",value:null},catalog:{status:"idle",entries:[],categories:[],stale:!1},desktop:{status:"idle",sessions:{},onboarding:{guideSeen:!1},bindings:{},templates:[]},feedStatus:re(e)}}function Ne({runtime:e,feed:t,api:o,sessions:s,now:r=()=>Date.now()}={}){let a=it(t),i=new Set,p=!1,l=null,f=0,m=0,y=0;function b(c){if(c!==a){a=c;for(let u of[...i])try{u()}catch{}}}function d(c){b(typeof c=="function"?c(a):c)}async function k(){let c=++f;d(u=>{let{error:B,...j}=u.bots;return{...u,bots:{...j,status:"loading"}}});try{let u=await e.state({avatars:"ref"});return c!==f||d(B=>({...B,bots:{status:"ready",value:u}})),u}catch(u){if(c!==f)return;d(B=>({...B,bots:{...B.bots,status:"error",error:ne(u)}}));return}}async function N(c={}){let u=++m;d(B=>{let{error:j,...M}=B.catalog;return{...B,catalog:{...M,status:"loading"}}});try{let B=await o.catalog({force:c?.force===!0,cache:c?.cache===!0});if(u!==m)return B;let j=B!==null&&typeof B=="object"?B.catalog:null;return d(M=>({...M,catalog:{status:"ready",entries:Array.isArray(j?.bots)?j.bots:[],categories:Array.isArray(j?.categories)?j.categories:[],stale:B?.stale===!0}})),B}catch(B){if(u!==m)return;d(j=>({...j,catalog:{...j.catalog,status:"error",error:ne(B)}}));return}}async function g(){let c=++y;d(S=>{let{error:v,...T}=S.desktop;return{...S,desktop:{...T,status:"loading"}}});let u=await Promise.allSettled([o.sessions(),o.onboarding(),o.bindings(),o.templates()]);if(c!==y)return;let[B,j,M,A]=u,P=u.filter(S=>S.status==="rejected");d(S=>{let v={...S.desktop,status:P.length>0?"error":"ready"};if(delete v.error,P.length>0&&(v.error=ne(P[0].reason)),B.status==="fulfilled"){let T=B.value?.sessions;T!==null&&typeof T=="object"&&!Array.isArray(T)&&(v.sessions=T)}if(j.status==="fulfilled"){let T=j.value,H=typeof T?.guideSeen=="boolean"?T.guideSeen:typeof T=="boolean"?T:void 0;H!==void 0&&(v.onboarding={...S.desktop.onboarding,guideSeen:H})}if(M.status==="fulfilled"){let T=M.value?.bindings;T!==null&&typeof T=="object"&&!Array.isArray(T)&&(v.bindings=T)}if(A.status==="fulfilled"){let T=A.value?.templates??A.value;Array.isArray(T)&&(v.templates=T)}return{...S,desktop:v}})}async function x(){await Promise.allSettled([k(),g(),N()])}function w(c){let u=c?.sessions;u===null||typeof u!="object"||Array.isArray(u)||d(B=>({...B,desktop:{...B.desktop,sessions:u}}))}async function C(c){let u=await o.assignSession(c);return w(u),u}async function h(c){let u=await o.removeSessions(c);return w(u),u}async function I(c){let u=await o.pruneSessions(c);return w(u),u}async function E(c){let u=await o.setGuideSeen(c),B=typeof u?.guideSeen=="boolean"?u.guideSeen:!!c;return d(j=>({...j,desktop:{...j.desktop,onboarding:{...j.desktop.onboarding,guideSeen:B}}})),u}function O(c){let u=c?.bindings;u===null||typeof u!="object"||Array.isArray(u)||d(B=>({...B,desktop:{...B.desktop,bindings:u}}))}async function F(c,u){let B=await o.bindBot(c,u);return O(B),B}async function D(c){let u=await o.unbindBot(c);return O(u),u}async function U(c){let u=await e.answerApproval(c);return await k(),u}function G(){p&&(l!==null&&clearTimeout(l),l=setTimeout(()=>{l=null,p&&k()},150))}function z(c){typeof c!="string"||c===""||d(u=>u.feedStatus===c?u:{...u,feedStatus:c})}async function $(){if(!p){p=!0;try{t?.start?.()}catch{}d(c=>({...c,feedStatus:re(t)})),await Promise.allSettled([k(),g(),N()])}}function L(){p=!1,l!==null&&(clearTimeout(l),l=null);try{t?.stop?.()}catch{}d(c=>({...c,feedStatus:re(t)}))}return typeof t?.setHandlers=="function"&&t.setHandlers({onEvent:()=>{G()},onStatus:c=>{z(c)},refresh:()=>{k()}}),{getSnapshot(){return a},subscribe(c){return typeof c!="function"?()=>{}:(i.add(c),()=>{i.delete(c)})},start:$,stop:L,refreshAll:x,refreshBots:k,refreshCatalog:N,refreshDesktop:g,assignSession:C,removeSessions:h,pruneMappings:I,setGuideSeen:E,bindBot:F,unbindBot:D,answerApproval:U,handleFeedEvent:G,setFeedStatus:z,botSessionMap(){let c=a.bots.value?.bots;return X({bots:Array.isArray(c)?c:[],mappings:a.desktop.sessions})},botStatus(c){let u=a.bots.value?.work??{},B=Array.isArray(u.approvals)?u.approvals:[];return R(c,u,B)}}}var ae="dsh-bots-style",Ae=`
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
.dshBotsChip:focus-visible {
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
}
@media (prefers-reduced-motion: reduce) {
  .dshBotsCard,
  .dshBotsBtn,
  .dshBotsChip,
  .dshBotsListItem {
    transition: none;
  }
}
`;var n=he(require("react"),1);var Te=Object.freeze({ids:[],byId:{}});function le(e){let t=n.default.useCallback(s=>{if(e&&typeof e.subscribe=="function"){let r=e.subscribe(s);return typeof r=="function"?r:()=>{}}return()=>{}},[e]),o=n.default.useCallback(()=>{try{let s=e&&typeof e.getSnapshot=="function"?e.getSnapshot():null;if(typeof s=="string")return s;if(s&&typeof s=="object"&&typeof s.active=="string")return s.active}catch{}return null},[e]);return n.default.useSyncExternalStore(t,o,o)}function Ee(e,t){let o=le(e);return n.default.useCallback((s,r)=>{if(typeof t=="function")try{let a=t(s,r);if(typeof a=="string"&&a!==""&&a!==s)return a}catch{}return se(o,s,r)},[t,o])}function ee(e,t){return typeof t=="string"&&t.trim()!==""?t:xe(e,t)}function ie(e){if(!e||typeof e.getSnapshot!="function")return Te;try{let t=e.getSnapshot();if(t&&typeof t=="object")return t}catch{}return Te}function lt(e){let t=e&&e.list,[o,s]=n.default.useState(()=>ie(t));return n.default.useEffect(()=>{if(s(ie(t)),!t||typeof t.subscribe!="function")return;let r=!0,a=()=>{if(r)try{s(ie(t))}catch{}},i;try{i=t.subscribe(a)}catch{i=void 0}return()=>{r=!1,typeof i=="function"&&i()}},[t]),o}function dt(e){if(!e||typeof e!="object")return[];if(Array.isArray(e))return e.filter(a=>a&&typeof a=="object");if(Array.isArray(e.items))return e.items.filter(a=>a&&typeof a=="object");let t=e.byId;if(!t||typeof t!="object")return[];let o=Array.isArray(e.ids)?e.ids:Object.keys(t),s=[],r=new Set;for(let a of o){if(typeof a!="string"||a===""||r.has(a))continue;let i=t[a];!i||typeof i!="object"||(r.add(a),s.push({...i,id:typeof i.id=="string"&&i.id!==""?i.id:a}))}return s}function ut(e){for(let t of["title","displayTitle","name"])if(typeof e?.[t]=="string"&&e[t].trim()!=="")return e[t].trim();return typeof e?.id=="string"?e.id:""}function Ce(e){let t=Number(e?.updatedAt);return Number.isFinite(t)?t:0}function ct(e,t){return typeof t!="string"||t===""?!0:e&&typeof e.botOf=="function"?e.botOf(t)!==void 0:e&&e.map instanceof Map?e.map.has(t):!1}function Ie(e,t){if(e&&typeof e.mainBotId=="string"&&e.mainBotId!=="")return e.mainBotId;if(Array.isArray(e?.mainBotIds)){let s=e.mainBotIds.find(r=>typeof r=="string"&&r!=="");if(s!==void 0)return s}let o=(Array.isArray(t)?t:[]).find(s=>s&&typeof s=="object"&&typeof s.id=="string"&&s.id!==""&&(s.isMain===!0||s.main===!0||s.role==="\u4E3B\u7406 Bot"));return o?o.id:null}function pt(e,t){let o=Array.isArray(e)?e:[];if(t==null)return o;let s=o.findIndex(r=>r.id===t);return s<=0?o:[o[s],...o.slice(0,s),...o.slice(s+1)]}function ft(e,t){if(!e||typeof e!="object"||typeof t!="string")return null;let o=e[t];return o&&typeof o=="object"?o:null}function mt(e,t){return!e||typeof e!="object"||typeof t!="string"||t===""?!1:Object.values(e).some(o=>o!==null&&typeof o=="object"&&o.packageId===t)}function Pe(e){if(typeof e=="string"&&e.trim()!=="")return e.startsWith("data:")?e:`data:image/png;base64,${e}`;if(e&&typeof e=="object"){for(let t of["dataUrl","dataURL","url","src"])if(typeof e[t]=="string"&&e[t]!=="")return e[t].startsWith("data:")?e[t]:`data:image/png;base64,${e[t]}`;for(let t of["base64","data"])if(typeof e[t]=="string"&&e[t]!=="")return`data:${typeof e.mime=="string"&&e.mime!==""?e.mime:typeof e.contentType=="string"&&e.contentType!==""?e.contentType:"image/png"};base64,${e[t]}`;if(e.avatar&&typeof e.avatar=="object")return Pe(e.avatar)}return null}function ht(e){let t=typeof e=="string"?e.trim():"";if(t==="")return"?";let o=Array.from(t)[0];return/^[a-z]$/i.test(o)?o.toUpperCase():o}function bt(e,t){if(e==null||e==="")return"";let o=e instanceof Date?e:new Date(typeof e=="number"?e:String(e));if(Number.isNaN(o.getTime()))return typeof e=="string"?e:"";try{return new Intl.DateTimeFormat(/^zh/i.test(String(t??""))?"zh-CN":"en",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(o)}catch{return o.toISOString()}}function yt(e,t){if(t?.status==="approval")return e("status.approval");if(t?.status==="running"){let o=typeof t.tool=="string"&&t.tool!==""?t.tool:typeof t.said=="string"&&t.said!==""?t.said:"";return o===""?e("status.running"):e("status.runningDetail",{detail:o})}return e("status.idle")}function gt(e){return e?.status==="approval"?"dshBotsStatus dshBotsStatusApproval":e?.status==="running"?"dshBotsStatus dshBotsStatusRunning":"dshBotsStatus dshBotsStatusIdle"}function Bt(e,t){return/^zh/i.test(String(t??""))?typeof e.descriptionZh=="string"&&e.descriptionZh.trim()!==""?e.descriptionZh:typeof e.descriptionEn=="string"?e.descriptionEn:"":typeof e.descriptionEn=="string"&&e.descriptionEn.trim()!==""?e.descriptionEn:typeof e.descriptionZh=="string"?e.descriptionZh:""}function de({size:e=18,active:t=!1,variant:o="bot",className:s}){let r=["dshBotsNavIcon",t?"dshBotsNavIconActive":"",typeof s=="string"?s:""].filter(Boolean).join(" "),a=o==="market";return n.default.createElement("svg",{className:r,width:e,height:e,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:t?2:1.7,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",focusable:"false","data-variant":a?"market":"bot"},a?n.default.createElement(n.default.Fragment,null,n.default.createElement("path",{d:"M4.5 9.5 5.8 6a2 2 0 0 1 1.9-1.3h8.6A2 2 0 0 1 18.2 6l1.3 3.5"}),n.default.createElement("rect",{x:"4",y:"9.5",width:"16",height:"9.5",rx:"3"}),n.default.createElement("circle",{cx:"9",cy:"14",r:"1",fill:"currentColor",stroke:"none"}),n.default.createElement("circle",{cx:"15",cy:"14",r:"1",fill:"currentColor",stroke:"none"}),n.default.createElement("path",{d:"M9.5 16.8h5"})):n.default.createElement(n.default.Fragment,null,n.default.createElement("rect",{x:"4",y:"8",width:"16",height:"11",rx:"3.5"}),n.default.createElement("path",{d:"M12 8V4.5"}),n.default.createElement("circle",{cx:"12",cy:"3.4",r:"1"}),n.default.createElement("circle",{cx:"9",cy:"13",r:"1",fill:"currentColor",stroke:"none"}),n.default.createElement("circle",{cx:"15",cy:"13",r:"1",fill:"currentColor",stroke:"none"}),n.default.createElement("path",{d:"M9.5 16.2h5"})))}function vt({bot:e,runtime:t}){let o=e&&e.avatar&&typeof e.avatar=="object"&&typeof e.avatar.ref=="string"?e.avatar.ref:"",[s,r]=n.default.useState(null);return n.default.useEffect(()=>{if(o===""||!t||typeof t.avatar!="function"){r(null);return}let a=!1;return r(null),Promise.resolve().then(()=>t.avatar(e.id)).then(i=>{a||r(Pe(i))}).catch(()=>{a||r(null)}),()=>{a=!0}},[o,e?.id,t]),typeof s=="string"&&s!==""?n.default.createElement("span",{className:"dshBotsAvatar"},n.default.createElement("img",{src:s,alt:""})):n.default.createElement("span",{className:"dshBotsAvatar dshBotsAvatarFallback"},n.default.createElement("span",{"aria-hidden":"true"},ht(e?.name)))}function wt({bot:e,mainBotId:t,status:o,binding:s,hasApproval:r,runtime:a,sessions:i,ui:p,locale:l,t:f,onOpenSettings:m,onOpenPublish:y,onOpenApprovals:b}){let d=le(l),k=t!=null&&e.id===t,N=typeof e.preview=="string"&&e.preview.trim()!==""?e.preview.trim():"",g=e.lastAt!==void 0&&e.lastAt!==null?bt(e.lastAt,d):"";async function x(){try{await Se({bot:e,ui:p,sessions:i})}catch{}}return n.default.createElement("div",{className:`dshBotsCard${k?" dshBotsCardMain":""}`,"data-bot-card":e.id,"data-main-bot":k?"true":void 0},n.default.createElement("div",{className:"dshBotsCardHead"},n.default.createElement(vt,{bot:e,runtime:a}),n.default.createElement("div",null,n.default.createElement("div",{className:"dshBotsRow"},n.default.createElement("h4",{className:"dshBotsCardTitle"},typeof e.name=="string"&&e.name.trim()!==""?e.name:e.id),k?n.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},f("home.mainBadge")):null,n.default.createElement("span",{className:gt(o),"data-bot-status":o?.status??"idle"},yt(f,o))),typeof e.role=="string"&&e.role.trim()!==""?n.default.createElement("p",{className:"dshBotsCardMeta"},e.role):null,s!==null?n.default.createElement("div",{className:"dshBotsRow"},n.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeSource"},f("home.marketVersion",{version:typeof s.version=="string"?s.version:""}))):null)),N!==""?n.default.createElement("p",{className:"dshBotsCardDesc"},N):null,g!==""?n.default.createElement("p",{className:"dshBotsCardMeta"},f("home.lastAt",{time:g})):null,n.default.createElement("div",{className:"dshBotsCardActions"},n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall",onClick:()=>{x()}},f("home.open")),n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>m?.(e)},f("home.settings")),n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>y?.(e)},f("home.share")),r?n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger",onClick:()=>b?.()},f("home.handleApproval")):null))}function xt({entry:e,created:t,active:o,onOpenCreate:s,t:r}){let a=typeof e.title=="string"&&e.title.trim()!==""?e.title:typeof e.packageId=="string"&&e.packageId!==""?e.packageId:e.id,i=typeof e.owner=="string"?e.owner:"",p=typeof e.version=="string"?e.version:"",l=Number.isFinite(Number(e.summary?.skills))?Number(e.summary.skills):0,f=Number.isFinite(Number(e.summary?.connectors))?Number(e.summary.connectors):0,m=Bt(e,o),y=[r("home.publisherLabel",{owner:i}),r("home.versionLabel",{version:p}),r("home.skillsLabel",{count:l}),r("home.connectorsLabel",{count:f})].join(" \xB7 ");return n.default.createElement("div",{className:"dshBotsCard","data-catalog-card":e.id??e.packageId},n.default.createElement("div",{className:"dshBotsRow"},n.default.createElement("h4",{className:"dshBotsCardTitle"},a),t?n.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},r("home.created")):null),n.default.createElement("p",{className:"dshBotsCardDesc"},m),n.default.createElement("p",{className:"dshBotsCardMeta"},y),n.default.createElement("div",{className:"dshBotsCardActions"},n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>s?.("market",e)},r("home.view")),n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall",onClick:()=>s?.("market",e)},r("home.create"))))}function je({sourceType:e,title:t,entries:o,catalog:s,bindings:r,onOpenCreate:a,onRetry:i,locale:p,t:l}){let f=le(p),m=s?.status??"idle",y=typeof s?.error=="string"&&s.error.trim()!==""?s.error:"",b=Array.isArray(o)?o:[],d;return b.length>0?d=n.default.createElement("div",{className:"dshBotsGrid"},b.map(k=>n.default.createElement(xt,{key:k.id??k.packageId,entry:k,created:mt(r,k.packageId),active:f,onOpenCreate:a,t:l}))):m==="loading"||m==="idle"?d=n.default.createElement("div",{className:"dshBotsLoading"},l("common.loading")):m==="error"?d=n.default.createElement("div",{className:"dshBotsEmpty"},n.default.createElement("p",{className:"dshBotsError",role:"alert"},y!==""?y:l("home.catalogFailed")),n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>{Promise.resolve(i?.()).catch(()=>{})}},l("common.retry"))):d=n.default.createElement("div",{className:"dshBotsEmpty"},l(e==="enterprise"?"home.emptyEnterprise":"home.emptyTeam")),n.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":e},n.default.createElement("div",{className:"dshBotsSectionHead"},n.default.createElement("h3",{className:"dshBotsSectionTitle"},t)),d)}function kt({snapshot:e,store:t,runtime:o,sessions:s,t:r,error:a,onError:i}){let p=lt(s),[l,f]=n.default.useState(()=>new Set),[m,y]=n.default.useState(!1),b=Array.isArray(e.bots?.value?.bots)?e.bots.value.bots:[],d=Ie(e.bots?.value??null,b),k=n.default.useMemo(()=>typeof t.botSessionMap=="function"?t.botSessionMap():X({bots:b,mappings:e.desktop?.sessions??{}}),[t,e.bots?.value,e.desktop?.sessions]),N=n.default.useMemo(()=>dt(p).filter(h=>h&&h.blank!==!0&&typeof h.id=="string"&&h.id!==""&&!ct(k,h.id)).sort((h,I)=>Ce(I)-Ce(h)).slice(0,5),[p,k]),g=N.filter(h=>l.has(h.id)).map(h=>h.id);function x(h){f(I=>{let E=new Set(I);return E.has(h)?E.delete(h):E.add(h),E})}async function w(){if(m||d===null||g.length===0)return;y(!0),i?.("");let h=0,I="";for(let E of g)try{await o.linkSession({botId:d,sessionId:E,makeCurrent:!1}),await t.assignSession({sessionId:E,botId:d,source:"guide"})}catch(O){h+=1,I=ee(r,O)}try{await t.setGuideSeen(!0)}catch(E){h===0&&(h=1,I=ee(r,E))}y(!1),h>0?i?.(r("guide.partialError",{count:h,message:I})):f(new Set)}async function C(){if(!m){y(!0),i?.("");try{await t.setGuideSeen(!0)}catch(h){i?.(ee(r,h))}y(!1)}}return n.default.createElement("section",{className:"dshBotsCard","data-dsh-bots":"guide","aria-label":r("guide.title")},n.default.createElement("h3",{className:"dshBotsCardTitle"},r("guide.title")),n.default.createElement("p",{className:"dshBotsCardDesc"},r("guide.description")),d===null?n.default.createElement("p",{className:"dshBotsHint"},r("guide.noMain")):null,N.length===0?n.default.createElement("p",{className:"dshBotsHint"},r("guide.none")):n.default.createElement("ul",{className:"dshBotsList"},N.map(h=>{let I=ut(h);return n.default.createElement("li",{key:h.id},n.default.createElement("label",{className:"dshBotsListItem"},n.default.createElement("input",{type:"checkbox",checked:l.has(h.id),onChange:()=>x(h.id),"aria-label":r("guide.selectLabel",{title:I})}),n.default.createElement("span",null,I)))})),typeof a=="string"&&a!==""?n.default.createElement("p",{className:"dshBotsError",role:"alert"},a):null,n.default.createElement("div",{className:"dshBotsCardActions"},n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary",disabled:m||d===null||g.length===0,onClick:()=>{w()}},r(m?"guide.working":"guide.assign")),n.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:m,onClick:()=>{C()}},r("guide.dismiss"))))}function St({approvals:e,bots:t,onAnswer:o,onClose:s,t:r,locale:a}){let i=Ee(a,r),[p,l]=n.default.useState(null),[f,m]=n.default.useState({}),y=Array.isArray(e)?e.filter(g=>g&&typeof g=="object"&&typeof g.id=="string"&&g.id!==""):[],b=Array.isArray(t)?t:[],d=[],k=new Map;for(let g of y){let x=typeof g.botId=="string"?g.botId:"",w=k.get(x);if(w===void 0){let C=b.find(h=>h&&h.id===x);w={botId:x,name:C&&typeof C.name=="string"&&C.name.trim()!==""?C.name:i("approval.unknownBot"),items:[]},k.set(x,w),d.push(w)}w.items.push(g)}async function N(g,x){if(p===null){l({id:g.id,choice:x}),m(w=>{if(w[g.id]===void 0)return w;let C={...w};return delete C[g.id],C});try{await o?.({id:g.id,choice:x})}catch(w){let C=w&&typeof w=="object"&&w.code==="bot/refused"?i("approval.refusedAlways"):ee(i,w);m(h=>({...h,[g.id]:C}))}finally{l(null)}}}return n.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"approvals",role:"presentation"},n.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-approvals-title"},n.default.createElement("div",{className:"dshBotsModalHead"},n.default.createElement("h3",{id:"dsh-bots-approvals-title",className:"dshBotsModalTitle"},i("approval.title")),n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>s?.()},i("common.close"))),n.default.createElement("div",{className:"dshBotsModalBody"},d.map(g=>n.default.createElement("div",{key:g.botId!==""?g.botId:"unknown",className:"dshBotsGroup"},n.default.createElement("div",{className:"dshBotsGroupTitle"},g.name),n.default.createElement("ul",{className:"dshBotsList"},g.items.map(x=>{let w=p!==null&&p.id===x.id;return n.default.createElement("li",{key:x.id,className:"dshBotsGroup","data-approval-id":x.id},n.default.createElement("div",{className:"dshBotsRow"},x.tool?n.default.createElement("span",{className:"dshBotsBadge"},i("approval.toolLabel",{tool:x.tool})):null,x.reason?n.default.createElement("span",{className:"dshBotsCardMeta"},i("approval.reasonLabel",{reason:x.reason})):null),n.default.createElement("div",{className:"dshBotsCardActions"},n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary",disabled:w,onClick:()=>{N(x,"allow")}},i("approval.allow")),n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:w,onClick:()=>{N(x,"always")}},i("approval.always")),n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger",disabled:w,onClick:()=>{N(x,"reject")}},i("approval.reject"))),f[x.id]?n.default.createElement("p",{className:"dshBotsError",role:"alert"},f[x.id]):null)})))))))}function Nt({store:e,api:t,runtime:o,sessions:s,ui:r,locale:a,t:i,onOpenCreate:p,onOpenSettings:l,onOpenPublish:f,onOpenMarket:m,historySlot:y}){let b=n.default.useSyncExternalStore(e.subscribe,e.getSnapshot,e.getSnapshot),d=Ee(a,i),[k,N]=n.default.useState(!1),[g,x]=n.default.useState(""),w=b.bots?.value??null,C=Array.isArray(w?.bots)?w.bots.filter(v=>v&&typeof v=="object"&&typeof v.id=="string"&&v.id!==""):[],h=Ie(w,C),I=pt(C,h),E=w&&w.work&&typeof w.work=="object"?w.work:{},O=Array.isArray(E.approvals)?E.approvals.filter(v=>v&&typeof v=="object"):[],F=b.desktop?.bindings&&typeof b.desktop.bindings=="object"?b.desktop.bindings:{},D=b.desktop?.status,U=D===void 0||D==="ready",G=b.desktop?.onboarding?.guideSeen===!1&&U,z=b.bots?.status??"idle",$=typeof b.bots?.error=="string"&&b.bots.error.trim()!==""?b.bots.error:"",L=b.catalog??{},c=Array.isArray(L.entries)?L.entries:[],u=c.filter(v=>v&&v.sourceType==="enterprise"),B=c.filter(v=>v&&v.sourceType==="team"),j=typeof y=="function"?y():y;n.default.useEffect(()=>{k&&O.length===0&&N(!1)},[k,O.length]);let M=n.default.useCallback(()=>{if(typeof e.refreshCatalog=="function")return e.refreshCatalog({force:!0})},[e]),A=n.default.useCallback(()=>{if(typeof e.refreshBots=="function")return e.refreshBots()},[e]),P=n.default.useCallback(async v=>{if(typeof e.answerApproval=="function")return e.answerApproval(v);let T=await o?.answerApproval?.(v);return typeof e.refreshBots=="function"&&await e.refreshBots(),T},[e,o]),S;return I.length>0?S=n.default.createElement("div",{className:"dshBotsGrid"},I.map(v=>n.default.createElement(wt,{key:v.id,bot:v,mainBotId:h,status:R(v.id,E,O),binding:ft(F,v.id),hasApproval:O.some(T=>T.botId===v.id),runtime:o,sessions:s,ui:r,locale:a,t:d,onOpenSettings:l,onOpenPublish:f,onOpenApprovals:()=>N(!0)}))):z==="loading"||z==="idle"?S=n.default.createElement("div",{className:"dshBotsLoading"},d("common.loading")):z==="error"?S=n.default.createElement("div",{className:"dshBotsEmpty"},n.default.createElement("p",{className:"dshBotsError",role:"alert"},$!==""?$:d("home.loadFailed")),n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>{Promise.resolve(A()).catch(()=>{})}},d("common.retry"))):S=n.default.createElement("div",{className:"dshBotsEmpty"},d("home.myBotsEmpty")),n.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"home"},n.default.createElement("header",{className:"dshBotsHeader"},n.default.createElement("div",null,n.default.createElement("h2",{className:"dshBotsTitle"},d("home.title")),n.default.createElement("p",{className:"dshBotsSubtitle"},d("home.subtitle"))),n.default.createElement("div",{className:"dshBotsRow"},n.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary",onClick:()=>p?.("blank")},d("home.newBot")),n.default.createElement("button",{type:"button",className:"dshBotsBtn",onClick:()=>m?.()},d("home.market")))),G?n.default.createElement(kt,{snapshot:b,store:e,runtime:o,sessions:s,t:d,error:g,onError:x}):null,!G&&g!==""?n.default.createElement("p",{className:"dshBotsError",role:"alert"},g):null,n.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"my-bots"},n.default.createElement("div",{className:"dshBotsSectionHead"},n.default.createElement("h3",{className:"dshBotsSectionTitle"},d("home.myBots"))),S),n.default.createElement(je,{sourceType:"enterprise",title:d("home.enterpriseBots"),entries:u,catalog:L,bindings:F,onOpenCreate:p,onRetry:M,locale:a,t:d}),n.default.createElement(je,{sourceType:"team",title:d("home.teamBots"),entries:B,catalog:L,bindings:F,onOpenCreate:p,onRetry:M,locale:a,t:d}),n.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"history"},n.default.createElement("div",{className:"dshBotsSectionHead"},n.default.createElement("h3",{className:"dshBotsSectionTitle"},d("home.history"))),j??n.default.createElement("div",{className:"dshBotsEmpty"},d("home.historyPlaceholder"))),n.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"temp-chat"},n.default.createElement("div",{className:"dshBotsRow"},n.default.createElement("button",{type:"button",className:"dshBotsBtn",onClick:()=>r?.startSession?.()},d("home.tempChat")),n.default.createElement("span",{className:"dshBotsHint"},d("home.tempHint")))),k?n.default.createElement(St,{approvals:O,bots:I,onAnswer:P,onClose:()=>N(!1),t:d,locale:a}):null)}function Oe(e={}){let{store:t,api:o,runtime:s,sessions:r,ui:a,locale:i,t:p,layout:l,onOpenCreate:f,onOpenSettings:m,onOpenPublish:y,onOpenMarket:b,historySlot:d}=e,k=n.default.useCallback(()=>{if(typeof b=="function"){b();return}try{l?.selectPanel?.("bot-market")}catch{}},[l,b]),N=n.default.useCallback(()=>{},[]);return n.default.createElement(Nt,{store:t,api:o,runtime:s,sessions:r,ui:a,locale:i,t:p,onOpenCreate:typeof f=="function"?f:N,onOpenSettings:typeof m=="function"?m:N,onOpenPublish:typeof y=="function"?y:N,onOpenMarket:k,historySlot:d})}var At=["slots","locale","sessions","uiWorkspace","layout"],Me=null,Z=null,ue=null,Le=null,Fe=null,te=null;function Tt(){if(typeof document>"u")return()=>{};let e=document.getElementById(ae);if(e!=null)return()=>{try{e.remove()}catch{}};let t=document.createElement("style");return t.id=ae,t.textContent=Ae,document.head.appendChild(t),()=>{try{t.remove()}catch{}}}function Ct(e){Me=e.locale,Z=e.layout??null,ue=e.uiWorkspace??null,e.effect(()=>e.locale.register(_,V)),e.effect(()=>Tt());let t=Be(),o=ge(),s=be(),r=Ne({runtime:t,feed:s,api:o,sessions:e.sessions,now:Date.now});Le=t,Fe=o,te=r,e.effect(()=>(r.start(),()=>{r.stop(),te===r&&(te=null)}));let a=e.locale.bind(_),i=e.sessions,p=!1,l=!1,f=!1,m=()=>{f||!p||!l||(f=!0,queueMicrotask(()=>{try{Z&&typeof Z.selectPanel=="function"&&Z.selectPanel("bots")}catch{}}))};e.slots.inject("sidebar.panellist",()=>{let y=e.slots.register({name:"sidebar.panellist",id:"bots",order:-20,label:()=>a("nav.bots"),locale:_},de),b=e.slots.register({name:"sidebar.panellist",id:"bot-market",order:-19,label:()=>a("nav.market"),locale:_},ze);return p=!0,m(),()=>{p=!1,typeof y=="function"&&y(),typeof b=="function"&&b()}}),e.slots.inject("main",()=>{let y=e.slots.register({name:"main",key:"bots",locale:_,inject:()=>({store:r,api:o,runtime:t,sessions:i,ui:ue,t:a})},De),b=e.slots.register({name:"main",key:"bot-market",locale:_},He);return l=!0,m(),()=>{l=!1,typeof y=="function"&&y(),typeof b=="function"&&b()}})}function De(e){return q.default.createElement(Oe,{...e,locale:Ge(),layout:_e()})}function ze(e){return q.default.createElement(de,{...e,variant:"market"})}function He({t:e}){let t=typeof e=="function"?e:o=>o;return q.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"market"},q.default.createElement("h2",{className:"dshBotsTitle"},t("home.market")),q.default.createElement("p",{className:"dshBotsHint"},t("home.marketPlaceholder")))}function jt({children:e}){return q.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"root"},e)}function Et(){return te}function It(){return Le}function Pt(){return Fe}function Ge(){return Me}function _e(){return Z}function Ot(){return ue}
if (typeof module.exports.apply !== "function") {
  throw new Error("pengbao-desktop-bots client bundle is missing apply");
}
if (exports !== module.exports) { exports.apply = module.exports.apply; exports.inject = module.exports.inject; }

    return module.exports;
  }
})
