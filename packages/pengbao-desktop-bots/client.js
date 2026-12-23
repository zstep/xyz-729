window.__ModuleLoader__.load({
  id: 'pengbao-desktop-bots',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";var lt=Object.create;var te=Object.defineProperty;var dt=Object.getOwnPropertyDescriptor;var ut=Object.getOwnPropertyNames;var ct=Object.getPrototypeOf,pt=Object.prototype.hasOwnProperty;var ft=(e,t)=>{for(var s in t)te(e,s,{get:t[s],enumerable:!0})},ve=(e,t,s,o)=>{if(t&&typeof t=="object"||typeof t=="function")for(let n of ut(t))!pt.call(e,n)&&n!==s&&te(e,n,{get:()=>t[n],enumerable:!(o=dt(t,n))||o.enumerable});return e};var de=(e,t,s)=>(s=e!=null?lt(ct(e)):{},ve(t||!e||!e.__esModule?te(s,"default",{value:e,enumerable:!0}):s,e)),ht=e=>ve(te({},"__esModule",{value:!0}),e);var cs={};ft(cs,{BotHomePanel:()=>Re,BotMarketGlyph:()=>et,BotMarketPlaceholder:()=>tt,BotsRoot:()=>is,apply:()=>rs,currentBotsApi:()=>ds,currentBotsMenuAction:()=>nt,currentBotsRuntime:()=>ls,currentBotsStore:()=>as,currentHostLocale:()=>st,currentLayout:()=>ot,currentWorkspaceUi:()=>us,inject:()=>os});module.exports=ht(cs);var Z=de(require("react"),1);var mt=new Set(["revision","live","message","send-confirmed"]),bt=300,yt=3e4;function gt(e){if(!e)return null;let t="message",s,o=[],n=!1;for(let i of e.split(/\r?\n/)){if(i===""||i.startsWith(":"))continue;let a=i.indexOf(":"),h=a===-1?i:i.slice(0,a),u=a===-1?"":i.slice(a+1);u.startsWith(" ")&&(u=u.slice(1)),h==="event"?(t=u===""?"message":u,n=!0):h==="data"?(o.push(u),n=!0):h==="id"&&(u!==""&&(s=u),n=!0)}return n?{...s!==void 0?{id:s}:{},event:t,data:o.join(`
`)}:null}function Bt(e){let t=typeof e=="string"?e:String(e??""),s=[],o=t,n=/\r?\n\r?\n/;for(;;){let i=n.exec(o);if(!i)break;let a=o.slice(0,i.index);o=o.slice(i.index+i[0].length);let h=gt(a);h&&s.push(h)}return{frames:s,rest:o}}function vt(e){if(typeof e!="string")return e;if(e.trim()==="")return"";try{return JSON.parse(e)}catch{return e}}function Se({fetchImpl:e=globalThis.fetch,url:t="/api/bot/feed",onEvent:s,onStatus:o,refresh:n,pollMs:i=2e3,helloTimeoutMs:a=5e3,reconnectMs:h=1e3}={}){let u="idle",c=!0,m="sse",B=0,S=null,p=null,d=null,A=null,g=null,b=null,k=null,w={onEvent:s,onStatus:o,refresh:n},y=C=>{if(u!==C){u=C;try{w.onStatus?.(C)}catch{}}},I=(C,...P)=>{if(typeof C=="function")try{let j=C(...P);j!==null&&typeof j=="object"&&typeof j.then=="function"&&j.catch(()=>{})}catch{}},M=()=>{p!==null&&(clearTimeout(p),p=null)},O=()=>{d!==null&&(clearTimeout(d),d=null)},z=()=>{b!==null&&(clearTimeout(b),b=null),k=null},H=()=>{A!==null&&(clearInterval(A),A=null),g!==null&&(clearInterval(g),g=null)},_=()=>{if(S!==null){try{S.abort()}catch{}S=null}},V=C=>{let P=C.event||"message",j=vt(C.data);if(mt.has(P)){k={event:P,data:j},b===null&&(b=setTimeout(()=>{b=null;let E=k;k=null,!(c||E===null)&&I(w.onEvent,E.event,E.data)},bt));return}I(w.onEvent,P,j)},U=()=>{c||m!=="polling"||globalThis.document?.hidden!==!0&&I(w.refresh)},$=()=>{c||m!=="polling"||v()},G=()=>{c||(m!=="polling"&&(m="polling",y("polling")),A===null&&(A=setInterval(U,i)),g===null&&(g=setInterval($,yt)))},l=()=>{M(),m==="polling"&&H(),m="sse",y("streaming")},f=()=>{c||(M(),B+=1,y("connecting"),O(),d=setTimeout(()=>{d=null,!c&&v()},h))};function v(){if(c)return;let C=++B;M(),O(),_();let P=new AbortController;S=P;let j=!1,E=!1;p=setTimeout(()=>{if(p=null,!(c||C!==B||j)){B+=1;try{P.abort()}catch{}S===P&&(S=null),G()}},a),(async()=>{try{let D=await e(t,{method:"GET",credentials:"same-origin",cache:"no-store",headers:{accept:"text/event-stream"},signal:P.signal});if(c||C!==B)return;if(!D||D.ok===!1||!D.body||typeof D.body.getReader!="function")throw new Error("Bot feed stream is unavailable.");E=!0;let ye=D.body.getReader(),rt=new TextDecoder,le="";for(;;){let{done:it,value:at}=await ye.read();if(c||C!==B){try{await ye.cancel()}catch{}return}if(it)break;le+=rt.decode(at,{stream:!0});let ge=Bt(le);le=ge.rest;for(let Be of ge.frames){if(c||C!==B)return;if(Be.event==="hello"){if(j)continue;j=!0,l();continue}V(Be)}}if(c||C!==B||m==="polling"&&!j)return;f()}catch{if(c||C!==B||P.signal.aborted&&m==="polling"||(M(),m==="polling"&&!j))return;E||j?f():G()}})().catch(()=>{})}function T(){c&&(c=!1,m="sse",M(),O(),H(),z(),y("connecting"),v())}function L(){c=!0,B+=1,M(),O(),H(),z(),_(),m="sse",u="stopped"}return{start:T,stop:L,status(){return u},setHandlers(C={}){w={...w,...C}}}}var we="/api/desktop-bots",Q=class extends Error{constructor(t,s,o){if(typeof t=="number"){let n=t,i=typeof s=="string"?s:"";super(i),this.status=n,typeof o=="string"&&o!==""&&(this.code=o)}else super(typeof t=="string"?t:""),this.status=typeof s=="number"&&Number.isFinite(s)?s:0,typeof o=="string"&&o!==""&&(this.code=o);this.name="BotsApiError"}};function St(e,t){let s=new URLSearchParams;for(let[n,i]of Object.entries(t??{}))i!=null&&s.append(n,String(i));let o=s.toString();return`${we}${e}${o===""?"":`?${o}`}`}function xe({fetchImpl:e=globalThis.fetch}={}){async function t(s,{method:o="GET",query:n,body:i}={}){if(typeof e!="function")throw new Q("fetch is unavailable",0);let a={method:o,credentials:"same-origin",cache:"no-store"};i!==void 0&&(a.headers={"content-type":"application/json"},a.body=JSON.stringify(i));let h=await e(St(s,n),a),u=null,c=!0;try{if(typeof h?.text=="function"){let m=await h.text();m!==""&&(u=JSON.parse(m))}else typeof h?.json=="function"&&(u=await h.json())}catch{c=!1,u=null}if(h?.ok!==!0){let m=typeof u?.error=="string"&&u.error.trim()!==""?u.error:typeof u?.message=="string"&&u.message.trim()!==""?u.message:typeof h?.statusText=="string"&&h.statusText!==""?h.statusText:"Bots API request failed.";throw new Q(m,typeof h?.status=="number"?h.status:0,typeof u?.code=="string"?u.code:void 0)}if(!c)throw new Q("Invalid Bots API response.",typeof h?.status=="number"?h.status:0);return u}return{health(){return t("/health")},catalog({force:s=!1,cache:o=!1}={}){return t("/catalog",{query:s?{force:"1"}:o?{cache:"1"}:void 0})},audience(){return t("/audience")},manage(s="mine"){return t("/manage",{query:{scope:s??"mine"}})},versions(s){return t("/versions",{query:{id:s}})},iconUrl(s,o){return`${we}/icon?id=${encodeURIComponent(s)}&version=${encodeURIComponent(o??"")}`},download({id:s,version:o}={}){return t("/download",{method:"POST",body:{id:s,...o===void 0?{}:{version:o}}})},templates(){return t("/templates")},rollback(s){return t("/rollback",{method:"POST",body:{botId:s}})},publish({template:s,meta:o}={}){return t("/publish",{method:"POST",body:{template:s,meta:o}})},withdraw({id:s,reason:o}={}){return t("/withdraw",{method:"POST",body:{id:s,...o===void 0?{}:{reason:o}}})},setStatus({id:s,status:o,reason:n}={}){return t("/status",{method:"POST",body:{id:s,status:o,...n===void 0?{}:{reason:n}}})},deleteVersion({id:s,version:o}={}){return t("/delete-version",{method:"POST",body:{id:s,version:o}})},plugins(){return t("/plugins")},sessions(){return t("/sessions")},assignSession({sessionId:s,botId:o,source:n}={}){return t("/sessions",{method:"POST",body:{sessionId:s,botId:o,source:n}})},removeSessions({sessionId:s,botId:o}={}){return t("/sessions",{method:"DELETE",query:{sessionId:s,botId:o}})},pruneSessions(s){return t("/sessions/prune",{method:"POST",body:{keep:s}})},onboarding(){return t("/onboarding")},setGuideSeen(s){return t("/onboarding",{method:"POST",body:{guideSeen:!!s}})},bindings(){return t("/bindings")},bindBot(s,o){return t("/bindings",{method:"POST",body:{botId:s,binding:o}})},unbindBot(s){return t("/bindings/unbind",{method:"POST",body:{botId:s}})}}}var se=class extends Error{constructor(t="bot/error",s="",o=0){super(typeof s=="string"&&s!==""?s:String(t??"bot/error")),this.name="BotRpcError",this.code=typeof t=="string"&&t!==""?t:"bot/error",this.status=typeof o=="number"&&Number.isFinite(o)?o:0}};function ke({fetchImpl:e=globalThis.fetch,baseUrl:t="/api/bot"}={}){async function s(o,n={}){if(typeof e!="function")throw new se("bot/error","fetch is unavailable",0);let i=await e(t,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({endpoint:o,payload:n})}),a;try{a=await i?.json?.()}catch{a=void 0}if(i?.ok!==!0||a===null||typeof a!="object"||a.ok!==!0){let h=a!==null&&typeof a=="object"&&a.error!==null&&typeof a.error=="object"?a.error:{};throw new se(typeof h.code=="string"&&h.code!==""?h.code:"bot/error",typeof h.message=="string"?h.message:"",typeof i?.status=="number"?i.status:0)}return a.value}return{hello(){return s("hello",{})},state({avatars:o="ref"}={}){return s("state",{avatars:o})},models(){return s("models",{})},presets(){return s("presets",{})},efforts(o){return s("efforts",{ref:o})},createBot(o){return s("create-bot",o??{})},updateBot(o,n){return s("update-bot",{...n??{},id:o})},deleteBot(o){return s("delete-bot",{id:o})},exportTemplate(o){return s("bot-template-export",{botId:o})},importTemplate(o){return s("bot-template-import",o??{})},linkSession({botId:o,sessionId:n,makeCurrent:i}={}){return s("bot-link-session",{botId:o,sessionId:n,...i===void 0?{}:{makeCurrent:!!i}})},answerApproval({id:o,choice:n}={}){return s("approval-answer",{id:o,choice:n})},avatar(o){return s("avatar",{botId:o})},chat(o,n){return s("chat",{botId:o,...n===void 0?{}:{cursor:n}})}}}var W="pengbao-desktop-bots",K={zh:{"nav.bots":"Bot","nav.market":"Bot \u5E02\u573A","common.loading":"\u6B63\u5728\u52A0\u8F7D\u2026","common.retry":"\u91CD\u8BD5","common.cancel":"\u53D6\u6D88","common.close":"\u5173\u95ED","common.confirm":"\u786E\u8BA4","common.save":"\u4FDD\u5B58","common.delete":"\u5220\u9664","common.refresh":"\u5237\u65B0","common.selected":"\u5DF2\u9009\u62E9 {count} \u9879","home.title":"\u6211\u7684 Bot","home.subtitle":"\u7BA1\u7406\u4F60\u7684 Bot\u3001\u67E5\u770B\u5DE5\u4F5C\u72B6\u6001\uFF0C\u6216\u4ECE\u5E02\u573A\u6DFB\u52A0\u65B0\u7684 Bot\u3002","home.newBot":"\u65B0\u5EFA Bot","home.market":"Bot \u5E02\u573A","home.comingSoon":"\u8BE5\u529F\u80FD\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","home.myBots":"\u6211\u7684 Bot","home.myBotsEmpty":"\u8FD8\u6CA1\u6709 Bot\uFF0C\u70B9\u51FB\u300C\u65B0\u5EFA Bot\u300D\u5F00\u59CB\u3002","home.loadFailed":"Bot \u5217\u8868\u52A0\u8F7D\u5931\u8D25\u3002","home.enterpriseBots":"\u6765\u81EA\u4F01\u4E1A\u7684 Bot","home.emptyEnterprise":"\u4F01\u4E1A\u6682\u672A\u53D1\u5E03 Bot\u3002","home.teamBots":"\u56E2\u961F\u5206\u4EAB\u7684 Bot","home.emptyTeam":"\u56E2\u961F\u6682\u672A\u5206\u4EAB Bot\u3002","home.catalogFailed":"Bot \u5E02\u573A\u76EE\u5F55\u52A0\u8F7D\u5931\u8D25\u3002","home.created":"\u5DF2\u521B\u5EFA","home.view":"\u67E5\u770B","home.create":"\u521B\u5EFA","home.publisherLabel":"\u53D1\u5E03\u8005\uFF1A{owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} \u4E2A\u6280\u80FD","home.connectorsLabel":"{count} \u4E2A\u8FDE\u63A5\u5668","home.history":"\u5386\u53F2\u5BF9\u8BDD","home.historyPlaceholder":"\u5386\u53F2\u5BF9\u8BDD\u5C06\u5728\u540E\u7EED\u7248\u672C\u663E\u793A\u3002","home.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","home.tempHint":"\u5F00\u542F\u4E00\u6BB5\u4E0D\u5C5E\u4E8E\u4EFB\u4F55 Bot \u7684\u4E34\u65F6\u5BF9\u8BDD\uFF0C\u804A\u5929\u8BB0\u5F55\u7559\u5728\u5386\u53F2\u4E2D\u3002","home.open":"\u6253\u5F00\u5BF9\u8BDD","home.settings":"\u8BBE\u7F6E","home.share":"\u5206\u4EAB","home.handleApproval":"\u5904\u7406\u5BA1\u6279","home.mainBadge":"\u4E3B\u7406","home.marketVersion":"\u5E02\u573A\u7248 v{version}","home.lastAt":"\u6700\u8FD1\u6D3B\u8DC3\uFF1A{time}","home.marketPlaceholder":"Bot \u5E02\u573A\u9875\u9762\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","status.running":"\u5DE5\u4F5C\u4E2D","status.runningDetail":"\u5DE5\u4F5C\u4E2D \xB7 {detail}","status.approval":"\u7B49\u4F60\u5BA1\u6279","status.idle":"\u7A7A\u95F2","guide.title":"\u628A\u6700\u8FD1\u7684\u5BF9\u8BDD\u5F52\u7ED9\u9E4F\u5B9D","guide.description":"\u9E4F\u5B9D\u53EF\u4EE5\u63A5\u7740\u4F60\u6700\u8FD1\u7684\u5BF9\u8BDD\u7EE7\u7EED\u5DE5\u4F5C\u3002\u52FE\u9009\u8981\u5F52\u5C5E\u7684\u5BF9\u8BDD\uFF0C\u6216\u8BA9\u5B83\u4EEC\u7559\u5728\u5386\u53F2\u4E2D\u3002","guide.assign":"\u5F52\u5230\u9E4F\u5B9D","guide.dismiss":"\u4E0D\u7528\u4E86\uFF0C\u7559\u5728\u5386\u53F2","guide.selectLabel":"\u9009\u62E9\u5BF9\u8BDD\u300C{title}\u300D","guide.none":"\u6700\u8FD1\u6CA1\u6709\u53EF\u5F52\u5C5E\u7684\u5BF9\u8BDD\u3002","guide.partialError":"\u6709 {count} \u6761\u5BF9\u8BDD\u672A\u80FD\u5F52\u5230\u9E4F\u5B9D\uFF1A{message}","guide.noMain":"\u5C1A\u672A\u521B\u5EFA\u4E3B\u7406 Bot\uFF0C\u6682\u65F6\u65E0\u6CD5\u5F52\u5C5E\u3002","guide.working":"\u6B63\u5728\u5F52\u5C5E\u2026","approval.title":"\u5F85\u5904\u7406\u5BA1\u6279","approval.allow":"\u5141\u8BB8\u4E00\u6B21","approval.always":"\u603B\u662F\u5141\u8BB8","approval.reject":"\u62D2\u7EDD","approval.toolLabel":"\u5DE5\u5177\uFF1A{tool}","approval.reasonLabel":"\u539F\u56E0\uFF1A{reason}","approval.refusedAlways":"\u8BE5\u8BF7\u6C42\u4E0D\u652F\u6301\u603B\u662F\u5141\u8BB8","approval.unknownBot":"\u672A\u77E5 Bot","sidebar.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","sidebar.history":"\u5386\u53F2\u5BF9\u8BDD","sidebar.workspaces":"\u5DE5\u4F5C\u533A","sidebar.today":"\u4ECA\u5929","sidebar.yesterday":"\u6628\u5929","sidebar.week":"\u8FD1 7 \u5929","sidebar.earlier":"\u66F4\u65E9","sidebar.empty":"\u8FD8\u6CA1\u6709\u5BF9\u8BDD\uFF0C\u70B9\u51FB\u4E0A\u65B9\u300C\u4E34\u65F6\u5BF9\u8BDD\u300D\u5F00\u59CB\u4E00\u6BB5\u65B0\u5BF9\u8BDD\u3002","sidebar.createFromSession":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","sidebar.linkToBot":"\u5E76\u5165\u67D0\u4E2A Bot","error.invalid":"\u8BF7\u6C42\u65E0\u6548\uFF0C\u8BF7\u91CD\u8BD5\u3002","error.notFound":"\u6CA1\u6709\u627E\u5230\u5BF9\u5E94\u7684\u5185\u5BB9\u3002","error.stale":"\u5185\u5BB9\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u518D\u8BD5\u4E00\u6B21\u3002","error.refused":"\u8BE5\u64CD\u4F5C\u672A\u88AB\u5141\u8BB8\u3002","error.desktopTooOld":"\u6B64 Bot \u9700\u8981\u66F4\u65B0\u7248\u672C\u7684\u9E4F\u5B9D AI \u684C\u9762\u7AEF\u3002","error.relogin":"\u8BF7\u91CD\u65B0\u767B\u5F55\u9E4F\u5B9D\u8D26\u53F7\u540E\u518D\u8BD5\u3002","error.forbidden":"\u4F60\u6CA1\u6709\u6743\u9650\u6267\u884C\u6B64\u64CD\u4F5C\u3002","error.tooLarge":"\u5185\u5BB9\u8FC7\u5927\uFF0C\u65E0\u6CD5\u4E0A\u4F20\u3002","error.unavailable":"\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","error.failed":"\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002"},en:{"nav.bots":"Bots","nav.market":"Bot Market","common.loading":"Loading\u2026","common.retry":"Retry","common.cancel":"Cancel","common.close":"Close","common.confirm":"Confirm","common.save":"Save","common.delete":"Delete","common.refresh":"Refresh","common.selected":"{count} selected","home.title":"My Bots","home.subtitle":"Manage your Bots, check what they are doing, and add new ones from the market.","home.newBot":"New Bot","home.market":"Bot Market","home.comingSoon":"This feature will be available in a later version.","home.myBots":"My Bots","home.myBotsEmpty":'No Bots yet. Click "New Bot" to get started.',"home.loadFailed":"Could not load your Bots.","home.enterpriseBots":"Bots from your organization","home.emptyEnterprise":"Your organization has not published any Bots.","home.teamBots":"Bots shared by your team","home.emptyTeam":"No Bots have been shared by your team yet.","home.catalogFailed":"Could not load the Bot catalog.","home.created":"Created","home.view":"View","home.create":"Create","home.publisherLabel":"By {owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} skills","home.connectorsLabel":"{count} connectors","home.history":"Conversation history","home.historyPlaceholder":"Conversation history will appear in a later version.","home.tempChat":"Temporary chat","home.tempHint":"Start a temporary conversation that is not linked to any Bot; it stays in History.","home.open":"Open chat","home.settings":"Settings","home.share":"Share","home.handleApproval":"Handle approvals","home.mainBadge":"Main","home.marketVersion":"Market v{version}","home.lastAt":"Last active: {time}","home.marketPlaceholder":"The Bot Market page will be available in a later version.","status.running":"Working","status.runningDetail":"Working \xB7 {detail}","status.approval":"Awaiting your approval","status.idle":"Idle","guide.title":"Bring recent chats to Pengbao","guide.description":"Pengbao can continue from your recent conversations. Select the ones to link, or leave them in History.","guide.assign":"Assign to Pengbao","guide.dismiss":"No thanks, keep in History","guide.selectLabel":'Select conversation "{title}"',"guide.none":"No recent conversations to assign.","guide.partialError":"{count} conversations could not be assigned to Pengbao: {message}","guide.noMain":"No main Bot is available yet, so nothing can be assigned.","guide.working":"Assigning\u2026","approval.title":"Pending approvals","approval.allow":"Allow once","approval.always":"Always allow","approval.reject":"Reject","approval.toolLabel":"Tool: {tool}","approval.reasonLabel":"Reason: {reason}","approval.refusedAlways":"This request cannot be always allowed","approval.unknownBot":"Unknown Bot","sidebar.tempChat":"Temporary chat","sidebar.history":"Conversation history","sidebar.workspaces":"Workspaces","sidebar.today":"Today","sidebar.yesterday":"Yesterday","sidebar.week":"Last 7 days","sidebar.earlier":"Earlier","sidebar.empty":'No conversations yet. Click "Temporary chat" above to start one.',"sidebar.createFromSession":"Create Bot from this chat","sidebar.linkToBot":"Add to a Bot","error.invalid":"The request is invalid. Please retry.","error.notFound":"The requested item was not found.","error.stale":"The content has changed. Please try again.","error.refused":"This action is not allowed.","error.desktopTooOld":"This Bot requires a newer version of Pengbao AI Desktop.","error.relogin":"Sign in to your Pengbao account again and retry.","error.forbidden":"You do not have permission to do this.","error.tooLarge":"The content is too large to upload.","error.unavailable":"The service is temporarily unavailable. Please retry later.","error.failed":"The operation did not complete. Please retry."}},Ae={"bot/invalid":"error.invalid","bot/not-found":"error.notFound","bot/stale":"error.stale","bot/refused":"error.refused","bot/desktop-too-old":"error.desktopTooOld"},Ne={401:"error.relogin",403:"error.forbidden",404:"error.notFound",413:"error.tooLarge",502:"error.unavailable",503:"error.unavailable"};function wt(e,t){return t==null?e:e.replace(/\{([a-zA-Z0-9_]+)\}/g,(s,o)=>{if(!Object.prototype.hasOwnProperty.call(t,o))return s;let n=t[o];return n==null?s:String(n)})}function X(e,t,s){let o=/^zh/i.test(String(e??""))?"zh":"en",n=K[o]??K.en,i=typeof n[t]=="string"?n[t]:typeof K.en[t]=="string"?K.en[t]:t;return wt(i,s)}function oe(e,t){return typeof e=="function"?e(t):X("en",t)}function Te(e,t){if(t!==null&&typeof t=="object"){let s=typeof t.code=="string"?t.code:void 0;if(s!==void 0&&Object.prototype.hasOwnProperty.call(Ae,s))return oe(e,Ae[s]);if(t.name!=="BotRpcError"&&typeof t.status=="number"){let o=t.status;if(o===409)return(typeof t.serverError=="string"&&t.serverError.trim()!==""?t.serverError:typeof t.error=="string"&&t.error.trim()!==""?t.error:typeof t.message=="string"&&t.message.trim()!==""?t.message:"")||oe(e,"error.failed");if(Object.prototype.hasOwnProperty.call(Ne,o))return oe(e,Ne[o])}}return oe(e,"error.failed")}var xt=["today","yesterday","week","earlier"];function q(e){return typeof e=="string"&&e!==""?e:void 0}function ue(e){if(typeof e=="string")return e===""?void 0:e;if(e!==null&&typeof e=="object"&&typeof e.botId=="string"&&e.botId!=="")return e.botId}function kt(e){let t=[],s=q(e?.sessionId);if(s!==void 0&&t.push(s),Array.isArray(e?.parts)){for(let o of e.parts)if(typeof o=="string"&&o!=="")t.push(o);else if(o!==null&&typeof o=="object"){let n=q(o.sessionId);n!==void 0&&t.push(n)}}return t}function Y({bots:e=[],mappings:t={}}={}){let s=new Map;if(t instanceof Map)for(let[o,n]of t){let i=q(o),a=ue(n);i!==void 0&&a!==void 0&&s.set(i,a)}else if(t!==null&&typeof t=="object")for(let[o,n]of Object.entries(t)){let i=q(o),a=ue(n);i!==void 0&&a!==void 0&&s.set(i,a)}for(let o of Array.isArray(e)?e:[]){let n=q(o?.id);if(n!==void 0)for(let i of kt(o))s.set(i,n)}return{map:s,botOf(o){return typeof o=="string"?s.get(o):void 0},isBotSession(o){return typeof o=="string"&&s.has(o)}}}function J(e,t,s){if(Array.isArray(s)&&s.some(n=>n!==null&&typeof n=="object"&&n.botId===e))return{status:"approval"};let o=t!==null&&typeof t=="object"&&t.bots!==null&&typeof t.bots=="object"?t.bots[e]:void 0;if(o!=null){let n={status:"running"};return typeof o.tool=="string"&&o.tool!==""&&(n.tool=o.tool),typeof o.said=="string"&&o.said!==""&&(n.said=o.said),n}return{status:"idle"}}function Ce(e){return e!==null&&typeof e=="object"&&typeof e.botOf=="function"?t=>e.botOf(t):e instanceof Map?t=>e.get(t):e!==null&&typeof e=="object"?t=>ue(e[t]):()=>{}}function At(e,t){let s=(Array.isArray(e)?e:[]).filter(i=>i!==null&&typeof i=="object"&&q(i.id)!==void 0),o=q(t),n=o===void 0?-1:s.findIndex(i=>i.id===o);return n<0&&(n=s.findIndex(i=>i.isMain===!0||i.main===!0||i.role==="\u4E3B\u7406 Bot")),n<=0?s:[s[n],...s.slice(0,n),...s.slice(n+1)]}function Nt(e){if(typeof e=="function"){let t=e();return typeof t=="number"&&Number.isFinite(t)?t:Date.now()}return e instanceof Date?e.getTime():typeof e=="number"&&Number.isFinite(e)?e:Date.now()}function Tt(e,t){return e>=t.today?"today":e>=t.yesterday?"yesterday":e>=t.week?"week":"earlier"}function Ie(e,t){let s=[],o=new Map;for(let n of At(e,t)){if(o.has(n.id))continue;let i={bot:n,items:[]};o.set(n.id,i),s.push(i)}return{order:s,byId:o}}function Me({items:e,botSessionMap:t,bots:s,now:o,t:n,mainBotId:i}={}){let a=Ce(t),{order:h,byId:u}=Ie(s,i),c=Nt(o),m=new Date(c),B=m.getFullYear(),S=m.getMonth(),p=m.getDate(),d={today:new Date(B,S,p).getTime(),yesterday:new Date(B,S,p-1).getTime(),week:new Date(B,S,p-6).getTime()},A={today:[],yesterday:[],week:[],earlier:[]},g=[];for(let b of Array.isArray(e)?e:[])b===null||typeof b!="object"||b.blank===!0||g.push(b);g.sort((b,k)=>{let w=Number(b.updatedAt),y=Number(k.updatedAt);return(Number.isFinite(y)?y:0)-(Number.isFinite(w)?w:0)});for(let b of g){let k=a(b.id),w=k===void 0?void 0:u.get(k);if(w!==void 0){w.items.push(b);continue}let y=Number(b.updatedAt);A[Tt(Number.isFinite(y)?y:0,d)].push(b)}return{botGroups:h.filter(b=>b.items.length>0),history:xt.map(b=>({bucket:b,items:A[b]})).filter(b=>b.items.length>0)}}function je({items:e,sessionsById:t,botSessionMap:s,bots:o,mainBotId:n}={}){let i=Ce(s),{order:a,byId:h}=Ie(o,n),u=[];for(let c of Array.isArray(e)?e:[]){if(c===null||typeof c!="object")continue;let m=q(c.sessionId)??q(c.id),B=m!==void 0&&c.id===void 0?{...c,id:m}:{...c},S=m===void 0?void 0:i(m),p=S===void 0?void 0:h.get(S);p!==void 0?p.items.push(B):u.push(B)}return{botGroups:a.filter(c=>c.items.length>0),history:u.length>0?[{items:u}]:[]}}async function ne({bot:e,ui:t,sessions:s}={}){let o=q(e?.sessionId);if(o!==void 0&&(typeof s?.refresh=="function"&&await s.refresh(),typeof t?.openSession=="function"))return t.openSession(o,"explicit-session")}function ce(e){return e instanceof Error&&e.message!==""?e.message:typeof e=="string"&&e!==""?e:e!==null&&typeof e=="object"&&typeof e.message=="string"&&e.message!==""?e.message:"Request failed."}function pe(e){try{let t=e?.status?.();return typeof t=="string"?t:"idle"}catch{return"idle"}}function Ct(e){return{bots:{status:"idle",value:null},catalog:{status:"idle",entries:[],categories:[],stale:!1},desktop:{status:"idle",sessions:{},onboarding:{guideSeen:!1},bindings:{},templates:[]},feedStatus:pe(e)}}function Ee({runtime:e,feed:t,api:s,sessions:o,now:n=()=>Date.now()}={}){let i=Ct(t),a=new Set,h=!1,u=null,c=0,m=0,B=0;function S(l){if(l!==i){i=l;for(let f of[...a])try{f()}catch{}}}function p(l){S(typeof l=="function"?l(i):l)}async function d(){let l=++c;p(f=>{let{error:v,...T}=f.bots;return{...f,bots:{...T,status:"loading"}}});try{let f=await e.state({avatars:"ref"});return l!==c||p(v=>({...v,bots:{status:"ready",value:f}})),f}catch(f){if(l!==c)return;p(v=>({...v,bots:{...v.bots,status:"error",error:ce(f)}}));return}}async function A(l={}){let f=++m;p(v=>{let{error:T,...L}=v.catalog;return{...v,catalog:{...L,status:"loading"}}});try{let v=await s.catalog({force:l?.force===!0,cache:l?.cache===!0});if(f!==m)return v;let T=v!==null&&typeof v=="object"?v.catalog:null;return p(L=>({...L,catalog:{status:"ready",entries:Array.isArray(T?.bots)?T.bots:[],categories:Array.isArray(T?.categories)?T.categories:[],stale:v?.stale===!0}})),v}catch(v){if(f!==m)return;p(T=>({...T,catalog:{...T.catalog,status:"error",error:ce(v)}}));return}}async function g(){let l=++B;p(j=>{let{error:E,...x}=j.desktop;return{...j,desktop:{...x,status:"loading"}}});let f=await Promise.allSettled([s.sessions(),s.onboarding(),s.bindings(),s.templates()]);if(l!==B)return;let[v,T,L,C]=f,P=f.filter(j=>j.status==="rejected");p(j=>{let E={...j.desktop,status:P.length>0?"error":"ready"};if(delete E.error,P.length>0&&(E.error=ce(P[0].reason)),v.status==="fulfilled"){let x=v.value?.sessions;x!==null&&typeof x=="object"&&!Array.isArray(x)&&(E.sessions=x)}if(T.status==="fulfilled"){let x=T.value,D=typeof x?.guideSeen=="boolean"?x.guideSeen:typeof x=="boolean"?x:void 0;D!==void 0&&(E.onboarding={...j.desktop.onboarding,guideSeen:D})}if(L.status==="fulfilled"){let x=L.value?.bindings;x!==null&&typeof x=="object"&&!Array.isArray(x)&&(E.bindings=x)}if(C.status==="fulfilled"){let x=C.value?.templates??C.value;Array.isArray(x)&&(E.templates=x)}return{...j,desktop:E}})}async function b(){await Promise.allSettled([d(),g(),A()])}function k(l){let f=l?.sessions;f===null||typeof f!="object"||Array.isArray(f)||p(v=>({...v,desktop:{...v.desktop,sessions:f}}))}async function w(l){let f=await s.assignSession(l);return k(f),f}async function y(l){let f=await s.removeSessions(l);return k(f),f}async function I(l){let f=await s.pruneSessions(l);return k(f),f}async function M(l){let f=await s.setGuideSeen(l),v=typeof f?.guideSeen=="boolean"?f.guideSeen:!!l;return p(T=>({...T,desktop:{...T.desktop,onboarding:{...T.desktop.onboarding,guideSeen:v}}})),f}function O(l){let f=l?.bindings;f===null||typeof f!="object"||Array.isArray(f)||p(v=>({...v,desktop:{...v.desktop,bindings:f}}))}async function z(l,f){let v=await s.bindBot(l,f);return O(v),v}async function H(l){let f=await s.unbindBot(l);return O(f),f}async function _(l){let f=await e.answerApproval(l);return await d(),f}function V(){h&&(u!==null&&clearTimeout(u),u=setTimeout(()=>{u=null,h&&d()},150))}function U(l){typeof l!="string"||l===""||p(f=>f.feedStatus===l?f:{...f,feedStatus:l})}async function $(){if(!h){h=!0;try{t?.start?.()}catch{}p(l=>({...l,feedStatus:pe(t)})),await Promise.allSettled([d(),g(),A()])}}function G(){h=!1,u!==null&&(clearTimeout(u),u=null);try{t?.stop?.()}catch{}p(l=>({...l,feedStatus:pe(t)}))}return typeof t?.setHandlers=="function"&&t.setHandlers({onEvent:()=>{V()},onStatus:l=>{U(l)},refresh:()=>{d()}}),{getSnapshot(){return i},subscribe(l){return typeof l!="function"?()=>{}:(a.add(l),()=>{a.delete(l)})},start:$,stop:G,refreshAll:b,refreshBots:d,refreshCatalog:A,refreshDesktop:g,assignSession:w,removeSessions:y,pruneMappings:I,setGuideSeen:M,bindBot:z,unbindBot:H,answerApproval:_,handleFeedEvent:V,setFeedStatus:U,botSessionMap(){let l=i.bots.value?.bots;return Y({bots:Array.isArray(l)?l:[],mappings:i.desktop.sessions})},botStatus(l){let f=i.bots.value?.work??{},v=Array.isArray(f.approvals)?f.approvals:[];return J(l,f,v)}}}var fe="dsh-bots-style",Oe=`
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
}
@media (prefers-reduced-motion: reduce) {
  .dshBotsCard,
  .dshBotsBtn,
  .dshBotsChip,
  .dshBotsListItem,
  .dshBotsSidebarTempBtn,
  .dshBotsSidebarBotHead,
  .dshBotsMenuItem {
    transition: none;
  }
}
`;var r=de(require("react"),1);var Pe=Object.freeze({ids:[],byId:{}});function me(e){let t=r.default.useCallback(o=>{if(e&&typeof e.subscribe=="function"){let n=e.subscribe(o);return typeof n=="function"?n:()=>{}}return()=>{}},[e]),s=r.default.useCallback(()=>{try{let o=e&&typeof e.getSnapshot=="function"?e.getSnapshot():null;if(typeof o=="string")return o;if(o&&typeof o=="object"&&typeof o.active=="string")return o.active}catch{}return null},[e]);return r.default.useSyncExternalStore(t,s,s)}function ze(e,t){let s=me(e);return r.default.useCallback((o,n)=>{if(typeof t=="function")try{let i=t(o,n);if(typeof i=="string"&&i!==""&&i!==o)return i}catch{}return X(s,o,n)},[t,s])}function re(e,t){return typeof t=="string"&&t.trim()!==""?t:Te(e,t)}function he(e){if(!e||typeof e.getSnapshot!="function")return Pe;try{let t=e.getSnapshot();if(t&&typeof t=="object")return t}catch{}return Pe}function It(e){let t=e&&e.list,[s,o]=r.default.useState(()=>he(t));return r.default.useEffect(()=>{if(o(he(t)),!t||typeof t.subscribe!="function")return;let n=!0,i=()=>{if(n)try{o(he(t))}catch{}},a;try{a=t.subscribe(i)}catch{a=void 0}return()=>{n=!1,typeof a=="function"&&a()}},[t]),s}function Mt(e){if(!e||typeof e!="object")return[];if(Array.isArray(e))return e.filter(i=>i&&typeof i=="object");if(Array.isArray(e.items))return e.items.filter(i=>i&&typeof i=="object");let t=e.byId;if(!t||typeof t!="object")return[];let s=Array.isArray(e.ids)?e.ids:Object.keys(t),o=[],n=new Set;for(let i of s){if(typeof i!="string"||i===""||n.has(i))continue;let a=t[i];!a||typeof a!="object"||(n.add(i),o.push({...a,id:typeof a.id=="string"&&a.id!==""?a.id:i}))}return o}function jt(e){for(let t of["title","displayTitle","name"])if(typeof e?.[t]=="string"&&e[t].trim()!=="")return e[t].trim();return typeof e?.id=="string"?e.id:""}function Le(e){let t=Number(e?.updatedAt);return Number.isFinite(t)?t:0}function Et(e,t){return typeof t!="string"||t===""?!0:e&&typeof e.botOf=="function"?e.botOf(t)!==void 0:e&&e.map instanceof Map?e.map.has(t):!1}function De(e,t){if(e&&typeof e.mainBotId=="string"&&e.mainBotId!=="")return e.mainBotId;if(Array.isArray(e?.mainBotIds)){let o=e.mainBotIds.find(n=>typeof n=="string"&&n!=="");if(o!==void 0)return o}let s=(Array.isArray(t)?t:[]).find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:null}function Ot(e,t){let s=Array.isArray(e)?e:[];if(t==null)return s;let o=s.findIndex(n=>n.id===t);return o<=0?s:[s[o],...s.slice(0,o),...s.slice(o+1)]}function Pt(e,t){if(!e||typeof e!="object"||typeof t!="string")return null;let s=e[t];return s&&typeof s=="object"?s:null}function Lt(e,t){return!e||typeof e!="object"||typeof t!="string"||t===""?!1:Object.values(e).some(s=>s!==null&&typeof s=="object"&&s.packageId===t)}function He(e){if(typeof e=="string"&&e.trim()!=="")return e.startsWith("data:")?e:`data:image/png;base64,${e}`;if(e&&typeof e=="object"){for(let t of["dataUrl","dataURL","url","src"])if(typeof e[t]=="string"&&e[t]!=="")return e[t].startsWith("data:")?e[t]:`data:image/png;base64,${e[t]}`;for(let t of["base64","data"])if(typeof e[t]=="string"&&e[t]!=="")return`data:${typeof e.mime=="string"&&e.mime!==""?e.mime:typeof e.contentType=="string"&&e.contentType!==""?e.contentType:"image/png"};base64,${e[t]}`;if(e.avatar&&typeof e.avatar=="object")return He(e.avatar)}return null}function Ft(e){let t=typeof e=="string"?e.trim():"";if(t==="")return"?";let s=Array.from(t)[0];return/^[a-z]$/i.test(s)?s.toUpperCase():s}function zt(e,t){if(e==null||e==="")return"";let s=e instanceof Date?e:new Date(typeof e=="number"?e:String(e));if(Number.isNaN(s.getTime()))return typeof e=="string"?e:"";try{return new Intl.DateTimeFormat(/^zh/i.test(String(t??""))?"zh-CN":"en",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(s)}catch{return s.toISOString()}}function Dt(e,t){if(t?.status==="approval")return e("status.approval");if(t?.status==="running"){let s=typeof t.tool=="string"&&t.tool!==""?t.tool:typeof t.said=="string"&&t.said!==""?t.said:"";return s===""?e("status.running"):e("status.runningDetail",{detail:s})}return e("status.idle")}function Ht(e){return e?.status==="approval"?"dshBotsStatus dshBotsStatusApproval":e?.status==="running"?"dshBotsStatus dshBotsStatusRunning":"dshBotsStatus dshBotsStatusIdle"}function Gt(e,t){return/^zh/i.test(String(t??""))?typeof e.descriptionZh=="string"&&e.descriptionZh.trim()!==""?e.descriptionZh:typeof e.descriptionEn=="string"?e.descriptionEn:"":typeof e.descriptionEn=="string"&&e.descriptionEn.trim()!==""?e.descriptionEn:typeof e.descriptionZh=="string"?e.descriptionZh:""}function be({size:e=18,active:t=!1,variant:s="bot",className:o}){let n=["dshBotsNavIcon",t?"dshBotsNavIconActive":"",typeof o=="string"?o:""].filter(Boolean).join(" "),i=s==="market";return r.default.createElement("svg",{className:n,width:e,height:e,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:t?2:1.7,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",focusable:"false","data-variant":i?"market":"bot"},i?r.default.createElement(r.default.Fragment,null,r.default.createElement("path",{d:"M4.5 9.5 5.8 6a2 2 0 0 1 1.9-1.3h8.6A2 2 0 0 1 18.2 6l1.3 3.5"}),r.default.createElement("rect",{x:"4",y:"9.5",width:"16",height:"9.5",rx:"3"}),r.default.createElement("circle",{cx:"9",cy:"14",r:"1",fill:"currentColor",stroke:"none"}),r.default.createElement("circle",{cx:"15",cy:"14",r:"1",fill:"currentColor",stroke:"none"}),r.default.createElement("path",{d:"M9.5 16.8h5"})):r.default.createElement(r.default.Fragment,null,r.default.createElement("rect",{x:"4",y:"8",width:"16",height:"11",rx:"3.5"}),r.default.createElement("path",{d:"M12 8V4.5"}),r.default.createElement("circle",{cx:"12",cy:"3.4",r:"1"}),r.default.createElement("circle",{cx:"9",cy:"13",r:"1",fill:"currentColor",stroke:"none"}),r.default.createElement("circle",{cx:"15",cy:"13",r:"1",fill:"currentColor",stroke:"none"}),r.default.createElement("path",{d:"M9.5 16.2h5"})))}function _t({bot:e,runtime:t}){let s=e&&e.avatar&&typeof e.avatar=="object"&&typeof e.avatar.ref=="string"?e.avatar.ref:"",[o,n]=r.default.useState(null);return r.default.useEffect(()=>{if(s===""||!t||typeof t.avatar!="function"){n(null);return}let i=!1;return n(null),Promise.resolve().then(()=>t.avatar(e.id)).then(a=>{i||n(He(a))}).catch(()=>{i||n(null)}),()=>{i=!0}},[s,e?.id,t]),typeof o=="string"&&o!==""?r.default.createElement("span",{className:"dshBotsAvatar"},r.default.createElement("img",{src:o,alt:""})):r.default.createElement("span",{className:"dshBotsAvatar dshBotsAvatarFallback"},r.default.createElement("span",{"aria-hidden":"true"},Ft(e?.name)))}function qt({bot:e,mainBotId:t,status:s,binding:o,hasApproval:n,runtime:i,sessions:a,ui:h,locale:u,t:c,onOpenSettings:m,onOpenPublish:B,onOpenApprovals:S}){let p=me(u),d=t!=null&&e.id===t,A=typeof e.preview=="string"&&e.preview.trim()!==""?e.preview.trim():"",g=e.lastAt!==void 0&&e.lastAt!==null?zt(e.lastAt,p):"";async function b(){try{await ne({bot:e,ui:h,sessions:a})}catch{}}return r.default.createElement("div",{className:`dshBotsCard${d?" dshBotsCardMain":""}`,"data-bot-card":e.id,"data-main-bot":d?"true":void 0},r.default.createElement("div",{className:"dshBotsCardHead"},r.default.createElement(_t,{bot:e,runtime:i}),r.default.createElement("div",null,r.default.createElement("div",{className:"dshBotsRow"},r.default.createElement("h4",{className:"dshBotsCardTitle"},typeof e.name=="string"&&e.name.trim()!==""?e.name:e.id),d?r.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},c("home.mainBadge")):null,r.default.createElement("span",{className:Ht(s),"data-bot-status":s?.status??"idle"},Dt(c,s))),typeof e.role=="string"&&e.role.trim()!==""?r.default.createElement("p",{className:"dshBotsCardMeta"},e.role):null,o!==null?r.default.createElement("div",{className:"dshBotsRow"},r.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeSource"},c("home.marketVersion",{version:typeof o.version=="string"?o.version:""}))):null)),A!==""?r.default.createElement("p",{className:"dshBotsCardDesc"},A):null,g!==""?r.default.createElement("p",{className:"dshBotsCardMeta"},c("home.lastAt",{time:g})):null,r.default.createElement("div",{className:"dshBotsCardActions"},r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall",onClick:()=>{b()}},c("home.open")),r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>m?.(e)},c("home.settings")),r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>B?.(e)},c("home.share")),n?r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger",onClick:()=>S?.()},c("home.handleApproval")):null))}function Ut({entry:e,created:t,active:s,onOpenCreate:o,t:n}){let i=typeof e.title=="string"&&e.title.trim()!==""?e.title:typeof e.packageId=="string"&&e.packageId!==""?e.packageId:e.id,a=typeof e.owner=="string"?e.owner:"",h=typeof e.version=="string"?e.version:"",u=Number.isFinite(Number(e.summary?.skills))?Number(e.summary.skills):0,c=Number.isFinite(Number(e.summary?.connectors))?Number(e.summary.connectors):0,m=Gt(e,s),B=[n("home.publisherLabel",{owner:a}),n("home.versionLabel",{version:h}),n("home.skillsLabel",{count:u}),n("home.connectorsLabel",{count:c})].join(" \xB7 ");return r.default.createElement("div",{className:"dshBotsCard","data-catalog-card":e.id??e.packageId},r.default.createElement("div",{className:"dshBotsRow"},r.default.createElement("h4",{className:"dshBotsCardTitle"},i),t?r.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain"},n("home.created")):null),r.default.createElement("p",{className:"dshBotsCardDesc"},m),r.default.createElement("p",{className:"dshBotsCardMeta"},B),r.default.createElement("div",{className:"dshBotsCardActions"},r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>o?.("market",e)},n("home.view")),r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall",onClick:()=>o?.("market",e)},n("home.create"))))}function Fe({sourceType:e,title:t,entries:s,catalog:o,bindings:n,onOpenCreate:i,onRetry:a,locale:h,t:u}){let c=me(h),m=o?.status??"idle",B=typeof o?.error=="string"&&o.error.trim()!==""?o.error:"",S=Array.isArray(s)?s:[],p;return S.length>0?p=r.default.createElement("div",{className:"dshBotsGrid"},S.map(d=>r.default.createElement(Ut,{key:d.id??d.packageId,entry:d,created:Lt(n,d.packageId),active:c,onOpenCreate:i,t:u}))):m==="loading"||m==="idle"?p=r.default.createElement("div",{className:"dshBotsLoading"},u("common.loading")):m==="error"?p=r.default.createElement("div",{className:"dshBotsEmpty"},r.default.createElement("p",{className:"dshBotsError",role:"alert"},B!==""?B:u("home.catalogFailed")),r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>{Promise.resolve(a?.()).catch(()=>{})}},u("common.retry"))):p=r.default.createElement("div",{className:"dshBotsEmpty"},u(e==="enterprise"?"home.emptyEnterprise":"home.emptyTeam")),r.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":e},r.default.createElement("div",{className:"dshBotsSectionHead"},r.default.createElement("h3",{className:"dshBotsSectionTitle"},t)),p)}function $t({snapshot:e,store:t,runtime:s,sessions:o,t:n,error:i,onError:a}){let h=It(o),[u,c]=r.default.useState(()=>new Set),[m,B]=r.default.useState(!1),S=Array.isArray(e.bots?.value?.bots)?e.bots.value.bots:[],p=De(e.bots?.value??null,S),d=r.default.useMemo(()=>typeof t.botSessionMap=="function"?t.botSessionMap():Y({bots:S,mappings:e.desktop?.sessions??{}}),[t,e.bots?.value,e.desktop?.sessions]),A=r.default.useMemo(()=>Mt(h).filter(y=>y&&y.blank!==!0&&typeof y.id=="string"&&y.id!==""&&!Et(d,y.id)).sort((y,I)=>Le(I)-Le(y)).slice(0,5),[h,d]),g=A.filter(y=>u.has(y.id)).map(y=>y.id);function b(y){c(I=>{let M=new Set(I);return M.has(y)?M.delete(y):M.add(y),M})}async function k(){if(m||p===null||g.length===0)return;B(!0),a?.("");let y=0,I="";for(let M of g)try{await s.linkSession({botId:p,sessionId:M,makeCurrent:!1}),await t.assignSession({sessionId:M,botId:p,source:"guide"})}catch(O){y+=1,I=re(n,O)}try{await t.setGuideSeen(!0)}catch(M){y===0&&(y=1,I=re(n,M))}B(!1),y>0?a?.(n("guide.partialError",{count:y,message:I})):c(new Set)}async function w(){if(!m){B(!0),a?.("");try{await t.setGuideSeen(!0)}catch(y){a?.(re(n,y))}B(!1)}}return r.default.createElement("section",{className:"dshBotsCard","data-dsh-bots":"guide","aria-label":n("guide.title")},r.default.createElement("h3",{className:"dshBotsCardTitle"},n("guide.title")),r.default.createElement("p",{className:"dshBotsCardDesc"},n("guide.description")),p===null?r.default.createElement("p",{className:"dshBotsHint"},n("guide.noMain")):null,A.length===0?r.default.createElement("p",{className:"dshBotsHint"},n("guide.none")):r.default.createElement("ul",{className:"dshBotsList"},A.map(y=>{let I=jt(y);return r.default.createElement("li",{key:y.id},r.default.createElement("label",{className:"dshBotsListItem"},r.default.createElement("input",{type:"checkbox",checked:u.has(y.id),onChange:()=>b(y.id),"aria-label":n("guide.selectLabel",{title:I})}),r.default.createElement("span",null,I)))})),typeof i=="string"&&i!==""?r.default.createElement("p",{className:"dshBotsError",role:"alert"},i):null,r.default.createElement("div",{className:"dshBotsCardActions"},r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary",disabled:m||p===null||g.length===0,onClick:()=>{k()}},n(m?"guide.working":"guide.assign")),r.default.createElement("button",{type:"button",className:"dshBotsBtn",disabled:m,onClick:()=>{w()}},n("guide.dismiss"))))}function Wt({approvals:e,bots:t,onAnswer:s,onClose:o,t:n,locale:i}){let a=ze(i,n),[h,u]=r.default.useState(null),[c,m]=r.default.useState({}),B=Array.isArray(e)?e.filter(g=>g&&typeof g=="object"&&typeof g.id=="string"&&g.id!==""):[],S=Array.isArray(t)?t:[],p=[],d=new Map;for(let g of B){let b=typeof g.botId=="string"?g.botId:"",k=d.get(b);if(k===void 0){let w=S.find(y=>y&&y.id===b);k={botId:b,name:w&&typeof w.name=="string"&&w.name.trim()!==""?w.name:a("approval.unknownBot"),items:[]},d.set(b,k),p.push(k)}k.items.push(g)}async function A(g,b){if(h===null){u({id:g.id,choice:b}),m(k=>{if(k[g.id]===void 0)return k;let w={...k};return delete w[g.id],w});try{await s?.({id:g.id,choice:b})}catch(k){let w=k&&typeof k=="object"&&k.code==="bot/refused"?a("approval.refusedAlways"):re(a,k);m(y=>({...y,[g.id]:w}))}finally{u(null)}}}return r.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"approvals",role:"presentation"},r.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-approvals-title"},r.default.createElement("div",{className:"dshBotsModalHead"},r.default.createElement("h3",{id:"dsh-bots-approvals-title",className:"dshBotsModalTitle"},a("approval.title")),r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>o?.()},a("common.close"))),r.default.createElement("div",{className:"dshBotsModalBody"},p.map(g=>r.default.createElement("div",{key:g.botId!==""?g.botId:"unknown",className:"dshBotsGroup"},r.default.createElement("div",{className:"dshBotsGroupTitle"},g.name),r.default.createElement("ul",{className:"dshBotsList"},g.items.map(b=>{let k=h!==null&&h.id===b.id;return r.default.createElement("li",{key:b.id,className:"dshBotsGroup","data-approval-id":b.id},r.default.createElement("div",{className:"dshBotsRow"},b.tool?r.default.createElement("span",{className:"dshBotsBadge"},a("approval.toolLabel",{tool:b.tool})):null,b.reason?r.default.createElement("span",{className:"dshBotsCardMeta"},a("approval.reasonLabel",{reason:b.reason})):null),r.default.createElement("div",{className:"dshBotsCardActions"},r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary",disabled:k,onClick:()=>{A(b,"allow")}},a("approval.allow")),r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",disabled:k,onClick:()=>{A(b,"always")}},a("approval.always")),r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger",disabled:k,onClick:()=>{A(b,"reject")}},a("approval.reject"))),c[b.id]?r.default.createElement("p",{className:"dshBotsError",role:"alert"},c[b.id]):null)})))))))}function Vt({store:e,api:t,runtime:s,sessions:o,ui:n,locale:i,t:a,onOpenCreate:h,onOpenSettings:u,onOpenPublish:c,onOpenMarket:m,historySlot:B,pendingMenuAction:S}){let p=r.default.useSyncExternalStore(e.subscribe,e.getSnapshot,e.getSnapshot),d=ze(i,a),[A,g]=r.default.useState(!1),[b,k]=r.default.useState(""),w=p.bots?.value??null,y=Array.isArray(w?.bots)?w.bots.filter(x=>x&&typeof x=="object"&&typeof x.id=="string"&&x.id!==""):[],I=De(w,y),M=Ot(y,I),O=w&&w.work&&typeof w.work=="object"?w.work:{},z=Array.isArray(O.approvals)?O.approvals.filter(x=>x&&typeof x=="object"):[],H=p.desktop?.bindings&&typeof p.desktop.bindings=="object"?p.desktop.bindings:{},_=p.desktop?.status,V=_===void 0||_==="ready",U=p.desktop?.onboarding?.guideSeen===!1&&V,$=p.bots?.status??"idle",G=typeof p.bots?.error=="string"&&p.bots.error.trim()!==""?p.bots.error:"",l=p.catalog??{},f=Array.isArray(l.entries)?l.entries:[],v=f.filter(x=>x&&x.sourceType==="enterprise"),T=f.filter(x=>x&&x.sourceType==="team"),L=typeof B=="function"?B():B;r.default.useEffect(()=>{A&&z.length===0&&g(!1)},[A,z.length]);let C=r.default.useCallback(()=>{if(typeof e.refreshCatalog=="function")return e.refreshCatalog({force:!0})},[e]),P=r.default.useCallback(()=>{if(typeof e.refreshBots=="function")return e.refreshBots()},[e]),j=r.default.useCallback(async x=>{if(typeof e.answerApproval=="function")return e.answerApproval(x);let D=await s?.answerApproval?.(x);return typeof e.refreshBots=="function"&&await e.refreshBots(),D},[e,s]),E;return M.length>0?E=r.default.createElement("div",{className:"dshBotsGrid"},M.map(x=>r.default.createElement(qt,{key:x.id,bot:x,mainBotId:I,status:J(x.id,O,z),binding:Pt(H,x.id),hasApproval:z.some(D=>D.botId===x.id),runtime:s,sessions:o,ui:n,locale:i,t:d,onOpenSettings:u,onOpenPublish:c,onOpenApprovals:()=>g(!0)}))):$==="loading"||$==="idle"?E=r.default.createElement("div",{className:"dshBotsLoading"},d("common.loading")):$==="error"?E=r.default.createElement("div",{className:"dshBotsEmpty"},r.default.createElement("p",{className:"dshBotsError",role:"alert"},G!==""?G:d("home.loadFailed")),r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall",onClick:()=>{Promise.resolve(P()).catch(()=>{})}},d("common.retry"))):E=r.default.createElement("div",{className:"dshBotsEmpty"},d("home.myBotsEmpty")),r.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"home"},r.default.createElement("header",{className:"dshBotsHeader"},r.default.createElement("div",null,r.default.createElement("h2",{className:"dshBotsTitle"},d("home.title")),r.default.createElement("p",{className:"dshBotsSubtitle"},d("home.subtitle"))),r.default.createElement("div",{className:"dshBotsRow"},r.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary",onClick:()=>h?.("blank")},d("home.newBot")),r.default.createElement("button",{type:"button",className:"dshBotsBtn",onClick:()=>m?.()},d("home.market")))),U?r.default.createElement($t,{snapshot:p,store:e,runtime:s,sessions:o,t:d,error:b,onError:k}):null,!U&&b!==""?r.default.createElement("p",{className:"dshBotsError",role:"alert"},b):null,r.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"my-bots"},r.default.createElement("div",{className:"dshBotsSectionHead"},r.default.createElement("h3",{className:"dshBotsSectionTitle"},d("home.myBots"))),E),r.default.createElement(Fe,{sourceType:"enterprise",title:d("home.enterpriseBots"),entries:v,catalog:l,bindings:H,onOpenCreate:h,onRetry:C,locale:i,t:d}),r.default.createElement(Fe,{sourceType:"team",title:d("home.teamBots"),entries:T,catalog:l,bindings:H,onOpenCreate:h,onRetry:C,locale:i,t:d}),r.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"history"},r.default.createElement("div",{className:"dshBotsSectionHead"},r.default.createElement("h3",{className:"dshBotsSectionTitle"},d("home.history"))),L??r.default.createElement("div",{className:"dshBotsEmpty"},d("home.historyPlaceholder"))),r.default.createElement("section",{className:"dshBotsSection","data-dsh-bots-section":"temp-chat"},r.default.createElement("div",{className:"dshBotsRow"},r.default.createElement("button",{type:"button",className:"dshBotsBtn",onClick:()=>n?.startSession?.()},d("home.tempChat")),r.default.createElement("span",{className:"dshBotsHint"},d("home.tempHint")))),A?r.default.createElement(Wt,{approvals:z,bots:M,onAnswer:j,onClose:()=>g(!1),t:d,locale:i}):null)}function Ge(e={}){let{store:t,api:s,runtime:o,sessions:n,ui:i,locale:a,t:h,layout:u,onOpenCreate:c,onOpenSettings:m,onOpenPublish:B,onOpenMarket:S,historySlot:p,menuActionStore:d}=e,A=r.default.useCallback(y=>{if(d&&typeof d.subscribe=="function"){let I=d.subscribe(y);return typeof I=="function"?I:()=>{}}return()=>{}},[d]),g=r.default.useCallback(()=>d&&typeof d.getSnapshot=="function"?d.getSnapshot():null,[d]),b=r.default.useSyncExternalStore(A,g,g),k=r.default.useCallback(()=>{if(typeof S=="function"){S();return}try{u?.selectPanel?.("bot-market")}catch{}},[u,S]),w=r.default.useCallback(()=>{},[]);return r.default.createElement(Vt,{store:t,api:s,runtime:o,sessions:n,ui:i,locale:a,t:h,onOpenCreate:typeof c=="function"?c:w,onOpenSettings:typeof m=="function"?m:w,onOpenPublish:typeof B=="function"?B:w,onOpenMarket:k,historySlot:p,pendingMenuAction:b})}var N=de(require("react"),1);function F(e,t,s){if(typeof e=="function")try{let o=e(t,s);if(typeof o=="string"&&o!==""&&o!==t)return o}catch{}return X("en",t,s)}function R(){}function Yt(){return[!1,R]}function $e(e){if(!e||typeof e.getSnapshot!="function")return null;try{let t=e.getSnapshot();return t&&typeof t=="object"?t:null}catch{return null}}function We(e){let t=N.default.useCallback(o=>{if(e&&typeof e.subscribe=="function"){let n=e.subscribe(o);return typeof n=="function"?n:R}return R},[e]),s=N.default.useCallback(()=>$e(e),[e]);return N.default.useSyncExternalStore(t,s,s)}function Zt(e,t){if(e&&typeof e.mainBotId=="string"&&e.mainBotId!=="")return e.mainBotId;if(Array.isArray(e?.mainBotIds)){let o=e.mainBotIds.find(n=>typeof n=="string"&&n!=="");if(o!==void 0)return o}let s=t.find(o=>o&&typeof o=="object"&&typeof o.id=="string"&&o.id!==""&&(o.isMain===!0||o.main===!0||o.role==="\u4E3B\u7406 Bot"));return s?s.id:void 0}function Kt(e){let t=typeof e=="string"?e.trim():"";if(t==="")return"?";let s=Array.from(t)[0];return/^[a-z]$/i.test(s)?s.toUpperCase():s}function Jt(e,t){if(t?.status==="approval")return F(e,"status.approval");if(t?.status==="running"){let s=typeof t.tool=="string"&&t.tool!==""?t.tool:typeof t.said=="string"&&t.said!==""?t.said:"";return s===""?F(e,"status.running"):F(e,"status.runningDetail",{detail:s})}return F(e,"status.idle")}function Qt(e){return e==="approval"?"dshBotsSidebarStatus dshBotsSidebarStatusApproval":e==="running"?"dshBotsSidebarStatus dshBotsSidebarStatusRunning":"dshBotsSidebarStatus dshBotsSidebarStatusIdle"}function Xt(e,t){return t==="today"?F(e,"sidebar.today"):t==="yesterday"?F(e,"sidebar.yesterday"):t==="week"?F(e,"sidebar.week"):t==="earlier"?F(e,"sidebar.earlier"):""}function Rt(e){try{let t=e?.list,s=t&&typeof t.getSnapshot=="function"?t.getSnapshot():null;if(s&&typeof s=="object"&&s.byId&&typeof s.byId=="object")return s.byId}catch{}return{}}function es(e){return e==null||e===!1||e===""?!1:Array.isArray(e)?e.length>0:!0}function ts(e,t){return e&&typeof e.id=="string"&&e.id!==""?e.id:e&&typeof e.sessionId=="string"&&e.sessionId!==""?e.sessionId:`item-${t}`}function _e(e,t){return(Array.isArray(e)?e:[]).map((s,o)=>N.default.createElement(N.default.Fragment,{key:ts(s,o)},s&&typeof s.render=="function"?s.render(t):null))}function Ve({mode:e="flat",query:t="",archivedOnly:s,searchPending:o,projects:n,items:i=[],store:a,sessions:h,ui:u,t:c,usePanelInfo:m,now:B}){let S=m?m(l=>l.activePanelId===null):!0,p=We(a),d=p?.bots?.value??null,A=Array.isArray(d?.bots)?d.bots.filter(l=>l&&typeof l=="object"&&typeof l.id=="string"&&l.id!==""):[],g=d&&d.work&&typeof d.work=="object"?d.work:{},b=Array.isArray(g.approvals)?g.approvals.filter(l=>l&&typeof l=="object"):[],k=Zt(d,A),w;if(a&&typeof a.botSessionMap=="function")try{w=a.botSessionMap()}catch{w=void 0}w||(w=Y({bots:A,mappings:p?.desktop?.sessions&&typeof p.desktop.sessions=="object"?p.desktop.sessions:{}}));let y=e==="search",I=y?je({items:i,sessionsById:Rt(h),botSessionMap:w,bots:A,mainBotId:k}):Me({items:i,botSessionMap:w,bots:A,mainBotId:k,...B===void 0?{}:{now:B}}),M=Array.isArray(I?.botGroups)?I.botGroups:[],O=Array.isArray(I?.history)?I.history:[],z=typeof n=="function"?n(S):null,H=es(z),_=y&&o===!0,V=!_&&M.length===0&&O.length===0,U=()=>{u&&typeof u.startSession=="function"&&u.startSession()},$=l=>{Promise.resolve(ne({bot:l,ui:u,sessions:h})).catch(()=>{})},G;return _?G=N.default.createElement("div",{className:"dshBotsSidebarLoading","data-bots-loading":"search"},F(c,"common.loading")):G=N.default.createElement(N.default.Fragment,null,M.map(l=>{let f=l?.bot;if(!f||typeof f!="object")return null;let v=typeof f.id=="string"?f.id:"",T=J(f.id,g,b),L=T?.status==="approval"||T?.status==="running"?T.status:"idle",C=Jt(c,T);return N.default.createElement("div",{className:"dshBotsSidebarGroup","data-bot-group":v,key:v},N.default.createElement("button",{type:"button",className:"dshBotsSidebarBotHead","data-bot-group-title":v,onClick:()=>$(f)},N.default.createElement("span",{className:"dshBotsAvatar dshBotsAvatarFallback dshBotsSidebarBotAvatar","aria-hidden":"true"},Kt(f.name)),N.default.createElement("span",{className:"dshBotsSidebarBotName"},typeof f.name=="string"?f.name:""),N.default.createElement("span",{className:Qt(L),"data-bot-status":L,role:"img","aria-label":C,title:C})),N.default.createElement("div",{className:"dshBotsSidebarItems"},_e(l.items,S)))}),O.length>0?N.default.createElement("div",{className:"dshBotsSidebarSection","data-bot-history":!0},N.default.createElement("div",{className:"dshBotsSidebarSectionTitle"},F(c,"sidebar.history")),O.map((l,f)=>{let v=typeof l?.bucket=="string"?l.bucket:void 0,T=v===void 0?"":Xt(c,v);return N.default.createElement("div",{className:"dshBotsSidebarBucket","data-history-bucket":v,key:v??`history-${f}`},T!==""?N.default.createElement("div",{className:"dshBotsSidebarBucketTitle"},T):null,_e(l?.items,S))})):null,V?N.default.createElement("div",{className:"dshBotsSidebarEmpty","data-bots-empty":!0},F(c,"sidebar.empty")):null),N.default.createElement("div",{className:"dshBotsSidebar","data-dsh-bots":"sidebar"},N.default.createElement("div",{className:"dshBotsSidebarTemp"},N.default.createElement("button",{type:"button",className:"dshBotsSidebarTempBtn","data-bots-temp-chat":!0,onClick:U},N.default.createElement("span",{className:"dshBotsSidebarTempIcon","aria-hidden":"true"},"+"),N.default.createElement("span",null,F(c,"sidebar.tempChat")))),G,H?N.default.createElement("div",{className:"dshBotsSidebarSection","data-bot-workspaces":!0},N.default.createElement("div",{className:"dshBotsSidebarSectionTitle"},F(c,"sidebar.workspaces")),z):null)}function ss(e){let t=!1;return function(){if(!e||typeof e.refreshDesktop!="function"||t)return;let n=$e(e)?.desktop?.status;if(n==="ready"||n==="loading")return;t=!0;let i;try{i=e.refreshDesktop()}catch{t=!1;return}Promise.resolve(i).catch(()=>{}).finally(()=>{t=!1})}}function qe(e){let s=(typeof e=="function"?e:Yt)();return Array.isArray(s)&&typeof s[1]=="function"?s[1]:s&&typeof s=="object"&&typeof s.setMenuOpen=="function"?s.setMenuOpen:R}function Ue({sessionId:e,isUnassigned:t,store:s}){let o=We(s);if(typeof t=="boolean")return t;if(typeof e!="string"||e==="")return!0;try{if(s&&typeof s.botSessionMap=="function"){let n=s.botSessionMap();if(n&&typeof n.isBotSession=="function")return!n.isBotSession(e);if(n&&typeof n.botOf=="function")return n.botOf(e)===void 0}if(o!==null){let n=Array.isArray(o.bots?.value?.bots)?o.bots.value.bots:[],i=o.desktop?.sessions&&typeof o.desktop.sessions=="object"?o.desktop.sessions:{};return!Y({bots:n,mappings:i}).isBotSession(e)}}catch{}return!0}function Ye({store:e,onAction:t}={}){let s=ss(e);function o(i){let{sessionId:a,displayTitle:h,useMenuOpenState:u,t:c}=i,m=qe(u);return N.default.useEffect(()=>{s()},[]),Ue({sessionId:a,isUnassigned:i.isUnassigned,store:e})?N.default.createElement("button",{type:"button",role:"menuitem",className:"dshBotsMenuItem","data-bot-menu-item":"create-from-session",onClick:()=>{m(!1),typeof t=="function"&&t("create-from-session",{sessionId:a,displayTitle:h})}},F(c,"sidebar.createFromSession")):null}function n(i){let{sessionId:a,displayTitle:h,useMenuOpenState:u,t:c}=i,m=qe(u);return N.default.useEffect(()=>{s()},[]),Ue({sessionId:a,isUnassigned:i.isUnassigned,store:e})?N.default.createElement("button",{type:"button",role:"menuitem",className:"dshBotsMenuItem","data-bot-menu-item":"link-session",onClick:()=>{m(!1),typeof t=="function"&&t("link-session",{sessionId:a,displayTitle:h})}},F(c,"sidebar.linkToBot")):null}return[{id:"bot-create-from-session",order:700,component:o},{id:"bot-link-session",order:710,component:n}]}function Ze(){let e=null,t=new Set,s=()=>{for(let o of[...t])try{o()}catch{}};return{getSnapshot(){return e},subscribe(o){return typeof o!="function"?R:(t.add(o),()=>{t.delete(o)})},dispatch(o,n){typeof o!="string"||o===""||(e={kind:o,...n&&typeof n=="object"?n:{}},s())},clear(){e!==null&&(e=null,s())}}}var os=["slots","locale","sessions","uiWorkspace","layout"],Ke=null,ee=null,ie=null,Je=null,Qe=null,ae=null,Xe=null;function ns(){if(typeof document>"u")return()=>{};let e=document.getElementById(fe);if(e!=null)return()=>{try{e.remove()}catch{}};let t=document.createElement("style");return t.id=fe,t.textContent=Oe,document.head.appendChild(t),()=>{try{t.remove()}catch{}}}function rs(e){Ke=e.locale,ee=e.layout??null,ie=e.uiWorkspace??null,e.effect(()=>e.locale.register(W,K)),e.effect(()=>ns());let t=ke(),s=xe(),o=Se(),n=Ee({runtime:t,feed:o,api:s,sessions:e.sessions,now:Date.now}),i=Ze();Je=t,Qe=s,ae=n,Xe=i,e.effect(()=>(n.start(),()=>{n.stop(),ae===n&&(ae=null)}));let a=e.locale.bind(W),h=e.sessions,u=!1,c=!1,m=!1,B=()=>{m||!u||!c||(m=!0,queueMicrotask(()=>{try{ee&&typeof ee.selectPanel=="function"&&ee.selectPanel("bots")}catch{}}))};e.slots.inject("sidebar.panellist",()=>{let S=e.slots.register({name:"sidebar.panellist",id:"bots",order:-20,label:()=>a("nav.bots"),locale:W},be),p=e.slots.register({name:"sidebar.panellist",id:"bot-market",order:-19,label:()=>a("nav.market"),locale:W},et);return u=!0,B(),()=>{u=!1,typeof S=="function"&&S(),typeof p=="function"&&p()}}),e.slots.inject("main",()=>{let S=e.slots.register({name:"main",key:"bots",locale:W,inject:()=>({store:n,api:s,runtime:t,sessions:h,ui:ie,t:a})},Re),p=e.slots.register({name:"main",key:"bot-market",locale:W,inject:()=>({t:a})},tt);return c=!0,B(),()=>{c=!1,typeof S=="function"&&S(),typeof p=="function"&&p()}}),e.slots.inject("sidebar.workspaces.collection",()=>{let S=e.slots.register({name:"sidebar.workspaces.collection",id:"desktop-bots-collection",locale:W,inject:()=>({store:n,sessions:h,ui:ie,t:a})},Ve);return()=>{typeof S=="function"&&S()}}),e.slots.inject("sidebar.workspaces.session.menu.item",()=>{let p=Ye({store:n,onAction:(d,A)=>{i.dispatch(d,A)}}).map(d=>e.slots.register({name:"sidebar.workspaces.session.menu.item",id:d.id,order:d.order,locale:W},d.component));return()=>{for(let d of p)typeof d=="function"&&d()}})}function Re(e){return Z.default.createElement(Ge,{...e,locale:st(),layout:ot(),menuActionStore:nt()})}function et(e){return Z.default.createElement(be,{...e,variant:"market"})}function tt({t:e}){let t=typeof e=="function"?e:s=>s;return Z.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"market"},Z.default.createElement("h2",{className:"dshBotsTitle"},t("home.market")),Z.default.createElement("p",{className:"dshBotsHint"},t("home.marketPlaceholder")))}function is({children:e}){return Z.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"root"},e)}function as(){return ae}function ls(){return Je}function ds(){return Qe}function st(){return Ke}function ot(){return ee}function us(){return ie}function nt(){return Xe}
if (typeof module.exports.apply !== "function") {
  throw new Error("pengbao-desktop-bots client bundle is missing apply");
}
if (exports !== module.exports) { exports.apply = module.exports.apply; exports.inject = module.exports.inject; }

    return module.exports;
  }
})
