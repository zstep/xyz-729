window.__ModuleLoader__.load({
  id: 'pengbao-desktop-bots',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";var cr=Object.create;var Ft=Object.defineProperty;var ur=Object.getOwnPropertyDescriptor;var pr=Object.getOwnPropertyNames;var fr=Object.getPrototypeOf,mr=Object.prototype.hasOwnProperty;var hr=(e,t)=>{for(var s in t)Ft(e,s,{get:t[s],enumerable:!0})},Ss=(e,t,s,o)=>{if(t&&typeof t=="object"||typeof t=="function")for(let r of pr(t))!mr.call(e,r)&&r!==s&&Ft(e,r,{get:()=>t[r],enumerable:!(o=ur(t,r))||o.enumerable});return e};var dt=(e,t,s)=>(s=e!=null?cr(fr(e)):{},Ss(t||!e||!e.__esModule?Ft(s,"default",{value:e,enumerable:!0}):s,e)),br=e=>Ss(Ft({},"__esModule",{value:!0}),e);var Bi={};hr(Bi,{BotMarketPanel:()=>ir,BotMarketPlaceholder:()=>hi,BotMarketShell:()=>nr,BotsRoot:()=>bi,apply:()=>fi,currentBotShell:()=>dr,currentBotsApi:()=>ki,currentBotsNotifier:()=>yi,currentBotsRuntime:()=>vi,currentBotsStore:()=>gi,currentHostLocale:()=>ar,currentLayout:()=>lr,currentWorkspaceUi:()=>wi,inject:()=>ci});module.exports=br(Bi);var ge=dt(require("react"),1);var gr=new Set(["revision","live","send-confirmed"]),yr=300,vr=3e4;function kr(e){if(!e)return null;let t="message",s,o=[],r=!1;for(let i of e.split(/\r?\n/)){if(i===""||i.startsWith(":"))continue;let a=i.indexOf(":"),d=a===-1?i:i.slice(0,a),c=a===-1?"":i.slice(a+1);c.startsWith(" ")&&(c=c.slice(1)),d==="event"?(t=c===""?"message":c,r=!0):d==="data"?(o.push(c),r=!0):d==="id"&&(c!==""&&(s=c),r=!0)}return r?{...s!==void 0?{id:s}:{},event:t,data:o.join(`
`)}:null}function wr(e){let t=typeof e=="string"?e:String(e??""),s=[],o=t,r=/\r?\n\r?\n/;for(;;){let i=r.exec(o);if(!i)break;let a=o.slice(0,i.index);o=o.slice(i.index+i[0].length);let d=kr(a);d&&s.push(d)}return{frames:s,rest:o}}function Cs(e){if(typeof e!="string")return e;if(e.trim()==="")return"";try{return JSON.parse(e)}catch{return e}}function Ts({fetchImpl:e=globalThis.fetch,url:t="/api/bot/feed",onEvent:s,onStatus:o,refresh:r,pollMs:i=2e3,hiddenPollMs:a=15e3,helloTimeoutMs:d=5e3,reconnectMs:c=1e3}={}){let g="idle",B=!0,p="sse",M=0,O=null,T=null,_=null,n=null,j=null,W=null,q=null,v=0,F={onEvent:s,onStatus:o,refresh:r},H=h=>{if(g!==h){g=h;try{F.onStatus?.(h)}catch{}}},U=(h,...S)=>{if(typeof h=="function")try{let Y=h(...S);Y!==null&&typeof Y=="object"&&typeof Y.then=="function"&&Y.catch(()=>{})}catch{}},G=()=>{T!==null&&(clearTimeout(T),T=null)},be=()=>{_!==null&&(clearTimeout(_),_=null)},K=()=>{W!==null&&(clearTimeout(W),W=null),q=null},ie=()=>{n!==null&&(clearInterval(n),n=null),j!==null&&(clearInterval(j),j=null)},te=()=>{if(O!==null){try{O.abort()}catch{}O=null}},pe=h=>{let S=h.event||"message",Y=Cs(h.data);if(gr.has(S)){q={event:S,data:Y},W===null&&(W=setTimeout(()=>{W=null;let J=q;q=null,!(B||J===null)&&U(F.onEvent,J.event,J.data)},yr));return}U(F.onEvent,S,Y)},ke=()=>{if(B||p!=="polling")return;let h=Date.now();globalThis.document?.hidden===!0&&h-v<a||(v=h,U(F.refresh))},C=()=>{B||p!=="polling"||V()},k=()=>{B||(p!=="polling"&&(p="polling",v=Date.now(),H("polling")),n===null&&(n=setInterval(ke,i)),j===null&&(j=setInterval(C,vr)))},Q=()=>{G(),p==="polling"&&ie(),p="sse",H("streaming")},$=()=>{B||(G(),M+=1,H("connecting"),be(),_=setTimeout(()=>{_=null,!B&&V()},c))};function V(){if(B)return;let h=++M;G(),be(),te();let S=new AbortController;O=S;let Y=!1,J=!1;T=setTimeout(()=>{if(T=null,!(B||h!==M||Y)){M+=1;try{S.abort()}catch{}O===S&&(O=null),k()}},d),(async()=>{try{let x=await e(t,{method:"GET",credentials:"same-origin",cache:"no-store",headers:{accept:"text/event-stream"},signal:S.signal});if(B||h!==M)return;if(!x||x.ok===!1||!x.body||typeof x.body.getReader!="function")throw new Error("Bot feed stream is unavailable.");J=!0;let le=x.body.getReader(),Ie=new TextDecoder,w="";for(;;){let{done:D,value:f}=await le.read();if(B||h!==M){try{await le.cancel()}catch{}return}if(D)break;w+=Ie.decode(f,{stream:!0});let b=wr(w);w=b.rest;for(let L of b.frames){if(B||h!==M)return;if(L.event==="hello"){if(Y)continue;Y=!0,Q(),U(F.onEvent,"hello",Cs(L.data));continue}pe(L)}}if(B||h!==M||p==="polling"&&!Y)return;if(!Y){k();return}$()}catch{if(B||h!==M||S.signal.aborted&&p==="polling"||(G(),p==="polling"&&!Y))return;J||Y?$():k()}})().catch(()=>{})}function E(){B&&(B=!1,p="sse",G(),be(),ie(),K(),H("connecting"),V())}function se(){B=!0,M+=1,G(),be(),ie(),K(),te(),p="sse",g="stopped"}return{start:E,stop:se,status(){return g},setHandlers(h={}){F={...F,...h}}}}var As="/api/desktop-bots",xt=class extends Error{constructor(t,s,o){if(typeof t=="number"){let r=t,i=typeof s=="string"?s:"";super(i),this.status=r,typeof o=="string"&&o!==""&&(this.code=o)}else super(typeof t=="string"?t:""),this.status=typeof s=="number"&&Number.isFinite(s)?s:0,typeof o=="string"&&o!==""&&(this.code=o);this.name="BotsApiError"}};function Br(e,t){let s=new URLSearchParams;for(let[r,i]of Object.entries(t??{}))i!=null&&s.append(r,String(i));let o=s.toString();return`${As}${e}${o===""?"":`?${o}`}`}function Ns({fetchImpl:e=globalThis.fetch}={}){async function t(s,{method:o="GET",query:r,body:i}={}){if(typeof e!="function")throw new xt("",0);let a={method:o,credentials:"same-origin",cache:"no-store"};i!==void 0&&(a.headers={"content-type":"application/json"},a.body=JSON.stringify(i));let d=await e(Br(s,r),a),c=null,g=!0;try{if(typeof d?.text=="function"){let B=await d.text();B!==""&&(c=JSON.parse(B))}else typeof d?.json=="function"&&(c=await d.json())}catch{g=!1,c=null}if(d?.ok!==!0){let B=typeof c?.error=="string"&&c.error.trim()!==""?c.error:typeof c?.message=="string"&&c.message.trim()!==""?c.message:"";throw new xt(B,typeof d?.status=="number"?d.status:0,typeof c?.code=="string"?c.code:void 0)}if(!g)throw new xt("",0);return c}return{health(){return t("/health")},catalog({force:s=!1,cache:o=!1}={}){return t("/catalog",{query:s?{force:"1"}:o?{cache:"1"}:void 0})},audience(){return t("/audience")},manage(s="mine"){return t("/manage",{query:{scope:s??"mine"}})},versions(s){return t("/versions",{query:{id:s}})},iconUrl(s,o){return`${As}/icon?id=${encodeURIComponent(s)}&version=${encodeURIComponent(o??"")}`},download({id:s,version:o}={}){return t("/download",{method:"POST",body:{id:s,...o===void 0?{}:{version:o}}})},templates(){return t("/templates")},rollback(s){return t("/rollback",{method:"POST",body:{botId:s}})},publish({template:s,meta:o}={}){return t("/publish",{method:"POST",body:{template:s,meta:o}})},withdraw({id:s,reason:o}={}){return t("/withdraw",{method:"POST",body:{id:s,...o===void 0?{}:{reason:o}}})},setStatus({id:s,status:o,reason:r}={}){return t("/status",{method:"POST",body:{id:s,status:o,...r===void 0?{}:{reason:r}}})},deleteVersion({id:s,version:o}={}){return t("/delete-version",{method:"POST",body:{id:s,version:o}})},plugins(){return t("/plugins")},sessions(){return t("/sessions")},assignSession({sessionId:s,botId:o,source:r}={}){return t("/sessions",{method:"POST",body:{sessionId:s,botId:o,source:r}})},removeSessions({sessionId:s,botId:o}={}){return t("/sessions",{method:"DELETE",query:{sessionId:s,botId:o}})},pruneSessions(s){return t("/sessions/prune",{method:"POST",body:{keep:s}})},onboarding(){return t("/onboarding")},setGuideSeen(s){return t("/onboarding",{method:"POST",body:{guideSeen:!!s}})},bindings(){return t("/bindings")},bindBot(s,o){return t("/bindings",{method:"POST",body:{botId:s,binding:o}})},unbindBot(s){return t("/bindings/unbind",{method:"POST",body:{botId:s}})},runtimeConfig(){return t("/runtime-config")},setRuntimeConfig({browser:s}={}){return t("/runtime-config",{method:"POST",body:{browser:s}})},qr(s){return t("/qr",{method:"POST",body:{text:s}})}}}var St=class extends Error{constructor(t="bot/error",s="",o=0){super(typeof s=="string"&&s!==""?s:String(t??"bot/error")),this.name="BotRpcError",this.code=typeof t=="string"&&t!==""?t:"bot/error",this.status=typeof o=="number"&&Number.isFinite(o)?o:0}};function Is({fetchImpl:e=globalThis.fetch,baseUrl:t="/api/bot"}={}){async function s(o,r={}){if(typeof e!="function")throw new St("bot/error","fetch is unavailable",0);let i=await e(t,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({endpoint:o,payload:r})}),a;try{a=await i?.json?.()}catch{a=void 0}if(i?.ok!==!0||a===null||typeof a!="object"||a.ok!==!0){let d=a!==null&&typeof a=="object"&&a.error!==null&&typeof a.error=="object"?a.error:{};throw new St(typeof d.code=="string"&&d.code!==""?d.code:"bot/error",typeof d.message=="string"?d.message:"",typeof i?.status=="number"?i.status:0)}return a.value}return{hello(){return s("hello",{})},state({avatars:o="ref"}={}){return s("state",{avatars:o})},models(){return s("models",{})},presets(){return s("presets",{})},efforts(o){return s("efforts",{ref:o})},createBot(o){return s("create-bot",o??{})},updateBot(o,r){return s("update-bot",{...r??{},id:o})},deleteBot(o){return s("delete-bot",{id:o})},createRoom({members:o,name:r,admin:i,mode:a,notice:d,greet:c}={}){return s("create-room",{members:o,...r?{name:r}:{},...i?{admin:i}:{},...a?{mode:a}:{},...d?{notice:d}:{},...c===!1?{}:{greet:!0}})},updateRoom({id:o,...r}={}){return s("update-room",{...r,id:o})},deleteRoom(o){return s("delete-room",{id:o})},stopRoomWork(o){return s("stop-room-work",{roomId:o})},stopMemberWork({roomId:o,botId:r}={}){return s("stop-member-work",{roomId:o,botId:r})},memoryView({roomId:o}={}){return s("memory-view",{roomId:o})},memoryAdd({roomId:o,text:r,topic:i}={}){return s("memory-add",{roomId:o,text:r,...i?{topic:i}:{}})},memoryForget({roomId:o,text:r,topic:i}={}){return s("memory-forget",{roomId:o,text:r,...i?{topic:i}:{}})},memoryAsk({roomId:o,text:r}={}){return s("memory-ask",{roomId:o,text:r})},taskNote({roomId:o,id:r,text:i}={}){return s("task-note",{roomId:o,id:r,text:i})},taskCancel({roomId:o,id:r}={}){return s("task-cancel",{roomId:o,id:r})},roomTodo({roomId:o,action:r,id:i,done:a}={}){return s("room-todo",{roomId:o,...r?{action:r}:{},...i?{id:i}:{},...typeof a=="boolean"?{done:a}:{}})},goalDraft({roomId:o,text:r}={}){return s("goal-draft",{roomId:o,text:r})},goalControl({roomId:o,goalId:r,action:i,stopWork:a}={}){return s("goal-control",{roomId:o,goalId:r,action:i,...a===!0?{stopWork:!0}:{}})},exportTemplate(o,r={}){let i=r!==null&&typeof r=="object"?r:{};return s("bot-template-export",{botId:o,packageId:i.packageId,version:i.version,...i})},importTemplate(o){return s("bot-template-import",o??{})},linkSession({botId:o,sessionId:r,makeCurrent:i}={}){return s("bot-link-session",{botId:o,sessionId:r,...i===void 0?{}:{makeCurrent:!!i}})},answerApproval({id:o,choice:r}={}){return s("approval-answer",{id:o,choice:r})},answerQuestion({sessionId:o,questionId:r,answer:i}={}){return s("answer-question",{sessionId:o,questionId:r,answer:i})},viewReply({sessionId:o,viewId:r,action:i,values:a}={}){return s("view-reply",{sessionId:o,viewId:r,action:i,values:a??{}})},answerView({sessionId:o,viewId:r,action:i,values:a}={}){return s("view-reply",{sessionId:o,viewId:r,action:i,values:a??{}})},works(o={}){return s("pengbao-works",o??{})},workDetail(o){return s("pengbao-work-detail",{id:o})},cancelWork({id:o,reason:r}={}){return s("cancel-work",{id:o,...typeof r=="string"&&r!==""?{reason:r}:{}})},resumeWork({id:o}={}){return s("resume-work",{id:o})},abandonWork({id:o}={}){return s("abandon-work",{id:o})},stopChat({botId:o}={}){return s("stop-chat",{botId:o})},send({sessionId:o,text:r,requestId:i,images:a,files:d}={}){return s("send",{sessionId:o,text:r,...i?{requestId:i}:{},...Array.isArray(a)&&a.length?{images:a}:{},...Array.isArray(d)&&d.length?{files:d}:{}})},roomChat({roomId:o,cursor:r}={}){return s("room-chat",{roomId:o,...r!=null?{cursor:r}:{}})},dismissBlocked(o){return s("dismiss-blocked",{items:o})},resumeRoomPause(o){return s("resume-room-pause",{roomId:o})},dismissQuestion(o){return s("dismiss-question",{sessionId:o})},dismissView(o){return s("dismiss-view",{sessionId:o})},avatar(o){return s("avatar",{botId:o})},skillsList(o){return s("bot-skills-list",{botId:o})},skillRead(o,r){return s("bot-skill-read",{botId:o,name:r})},skillSave(o,r){let i=r!==null&&typeof r=="object"?r:{};return s("bot-skill-save",{botId:o,name:i.name,description:i.description,content:i.content})},skillDelete(o,r){return s("bot-skill-delete",{botId:o,name:r})},skillImport(o,r){return s("bot-skill-import",{botId:o,bundle:r})},skillExport(o,r){return s("bot-skill-export",{botId:o,name:r})},skillDisable(o,r){return s("bot-skill-disable",{botId:o,name:r})},skillEnable(o,r){return s("bot-skill-enable",{botId:o,name:r})},skillsConsent(o){return s("bot-skills-consent",{botId:o})},chat(o,r){return s("chat",{botId:o,...r===void 0?{}:{cursor:r}})},async connectors(){try{return await s("connectors",{})}catch(o){if(o instanceof St&&o.code==="bot/not-found"){let r=await s("state",{avatars:"ref"}),i=r!==null&&typeof r=="object"?r.connectors:void 0;return i!==null&&typeof i=="object"?{connectors:Array.isArray(i.connectors)?i.connectors:[],mail:i.mail??{accounts:[]}}:{connectors:[],mail:{accounts:[]}}}throw o}},connectorConnect(o,r={}){return s("connector-connect",{...r!==null&&typeof r=="object"?r:{},id:o})},connectorClient(o,r={}){let i=r!==null&&typeof r=="object"?r:{};return s("connector-client",{id:o,clientId:i.clientId,...i.clientSecret===void 0?{}:{clientSecret:i.clientSecret}})},connectorSignInCode(o,r){return s("connector-sign-in-code",{id:o,input:r})},connectorCancel(o){return s("connector-cancel",{id:o})},connectorDisconnect(o){return s("connector-disconnect",{id:o})},connectorRetry(o){return s("connector-retry",{id:o})},connectorSet(o,r){return s("connector-set",{...r!==null&&typeof r=="object"?r:{},id:o})},connectorAdd(o){return s("connector-add",o??{})},connectorRemove(o){return s("connector-remove",{id:o})},connectorRequestCancel(o){return s("connector-request-cancel",{requestId:o})},secretSet(o={}){let r=o!==null&&typeof o=="object"?o:{};return s("secret-set",{requestId:r.requestId,value:r.value,...r.scope===void 0?{}:{scope:r.scope}})},secretCancel(o){return s("secret-cancel",{requestId:o})},schedules(){return s("schedules",{})},scheduleEnable(){return s("schedule-enable",{})},scheduleCreate(o={}){let r=o!==null&&typeof o=="object"?o:{};return s("schedule-create",{target:r.target,title:r.title,prompt:r.prompt,when:r.when})},schedulePause(o={}){let r=o!==null&&typeof o=="object"?o:{};return s("schedule-pause",{id:r.id,sessionId:r.sessionId,active:r.active===!0})},scheduleDelete(o={}){let r=o!==null&&typeof o=="object"?o:{};return s("schedule-delete",{id:r.id,sessionId:r.sessionId})},templateTasks(o){return s("bot-template-tasks",{botId:o})},templateTaskEnable(o,r){return s("bot-template-task-enable",{botId:o,key:r})},templateTaskDisable(o,r){return s("bot-template-task-disable",{botId:o,key:r})},templateTaskDelete(o,r){return s("bot-template-task-delete",{botId:o,key:r})},jobList(o){return s("job-list",{sessionId:o})},jobRead(o,r,i){return s("job-read",{sessionId:o,jobId:r,...i===void 0?{}:{from:i}})},jobKill(o,r){return s("job-kill",{sessionId:o,jobId:r})},browserStatus(){return s("pengbao-browser-status",{})},phoneSet(o){return s("phone-set",o)},phonePair(){return s("phone-pair",{})},phonePairCancel(){return s("phone-pair-cancel",{})},phoneRemove({id:o}={}){return s("phone-remove",{id:o})},phoneProbe(){return s("phone-probe",{})},phoneTest(o){return s("phone-test",o===void 0?{}:{server:o})}}}var ut="pengbao-desktop-bots",ct={zh:{"nav.bots":"Bot","nav.market":"Bot \u5E02\u573A","nav.phone":"\u624B\u673A","mode.switch":"\u5207\u6362\u6A21\u5F0F","mode.session":"\u4F1A\u8BDD","mode.imagegen":"\u751F\u56FE","mode.bot":"Bot","common.loading":"\u6B63\u5728\u52A0\u8F7D\u2026","common.retry":"\u91CD\u8BD5","common.cancel":"\u53D6\u6D88","common.close":"\u5173\u95ED","common.confirm":"\u786E\u8BA4","common.save":"\u4FDD\u5B58","common.delete":"\u5220\u9664","common.refresh":"\u5237\u65B0","common.selected":"\u5DF2\u9009\u62E9 {count} \u9879","home.title":"\u6211\u7684 Bot","home.subtitle":"\u7BA1\u7406\u4F60\u7684 Bot\u3001\u67E5\u770B\u5DE5\u4F5C\u72B6\u6001\uFF0C\u6216\u4ECE\u5E02\u573A\u6DFB\u52A0\u65B0\u7684 Bot\u3002","home.newBot":"\u65B0\u5EFA Bot","home.newGroup":"\u65B0\u5EFA\u7FA4\u804A","home.newGroupHint":"\u81F3\u5C11\u9700\u8981 2 \u4E2A Bot \u624D\u80FD\u65B0\u5EFA\u7FA4\u804A\u3002","home.market":"Bot \u5E02\u573A","home.comingSoon":"\u8BE5\u529F\u80FD\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","home.myBots":"\u6211\u7684 Bot","home.myBotsEmpty":"\u8FD8\u6CA1\u6709 Bot\uFF0C\u70B9\u51FB\u300C\u65B0\u5EFA Bot\u300D\u5F00\u59CB\u3002","home.loadFailed":"Bot \u5217\u8868\u52A0\u8F7D\u5931\u8D25\u3002","home.enterpriseBots":"\u6765\u81EA\u4F01\u4E1A\u7684 Bot","home.emptyEnterprise":"\u4F01\u4E1A\u6682\u672A\u53D1\u5E03 Bot\u3002","home.teamBots":"\u56E2\u961F\u5206\u4EAB\u7684 Bot","home.emptyTeam":"\u56E2\u961F\u6682\u672A\u5206\u4EAB Bot\u3002","home.catalogFailed":"Bot \u5E02\u573A\u76EE\u5F55\u52A0\u8F7D\u5931\u8D25\u3002","home.created":"\u5DF2\u521B\u5EFA","home.view":"\u67E5\u770B","home.create":"\u521B\u5EFA","home.publisherLabel":"\u53D1\u5E03\u8005\uFF1A{owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} \u4E2A\u6280\u80FD","home.connectorsLabel":"{count} \u4E2A\u8FDE\u63A5\u5668","home.history":"\u5386\u53F2\u5BF9\u8BDD","home.historyPlaceholder":"\u5386\u53F2\u5BF9\u8BDD\u5C06\u5728\u540E\u7EED\u7248\u672C\u663E\u793A\u3002","home.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","home.tempHint":"\u5F00\u542F\u4E00\u6BB5\u4E0D\u5C5E\u4E8E\u4EFB\u4F55 Bot \u7684\u4E34\u65F6\u5BF9\u8BDD\uFF0C\u804A\u5929\u8BB0\u5F55\u7559\u5728\u5386\u53F2\u4E2D\u3002","home.open":"\u6253\u5F00\u5BF9\u8BDD","home.settings":"\u8BBE\u7F6E","home.share":"\u5206\u4EAB","home.handleApproval":"\u5904\u7406\u5BA1\u6279","home.needsYou":"\u5F85\u4F60\u5904\u7406 {count}","home.mainBadge":"\u4E3B\u7406","home.marketVersion":"\u5E02\u573A\u7248 v{version}","home.lastAt":"\u6700\u8FD1\u6D3B\u8DC3\uFF1A{time}","home.marketPlaceholder":"Bot \u5E02\u573A\u9875\u9762\u5C06\u5728\u540E\u7EED\u7248\u672C\u63D0\u4F9B\u3002","home.talkToMain":"\u8DDF\u9E4F\u5B9D\u8BF4","home.talkMainUnavailable":"\u4E3B\u7406 Bot \u6682\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5148\u521B\u5EFA\u4E00\u4E2A\u4E3B\u7406 Bot\u3002","status.running":"\u5DE5\u4F5C\u4E2D","status.runningDetail":"\u5DE5\u4F5C\u4E2D \xB7 {detail}","status.approval":"\u7B49\u4F60\u5BA1\u6279","status.needsYou":"\u7B49\u4F60\u51B3\u5B9A","status.waiting":"\u7B49\u5F85\u5916\u90E8","status.idle":"\u7A7A\u95F2","guide.title":"\u628A\u6700\u8FD1\u7684\u5BF9\u8BDD\u5F52\u7ED9\u9E4F\u5B9D","guide.description":"\u9E4F\u5B9D\u53EF\u4EE5\u63A5\u7740\u4F60\u6700\u8FD1\u7684\u5BF9\u8BDD\u7EE7\u7EED\u5DE5\u4F5C\u3002\u52FE\u9009\u8981\u5F52\u5C5E\u7684\u5BF9\u8BDD\uFF0C\u6216\u8BA9\u5B83\u4EEC\u7559\u5728\u5386\u53F2\u4E2D\u3002","guide.assign":"\u5F52\u5230\u9E4F\u5B9D","guide.dismiss":"\u4E0D\u7528\u4E86\uFF0C\u7559\u5728\u5386\u53F2","guide.selectLabel":"\u9009\u62E9\u5BF9\u8BDD\u300C{title}\u300D","guide.none":"\u6700\u8FD1\u6CA1\u6709\u53EF\u5F52\u5C5E\u7684\u5BF9\u8BDD\u3002","guide.partialError":"\u6709 {count} \u6761\u5BF9\u8BDD\u672A\u80FD\u5F52\u5230\u9E4F\u5B9D\uFF1A{message}","guide.noMain":"\u5C1A\u672A\u521B\u5EFA\u4E3B\u7406 Bot\uFF0C\u6682\u65F6\u65E0\u6CD5\u5F52\u5C5E\u3002","guide.working":"\u6B63\u5728\u5F52\u5C5E\u2026","approval.title":"\u5F85\u5904\u7406\u5BA1\u6279","approval.titleCount":"\u5F85\u5904\u7406\u5BA1\u6279\uFF08{count}\uFF09","approval.allow":"\u5141\u8BB8\u4E00\u6B21","approval.always":"\u603B\u662F\u5141\u8BB8","approval.reject":"\u62D2\u7EDD","approval.toolLabel":"\u5DE5\u5177\uFF1A{tool}","approval.reasonLabel":"\u539F\u56E0\uFF1A{reason}","approval.refusedAlways":"\u8BE5\u8BF7\u6C42\u4E0D\u652F\u6301\u603B\u662F\u5141\u8BB8","approval.alwaysRefused":"\u8BE5\u8BF7\u6C42\u4E0D\u652F\u6301\u603B\u662F\u5141\u8BB8","approval.unknownBot":"\u672A\u77E5 Bot","inbox.title":"\u7B49\u4F60\u51B3\u5B9A","inbox.decide":"\u5F85\u51B3\u5B9A","inbox.fix":"\u9700\u4FEE\u590D","inbox.suggest":"\u5EFA\u8BAE","decision.background":"\u80CC\u666F","decision.question":"\u95EE\u9898","decision.options":"\u9009\u9879","decision.recommended":"\u63A8\u8350","decision.submit":"\u63D0\u4EA4","decision.customLabel":"\u81EA\u5B9A\u4E49\u56DE\u7B54","decision.customPlaceholder":"\u8F93\u5165\u81EA\u5B9A\u4E49\u56DE\u7B54","decision.openConversation":"\u6253\u5F00\u5BF9\u8BDD","decision.needsYou":"\u9700\u8981\u4F60\u51B3\u5B9A","decision.viewTitle":"\u67E5\u770B","decision.ack":"\u77E5\u9053\u4E86","decision.continue":"\u7EE7\u7EED","collab.title":"\u534F\u4F5C\u5DE5\u4F5C","collab.empty":"\u8DDF\u9E4F\u5B9D\u8BF4\u4E00\u53E5\u8BDD\uFF0C\u5B83\u4F1A\u5206\u6D3E\u7ED9\u5408\u9002\u7684 Bot \u5E76\u628A\u7ED3\u679C\u5E26\u56DE\u6765","collab.planned":"\u8BA1\u5212\u4E2D","collab.running":"\u8FDB\u884C\u4E2D","collab.waiting":"\u7B49\u5F85\u5916\u90E8","collab.needsYou":"\u7B49\u4F60\u51B3\u5B9A","collab.done":"\u5DF2\u5B8C\u6210","collab.failed":"\u5931\u8D25","collab.cancelled":"\u5DF2\u53D6\u6D88","collab.stopped":"\u5DF2\u505C\u6B62","collab.cancel":"\u53D6\u6D88","collab.resume":"\u6062\u590D","collab.abandon":"\u4E0D\u518D\u7B49\u5F85","collab.recent":"\u8FD1\u671F\u5B8C\u6210","collab.timeJustNow":"\u521A\u521A","collab.timeMinutes":"{count} \u5206\u949F\u524D","collab.timeHours":"{count} \u5C0F\u65F6\u524D","collab.timeDays":"{count} \u5929\u524D","audit.open":"\u8BB0\u5F55","audit.title":"\u64CD\u4F5C\u8BB0\u5F55","audit.empty":"\u6682\u65E0\u8BB0\u5F55","audit.kind.delegated":"\u59D4\u6D3E","audit.kind.queued":"\u6392\u961F","audit.kind.started":"\u5F00\u59CB","audit.kind.waiting":"\u7B49\u5F85","audit.kind.ask":"\u63D0\u95EE","audit.kind.answered":"\u5DF2\u7B54\u590D","audit.kind.revise":"\u4FEE\u6539","audit.kind.note":"\u5907\u6CE8","audit.kind.settled":"\u5DF2\u7ED3\u7B97","audit.kind.failed":"\u5931\u8D25","audit.kind.stopped":"\u5DF2\u505C\u6B62","audit.text.delegated":"{caller} \u59D4\u6D3E\u7ED9 {callee}","audit.text.delivered":"\u56DE\u6295","audit.text.answered":"\u5DF2\u7B54\u590D","audit.meta.workRef":"\u5DE5\u4F5C\u53F7","audit.meta.id":"\u5DE5\u4F5C ID","audit.meta.room":"\u7FA4\u804A","audit.meta.resultRef":"\u7ED3\u679C\u53F7","audit.meta.source":"\u6765\u6E90","tasks.title":"\u4EFB\u52A1\u603B\u89C8","tasks.open":"\u8FDB\u884C\u4E2D\u7684\u4EFB\u52A1","tasks.empty":"\u8FD8\u6CA1\u6709\u4EFB\u52A1\u3002\u4E3A\u957F\u671F\u76EE\u6807\u5EFA\u4E2A\u7FA4\u804A\uFF0CBot \u4EEC\u4F1A\u628A\u4EFB\u52A1\u548C\u76EE\u6807\u8DDF\u8FDB\u5230\u5E95\u3002","tasks.newGroupGoal":"\u4E3A\u957F\u671F\u76EE\u6807\u5EFA\u7FA4\u804A","tasks.needTwoBots":"\u81F3\u5C11\u9700\u8981 2 \u4E2A Bot","tasks.recent":"\u6700\u8FD1\u5B8C\u6210","tasks.sourceTasks":"\u4EFB\u52A1","tasks.sourceWorks":"\u59D4\u6D3E","tasks.untitled":"\u672A\u547D\u540D\u4EFB\u52A1","tasks.loadFailed":"\u4EFB\u52A1\u603B\u89C8\u52A0\u8F7D\u5931\u8D25\u3002","needsYou.title":"\u5F85\u4F60\u5904\u7406","needsYou.tabDecide":"\u5F85\u51B3\u5B9A","needsYou.tabFix":"\u9700\u4FEE\u590D","needsYou.tabSuggest":"\u5EFA\u8BAE","needsYou.empty":"\u73B0\u5728\u6CA1\u6709\u9700\u8981\u4F60\u5904\u7406\u7684\u4E8B\u9879\u3002","needsYou.approvalAllow":"\u5141\u8BB8\u4E00\u6B21","needsYou.approvalAlways":"\u603B\u662F\u5141\u8BB8","needsYou.approvalReject":"\u62D2\u7EDD","needsYou.approvalRefusedAlways":"\u8BE5\u8BF7\u6C42\u4E0D\u652F\u6301\u603B\u662F\u5141\u8BB8","needsYou.questionRecommended":"\u63A8\u8350","needsYou.questionCustom":"\u81EA\u5B9A\u4E49\u56DE\u7B54","needsYou.questionCustomPlaceholder":"\u8F93\u5165\u4F60\u7684\u56DE\u7B54","needsYou.questionSkip":"\u8DF3\u8FC7","needsYou.questionSubmit":"\u63D0\u4EA4","needsYou.questionNoOptions":"\u6CA1\u6709\u53EF\u9009\u9009\u9879\uFF0C\u8BF7\u586B\u5199\u81EA\u5B9A\u4E49\u56DE\u7B54\u3002","needsYou.questionDismiss":"\u5FFD\u7565","needsYou.questionRequired":"\u8BF7\u9009\u62E9\u9009\u9879\u6216\u586B\u5199\u56DE\u7B54\u3002","needsYou.viewSubmit":"\u63D0\u4EA4","needsYou.viewDismiss":"\u5FFD\u7565","needsYou.viewConfirm":"\u786E\u8BA4","needsYou.viewCancel":"\u53D6\u6D88","needsYou.viewFormHint":"\u8868\u5355\u5B57\u6BB5\u8BF7\u5728\u5BF9\u8BDD\u4E2D\u586B\u5199\uFF1B\u4E5F\u53EF\u4EE5\u53D6\u6D88\u6B64\u5361\u7247\u3002","needsYou.viewReplyInChat":"\u6B64\u5361\u7247\u9700\u8981\u5728\u5BF9\u8BDD\u4E2D\u56DE\u590D\u3002","needsYou.connectorGoToSettings":"\u53BB Bot \u8BBE\u7F6E\u5904\u7406","needsYou.secretGoToSettings":"\u53BB Bot \u8BBE\u7F6E\u5904\u7406","needsYou.openBot":"\u6253\u5F00 Bot","needsYou.close":"\u5173\u95ED","needsYou.count":"{count} \u9879","needsYou.unknownBot":"\u672A\u77E5 Bot","needsYou.connectorBadge":"\u8FDE\u63A5\u5668","needsYou.secretBadge":"\u5BC6\u94A5","notify.approvalTitle":"{bot} \u9700\u8981\u4F60\u5BA1\u6279","notify.approvalBody":"\u5DE5\u5177\uFF1A{tool}","notify.questionTitle":"{bot} \u9700\u8981\u4F60\u51B3\u5B9A","notify.questionBody":"\u95EE\u9898\uFF1A{question}","notify.requestTitle":"{bot} \u6709\u65B0\u7684\u8BF7\u6C42","notify.requestBody":"\u5F85\u5904\u7406\uFF1A{name}","notify.completedTitle":"{bot} \u5DF2\u5B8C\u6210","notify.completedBody":"\u70B9\u51FB\u67E5\u770B\u7ED3\u679C\u3002","notify.scheduleTitle":"\u5B9A\u65F6\u4EFB\u52A1\u5DF2\u5B8C\u6210","notify.scheduleBody":"{bot} \u5DF2\u5B8C\u6210\u672C\u8F6E\u5B9A\u65F6\u4EFB\u52A1\u3002","notify.toggleOn":"\u684C\u9762\u901A\u77E5\uFF1A\u5F00","notify.toggleOff":"\u684C\u9762\u901A\u77E5\uFF1A\u5173","notify.title.approval":"\u9700\u8981\u4F60\u5BA1\u6279","notify.title.question":"\u9700\u8981\u4F60\u51B3\u5B9A","notify.title.view":"\u9700\u8981\u4F60\u786E\u8BA4","notify.title.secret":"\u9700\u8981\u5BC6\u94A5","notify.title.connector":"\u9700\u8981\u8FDE\u63A5\u5668\u6388\u6743","notify.title.handoff":"\u9700\u8981\u4F60\u63A5\u624B","notify.title.learning":"\u65B0\u7684\u5B66\u4E60\u5EFA\u8BAE","notify.title.mail":"\u9700\u8981\u4F60\u786E\u8BA4\u53D1\u4FE1","notify.title.computer":"\u8BF7\u6C42\u4F7F\u7528\u7535\u8111","notify.title.goal":"\u7B49\u5F85\u4F60\u51B3\u5B9A\u76EE\u6807","notify.title.blocked":"\u5361\u4F4F\u4E86\uFF0C\u9700\u8981\u4F60\u5904\u7406","notify.title.paused":"\u5DF2\u6682\u505C","notify.title.alert":"\u9700\u8981\u4F60\u5904\u7406","notify.title.group":"\u7FA4\u804A\u65B0\u6D88\u606F","notify.title.done":"\u5DF2\u5B8C\u6210","notify.title.message":"\u65B0\u6D88\u606F","sidebar.tempChat":"\u4E34\u65F6\u5BF9\u8BDD","sidebar.rooms":"\u7FA4\u804A","sidebar.history":"\u5386\u53F2\u5BF9\u8BDD","sidebar.workspaces":"\u5DE5\u4F5C\u533A","sidebar.today":"\u4ECA\u5929","sidebar.yesterday":"\u6628\u5929","sidebar.week":"\u8FD1 7 \u5929","sidebar.earlier":"\u66F4\u65E9","sidebar.empty":"\u8FD8\u6CA1\u6709\u5BF9\u8BDD\uFF0C\u70B9\u51FB\u4E0A\u65B9\u300C\u4E34\u65F6\u5BF9\u8BDD\u300D\u5F00\u59CB\u4E00\u6BB5\u65B0\u5BF9\u8BDD\u3002","sidebar.searchEmpty":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u5BF9\u8BDD\u3002","sidebar.createFromSession":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","sidebar.linkToBot":"\u5E76\u5165\u67D0\u4E2A Bot","roomStatus.approval":"\u7B49\u4F60\u5BA1\u6279","roomStatus.needs_you":"\u7B49\u4F60\u51B3\u5B9A","roomStatus.running":"\u8FDB\u884C\u4E2D","roomStatus.waiting":"\u7B49\u5F85\u5916\u90E8","roomStatus.idle":"\u7A7A\u95F2","group.back":"\u8FD4\u56DE","group.mainBadge":"\u4E3B\u7406","group.adminBadge":"\u7BA1\u7406\u5458","group.members":"{count} \u4E2A\u6210\u5458","group.adminName":"\u7BA1\u7406\u5458\uFF1A{name}","group.modeAdmin":"\u7BA1\u7406\u5458\u6A21\u5F0F","group.modeEveryone":"\u5168\u5458\u6A21\u5F0F","group.replying":"{name} \u6B63\u5728\u56DE\u590D\u2026","group.stopRoom":"\u505C\u6B62\u7FA4\u804A","group.stopMember":"\u505C\u6B62{name}","group.settings":"\u7FA4\u8BBE\u7F6E","group.board":"\u4EFB\u52A1/\u76EE\u6807","group.loadEarlier":"\u52A0\u8F7D\u66F4\u65E9\u7684\u6D88\u606F","group.empty":"\u8FD8\u6CA1\u6709\u6D88\u606F\uFF0C\u6253\u4E2A\u62DB\u547C\u5427\u3002","group.unknownMember":"\u672A\u77E5\u6210\u5458","group.sending":"\u53D1\u9001\u4E2D\u2026","group.sendFailed":"\u53D1\u9001\u5931\u8D25","group.resend":"\u91CD\u53D1","group.send":"\u53D1\u9001","group.composerPlaceholder":"\u53D1\u6D88\u606F\u7ED9\u7FA4\u6210\u5458\uFF0C\u8F93\u5165 @ \u63D0\u53CA\u6210\u5458","group.mentionLabel":"\u9009\u62E9\u8981\u63D0\u53CA\u7684\u6210\u5458","group.createTitle":"\u65B0\u5EFA\u7FA4\u804A","group.settingsTitle":"\u7FA4\u8BBE\u7F6E","group.name":"\u7FA4\u540D\u79F0","group.namePlaceholder":"\u7559\u7A7A\u5C06\u81EA\u52A8\u547D\u540D","group.membersLabel":"\u6210\u5458\uFF08{count}/{max}\uFF09","group.membersHint":"\u9009\u62E9 2\u201312 \u4E2A Bot \u52A0\u5165\u7FA4\u804A\uFF0C\u79C1\u6709 Bot \u4E0D\u53EF\u52A0\u5165\u3002","group.membersEmpty":"\u8FD8\u6CA1\u6709\u53EF\u52A0\u5165\u7FA4\u804A\u7684 Bot\u3002","group.privateBot":"\u79C1\u6709 Bot \u4E0D\u53EF\u52A0\u5165","group.admin":"\u7BA1\u7406\u5458","group.adminNone":"\u65E0","group.adminDefault":"\u9ED8\u8BA4\uFF08\u4E3B\u7406 Bot\uFF09","group.createSettingsFailed":"\u7FA4\u804A\u5DF2\u521B\u5EFA\uFF0C\u4F46\u6A21\u5F0F\u6216\u516C\u544A\u4FDD\u5B58\u5931\u8D25\uFF1A{message}","group.mode":"\u56DE\u590D\u6A21\u5F0F","group.modeAdminHint":"\u7BA1\u7406\u5458\u5148\u7B54\u590D\uFF0C\u5176\u4ED6\u6210\u5458\u6309\u9700\u8865\u5145\u3002","group.modeEveryoneHint":"\u6240\u6709\u6210\u5458\u90FD\u53EF\u4EE5\u76F4\u63A5\u7B54\u590D\u3002","group.notice":"\u7FA4\u516C\u544A","group.noticePlaceholder":"\u53EF\u9009\uFF0C\u5411\u6210\u5458\u8BF4\u660E\u8FD9\u4E2A\u7FA4\u7684\u7528\u9014","group.greet":"\u521B\u5EFA\u540E\u8BA9\u7BA1\u7406\u5458\u6253\u62DB\u547C","group.create":"\u521B\u5EFA\u7FA4\u804A","group.creating":"\u521B\u5EFA\u4E2D\u2026","group.saving":"\u4FDD\u5B58\u4E2D\u2026","group.workDir":"\u7FA4\u5DE5\u4F5C\u6587\u4EF6\u5939","group.workDirHint":"\u7FA4\u6587\u4EF6\u5939\u7531\u7535\u8111\u7AEF\u8BBE\u7F6E","group.delete":"\u5220\u9664\u7FA4\u804A","group.deleteConfirm":"\u786E\u5B9A\u5220\u9664\u8FD9\u4E2A\u7FA4\u804A\u5417\uFF1F\u6B64\u64CD\u4F5C\u4E0D\u53EF\u64A4\u9500\u3002","group.deleteConfirmBtn":"\u786E\u8BA4\u5220\u9664","group.deleting":"\u5220\u9664\u4E2D\u2026","group.err.tooFew":"\u7FA4\u804A\u81F3\u5C11 2 \u4E2A Bot \u624D\u80FD\u5EFA\u7FA4","group.err.tooMany":"\u7FA4\u6210\u5458\u6700\u591A 12 \u4E2A","group.err.adminNotMember":"\u7BA1\u7406\u5458\u5FC5\u987B\u662F\u7FA4\u6210\u5458","group.err.adminRequired":"\u79FB\u9664\u5F53\u524D\u7BA1\u7406\u5458\u524D\u8BF7\u5148\u6307\u5B9A\u65B0\u7BA1\u7406\u5458","group.err.privateMember":"\u79C1\u6709 Bot \u4E0D\u80FD\u52A0\u5165\u7FA4\u804A","group.info":"\u7FA4\u4FE1\u606F","room.tabsLabel":"\u7FA4\u4FE1\u606F\u6807\u7B7E","room.tabMembers":"\u6210\u5458","room.tabMemory":"\u7FA4\u8BB0\u5FC6","room.tabDirectory":"\u76EE\u5F55","room.tabSchedules":"\u5B9A\u65F6","room.createdAt":"\u521B\u5EFA\u65F6\u95F4\uFF1A{time}","room.membersEmpty":"\u8FD9\u4E2A\u7FA4\u8FD8\u6CA1\u6709\u6210\u5458\u3002","room.directoryMembers":"\u6210\u5458\u540D\u5355","room.folder.title":"\u7FA4\u5DE5\u4F5C\u6587\u4EF6\u5939","room.folder.unset":"\u672A\u8BBE\u7F6E","room.folder.readonly":"\u7FA4\u6587\u4EF6\u5939\u5728\u7535\u8111\u7AEF\u8BBE\u7F6E","room.memory.summary":"\u6458\u8981","room.memory.empty":"\u8FD8\u6CA1\u6709\u7FA4\u8BB0\u5FC6\u3002","room.memory.addLabel":"\u6DFB\u52A0\u4E00\u6761\u8BB0\u5FC6","room.memory.addPlaceholder":"\u5199\u4E0B\u5E0C\u671B\u7FA4\u8BB0\u4F4F\u7684\u4E8B","room.memory.add":"\u6DFB\u52A0\u4E00\u6761","room.memory.askLabel":"\u95EE\u4E00\u95EE","room.memory.askPlaceholder":"\u95EE\u95EE\u7FA4\u8BB0\u5FC6\uFF0C\u6216\u8BA9\u5B83\u8BB0\u4F4F\u6216\u5FD8\u6389\u4EC0\u4E48","room.memory.ask":"\u95EE\u4E00\u95EE","room.memory.asked":"\u5DF2\u4EA4\u7ED9\u7BA1\u7406\u5458 Bot \u5904\u7406","room.memory.delete":"\u5220\u9664","room.memory.expired":"\u5DF2\u8FC7\u671F","room.memory.untopic":"\u672A\u5206\u7C7B","board.dialogTitle":"\u7FA4\u4EFB\u52A1\u4E0E\u76EE\u6807","board.tabsLabel":"\u4EFB\u52A1\u4E0E\u76EE\u6807\u6807\u7B7E","board.tabTasks":"\u4EFB\u52A1","board.tabGoal":"\u76EE\u6807 Goal","board.open":"\u8FDB\u884C\u4E2D / \u7B49\u4F60\u51B3\u5B9A","board.past":"\u5DF2\u5B8C\u6210 / \u5DF2\u53D6\u6D88","board.tasksEmpty":"\u7FA4\u91CC\u8FD8\u6CA1\u6709\u4EFB\u52A1\uFF0CBot \u5F00\u59CB\u5DE5\u4F5C\u540E\u4F1A\u5728\u8FD9\u91CC\u767B\u8BB0\u3002","board.progress":"\u8FDB\u5EA6\uFF1A{text}","board.result":"\u7ED3\u679C\uFF1A{text}","board.reason":"\u53D6\u6D88\u539F\u56E0\uFF1A{text}","board.blocked.model_failed":"\u963B\u585E\uFF1A\u6A21\u578B\u8C03\u7528\u5931\u8D25","board.blocked.stopped":"\u963B\u585E\uFF1A\u5DF2\u88AB\u7528\u6237\u505C\u6B62","board.blocked.restarted":"\u963B\u585E\uFF1A\u5E94\u7528\u91CD\u542F\u540E\u672A\u66F4\u65B0","board.noteOpen":"\u52A0\u4E00\u6761\u5907\u6CE8","board.notePlaceholder":"\u5199\u4E00\u6761\u5907\u6CE8\uFF0C\u8D1F\u8D23\u7684 Bot \u4F1A\u5728\u7FA4\u91CC\u770B\u5230","board.noteSubmit":"\u6DFB\u52A0\u5907\u6CE8","board.cancelTask":"\u53D6\u6D88\u4EFB\u52A1","board.cancelConfirm":"\u786E\u8BA4\u53D6\u6D88","board.cancelDismiss":"\u518D\u60F3\u60F3","board.works":"\u534F\u4F5C\u5DE5\u4F5C","board.todos.title":"\u7FA4\u5F85\u529E","board.todos.note":"\u5F85\u529E\u7531\u7528\u6237\u52FE\u9009/\u6E05\u7406\uFF0CBot \u901A\u8FC7 group_todo \u6DFB\u52A0","board.todos.empty":"\u8FD8\u6CA1\u6709\u7FA4\u5F85\u529E\u3002","board.todos.remove":"\u79FB\u9664","board.todos.clearDone":"\u6E05\u9664\u5DF2\u5B8C\u6210","board.goal.none":"\u8FD9\u4E2A\u7FA4\u8FD8\u6CA1\u6709\u76EE\u6807\u3002\u5199\u6E05\u695A\u8981\u8FBE\u6210\u4EC0\u4E48\uFF0C\u7BA1\u7406\u5458 Bot \u4F1A\u8D77\u8349\u9636\u6BB5\u4E0E\u9A8C\u6536\u6807\u51C6\u3002","board.goal.briefLabel":"\u8FD9\u4E2A\u7FA4\u8981\u8FBE\u6210\u4EC0\u4E48","board.goal.placeholder":"\u544A\u8BC9\u7BA1\u7406\u5458 Bot\uFF1A\u8FD9\u4E2A\u7FA4\u8981\u8FBE\u6210\u4EC0\u4E48","board.goal.draft":"\u5F00\u59CB\u8D77\u8349\u76EE\u6807","board.goal.drafting":"\u7B49\u7BA1\u7406\u5458 Bot \u8D77\u8349\u9636\u6BB5\uFF0C\u7A0D\u540E\u53EF\u6E05\u9664\u76EE\u6807","board.goal.status.drafting":"\u8D77\u8349\u4E2D","board.goal.status.active":"\u8FDB\u884C\u4E2D","board.goal.status.paused":"\u5DF2\u6682\u505C","board.goal.status.complete":"\u5DF2\u5B8C\u6210","board.goal.status.stopped":"\u5DF2\u505C\u6B62","board.goal.objective":"\u76EE\u6807","board.goal.acceptance":"\u5B8C\u6210\u6807\u51C6","board.goal.constraints":"\u7EA6\u675F","board.goal.stages":"\u9636\u6BB5","board.goal.events":"\u4E8B\u4EF6","board.goal.stageDoneWhen":"\u5B8C\u6210\u6807\u51C6\uFF1A{text}","board.goal.pause":"\u6682\u505C","board.goal.resume":"\u7EE7\u7EED","board.goal.stop":"\u505C\u6B62","board.goal.stopConfirm":"\u786E\u8BA4\u505C\u6B62","board.goal.stopDismiss":"\u518D\u60F3\u60F3","board.goal.clear":"\u6E05\u9664","board.goal.stopWork":"\u6682\u505C\u65F6\u540C\u65F6\u505C\u6B62\u6B63\u5728\u8FD0\u884C\u7684\u6210\u5458","board.goal.noAdmin":"\u8D77\u8349\u6216\u7EE7\u7EED\u76EE\u6807\u9700\u8981\u7FA4\u91CC\u6709\u7BA1\u7406\u5458 Bot \u6216\u4E3B\u7406 Bot\u3002","board.stage.pending":"\u5F85\u5F00\u59CB","board.stage.active":"\u8FDB\u884C\u4E2D","board.stage.done":"\u5DF2\u5B8C\u6210","board.stage.failed":"\u5931\u8D25","board.stage.skipped":"\u5DF2\u8DF3\u8FC7","board.stageTask.pending":"\u672A\u5F00\u59CB","board.stageTask.working":"\u8FDB\u884C\u4E2D","board.stageTask.reported":"\u5DF2\u6C47\u62A5","board.stageTask.done":"\u5DF2\u5B8C\u6210","board.stageTask.failed":"\u5931\u8D25","board.stageTask.skipped":"\u5DF2\u8DF3\u8FC7","board.goal.event.draft":"\u5F00\u59CB\u8D77\u8349\u76EE\u6807","board.goal.event.start":"\u76EE\u6807\u5DF2\u5F00\u59CB","board.goal.event.pass":"\u9636\u6BB5\u901A\u8FC7","board.goal.event.rework":"\u9636\u6BB5\u9000\u56DE\u4FEE\u6539","board.goal.event.revise":"\u76EE\u6807\u5DF2\u66F4\u65B0","board.goal.event.pause":"\u76EE\u6807\u5DF2\u6682\u505C","board.goal.event.resume":"\u76EE\u6807\u5DF2\u7EE7\u7EED","board.goal.event.task":"\u4EFB\u52A1\u66F4\u65B0","board.goal.event.complete":"\u76EE\u6807\u5DF2\u5B8C\u6210","board.goal.event.stop":"\u76EE\u6807\u5DF2\u505C\u6B62","history.title":"\u5386\u53F2\u5BF9\u8BDD","history.search":"\u641C\u7D22\u5386\u53F2\u5BF9\u8BDD","history.searchPlaceholder":"\u641C\u7D22\u5BF9\u8BDD\u5185\u5BB9\u2026","history.searchEmpty":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u5BF9\u8BDD\u3002","history.searchError":"\u641C\u7D22\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","history.searchMore":"\u7ED3\u679C\u8F83\u591A\uFF0C\u4EC5\u663E\u793A\u524D {count} \u6761\uFF0C\u8BF7\u8F93\u5165\u66F4\u7CBE\u786E\u7684\u5173\u952E\u8BCD\u3002","history.empty":"\u8FD8\u6CA1\u6709\u5386\u53F2\u5BF9\u8BDD\u3002","history.untitled":"\u672A\u547D\u540D\u5BF9\u8BDD","history.open":"\u6253\u5F00","history.createFromSession":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","history.linkToBot":"\u5E76\u5165\u67D0\u4E2A Bot","history.createTitle":"\u7528\u8FD9\u6761\u5BF9\u8BDD\u521B\u5EFA Bot","history.linkTitle":"\u5E76\u5165\u67D0\u4E2A Bot","history.name":"\u540D\u79F0","history.role":"\u89D2\u8272","history.instructions":"\u6307\u4EE4","history.submit":"\u786E\u5B9A","history.busy":"\u5904\u7406\u4E2D\u2026","history.linked":"\u5DF2\u5E76\u5165 {name}","history.noBots":"\u8FD8\u6CA1\u6709\u53EF\u5E76\u5165\u7684 Bot\uFF0C\u8BF7\u5148\u521B\u5EFA\u4E00\u4E2A Bot\u3002","history.cancel":"\u53D6\u6D88","create.title":"\u65B0\u5EFA Bot","create.tabBlank":"\u7A7A\u767D\u521B\u5EFA","create.tabMarket":"\u4ECE\u5E02\u573A\u521B\u5EFA","create.name":"\u540D\u79F0","create.namePlaceholder":"\u8F93\u5165 Bot \u540D\u79F0","create.role":"\u89D2\u8272","create.rolePlaceholder":"\u6700\u591A 24 \u4E2A\u5B57","create.avatar":"\u5934\u50CF","create.avatarHint":"\u652F\u6301 PNG\u3001JPEG\u3001WebP\uFF0C\u56FE\u7247\u4E0D\u8D85\u8FC7 120 KB\uFF08\u5EFA\u8BAE 256\xD7256 \u6B63\u65B9\u5F62\uFF09\u3002","create.avatarTooLarge":"\u5934\u50CF\u6587\u4EF6\u8D85\u8FC7 120 KB\uFF0C\u8BF7\u9009\u62E9\u66F4\u5C0F\u7684\u56FE\u7247\u3002","create.avatarRejected":"\u5934\u50CF\u672A\u901A\u8FC7\u6821\u9A8C\uFF1A{reason}","create.avatarInvalidType":"\u4EC5\u652F\u6301 PNG\u3001JPEG\u3001WebP \u56FE\u7247\u3002","create.avatarReadFailed":"\u5934\u50CF\u8BFB\u53D6\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u56FE\u7247\u3002","create.instructions":"\u8EAB\u4EFD\u8BF4\u660E","create.instructionsPlaceholder":"\u63CF\u8FF0\u8FD9\u4E2A Bot \u7684\u8EAB\u4EFD\u548C\u804C\u8D23","create.workDir":"\u5DE5\u4F5C\u76EE\u5F55","create.workDirPlaceholder":"~/\u9E4F\u5B9D Bot/","create.pickDirectory":"\u9009\u62E9\u76EE\u5F55","create.cancel":"\u53D6\u6D88","create.submit":"\u521B\u5EFA","create.busy":"\u521B\u5EFA\u4E2D\u2026","create.tooOld":"\u5F53\u524D\u684C\u9762\u7AEF\u7248\u672C\u8FC7\u4F4E\uFF0C\u8BF7\u5347\u7EA7\u540E\u518D\u521B\u5EFA\u6B64 Bot\u3002","create.credentialsHint":"\u8FDE\u63A5\u5668\u51ED\u636E\u53EF\u5728 Bot \u8BBE\u7F6E\u67E5\u770B\uFF0C\u8FDE\u63A5\u529F\u80FD\u5C06\u5728\u540E\u7EED\u7248\u672C\u63A5\u5165\u3002","create.search":"\u641C\u7D22\u5E02\u573A Bot","create.searchPlaceholder":"\u641C\u7D22\u5E02\u573A Bot\u2026","create.allCategories":"\u5168\u90E8","create.emptyCatalog":"\u5E02\u573A\u6682\u65E0\u53EF\u7528 Bot\u3002","create.emptySearch":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684 Bot\u3002","create.viewDetail":"\u67E5\u770B\u8BE6\u60C5","create.backToList":"\u8FD4\u56DE\u5217\u8868","create.publisher":"\u53D1\u5E03\u8005\uFF1A{owner}","create.sourceEnterprise":"\u4F01\u4E1A","create.sourceTeam":"\u56E2\u961F","create.sourceTeamWithName":"\u56E2\u961F \xB7 {team}","create.versionLabel":"v{version}","create.updatedAtLabel":"\u66F4\u65B0\u65F6\u95F4\uFF1A{time}","create.skills":"\u6280\u80FD","create.skillsEmpty":"\u6682\u65E0\u6280\u80FD\u3002","create.connectors":"\u8FDE\u63A5\u5668","create.connectorsEmpty":"\u65E0\u8FDE\u63A5\u5668\u3002","create.secretsLabel":"\u51ED\u636E\uFF1A{names}","create.tasks":"\u793A\u4F8B\u4EFB\u52A1","create.tasksDefaultOff":"\u9ED8\u8BA4\u5173\u95ED","create.tasksEmpty":"\u65E0\u793A\u4F8B\u4EFB\u52A1\u3002","create.minDesktopVersion":"\u6700\u4F4E\u684C\u9762\u7AEF\u7248\u672C\uFF1A{version}","create.workdirInitCount":"\u521D\u59CB\u5316\u6587\u4EF6\uFF1A{count} \u4E2A","create.detailAfterCreate":"\u521B\u5EFA\u540E\u53EF\u5728\u8BBE\u7F6E\u67E5\u770B","create.versionUnverified":"\u65E0\u6CD5\u786E\u8BA4\u5F53\u524D\u684C\u9762\u7AEF\u7248\u672C\uFF0C\u521B\u5EFA\u65F6\u4F1A\u7531\u670D\u52A1\u7AEF\u6821\u9A8C\u6700\u4F4E\u7248\u672C\u8981\u6C42\u3002","create.botNotFound":"Bot \u5DF2\u521B\u5EFA\uFF0C\u4F46\u672A\u627E\u5230\u5B83\u7684\u5BF9\u8BDD\uFF0C\u53EF\u5728\u300C\u6211\u7684 Bot\u300D\u4E2D\u6253\u5F00\u3002","market.title":"Bot \u5E02\u573A","market.subtitle":"\u6D4F\u89C8\u4F01\u4E1A\u53D1\u5E03\u548C\u56E2\u961F\u5206\u4EAB\u7684 Bot\uFF0C\u7BA1\u7406\u4F60\u7684\u53D1\u5E03\u3002","market.backHome":"\u8FD4\u56DE\u6211\u7684 Bot","market.newBot":"\u65B0\u5EFA Bot","market.tabAll":"\u5168\u90E8","market.tabEnterprise":"\u4F01\u4E1A","market.tabTeam":"\u56E2\u961F\u5206\u4EAB","market.tabMine":"\u6211\u7684\u53D1\u5E03","market.tabAdmin":"\u7BA1\u7406","market.search":"\u641C\u7D22 Bot","market.searchPlaceholder":"\u641C\u7D22 Bot \u540D\u79F0\u3001\u7B80\u4ECB\u6216\u53D1\u5E03\u8005\u2026","market.allCategories":"\u5168\u90E8\u5206\u7C7B","market.empty":"\u5E02\u573A\u6682\u65E0\u53EF\u7528 Bot\u3002","market.emptySearch":"\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684 Bot\u3002","market.loadFailed":"Bot \u5E02\u573A\u76EE\u5F55\u52A0\u8F7D\u5931\u8D25\u3002","market.sourceEnterprise":"\u4F01\u4E1A","market.sourceTeam":"\u56E2\u961F","market.sourceTeamWithName":"\u56E2\u961F \xB7 {team}","market.publisher":"\u53D1\u5E03\u8005\uFF1A{owner}","market.version":"v{version}","market.updatedAt":"\u66F4\u65B0\u65F6\u95F4\uFF1A{time}","market.skills":"{count} \u4E2A\u6280\u80FD","market.connectors":"{count} \u4E2A\u8FDE\u63A5\u5668","market.tasks":"{count} \u4E2A\u793A\u4F8B\u4EFB\u52A1","market.workdirInit":"{count} \u4E2A\u521D\u59CB\u5316\u6587\u4EF6","market.updatable":"\u53EF\u66F4\u65B0","market.created":"\u5DF2\u521B\u5EFA","market.published":"\u5DF2\u53D1\u5E03","market.delistedHint":"\u5DF2\u4E0B\u67B6\uFF0C\u4EC5\u7BA1\u7406\u5458\u53EF\u6062\u590D\u3002","market.workdirFiles":"\u521D\u59CB\u5316\u6587\u4EF6","market.workdirEmpty":"\u65E0\u521D\u59CB\u5316\u6587\u4EF6\u3002","market.detail":"\u8BE6\u60C5","market.create":"\u521B\u5EFA","market.descriptionEmpty":"\u6682\u65E0\u7B80\u4ECB\u3002","market.summary":"\u5185\u5BB9\u6982\u89C8","market.info":"\u57FA\u672C\u4FE1\u606F","market.credentials":"\u51ED\u636E\u9700\u6C42","market.category":"\u5206\u7C7B\uFF1A{category}","market.license":"\u8BB8\u53EF\uFF1A{license}","market.minDesktopVersion":"\u6700\u4F4E\u684C\u9762\u7AEF\u7248\u672C\uFF1A{version}","market.mineEmpty":"\u4F60\u8FD8\u6CA1\u6709\u53D1\u5E03\u8FC7 Bot\u3002","market.adminEmpty":"\u8FD8\u6CA1\u6709\u53EF\u7BA1\u7406\u7684 Bot\u3002","market.manageFailed":"\u53D1\u5E03\u5217\u8868\u52A0\u8F7D\u5931\u8D25\u3002","market.statusActive":"\u5DF2\u4E0A\u67B6","market.statusWithdrawn":"\u5DF2\u64A4\u56DE","market.statusDelisted":"\u5DF2\u4E0B\u67B6","market.reason":"\u539F\u56E0\uFF1A{reason}","market.latestVersion":"\u6700\u65B0\u7248\u672C\uFF1Av{version}","market.publishNewVersion":"\u53D1\u5E03\u65B0\u7248\u672C","market.withdraw":"\u64A4\u56DE","market.withdrawConfirm":"\u786E\u8BA4\u64A4\u56DE\u300C{title}\u300D\u5417\uFF1F\u64A4\u56DE\u540E\u5C06\u4ECE\u5E02\u573A\u9690\u85CF\u3002","market.versions":"\u7248\u672C","market.versionsEmpty":"\u6682\u65E0\u7248\u672C\u3002","market.latest":"\u6700\u65B0","market.deleteVersion":"\u5220\u9664\u7248\u672C","market.deleteVersionConfirm":"\u786E\u8BA4\u5220\u9664\u7248\u672C v{version} \u5417\uFF1F","market.delist":"\u4E0B\u67B6","market.delistConfirm":"\u786E\u8BA4\u4E0B\u67B6\u300C{title}\u300D\u5417\uFF1F","market.restore":"\u6062\u590D","market.restoreConfirm":"\u786E\u8BA4\u6062\u590D\u300C{title}\u300D\u4E0A\u67B6\u5417\uFF1F","publish.title":"\u5206\u4EAB\u4E0E\u53D1\u5E03 Bot","publish.botLabel":"\u53D1\u5E03 Bot\uFF1A{name}","publish.exporting":"\u6B63\u5728\u5BFC\u51FA Bot \u6A21\u677F\u2026","publish.exportFailed":"\u5BFC\u51FA Bot \u6A21\u677F\u5931\u8D25\u3002","publish.retryExport":"\u91CD\u65B0\u5BFC\u51FA","publish.audienceFailed":"\u65E0\u6CD5\u83B7\u53D6\u53D1\u5E03\u8303\u56F4\u4FE1\u606F\u3002","publish.retryAudience":"\u91CD\u8BD5","publish.previewTitle":"\u5C06\u53D1\u5E03\u7684\u5185\u5BB9","publish.previewSkills":"{count} \u4E2A\u6280\u80FD","publish.previewConnectors":"{count} \u4E2A\u8FDE\u63A5\u5668\u58F0\u660E","publish.previewTasks":"{count} \u4E2A\u793A\u4F8B\u4EFB\u52A1","publish.previewWorkdir":"{count} \u4E2A\u521D\u59CB\u5316\u6587\u4EF6","publish.excludedNote":"\u53D1\u5E03\u5305\u4E0D\u5305\u542B secrets\uFF08\u5BC6\u94A5\uFF09\u3001\u8BB0\u5FC6\u3001\u4F1A\u8BDD\u3001\u6D4F\u89C8\u5668\u6570\u636E\u3001\u672C\u5730\u4FEE\u6539\u548C\u5DF2\u88C5\u63D2\u4EF6\uFF1BworkdirInit \u4E2D\u7684\u6587\u672C\u6587\u4EF6\u8BF7\u81EA\u884C\u786E\u8BA4\u4E0D\u542B\u654F\u611F\u4FE1\u606F\u3002","publish.scope":"\u53D1\u5E03\u8303\u56F4","publish.scopeEnterprise":"\u4F01\u4E1A\u76EE\u5F55","publish.scopeTeam":"\u6307\u5B9A\u56E2\u961F","publish.noScopes":"\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u53D1\u5E03\u8303\u56F4\u3002","publish.team":"\u56E2\u961F","publish.teamPlaceholder":"\u8BF7\u9009\u62E9\u56E2\u961F","publish.teamRequired":"\u8BF7\u9009\u62E9\u8981\u53D1\u5E03\u5230\u7684\u56E2\u961F\u3002","publish.noTeams":"\u4F60\u8FD8\u6CA1\u6709\u53EF\u53D1\u5E03\u7684\u56E2\u961F\uFF0C\u6682\u65F6\u65E0\u6CD5\u53D1\u5E03\u3002","publish.fieldTitle":"\u6807\u9898","publish.titlePlaceholder":"\u8F93\u5165 Bot \u6807\u9898","publish.titleInvalid":"\u6807\u9898\u9700\u4E3A 1-80 \u4E2A\u5B57\u7B26\u3002","publish.fieldDescriptionZh":"\u4E2D\u6587\u7B80\u4ECB","publish.descriptionZhPlaceholder":"\u63CF\u8FF0\u8FD9\u4E2A Bot \u7684\u7528\u9014\u548C\u7279\u70B9","publish.descriptionZhInvalid":"\u4E2D\u6587\u7B80\u4ECB\u9700\u4E3A 1-2000 \u4E2A\u5B57\u7B26\u3002","publish.fieldDescriptionEn":"\u82F1\u6587\u7B80\u4ECB\uFF08\u53EF\u9009\uFF09","publish.descriptionEnPlaceholder":"\u53EF\u9009\uFF1A\u586B\u5199\u82F1\u6587\u7B80\u4ECB","publish.descriptionEnInvalid":"\u82F1\u6587\u7B80\u4ECB\u4E0D\u80FD\u8D85\u8FC7 2000 \u4E2A\u5B57\u7B26\u3002","publish.fieldCategory":"\u5206\u7C7B","publish.categoryPlaceholder":"\u9009\u62E9\u5206\u7C7B","publish.fieldLicense":"\u8BB8\u53EF","publish.licensePlaceholder":"Internal","publish.licenseInvalid":"\u8BB8\u53EF\u9700\u4E3A 1-64 \u4E2A\u5B57\u7B26\u3002","publish.fieldVersion":"\u7248\u672C\u53F7","publish.versionPlaceholder":"1.0.0","publish.versionInvalid":"\u7248\u672C\u53F7\u9700\u4E3A\u5408\u6CD5\u7684 SemVer\uFF08\u4F8B\u5982 1.0.0\uFF09\u3002","publish.immediateHint":"\u53D1\u5E03\u540E\u5C06\u7ACB\u5373\u4E0A\u67B6\uFF0C\u65E0\u9700\u5BA1\u6838\u3002","publish.submit":"\u53D1\u5E03","publish.busy":"\u6B63\u5728\u53D1\u5E03\u2026","publish.cancel":"\u53D6\u6D88","publish.published":"\u5DF2\u53D1\u5E03 v{version}\uFF08{scope}\uFF09\u3002","publish.publishedScopeEnterprise":"\u4F01\u4E1A\u76EE\u5F55","publish.publishedScopeTeam":"\u56E2\u961F","publish.pickBotTitle":"\u9009\u62E9\u8981\u53D1\u5E03\u7684\u672C\u5730 Bot","publish.pickBotExisting":"\u53D1\u5E03\u65B0\u7248\u672C\uFF1A{title}","publish.pickBotHint":"\u5148\u9009\u62E9\u4E00\u4E2A\u672C\u5730 Bot\uFF0C\u518D\u586B\u5199\u65B0\u7248\u672C\u7684\u53D1\u5E03\u4FE1\u606F\u3002","publish.pickBotLabel":"\u672C\u5730 Bot","publish.pickBotPlaceholder":"\u8BF7\u9009\u62E9\u672C\u5730 Bot","publish.pickBotNext":"\u4E0B\u4E00\u6B65","publish.noLocalBots":"\u8FD8\u6CA1\u6709\u672C\u5730 Bot\uFF0C\u8BF7\u5148\u521B\u5EFA\u4E00\u4E2A Bot\u3002","publish.categoryGeneral":"\u901A\u7528","publish.categoryOffice":"\u529E\u516C","publish.categoryData":"\u6570\u636E","publish.categoryDesign":"\u8BBE\u8BA1","publish.categoryDevelopment":"\u5F00\u53D1","publish.categorySales":"\u9500\u552E","publish.categoryFinance":"\u8D22\u52A1","publish.categoryHr":"\u4EBA\u4E8B","publish.categoryOther":"\u5176\u4ED6","settings.title":"Bot \u8BBE\u7F6E","settings.identitySection":"\u57FA\u672C\u4FE1\u606F","settings.name":"\u540D\u79F0","settings.namePlaceholder":"\u8F93\u5165 Bot \u540D\u79F0","settings.nameInvalid":"\u540D\u79F0\u9700\u4E3A 1-40 \u4E2A\u5B57\u7B26\u3002","settings.role":"\u89D2\u8272","settings.rolePlaceholder":"\u6700\u591A 24 \u4E2A\u5B57","settings.roleInvalid":"\u89D2\u8272\u4E0D\u80FD\u8D85\u8FC7 24 \u4E2A\u5B57\u7B26\u3002","settings.avatar":"\u5934\u50CF","settings.avatarHint":"\u652F\u6301 PNG\u3001JPEG\u3001WebP\uFF0C\u56FE\u7247\u4E0D\u8D85\u8FC7 120 KB\uFF08\u5EFA\u8BAE 256\xD7256 \u6B63\u65B9\u5F62\uFF09\u3002","settings.avatarKeep":"\u672A\u9009\u62E9\u65B0\u56FE\u7247\u65F6\u4FDD\u7559\u5F53\u524D\u5934\u50CF\u3002","settings.avatarTooLarge":"\u5934\u50CF\u6587\u4EF6\u8D85\u8FC7 120 KB\uFF0C\u8BF7\u9009\u62E9\u66F4\u5C0F\u7684\u56FE\u7247\u3002","settings.avatarRejected":"\u5934\u50CF\u672A\u901A\u8FC7\u6821\u9A8C\uFF1A{reason}","settings.avatarInvalidType":"\u4EC5\u652F\u6301 PNG\u3001JPEG\u3001WebP \u56FE\u7247\u3002","settings.avatarReadFailed":"\u5934\u50CF\u8BFB\u53D6\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u56FE\u7247\u3002","settings.instructions":"\u8EAB\u4EFD\u8BF4\u660E","settings.instructionsPlaceholder":"\u63CF\u8FF0\u8FD9\u4E2A Bot \u7684\u8EAB\u4EFD\u548C\u804C\u8D23","settings.workDir":"\u5DE5\u4F5C\u76EE\u5F55","settings.workDirPlaceholder":"~/\u9E4F\u5B9D Bot/","settings.workDirRequired":"\u5DE5\u4F5C\u76EE\u5F55\u4E0D\u80FD\u4E3A\u7A7A\u3002","settings.pickDirectory":"\u9009\u62E9\u76EE\u5F55","settings.saveIdentity":"\u4FDD\u5B58\u57FA\u672C\u4FE1\u606F","settings.saving":"\u4FDD\u5B58\u4E2D\u2026","settings.modelSection":"\u6A21\u578B\u4E0E\u9884\u8BBE","settings.model":"\u6A21\u578B","settings.modelPlaceholder":"\u9009\u62E9\u6A21\u578B","settings.modelDefault":"\u9ED8\u8BA4","settings.modelLoading":"\u6B63\u5728\u52A0\u8F7D\u6A21\u578B\u2026","settings.modelEmpty":"\u6682\u65E0\u53EF\u7528\u6A21\u578B\u3002","settings.effort":"\u601D\u8003\u5F3A\u5EA6","settings.effortDefault":"\u9ED8\u8BA4","settings.preset":"Agent \u9884\u8BBE","settings.presetDefault":"\u9ED8\u8BA4\uFF08\u9E4F\u5B9D\uFF09","settings.presetBroken":"\u4E0D\u53EF\u7528\uFF1A{reason}","settings.saveModel":"\u4FDD\u5B58\u6A21\u578B\u4E0E\u9884\u8BBE","settings.skillsSection":"\u6280\u80FD","settings.skillsFromBot":"Bot \u81EA\u6709\u6280\u80FD","settings.skillsFromAccount":"\u8D26\u53F7\u5171\u4EAB\u6280\u80FD","settings.skillsBuiltIn":"\u5185\u7F6E\u4E0E\u63D2\u4EF6\u6280\u80FD","settings.skillNew":"\u65B0\u5EFA\u6280\u80FD","settings.skillEdit":"\u7F16\u8F91","settings.skillDelete":"\u5220\u9664","settings.skillExport":"\u5BFC\u51FA","settings.skillImport":"\u5BFC\u5165\u6280\u80FD","settings.skillEnabled":"\u5DF2\u542F\u7528","settings.skillDisabled":"\u5DF2\u505C\u7528","settings.skillConsentTitle":"\u6A21\u677F\u6280\u80FD\u5185\u5BB9\u5DF2\u53D8\u66F4","settings.skillConsentConfirm":"\u786E\u8BA4\u5E76\u542F\u7528","settings.skillDeleteConfirm":"\u786E\u8BA4\u5220\u9664\u6280\u80FD\u300C{name}\u300D\u5417\uFF1F","settings.skillSaved":"\u6280\u80FD\u5DF2\u66F4\u65B0\u3002","settings.skillSave":"\u4FDD\u5B58","settings.skillCancel":"\u53D6\u6D88","settings.skillName":"\u540D\u79F0","settings.skillDescription":"\u63CF\u8FF0","settings.skillContent":"\u6B63\u6587","settings.skillReadOnly":"\u53EA\u8BFB","settings.skillImportInvalid":"\u65E0\u6CD5\u8BFB\u53D6\u8BE5\u6280\u80FD\u6587\u4EF6\uFF0C\u8BF7\u9009\u62E9\u6709\u6548\u7684 .json \u6280\u80FD\u5305\u3002","settings.skillConsentHint":"\u8FD9\u4E9B\u6280\u80FD\u7684\u5185\u5BB9\u4E0E\u786E\u8BA4\u65F6\u4E0D\u4E00\u81F4\uFF0C\u5DF2\u88AB\u505C\u7528\u3002\u8BF7\u786E\u8BA4\u540E\u91CD\u65B0\u542F\u7528\uFF0C\u6216\u5148\u68C0\u67E5\u5185\u5BB9\u3002","settings.skillConsentSaved":"\u5DF2\u786E\u8BA4\u5E76\u91CD\u65B0\u542F\u7528\u6280\u80FD\u3002","settings.skillDriftLocked":"\u9700\u5148\u5728\u540C\u610F\u5361\u4E2D\u786E\u8BA4","settings.skillNameInvalid":"\u6280\u80FD\u540D\u9700\u4EE5\u5C0F\u5199\u5B57\u6BCD\u6216\u6570\u5B57\u5F00\u5934\uFF0C\u53EA\u80FD\u5305\u542B\u5C0F\u5199\u5B57\u6BCD\u3001\u6570\u5B57\u3001\u70B9\u3001\u4E0B\u5212\u7EBF\u548C\u8FDE\u5B57\u7B26\uFF0C\u6700\u957F 64 \u4E2A\u5B57\u7B26\u3002","settings.skillDescriptionInvalid":"\u63CF\u8FF0\u9700\u4E3A\u5355\u884C\u4E14\u4E0D\u80FD\u4E3A\u7A7A\u3002","settings.skillContentTooLarge":"\u6B63\u6587\u4E0D\u80FD\u8D85\u8FC7 64 KiB\u3002","settings.noInlineSkills":"\u5F53\u524D Bot \u6CA1\u6709\u5185\u8054\u6280\u80FD\u3002","settings.templateUnavailable":"\u65E0\u6CD5\u8BFB\u53D6\u6A21\u677F\u4FE1\u606F\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u6216\u91CD\u65B0\u5173\u8054\u6A21\u677F\u3002","settings.connectorsSection":"\u8FDE\u63A5\u5668","settings.connectorsPhase2":"\u8FDE\u63A5\u5668\u51ED\u636E\u7BA1\u7406\u5C06\u5728\u540E\u7EED\u9636\u6BB5\u63D0\u4F9B\uFF1B\u6B64\u5904\u53EA\u5C55\u793A\u6A21\u677F\u58F0\u660E\u7684\u51ED\u636E\u540D\u79F0\u3002","settings.connectorsEmpty":"\u8BE5\u6A21\u677F\u672A\u58F0\u660E\u8FDE\u63A5\u5668\u3002","settings.secretsLabel":"\u51ED\u636E\uFF1A{labels}","settings.docsLink":"\u6587\u6863","settings.connectorsCatalog":"\u8FDE\u63A5\u5668\u76EE\u5F55","settings.manifestTitle":"\u6A21\u677F\u8981\u6C42","settings.manifestConnected":"\u5DF2\u8FDE\u63A5","settings.manifestDisconnected":"\u672A\u8FDE\u63A5","settings.connectorNotInCatalog":"\u672A\u63A5\u5165\u6B64\u8FDE\u63A5\u5668","settings.connect":"\u8FDE\u63A5","settings.connecting":"\u8FDE\u63A5\u4E2D\u2026","settings.connected":"\u5DF2\u8FDE\u63A5","settings.disconnect":"\u65AD\u5F00","settings.retry":"\u91CD\u8BD5","settings.cancel":"\u53D6\u6D88","settings.loginOpened":"\u5DF2\u6253\u5F00\u6D4F\u89C8\u5668\uFF0C\u7B49\u5F85\u767B\u5F55\u5B8C\u6210\u2026","settings.reopenLogin":"\u91CD\u65B0\u6253\u5F00","settings.openVerification":"\u6253\u5F00\u9A8C\u8BC1\u9875","settings.deviceWaiting":"\u8BF7\u5728\u6D4F\u89C8\u5668\u4E2D\u5B8C\u6210\u6388\u6743\uFF0C\u7B49\u5F85\u767B\u5F55\u5B8C\u6210\u2026","settings.reservedName":"pengbao_data \u4E3A\u4FDD\u7559\u540D\u79F0\uFF0C\u4E0D\u80FD\u7528\u4E8E\u81EA\u5B9A\u4E49\u8FDE\u63A5\u5668\u3002","settings.clientId":"Client ID","settings.clientSecret":"Client Secret","settings.redirectUri":"\u56DE\u8C03\u5730\u5740\uFF1A{uri}","settings.readOnly":"Bot \u53EA\u8BFB","settings.apiKey":"API Key","settings.apiKeyPlaceholder":"\u7C98\u8D34 API Key","settings.apiKeySavedWith":"\u5BC6\u94A5\u4EC5\u63D0\u4EA4\u7ED9\u672C\u673A Host\uFF0C\u4E0D\u4F1A\u4FDD\u5B58\u5728\u754C\u9762\u4E2D\u3002","settings.notRequired":"\u975E\u5FC5\u9700","settings.needsClient":"\u9700\u8981\u586B\u5199 Client ID","settings.directClient":"\u4F7F\u7528\u81EA\u6709 OAuth \u5BA2\u6237\u7AEF","settings.continueSignIn":"\u7EE7\u7EED\u767B\u5F55","settings.codePaste":"\u7C98\u8D34\u56DE\u8C03\u5730\u5740\u6216\u6388\u6743\u7801","settings.submitCode":"\u63D0\u4EA4","settings.customMcp":"\u81EA\u5B9A\u4E49 MCP","settings.customConnectors":"\u81EA\u5B9A\u4E49\u8FDE\u63A5\u5668","settings.customName":"\u540D\u79F0","settings.customMode":"\u6A21\u5F0F","settings.customModeRemote":"\u8FDC\u7A0B\u5730\u5740","settings.customModeLocal":"\u672C\u5730\u547D\u4EE4","settings.customUrl":"URL","settings.customCommand":"\u547D\u4EE4","settings.customArgs":"\u53C2\u6570\uFF08\u7A7A\u683C\u5206\u9694\uFF09","settings.customOauth":"\u4F7F\u7528 OAuth \u767B\u5F55","settings.headers":"Headers","settings.env":"\u73AF\u5883\u53D8\u91CF","settings.add":"\u6DFB\u52A0","settings.remove":"\u79FB\u9664","settings.removeConfirm":"\u786E\u8BA4\u79FB\u9664\u8BE5\u8FDE\u63A5\u5668\uFF1F","settings.addPair":"\u6DFB\u52A0\u4E00\u9879","settings.keyPlaceholder":"\u952E","settings.valuePlaceholder":"\u503C","settings.customSubmit":"\u6DFB\u52A0\u8FDE\u63A5\u5668","settings.requestsTitle":"Bot \u8BF7\u6C42","settings.requestConnect":"\u53BB\u8FDE\u63A5","settings.requestDismiss":"\u5FFD\u7565","settings.secretRequestTitle":"\u5BC6\u94A5\u8BF7\u6C42","settings.secretAllow":"\u5141\u8BB8","settings.secretCancel":"\u53D6\u6D88","settings.secretPlaceholder":"\u8F93\u5165\u5BC6\u94A5\uFF08\u4E0D\u4F1A\u663E\u793A\uFF09","settings.noConnectors":"\u5F53\u524D\u6CA1\u6709\u53EF\u7528\u7684\u8FDE\u63A5\u5668\u3002","settings.toolsCount":"{count} \u4E2A\u5DE5\u5177","settings.accountLabel":"\u8D26\u53F7\uFF1A{account}","settings.invalidUrl":"\u5730\u5740\u65E0\u6548\uFF0C\u4EC5\u652F\u6301 http/https\u3002","settings.state.off":"\u672A\u8FDE\u63A5","settings.state.connecting":"\u8FDE\u63A5\u4E2D","settings.state.ready":"\u5DF2\u8FDE\u63A5","settings.state.error":"\u8FDE\u63A5\u51FA\u9519","settings.state.needsSignIn":"\u9700\u91CD\u65B0\u767B\u5F55","settings.state.needsClient":"\u9700\u586B\u5199 Client ID","settings.tasksSection":"\u4EFB\u52A1","settings.tasksDefaultOff":"\u9ED8\u8BA4\u5173\u95ED","settings.tasksEmpty":"\u8BE5\u6A21\u677F\u6CA1\u6709\u793A\u4F8B\u4EFB\u52A1\u3002","settings.tasksDesktopOnly":"\u5B9A\u65F6\u4EFB\u52A1\u53EA\u5728\u9E4F\u5B9D\u684C\u9762\u7AEF\u8FD0\u884C\u65F6\u6267\u884C\uFF1B\u5173\u95ED\u684C\u9762\u7AEF\u540E\u4E0D\u4F1A\u8FD0\u884C\uFF0C\u91CD\u65B0\u6253\u5F00\u540E\u6309\u89C4\u5219\u8BA1\u65F6\u3002","settings.templateTasksSection":"\u793A\u4F8B\u4EFB\u52A1","settings.templateTasksFallback":"\u793A\u4F8B\u4EFB\u52A1\uFF08\u9ED8\u8BA4\u5173\u95ED\uFF09","settings.templateTaskOff":"\u672A\u5F00\u542F","settings.templateTaskActive":"\u5DF2\u5F00\u542F","settings.templateTaskPaused":"\u5DF2\u6682\u505C","settings.templateTaskMissing":"\u4EFB\u52A1\u5DF2\u5931\u6548","settings.templateTaskEnable":"\u5F00\u542F","settings.templateTaskDisable":"\u5173\u95ED","settings.templateTaskDelete":"\u5220\u9664","settings.schedulesSection":"\u5B9A\u65F6\u4EFB\u52A1","settings.tasksNew":"\u65B0\u5EFA\u5B9A\u65F6\u4EFB\u52A1","settings.taskTitle":"\u6807\u9898","settings.taskPrompt":"\u6307\u4EE4","settings.taskWhen":"\u89E6\u53D1\u65B9\u5F0F","settings.taskWhenDaily":"\u6BCF\u5929","settings.taskWhenWeekly":"\u6BCF\u5468","settings.taskWhenEvery":"\u95F4\u9694","settings.taskWhenAt":"\u4E00\u6B21","settings.taskWeekdays":"\u661F\u671F","settings.taskMinutes":"\u95F4\u9694\u5206\u949F\u6570","settings.taskTime":"\u65F6\u95F4","settings.taskTimeZone":"\u65F6\u533A","settings.taskCreate":"\u521B\u5EFA\u5B9A\u65F6\u4EFB\u52A1","settings.taskPause":"\u6682\u505C","settings.taskResume":"\u6062\u590D","settings.taskDelete":"\u5220\u9664","settings.taskDeleteConfirm":"\u786E\u5B9A\u5220\u9664\u8FD9\u4E2A\u5B9A\u65F6\u4EFB\u52A1\u5417\uFF1F","settings.taskUnavailable":"\u5B9A\u65F6\u4EFB\u52A1\u5F53\u524D\u4E0D\u53EF\u7528\u3002","settings.taskPending":"\u5B9A\u65F6\u4EFB\u52A1\u670D\u52A1\u6B63\u5728\u542F\u52A8\u2026","settings.taskRestartRequired":"\u9700\u8981\u91CD\u542F DSH \u540E\u624D\u80FD\u542F\u7528\u5B9A\u65F6\u4EFB\u52A1\u3002","settings.taskEnableSchedules":"\u9700\u8981\u5728 DSH \u4E2D\u542F\u7528\u5B9A\u65F6\u4EFB\u52A1\u670D\u52A1","settings.taskEnable":"\u542F\u7528\u5B9A\u65F6\u4EFB\u52A1\u670D\u52A1","settings.taskUnsupportedCron":"\u6682\u4E0D\u652F\u6301\uFF08cron\uFF09","settings.taskRestart":"\u91CD\u65B0\u5F00\u542F","settings.taskStateScheduled":"\u5DF2\u8BA1\u5212","settings.taskStateOverdue":"\u5DF2\u903E\u671F","settings.taskStatePaused":"\u5DF2\u6682\u505C","settings.taskStateFinished":"\u5DF2\u7ED3\u675F","settings.taskTitleInvalid":"\u6807\u9898\u4E0D\u80FD\u4E3A\u7A7A\uFF0C\u4E14\u4E0D\u8D85\u8FC7 120 \u4E2A\u5B57\u7B26\u3002","settings.taskPromptInvalid":"\u8BF7\u586B\u5199\u6307\u4EE4\u3002","settings.taskWhenInvalid":"\u8BF7\u586B\u5199\u6709\u6548\u7684\u89E6\u53D1\u65F6\u95F4\uFF1B\u4E00\u6B21\u4EFB\u52A1\u7684\u65F6\u95F4\u9700\u665A\u4E8E\u5F53\u524D\u65F6\u95F4\u3002","settings.taskCreated":"\u5B9A\u65F6\u4EFB\u52A1\u5DF2\u521B\u5EFA\u3002","settings.taskNoSchedules":"\u6682\u65E0\u5B9A\u65F6\u4EFB\u52A1\u3002","settings.nextRunAt":"\u4E0B\u6B21\u5524\u9192\uFF1A{time}","settings.nextWakeDue":"\u5373\u5C06\u89E6\u53D1","schedule.title":"\u5B9A\u65F6\u4EFB\u52A1","schedule.sleepHint":"\u7535\u8111\u4F11\u7720\u6216\u9000\u51FA\u671F\u95F4\u5B9A\u65F6\u4EFB\u52A1\u4E0D\u4F1A\u8FD0\u884C\uFF1B\u6062\u590D\u540E\u53EA\u8865\u6700\u8FD1\u4E00\u6B21\u9519\u8FC7\u7684\u8FD0\u884C\u3002","schedule.state.scheduled":"\u5DF2\u8BA1\u5212","schedule.state.overdue":"\u5DF2\u8FC7\u671F\uFF08\u7B49\u4E0B\u6B21\u8FD0\u884C\uFF09","schedule.state.paused":"\u5DF2\u6682\u505C","schedule.state.finished":"\u5DF2\u7ED3\u675F","schedule.state.unknown":"\u672A\u77E5","schedule.pause":"\u6682\u505C","schedule.resume":"\u7EE7\u7EED","schedule.error.time":"\u8BF7\u586B\u5199\u6709\u6548\u7684\u65F6\u95F4\uFF08HH:MM\uFF09\u3002","schedule.error.weekdays":"\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u5929\u3002","schedule.error.minutes":"\u95F4\u9694\u9700\u4E3A 1 \u5230 10080 \u5206\u949F\u3002","schedule.error.at":"\u8BF7\u586B\u5199\u665A\u4E8E\u5F53\u524D\u65F6\u95F4\u7684\u65F6\u95F4\u3002","schedule.summary.daily":"\u6BCF\u5929 {time}","schedule.summary.dailyNoTime":"\u6BCF\u5929","schedule.summary.weekly":"\u6BCF\u5468{days} {time}","schedule.summary.weeklyNoTime":"\u6BCF\u5468{days}","schedule.summary.weeklyNoDays":"\u6BCF\u5468 {time}","schedule.summary.weeklyNoDaysNoTime":"\u6BCF\u5468","schedule.summary.everyMinutes":"\u6BCF {n} \u5206\u949F","schedule.summary.everySeconds":"\u6BCF {n} \u79D2","schedule.summary.interval":"\u6309\u95F4\u9694","schedule.weekday.1":"\u4E00","schedule.weekday.2":"\u4E8C","schedule.weekday.3":"\u4E09","schedule.weekday.4":"\u56DB","schedule.weekday.5":"\u4E94","schedule.weekday.6":"\u516D","schedule.weekday.7":"\u65E5","settings.jobsSection":"\u540E\u53F0\u4EFB\u52A1","settings.jobsEmpty":"\u6CA1\u6709\u540E\u53F0\u4EFB\u52A1\u3002","settings.jobViewOutput":"\u67E5\u770B\u8F93\u51FA","settings.jobStop":"\u505C\u6B62","settings.jobStopConfirm":"\u786E\u5B9A\u505C\u6B62\u8FD9\u4E2A\u540E\u53F0\u4EFB\u52A1\u5417\uFF1F","settings.jobStatusRunning":"\u8FD0\u884C\u4E2D","settings.jobStatusCompleted":"\u5DF2\u5B8C\u6210","settings.jobStatusKilled":"\u5DF2\u505C\u6B62","settings.jobStatusFailed":"\u5931\u8D25","settings.jobOutputLabel":"\u4EFB\u52A1\u8F93\u51FA","channels.title":"\u5916\u90E8\u5165\u53E3","channels.manageHint":"\u5916\u90E8 IM \u8FDE\u63A5\u5728\u8BBE\u7F6E \u2192 \u8FDE\u63A5\u5668\u4E2D\u7BA1\u7406\uFF08Phase 2\uFF09\uFF1B\u6B64\u5904\u4EC5\u663E\u793A\u72B6\u6001\u4E0E\u5165\u53E3","channels.statusConnected":"\u5DF2\u8FDE\u63A5","channels.statusConnecting":"\u8FDE\u63A5\u4E2D\u2026","channels.statusDisconnected":"\u672A\u8FDE\u63A5","channels.statusUnknown":"\u672A\u77E5\u72B6\u6001","channels.disabled":"\u5DF2\u505C\u7528","settings.browserSection":"\u6D4F\u89C8\u5668","settings.browserReady":"\u5DF2\u5C31\u7EEA","settings.browserUnavailable":"\u672A\u68C0\u6D4B\u5230 Chrome / Edge / Chromium","settings.browserFallback":"\u53EF\u4EA4\u4E92\u6D4F\u89C8\u5668\u4E0D\u53EF\u7528\uFF0C\u4EC5\u53EA\u8BFB\u6D4F\u89C8\u5668\u3002","settings.browserSourceConfig":"\u624B\u52A8\u914D\u7F6E","settings.browserSourceSystem":"\u7CFB\u7EDF\u6D4F\u89C8\u5668","settings.browserSourcePlaywright":"Playwright","settings.browserEngine":"\u5F53\u524D\u5F15\u64CE","settings.browserEngineReadonly":"\u53EA\u8BFB\u6D4F\u89C8\u5668","settings.browserInstallChrome":"\u5B89\u88C5 Chrome \u6216 Edge\uFF0C\u6216\u5728\u4E0B\u65B9\u586B\u5199\u53EF\u6267\u884C\u6587\u4EF6\u8DEF\u5F84\u3002","settings.browserSetPath":"\u914D\u7F6E\u7684\u53EF\u6267\u884C\u6587\u4EF6\u8DEF\u5F84\u4E0D\u5B58\u5728\uFF0C\u8BF7\u5728\u4E0B\u65B9\u66F4\u65B0\u53EF\u6267\u884C\u6587\u4EF6\u8DEF\u5F84\u3002","settings.browserExecutablePath":"\u53EF\u6267\u884C\u6587\u4EF6\u8DEF\u5F84","settings.browserExecutablePlaceholder":"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","settings.browserHeadless":"\u65E0\u7A97\u53E3\u8FD0\u884C\uFF08headless\uFF09","settings.browserHeadlessDefault":"\u8DDF\u968F\u9ED8\u8BA4","settings.browserHeadlessOn":"\u5F00","settings.browserHeadlessOff":"\u5173","settings.browserSave":"\u4FDD\u5B58","settings.browserSaved":"\u5DF2\u4FDD\u5B58\uFF0C\u91CD\u542F\u684C\u9762\u7AEF\u540E\u751F\u6548","settings.browserRestartNow":"\u7ACB\u5373\u91CD\u542F","settings.browserRestartFailed":"\u91CD\u542F\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u91CD\u542F\u684C\u9762\u7AEF\u3002","settings.browserIsolationNote":"\u6BCF\u4E2A Bot \u4F7F\u7528\u72EC\u7ACB\u7684\u6D4F\u89C8\u5668\u914D\u7F6E\u76EE\u5F55\uFF0C\u767B\u5F55\u72B6\u6001\u4E92\u4E0D\u5171\u4EAB\uFF1B\u5220\u9664 Bot \u4F1A\u6E05\u7406\u5B83\u7684\u6D4F\u89C8\u5668\u6570\u636E\u3002","settings.browserApprovalNote":"\u53D1\u5E03\u3001\u4E0A\u4F20\u3001\u4E0B\u8F7D\u3001\u5220\u9664\u64CD\u4F5C\u9700\u8981\u4F60\u5BA1\u6279\uFF1B\u652F\u4ED8\u7531\u4F60\u81EA\u5DF1\u5B8C\u6210\uFF1B\u9047\u5230\u767B\u5F55/\u9A8C\u8BC1\u7801\u65F6 Bot \u4F1A\u8BF7\u4F60\u63A5\u7BA1\u3002","settings.browserHeadedNote":"\u684C\u9762\u7CFB\u7EDF\u9ED8\u8BA4\u663E\u793A\u6D4F\u89C8\u5668\u7A97\u53E3\uFF1B\u65E0\u56FE\u5F62\u754C\u9762\u7684 Linux \u9ED8\u8BA4\u65E0\u7A97\u53E3\u8FD0\u884C\u3002","settings.pluginsSection":"\u63D2\u4EF6","settings.pluginsSharedNote":"\u63D2\u4EF6\u5728\u8D26\u53F7\u4E0B\u6240\u6709 Bot \u4E4B\u95F4\u5171\u4EAB\u4F7F\u7528\uFF0CBot \u7EA7\u542F\u505C\u5C06\u5728\u540E\u7EED\u9636\u6BB5\u63D0\u4F9B\u3002","settings.pluginsEmpty":"\u5C1A\u672A\u5B89\u88C5\u63D2\u4EF6\u3002","settings.pluginVersion":"{name} v{version}","settings.pluginEnabled":"\u5DF2\u542F\u7528","settings.pluginDisabled":"\u5DF2\u505C\u7528","settings.sourceSection":"\u6765\u6E90\u4E0E\u66F4\u65B0","settings.selfBuilt":"\u8FD9\u662F\u672C\u5730\u81EA\u5EFA\u7684 Bot\uFF0C\u672A\u5173\u8054\u5E02\u573A\u6A21\u677F\u3002","settings.sharePublish":"\u5206\u4EAB/\u53D1\u5E03","settings.sourceEnterprise":"\u4F01\u4E1A\u6765\u6E90","settings.sourceTeam":"\u56E2\u961F\u6765\u6E90","settings.sourceTeamWithName":"\u56E2\u961F\u6765\u6E90 \xB7 {team}","settings.publisher":"\u53D1\u5E03\u8005\uFF1A{name}","settings.packageId":"\u5305 ID\uFF1A{id}","settings.currentVersion":"\u5F53\u524D\u7248\u672C\uFF1Av{version}","settings.generation":"\u7248\u672C\u4EE3\u9645\uFF1A{hash}","settings.updateAvailable":"\u53D1\u73B0\u65B0\u7248\u672C v{version}","settings.update":"\u66F4\u65B0","settings.updating":"\u6B63\u5728\u66F4\u65B0\u2026","settings.rollback":"\u56DE\u6EDA","settings.rollingBack":"\u6B63\u5728\u56DE\u6EDA\u2026","settings.updatePreserveHint":"\u66F4\u65B0\u53EA\u8986\u76D6\u6A21\u677F\u5185\u5BB9\uFF0C\u4F1A\u4FDD\u7559\u8BB0\u5FC6\u3001\u4F1A\u8BDD\u3001\u5BC6\u94A5\u548C\u7528\u6237\u8BBE\u7F6E\u3002","settings.rollbackHint":"\u5C06\u6062\u590D\u5230\u4E0A\u4E00\u7248\u6A21\u677F\uFF1B\u8BB0\u5FC6\u3001\u4F1A\u8BDD\u4E0E\u5BC6\u94A5\u4F1A\u4FDD\u7559\u3002","settings.detach":"\u89E3\u9664\u5173\u8054","settings.detachBusy":"\u6B63\u5728\u89E3\u9664\u2026","settings.detachConfirm":"\u786E\u8BA4\u89E3\u9664\u5173\u8054\u5417\uFF1F\u672C\u5730 Bot \u4E0E\u6A21\u677F\u5FEB\u7167\u4F1A\u4FDD\u7559\uFF0C\u4F46\u4E0D\u518D\u8DDF\u968F\u5E02\u573A\u6A21\u677F\u66F4\u65B0\u3002","settings.detachConfirmButton":"\u786E\u8BA4\u89E3\u9664","settings.detachDone":"\u5DF2\u89E3\u9664\u6A21\u677F\u5173\u8054\u3002","settings.updateDone":"\u5DF2\u66F4\u65B0\u5230 v{version}\u3002","settings.rollbackDone":"\u5DF2\u56DE\u6EDA\u5230 v{version}\u3002","settings.dangerSection":"\u5371\u9669\u533A","settings.delete":"\u5220\u9664 Bot","settings.deleting":"\u6B63\u5728\u5220\u9664\u2026","settings.deleteConfirm":"\u786E\u8BA4\u5220\u9664\u300C{name}\u300D\u5417\uFF1F\u6B64\u64CD\u4F5C\u4E0D\u53EF\u6062\u590D\u3002","settings.deleteConfirmButton":"\u786E\u8BA4\u5220\u9664","phone.title":"\u624B\u673A\u8FDC\u7A0B","phone.securityNote":"\u7AEF\u5230\u7AEF\u52A0\u5BC6\uFF1B\u4E2D\u7EE7\u53EA\u8F6C\u53D1\u5BC6\u6587\uFF1B\u4E0D\u7ECF\u8FC7 {host}","phone.disabled":"\u624B\u673A\u8FDC\u7A0B\u672A\u542F\u7528\u3002","phone.toggle":"\u5F00\u542F\u624B\u673A\u8FDC\u7A0B","phone.toggleOn":"\u5DF2\u5F00\u542F","phone.toggleOff":"\u5DF2\u5173\u95ED","phone.needRelay":"\u5148\u586B\u5199 Relay \u5730\u5740","phone.needRelayAdmin":"\u7531\u7BA1\u7406\u5458\u914D\u7F6E\u9ED8\u8BA4 Relay","phone.authRequired":"\u9700\u8981\u5728\u300C\u8BBE\u7F6E \u2192 \u8D26\u53F7\u300D\u91CD\u65B0\u767B\u5F55\u540E\u518D\u8FDE\u63A5\u624B\u673A\u3002","phone.status.online":"\u5728\u7EBF","phone.status.connecting":"\u8FDE\u63A5\u4E2D","phone.status.offline":"\u79BB\u7EBF","phone.status.off":"\u5DF2\u5173\u95ED","phone.status.unconfigured":"\u672A\u914D\u7F6E","phone.sectionMode":"\u8FDE\u63A5\u65B9\u5F0F","phone.mode.relay":"\u81EA\u5EFA Relay","phone.mode.tailscale":"Tailscale","phone.mode.ssh":"SSH \u96A7\u9053","phone.relayUrl":"Relay \u5730\u5740","phone.relayPlaceholder":"wss://\u2026/v1/link","phone.testConnection":"\u6D4B\u8BD5\u8FDE\u63A5","phone.testOk":"ok","phone.testOkLatency":"ok \xB7 {ms}ms","phone.testFailed":"\u8FDE\u63A5\u6D4B\u8BD5\u672A\u901A\u8FC7\u3002","phone.tailscaleServe":"\u901A\u8FC7 Tailscale Serve \u8F6C\u53D1","phone.servePort":"Serve \u7AEF\u53E3","phone.publicUrl":"\u516C\u7F51\u5730\u5740\uFF08\u53EF\u9009\uFF09","phone.sshManaged":"\u7531\u9E4F\u5B9D\u7BA1\u7406 SSH \u96A7\u9053","phone.sshTarget":"SSH \u76EE\u6807","phone.sshTargetPlaceholder":"user@server","phone.remotePort":"\u8FDC\u7AEF\u7AEF\u53E3","phone.sectionPair":"\u914D\u5BF9\u624B\u673A","phone.showPair":"\u663E\u793A\u914D\u5BF9\u4E8C\u7EF4\u7801","phone.regeneratePair":"\u91CD\u65B0\u751F\u6210\u4E8C\u7EF4\u7801","phone.pairExpired":"\u4E8C\u7EF4\u7801\u5DF2\u8FC7\u671F\uFF0C\u91CD\u65B0\u751F\u6210","phone.pairNeedOn":"\u5148\u5F00\u542F\u624B\u673A\u8FDC\u7A0B","phone.pairNeedOnline":"\u7B49\u5F85\u8FDE\u63A5\u5728\u7EBF\u540E\u518D\u914D\u5BF9","phone.pairQrAlt":"\u914D\u5BF9\u4E8C\u7EF4\u7801","phone.copyUri":"\u590D\u5236\u914D\u5BF9\u94FE\u63A5","phone.copyBrowser":"\u590D\u5236\u6D4F\u89C8\u5668\u8FDC\u7A0B\u94FE\u63A5","phone.openBrowser":"\u5728\u6D4F\u89C8\u5668\u6253\u5F00","phone.browserHint":"\u6D4F\u89C8\u5668\u8FDC\u7A0B\u94FE\u63A5\u4F1A\u6253\u5F00 Relay \u7684 /web/ \u9875\u9762\u5E76\u81EA\u52A8\u5E26\u5165\u914D\u5BF9\u4FE1\u606F\uFF0C\u8BF7\u4EC5\u9650\u672C\u4EBA\u4F7F\u7528\u5E76\u59A5\u5584\u4FDD\u7BA1\u3002","phone.copied":"\u5DF2\u590D\u5236","phone.copyFailed":"\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u62E9\u94FE\u63A5\u590D\u5236\u3002","phone.cancelPair":"\u53D6\u6D88\u914D\u5BF9","phone.sectionDevices":"\u5DF2\u914D\u5BF9\u8BBE\u5907","phone.empty":"\u8FD8\u6CA1\u6709\u914D\u5BF9\u7684\u624B\u673A\u3002","phone.unnamed":"\u672A\u547D\u540D\u8BBE\u5907","phone.connected":"\u5DF2\u8FDE\u63A5","phone.disconnected":"\u79BB\u7EBF","phone.revoking":"\u6B63\u5728\u64A4\u9500\u2026","phone.remove":"\u79FB\u9664","phone.removeConfirm":"\u786E\u8BA4\u79FB\u9664\u8FD9\u53F0\u8BBE\u5907\u5417\uFF1F\u79FB\u9664\u540E\u5B83\u5C06\u7ACB\u5373\u65AD\u5F00\u3002","phone.removeConfirmAction":"\u786E\u8BA4\u79FB\u9664","phone.error.network":"\u7F51\u7EDC\u8FDE\u63A5\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u672C\u673A\u670D\u52A1\u4E0E\u7F51\u7EDC\u3002","error.invalid":"\u8BF7\u6C42\u65E0\u6548\uFF0C\u8BF7\u91CD\u8BD5\u3002","error.notFound":"\u6CA1\u6709\u627E\u5230\u5BF9\u5E94\u7684\u5185\u5BB9\u3002","error.stale":"\u5185\u5BB9\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u518D\u8BD5\u4E00\u6B21\u3002","error.refused":"\u8BE5\u64CD\u4F5C\u672A\u88AB\u5141\u8BB8\u3002","error.consentRequired":"\u8BE5\u64CD\u4F5C\u9700\u5148\u786E\u8BA4\u540C\u610F\u540E\u624D\u80FD\u7EE7\u7EED\u3002","error.readOnly":"\u5F53\u524D\u5904\u4E8E\u53EA\u8BFB\u72B6\u6001\uFF0C\u65E0\u6CD5\u6267\u884C\u6B64\u64CD\u4F5C\u3002","error.desktopTooOld":"\u6B64 Bot \u9700\u8981\u66F4\u65B0\u7248\u672C\u7684\u9E4F\u5B9D AI \u684C\u9762\u7AEF\u3002","error.relogin":"\u8BF7\u91CD\u65B0\u767B\u5F55\u9E4F\u5B9D\u8D26\u53F7\u540E\u518D\u8BD5\u3002","error.forbidden":"\u4F60\u6CA1\u6709\u6743\u9650\u6267\u884C\u6B64\u64CD\u4F5C\u3002","error.tooLarge":"\u5185\u5BB9\u8FC7\u5927\uFF0C\u65E0\u6CD5\u4E0A\u4F20\u3002","error.unavailable":"\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","error.failed":"\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002"},en:{"nav.bots":"Bots","nav.market":"Bot Market","nav.phone":"Phone","mode.switch":"Switch mode","mode.session":"Chat","mode.imagegen":"Image","mode.bot":"Bot","common.loading":"Loading\u2026","common.retry":"Retry","common.cancel":"Cancel","common.close":"Close","common.confirm":"Confirm","common.save":"Save","common.delete":"Delete","common.refresh":"Refresh","common.selected":"{count} selected","home.title":"My Bots","home.subtitle":"Manage your Bots, check what they are doing, and add new ones from the market.","home.newBot":"New Bot","home.newGroup":"New group chat","home.newGroupHint":"Create at least 2 Bots to start a group chat.","home.market":"Bot Market","home.comingSoon":"This feature will be available in a later version.","home.myBots":"My Bots","home.myBotsEmpty":'No Bots yet. Click "New Bot" to get started.',"home.loadFailed":"Could not load your Bots.","home.enterpriseBots":"Bots from your organization","home.emptyEnterprise":"Your organization has not published any Bots.","home.teamBots":"Bots shared by your team","home.emptyTeam":"No Bots have been shared by your team yet.","home.catalogFailed":"Could not load the Bot catalog.","home.created":"Created","home.view":"View","home.create":"Create","home.publisherLabel":"By {owner}","home.versionLabel":"v{version}","home.skillsLabel":"{count} skills","home.connectorsLabel":"{count} connectors","home.history":"Conversation history","home.historyPlaceholder":"Conversation history will appear in a later version.","home.tempChat":"Temporary chat","home.tempHint":"Start a temporary conversation that is not linked to any Bot; it stays in History.","home.open":"Open chat","home.settings":"Settings","home.share":"Share","home.handleApproval":"Handle approvals","home.needsYou":"Needs you {count}","home.mainBadge":"Main","home.marketVersion":"Market v{version}","home.lastAt":"Last active: {time}","home.marketPlaceholder":"The Bot Market page will be available in a later version.","home.talkToMain":"Talk to Pengbao","home.talkMainUnavailable":"The main Bot is unavailable. Create a main Bot first.","status.running":"Working","status.runningDetail":"Working \xB7 {detail}","status.approval":"Awaiting your approval","status.needsYou":"Needs your decision","status.waiting":"Waiting on others","status.idle":"Idle","guide.title":"Bring recent chats to Pengbao","guide.description":"Pengbao can continue from your recent conversations. Select the ones to link, or leave them in History.","guide.assign":"Assign to Pengbao","guide.dismiss":"No thanks, keep in History","guide.selectLabel":'Select conversation "{title}"',"guide.none":"No recent conversations to assign.","guide.partialError":"{count} conversations could not be assigned to Pengbao: {message}","guide.noMain":"No main Bot is available yet, so nothing can be assigned.","guide.working":"Assigning\u2026","approval.title":"Pending approvals","approval.titleCount":"Pending approvals ({count})","approval.allow":"Allow once","approval.always":"Always allow","approval.reject":"Reject","approval.toolLabel":"Tool: {tool}","approval.reasonLabel":"Reason: {reason}","approval.refusedAlways":"This request cannot be always allowed","approval.alwaysRefused":"This request cannot be always allowed","approval.unknownBot":"Unknown Bot","inbox.title":"Needs your decision","inbox.decide":"Decide","inbox.fix":"Fix","inbox.suggest":"Suggest","decision.background":"Background","decision.question":"Question","decision.options":"Options","decision.recommended":"Recommended","decision.submit":"Submit","decision.customLabel":"Custom answer","decision.customPlaceholder":"Type your own answer","decision.openConversation":"Open chat","decision.needsYou":"Needs your decision","decision.viewTitle":"View","decision.ack":"Got it","decision.continue":"Continue","collab.title":"Collaboration","collab.empty":"Say something to Pengbao and it will hand the work to the right Bots and bring the results back.","collab.planned":"Planned","collab.running":"In progress","collab.waiting":"Waiting on others","collab.needsYou":"Needs your decision","collab.done":"Done","collab.failed":"Failed","collab.cancelled":"Cancelled","collab.stopped":"Stopped","collab.cancel":"Cancel","collab.resume":"Resume","collab.abandon":"Stop waiting","collab.recent":"Recently finished","collab.timeJustNow":"just now","collab.timeMinutes":"{count} min ago","collab.timeHours":"{count}h ago","collab.timeDays":"{count}d ago","audit.open":"Audit","audit.title":"Audit timeline","audit.empty":"No events yet","audit.kind.delegated":"Delegated","audit.kind.queued":"Queued","audit.kind.started":"Started","audit.kind.waiting":"Waiting","audit.kind.ask":"Question","audit.kind.answered":"Answered","audit.kind.revise":"Revision","audit.kind.note":"Note","audit.kind.settled":"Settled","audit.kind.failed":"Failed","audit.kind.stopped":"Stopped","audit.text.delegated":"{caller} delegated to {callee}","audit.text.delivered":"Delivered back","audit.text.answered":"Answered","audit.meta.workRef":"Work ref","audit.meta.id":"Work ID","audit.meta.room":"Room","audit.meta.resultRef":"Result ref","audit.meta.source":"Source","tasks.title":"Task overview","tasks.open":"Open tasks","tasks.empty":"No tasks yet. Create a group chat for a long-term goal and the Bots will keep track of it.","tasks.newGroupGoal":"Create a group chat for a long-term goal","tasks.needTwoBots":"At least 2 Bots are required","tasks.recent":"Recently finished","tasks.sourceTasks":"Tasks","tasks.sourceWorks":"Delegated","tasks.untitled":"Untitled task","tasks.loadFailed":"Failed to load the task overview.","needsYou.title":"Needs you","needsYou.tabDecide":"Decide","needsYou.tabFix":"Fix","needsYou.tabSuggest":"Suggest","needsYou.empty":"Nothing needs your attention right now.","needsYou.approvalAllow":"Allow once","needsYou.approvalAlways":"Always allow","needsYou.approvalReject":"Reject","needsYou.approvalRefusedAlways":"This request cannot be always allowed","needsYou.questionRecommended":"Recommended","needsYou.questionCustom":"Custom answer","needsYou.questionCustomPlaceholder":"Type your answer","needsYou.questionSkip":"Skip","needsYou.questionSubmit":"Submit","needsYou.questionNoOptions":"No options available; enter a custom answer.","needsYou.questionDismiss":"Dismiss","needsYou.questionRequired":"Please select an option or enter an answer.","needsYou.viewSubmit":"Submit","needsYou.viewDismiss":"Dismiss","needsYou.viewConfirm":"Confirm","needsYou.viewCancel":"Cancel","needsYou.viewFormHint":"Fill in the form fields in the chat, or cancel this card.","needsYou.viewReplyInChat":"Reply to this card in the chat.","needsYou.connectorGoToSettings":"Handle in Bot settings","needsYou.secretGoToSettings":"Handle in Bot settings","needsYou.openBot":"Open Bot","needsYou.close":"Close","needsYou.count":"{count} items","needsYou.unknownBot":"Unknown Bot","needsYou.connectorBadge":"Connector","needsYou.secretBadge":"Secret","notify.approvalTitle":"{bot} needs your approval","notify.approvalBody":"Tool: {tool}","notify.questionTitle":"{bot} needs your decision","notify.questionBody":"Question: {question}","notify.requestTitle":"{bot} has a new request","notify.requestBody":"Waiting for you: {name}","notify.completedTitle":"{bot} finished working","notify.completedBody":"Click to view the result.","notify.scheduleTitle":"Scheduled task completed","notify.scheduleBody":"{bot} finished its scheduled run.","notify.toggleOn":"Desktop notifications: on","notify.toggleOff":"Desktop notifications: off","notify.title.approval":"Needs your approval","notify.title.question":"Needs your decision","notify.title.view":"Needs your review","notify.title.secret":"Needs a secret","notify.title.connector":"Needs connector sign-in","notify.title.handoff":"Needs your handoff","notify.title.learning":"New learning proposal","notify.title.mail":"Needs email approval","notify.title.computer":"Requests computer access","notify.title.goal":"Waiting for your goal","notify.title.blocked":"Blocked, needs your attention","notify.title.paused":"Paused","notify.title.alert":"Needs your attention","notify.title.group":"New group message","notify.title.done":"Finished","notify.title.message":"New message","sidebar.tempChat":"Temporary chat","sidebar.rooms":"Group chats","sidebar.history":"Conversation history","sidebar.workspaces":"Workspaces","sidebar.today":"Today","sidebar.yesterday":"Yesterday","sidebar.week":"Last 7 days","sidebar.earlier":"Earlier","sidebar.empty":'No conversations yet. Click "Temporary chat" above to start one.',"sidebar.searchEmpty":"No matching conversations.","sidebar.createFromSession":"Create Bot from this chat","sidebar.linkToBot":"Add to a Bot","roomStatus.approval":"Awaiting your approval","roomStatus.needs_you":"Needs your decision","roomStatus.running":"In progress","roomStatus.waiting":"Waiting on others","roomStatus.idle":"Idle","group.back":"Back","group.mainBadge":"Main","group.adminBadge":"Admin","group.members":"{count} members","group.adminName":"Admin: {name}","group.modeAdmin":"Admin mode","group.modeEveryone":"Everyone mode","group.replying":"{name} is replying\u2026","group.stopRoom":"Stop group chat","group.stopMember":"Stop {name}","group.settings":"Group settings","group.board":"Tasks / goals","group.loadEarlier":"Load earlier messages","group.empty":"No messages yet. Say hello.","group.unknownMember":"Unknown member","group.sending":"Sending\u2026","group.sendFailed":"Failed to send","group.resend":"Resend","group.send":"Send","group.composerPlaceholder":"Message the group; type @ to mention a member","group.mentionLabel":"Mention a member","group.createTitle":"New group chat","group.settingsTitle":"Group settings","group.name":"Group name","group.namePlaceholder":"Leave blank to auto-name","group.membersLabel":"Members ({count}/{max})","group.membersHint":"Choose 2\u201312 Bots for the group; private Bots cannot join.","group.membersEmpty":"No Bots are available to join a group yet.","group.privateBot":"Private Bots cannot join","group.admin":"Admin","group.adminNone":"None","group.adminDefault":"Default (Main Bot)","group.createSettingsFailed":"Group created, but mode/notice could not be saved: {message}","group.mode":"Reply mode","group.modeAdminHint":"The admin replies first; other members add details as needed.","group.modeEveryoneHint":"Every member can reply directly.","group.notice":"Group notice","group.noticePlaceholder":"Optional; tell members what this group is for","group.greet":"Let the admin say hello after creation","group.create":"Create group","group.creating":"Creating\u2026","group.saving":"Saving\u2026","group.workDir":"Group working folder","group.workDirHint":"The group folder is set on the desktop","group.delete":"Delete group chat","group.deleteConfirm":"Delete this group chat? This cannot be undone.","group.deleteConfirmBtn":"Delete","group.deleting":"Deleting\u2026","group.err.tooFew":"Choose at least 2 Bots to create a group","group.err.tooMany":"A group can have at most 12 members","group.err.adminNotMember":"The admin must be a group member","group.err.adminRequired":"Choose a new admin before removing the current one","group.err.privateMember":"Private Bots cannot join a group","group.info":"Group info","room.tabsLabel":"Group info tabs","room.tabMembers":"Members","room.tabMemory":"Memory","room.tabDirectory":"Directory","room.tabSchedules":"Schedules","room.createdAt":"Created {time}","room.membersEmpty":"This group has no members yet.","room.directoryMembers":"Member list","room.folder.title":"Group working folder","room.folder.unset":"Not set","room.folder.readonly":"The group folder is set on the desktop app","room.memory.summary":"Summary","room.memory.empty":"No group memory yet.","room.memory.addLabel":"Add a memory","room.memory.addPlaceholder":"Write something the group should remember","room.memory.add":"Add","room.memory.askLabel":"Ask","room.memory.askPlaceholder":"Ask group memory, or tell it to remember or forget something","room.memory.ask":"Ask","room.memory.asked":"Handed to the admin Bot","room.memory.delete":"Delete","room.memory.expired":"Expired","room.memory.untopic":"General","board.dialogTitle":"Group tasks & goals","board.tabsLabel":"Tasks and goal tabs","board.tabTasks":"Tasks","board.tabGoal":"Goal","board.open":"In progress / Needs your decision","board.past":"Done / Cancelled","board.tasksEmpty":"No group tasks yet. Bots will list their work here once they start.","board.progress":"Progress: {text}","board.result":"Result: {text}","board.reason":"Reason: {text}","board.blocked.model_failed":"Blocked: model call failed","board.blocked.stopped":"Blocked: stopped by the user","board.blocked.restarted":"Blocked: not updated after restart","board.noteOpen":"Add a note","board.notePlaceholder":"Write a note the owner Bot will see in the group","board.noteSubmit":"Add note","board.cancelTask":"Cancel task","board.cancelConfirm":"Confirm cancel","board.cancelDismiss":"Keep it","board.works":"Collaboration work","board.todos.title":"Shared to-dos","board.todos.note":"You tick and clear shared to-dos; Bots add them with group_todo","board.todos.empty":"No shared to-dos yet.","board.todos.remove":"Remove","board.todos.clearDone":"Clear completed","board.goal.none":"This group has no goal yet. Say what it should achieve and the admin Bot will draft stages and acceptance criteria.","board.goal.briefLabel":"What should this group achieve","board.goal.placeholder":"Tell the admin Bot what this group should achieve","board.goal.draft":"Draft goal","board.goal.drafting":"Waiting for the admin Bot to draft stages; you can clear it later.","board.goal.status.drafting":"Drafting","board.goal.status.active":"Active","board.goal.status.paused":"Paused","board.goal.status.complete":"Complete","board.goal.status.stopped":"Stopped","board.goal.objective":"Objective","board.goal.acceptance":"Done when","board.goal.constraints":"Rules","board.goal.stages":"Stages","board.goal.events":"Timeline","board.goal.stageDoneWhen":"Done when: {text}","board.goal.pause":"Pause","board.goal.resume":"Resume","board.goal.stop":"Stop","board.goal.stopConfirm":"Confirm stop","board.goal.stopDismiss":"Keep it","board.goal.clear":"Clear","board.goal.stopWork":"Also stop running members when pausing","board.goal.noAdmin":"An admin or Main Bot must be in the group to draft or resume the goal.","board.stage.pending":"Pending","board.stage.active":"Active","board.stage.done":"Done","board.stage.failed":"Failed","board.stage.skipped":"Skipped","board.stageTask.pending":"Not started","board.stageTask.working":"Working","board.stageTask.reported":"Reported","board.stageTask.done":"Done","board.stageTask.failed":"Failed","board.stageTask.skipped":"Skipped","board.goal.event.draft":"Goal drafting started","board.goal.event.start":"Goal started","board.goal.event.pass":"Stage passed","board.goal.event.rework":"Stage sent back for rework","board.goal.event.revise":"Goal updated","board.goal.event.pause":"Goal paused","board.goal.event.resume":"Goal resumed","board.goal.event.task":"Task updated","board.goal.event.complete":"Goal completed","board.goal.event.stop":"Goal stopped","history.title":"Conversation history","history.search":"Search conversations","history.searchPlaceholder":"Search conversation content\u2026","history.searchEmpty":"No matching conversations.","history.searchError":"Search failed. Please try again.","history.searchMore":"Too many results; showing the first {count}. Enter a more specific query.","history.empty":"No conversations in history yet.","history.untitled":"Untitled conversation","history.open":"Open","history.createFromSession":"Create Bot from this chat","history.linkToBot":"Add to a Bot","history.createTitle":"Create Bot from this chat","history.linkTitle":"Add to a Bot","history.name":"Name","history.role":"Role","history.instructions":"Instructions","history.submit":"Confirm","history.busy":"Working\u2026","history.linked":"Added to {name}","history.noBots":"No Bots available to add this chat to. Create a Bot first.","history.cancel":"Cancel","create.title":"New Bot","create.tabBlank":"Create blank","create.tabMarket":"Create from market","create.name":"Name","create.namePlaceholder":"Enter a Bot name","create.role":"Role","create.rolePlaceholder":"Up to 24 characters","create.avatar":"Avatar","create.avatarHint":"PNG, JPEG, or WebP, up to 120 KB (a 256x256 square is recommended).","create.avatarTooLarge":"The avatar is larger than 120 KB. Choose a smaller image.","create.avatarRejected":"The avatar was rejected: {reason}","create.avatarInvalidType":"Only PNG, JPEG, and WebP images are supported.","create.avatarReadFailed":"Could not read the avatar. Choose the image again.","create.instructions":"Identity instructions","create.instructionsPlaceholder":"Describe this Bot's identity and responsibilities","create.workDir":"Working directory","create.workDirPlaceholder":"~/\u9E4F\u5B9D Bot/","create.pickDirectory":"Choose folder","create.cancel":"Cancel","create.submit":"Create","create.busy":"Creating\u2026","create.tooOld":"This desktop version is too old. Update Pengbao AI Desktop to create this Bot.","create.credentialsHint":"Connector credentials can be viewed in Bot settings; connector support will arrive in a later version.","create.search":"Search market Bots","create.searchPlaceholder":"Search market Bots\u2026","create.allCategories":"All","create.emptyCatalog":"No Bots are available in the market yet.","create.emptySearch":"No matching Bots.","create.viewDetail":"View details","create.backToList":"Back to list","create.publisher":"By {owner}","create.sourceEnterprise":"Enterprise","create.sourceTeam":"Team","create.sourceTeamWithName":"Team \xB7 {team}","create.versionLabel":"v{version}","create.updatedAtLabel":"Updated {time}","create.skills":"Skills","create.skillsEmpty":"No skills.","create.connectors":"Connectors","create.connectorsEmpty":"No connectors.","create.secretsLabel":"Credentials: {names}","create.tasks":"Example tasks","create.tasksDefaultOff":"Off by default","create.tasksEmpty":"No example tasks.","create.minDesktopVersion":"Minimum desktop version: {version}","create.workdirInitCount":"Init files: {count}","create.detailAfterCreate":"Available in Bot settings after creation","create.versionUnverified":"Could not verify the desktop version; the server will check the minimum version requirement on creation.","create.botNotFound":"The Bot was created, but its conversation could not be found. Open it from My Bots.","market.title":"Bot Market","market.subtitle":"Browse Bots published by your organization and shared by your team, and manage your publications.","market.backHome":"Back to My Bots","market.newBot":"New Bot","market.tabAll":"All","market.tabEnterprise":"Enterprise","market.tabTeam":"Team","market.tabMine":"My publications","market.tabAdmin":"Manage","market.search":"Search Bots","market.searchPlaceholder":"Search Bot name, description, or publisher\u2026","market.allCategories":"All categories","market.empty":"No Bots are available in the market yet.","market.emptySearch":"No matching Bots.","market.loadFailed":"Could not load the Bot market catalog.","market.sourceEnterprise":"Enterprise","market.sourceTeam":"Team","market.sourceTeamWithName":"Team \xB7 {team}","market.publisher":"By {owner}","market.version":"v{version}","market.updatedAt":"Updated {time}","market.skills":"{count} skills","market.connectors":"{count} connectors","market.tasks":"{count} example tasks","market.workdirInit":"{count} init files","market.updatable":"Update available","market.created":"Created","market.published":"Published","market.delistedHint":"Delisted; only an administrator can restore it.","market.workdirFiles":"Init files","market.workdirEmpty":"No init files.","market.detail":"Details","market.create":"Create","market.descriptionEmpty":"No description.","market.summary":"Summary","market.info":"Basic information","market.credentials":"Credential requirements","market.category":"Category: {category}","market.license":"License: {license}","market.minDesktopVersion":"Minimum desktop version: {version}","market.mineEmpty":"You have not published any Bots yet.","market.adminEmpty":"No Bots to manage yet.","market.manageFailed":"Could not load managed Bots.","market.statusActive":"Active","market.statusWithdrawn":"Withdrawn","market.statusDelisted":"Delisted","market.reason":"Reason: {reason}","market.latestVersion":"Latest version: v{version}","market.publishNewVersion":"Publish new version","market.withdraw":"Withdraw","market.withdrawConfirm":'Withdraw "{title}"? It will be hidden from the market.',"market.versions":"Versions","market.versionsEmpty":"No versions.","market.latest":"Latest","market.deleteVersion":"Delete version","market.deleteVersionConfirm":"Delete version v{version}?","market.delist":"Delist","market.delistConfirm":'Delist "{title}"?',"market.restore":"Restore","market.restoreConfirm":'Restore "{title}" to the market?',"publish.title":"Share and publish Bot","publish.botLabel":"Bot: {name}","publish.exporting":"Exporting Bot template\u2026","publish.exportFailed":"Could not export the Bot template.","publish.retryExport":"Retry export","publish.audienceFailed":"Could not load publishing scopes.","publish.retryAudience":"Retry","publish.previewTitle":"What will be published","publish.previewSkills":"{count} skills","publish.previewConnectors":"{count} connector declarations","publish.previewTasks":"{count} example tasks","publish.previewWorkdir":"{count} init files","publish.excludedNote":"Published packages exclude secrets, memory, sessions, browser data, local changes, and installed plugins. Please review workdirInit text files yourself to make sure they contain no sensitive information.","publish.scope":"Publishing scope","publish.scopeEnterprise":"Enterprise catalog","publish.scopeTeam":"Specific team","publish.noScopes":"This account has no available publishing scope.","publish.team":"Team","publish.teamPlaceholder":"Select a team","publish.teamRequired":"Select a team to publish to.","publish.noTeams":"You do not have a team to publish to yet, so you cannot publish right now.","publish.fieldTitle":"Title","publish.titlePlaceholder":"Enter a Bot title","publish.titleInvalid":"Title must be 1-80 characters.","publish.fieldDescriptionZh":"Chinese description","publish.descriptionZhPlaceholder":"Describe what this Bot does","publish.descriptionZhInvalid":"Chinese description must be 1-2000 characters.","publish.fieldDescriptionEn":"English description (optional)","publish.descriptionEnPlaceholder":"Optional English description","publish.descriptionEnInvalid":"English description must be at most 2000 characters.","publish.fieldCategory":"Category","publish.categoryPlaceholder":"Select a category","publish.fieldLicense":"License","publish.licensePlaceholder":"Internal","publish.licenseInvalid":"License must be 1-64 characters.","publish.fieldVersion":"Version","publish.versionPlaceholder":"1.0.0","publish.versionInvalid":"Version must be a valid SemVer (for example 1.0.0).","publish.immediateHint":"Published Bots go live immediately; there is no review step.","publish.submit":"Publish","publish.busy":"Publishing\u2026","publish.cancel":"Cancel","publish.published":"Published v{version} ({scope}).","publish.publishedScopeEnterprise":"enterprise catalog","publish.publishedScopeTeam":"team","publish.pickBotTitle":"Choose a local Bot to publish","publish.pickBotExisting":"Publish new version: {title}","publish.pickBotHint":"Choose a local Bot first, then enter the new version details.","publish.pickBotLabel":"Local Bot","publish.pickBotPlaceholder":"Select a local Bot","publish.pickBotNext":"Next","publish.noLocalBots":"There are no local Bots yet. Create a Bot first.","publish.categoryGeneral":"General","publish.categoryOffice":"Office","publish.categoryData":"Data","publish.categoryDesign":"Design","publish.categoryDevelopment":"Development","publish.categorySales":"Sales","publish.categoryFinance":"Finance","publish.categoryHr":"HR","publish.categoryOther":"Other","settings.title":"Bot settings","settings.identitySection":"Basic information","settings.name":"Name","settings.namePlaceholder":"Enter a Bot name","settings.nameInvalid":"Name must be 1-40 characters.","settings.role":"Role","settings.rolePlaceholder":"Up to 24 characters","settings.roleInvalid":"Role must be at most 24 characters.","settings.avatar":"Avatar","settings.avatarHint":"PNG, JPEG, or WebP, up to 120 KB (a 256x256 square is recommended).","settings.avatarKeep":"The current avatar is kept when no new image is selected.","settings.avatarTooLarge":"The avatar is larger than 120 KB. Choose a smaller image.","settings.avatarRejected":"The avatar was rejected: {reason}","settings.avatarInvalidType":"Only PNG, JPEG, and WebP images are supported.","settings.avatarReadFailed":"Could not read the avatar. Choose the image again.","settings.instructions":"Identity instructions","settings.instructionsPlaceholder":"Describe this Bot's identity and responsibilities","settings.workDir":"Working directory","settings.workDirPlaceholder":"~/\u9E4F\u5B9D Bot/","settings.workDirRequired":"A working directory is required.","settings.pickDirectory":"Choose folder","settings.saveIdentity":"Save basic information","settings.saving":"Saving\u2026","settings.modelSection":"Model and preset","settings.model":"Model","settings.modelPlaceholder":"Select a model","settings.modelDefault":"Default","settings.modelLoading":"Loading models\u2026","settings.modelEmpty":"No models are available.","settings.effort":"Reasoning effort","settings.effortDefault":"Default","settings.preset":"Agent preset","settings.presetDefault":"Default (PengBao)","settings.presetBroken":"Unavailable: {reason}","settings.saveModel":"Save model and preset","settings.skillsSection":"Skills","settings.skillsFromBot":"Bot skills","settings.skillsFromAccount":"Account skills","settings.skillsBuiltIn":"Built-in and plugin skills","settings.skillNew":"New skill","settings.skillEdit":"Edit","settings.skillDelete":"Delete","settings.skillExport":"Export","settings.skillImport":"Import skill","settings.skillEnabled":"Enabled","settings.skillDisabled":"Disabled","settings.skillConsentTitle":"Template skills changed","settings.skillConsentConfirm":"Confirm and enable","settings.skillDeleteConfirm":'Delete skill "{name}"?',"settings.skillSaved":"Skills updated.","settings.skillSave":"Save","settings.skillCancel":"Cancel","settings.skillName":"Name","settings.skillDescription":"Description","settings.skillContent":"Content","settings.skillReadOnly":"Read-only","settings.skillImportInvalid":"Could not read this skill file. Choose a valid .json skill bundle.","settings.skillConsentHint":"These skills differ from the approved version and were disabled. Confirm to enable them again, or review them first.","settings.skillConsentSaved":"Skills confirmed and enabled.","settings.skillDriftLocked":"Confirm in the card above first","settings.skillNameInvalid":"Skill names must start with a lowercase letter or digit and contain only lowercase letters, digits, dots, underscores, and hyphens (max 64 characters).","settings.skillDescriptionInvalid":"Description must be a single line and cannot be empty.","settings.skillContentTooLarge":"Content must not exceed 64 KiB.","settings.noInlineSkills":"This Bot has no inline skills.","settings.templateUnavailable":"Could not read the template details. Retry later or relink the template.","settings.connectorsSection":"Connectors","settings.connectorsPhase2":"Connector credential management arrives in a later phase; only the declared credential names are shown here.","settings.connectorsEmpty":"This template declares no connectors.","settings.secretsLabel":"Credentials: {labels}","settings.docsLink":"Docs","settings.connectorsCatalog":"Connector catalog","settings.manifestTitle":"Template requirements","settings.manifestConnected":"Connected","settings.manifestDisconnected":"Not connected","settings.connectorNotInCatalog":"Connector not available","settings.connect":"Connect","settings.connecting":"Connecting\u2026","settings.connected":"Connected","settings.disconnect":"Disconnect","settings.retry":"Retry","settings.cancel":"Cancel","settings.loginOpened":"Browser opened. Waiting for sign-in to finish\u2026","settings.reopenLogin":"Reopen","settings.openVerification":"Open verification page","settings.deviceWaiting":"Finish sign-in in your browser and wait for it to complete\u2026","settings.reservedName":"pengbao_data is reserved and cannot be used for a custom connector.","settings.clientId":"Client ID","settings.clientSecret":"Client Secret","settings.redirectUri":"Redirect URI: {uri}","settings.readOnly":"Read-only for this Bot","settings.apiKey":"API Key","settings.apiKeyPlaceholder":"Paste API key","settings.apiKeySavedWith":"The key is sent only to the local Host and is not kept in this window.","settings.notRequired":"Not required","settings.needsClient":"Client ID required","settings.directClient":"Use your own OAuth client","settings.continueSignIn":"Continue sign-in","settings.codePaste":"Paste the callback address or code","settings.submitCode":"Submit","settings.customMcp":"Custom MCP","settings.customConnectors":"Custom connectors","settings.customName":"Name","settings.customMode":"Mode","settings.customModeRemote":"Remote URL","settings.customModeLocal":"Local command","settings.customUrl":"URL","settings.customCommand":"Command","settings.customArgs":"Arguments (space separated)","settings.customOauth":"Sign in with OAuth","settings.headers":"Headers","settings.env":"Environment variables","settings.add":"Add","settings.remove":"Remove","settings.removeConfirm":"Remove this connector?","settings.addPair":"Add pair","settings.keyPlaceholder":"Key","settings.valuePlaceholder":"Value","settings.customSubmit":"Add connector","settings.requestsTitle":"Bot requests","settings.requestConnect":"Connect","settings.requestDismiss":"Dismiss","settings.secretRequestTitle":"Secret request","settings.secretAllow":"Allow","settings.secretCancel":"Cancel","settings.secretPlaceholder":"Enter the secret (never shown)","settings.noConnectors":"No connectors are available.","settings.toolsCount":"{count} tools","settings.accountLabel":"Account: {account}","settings.invalidUrl":"Invalid address; only http/https is supported.","settings.state.off":"Not connected","settings.state.connecting":"Connecting","settings.state.ready":"Connected","settings.state.error":"Error","settings.state.needsSignIn":"Sign-in required","settings.state.needsClient":"Client ID required","settings.tasksSection":"Tasks","settings.tasksDefaultOff":"Off by default","settings.tasksEmpty":"This template has no example tasks.","settings.tasksDesktopOnly":"Scheduled tasks run only while the PengBao desktop app is running. They do not run after it closes, and timing restarts when you reopen it.","settings.templateTasksSection":"Example tasks","settings.templateTasksFallback":"Example tasks (off by default)","settings.templateTaskOff":"Off","settings.templateTaskActive":"Active","settings.templateTaskPaused":"Paused","settings.templateTaskMissing":"Missing","settings.templateTaskEnable":"Enable","settings.templateTaskDisable":"Disable","settings.templateTaskDelete":"Delete","settings.schedulesSection":"Scheduled tasks","settings.tasksNew":"New scheduled task","settings.taskTitle":"Title","settings.taskPrompt":"Instructions","settings.taskWhen":"Trigger","settings.taskWhenDaily":"Daily","settings.taskWhenWeekly":"Weekly","settings.taskWhenEvery":"Every","settings.taskWhenAt":"Once","settings.taskWeekdays":"Weekdays","settings.taskMinutes":"Interval (minutes)","settings.taskTime":"Time","settings.taskTimeZone":"Time zone","settings.taskCreate":"Create scheduled task","settings.taskPause":"Pause","settings.taskResume":"Resume","settings.taskDelete":"Delete","settings.taskDeleteConfirm":"Delete this scheduled task?","settings.taskUnavailable":"Scheduled tasks are unavailable.","settings.taskPending":"The scheduled tasks service is starting\u2026","settings.taskRestartRequired":"Restart DSH to enable scheduled tasks.","settings.taskEnableSchedules":"Enable the scheduled tasks service in DSH.","settings.taskEnable":"Enable scheduled tasks","settings.taskUnsupportedCron":"Not supported (cron)","settings.taskRestart":"Restart","settings.taskStateScheduled":"Scheduled","settings.taskStateOverdue":"Overdue","settings.taskStatePaused":"Paused","settings.taskStateFinished":"Finished","settings.taskTitleInvalid":"Title is required and must be at most 120 characters.","settings.taskPromptInvalid":"Instructions are required.","settings.taskWhenInvalid":"Enter a valid trigger time; a one-time task must be in the future.","settings.taskCreated":"Scheduled task created.","settings.taskNoSchedules":"No scheduled tasks yet.","settings.nextRunAt":"Next wake: {time}","settings.nextWakeDue":"Due now","schedule.title":"Scheduled tasks","schedule.sleepHint":"Scheduled tasks do not run while the computer is asleep or the app is closed; after resuming, only the most recent missed run is caught up.","schedule.state.scheduled":"Scheduled","schedule.state.overdue":"Overdue (runs at next opportunity)","schedule.state.paused":"Paused","schedule.state.finished":"Finished","schedule.state.unknown":"Unknown","schedule.pause":"Pause","schedule.resume":"Resume","schedule.error.time":"Enter a valid time (HH:MM).","schedule.error.weekdays":"Pick at least one day.","schedule.error.minutes":"Interval must be 1 to 10080 minutes.","schedule.error.at":"Pick a time in the future.","schedule.summary.daily":"Daily at {time}","schedule.summary.dailyNoTime":"Daily","schedule.summary.weekly":"Weekly on {days} at {time}","schedule.summary.weeklyNoTime":"Weekly on {days}","schedule.summary.weeklyNoDays":"Weekly at {time}","schedule.summary.weeklyNoDaysNoTime":"Weekly","schedule.summary.everyMinutes":"Every {n} minutes","schedule.summary.everySeconds":"Every {n} seconds","schedule.summary.interval":"Recurring","schedule.weekday.1":"Mon","schedule.weekday.2":"Tue","schedule.weekday.3":"Wed","schedule.weekday.4":"Thu","schedule.weekday.5":"Fri","schedule.weekday.6":"Sat","schedule.weekday.7":"Sun","settings.jobsSection":"Background jobs","settings.jobsEmpty":"No background jobs.","settings.jobViewOutput":"View output","settings.jobStop":"Stop","settings.jobStopConfirm":"Stop this background job?","settings.jobStatusRunning":"Running","settings.jobStatusCompleted":"Completed","settings.jobStatusKilled":"Killed","settings.jobStatusFailed":"Failed","settings.jobOutputLabel":"Job output","channels.title":"External channels","channels.manageHint":"External IM connections are managed in Settings \u2192 Connectors (Phase 2); this section only shows status and entry points","channels.statusConnected":"Connected","channels.statusConnecting":"Connecting\u2026","channels.statusDisconnected":"Not connected","channels.statusUnknown":"Unknown status","channels.disabled":"Disabled","settings.browserSection":"Browser","settings.browserReady":"Ready","settings.browserUnavailable":"Chrome / Edge / Chromium not detected","settings.browserFallback":"Interactive browser unavailable; read-only browser only.","settings.browserSourceConfig":"Configured path","settings.browserSourceSystem":"System browser","settings.browserSourcePlaywright":"Playwright","settings.browserEngine":"Active engine","settings.browserEngineReadonly":"Read-only browser","settings.browserInstallChrome":"Install Chrome or Edge, or enter the executable path below.","settings.browserSetPath":"The configured executable path does not exist; update the executable path below.","settings.browserExecutablePath":"Executable path","settings.browserExecutablePlaceholder":"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","settings.browserHeadless":"Run headless","settings.browserHeadlessDefault":"Use default","settings.browserHeadlessOn":"On","settings.browserHeadlessOff":"Off","settings.browserSave":"Save","settings.browserSaved":"Saved. Restart the desktop app to apply.","settings.browserRestartNow":"Restart now","settings.browserRestartFailed":"Restart failed; please restart the desktop app manually.","settings.browserIsolationNote":"Each Bot uses its own browser profile directory, so sign-in state is never shared; deleting a Bot cleans up its browser data.","settings.browserApprovalNote":"Publishing, uploading, downloading and deleting require your approval; payments are completed by you; when a sign-in or CAPTCHA appears, the Bot asks you to take over.","settings.browserHeadedNote":"On desktop systems the browser window is shown by default; on Linux without a graphical display it runs windowless by default.","settings.pluginsSection":"Plugins","settings.pluginsSharedNote":"Plugins are shared across all Bots in this account; per-Bot enablement arrives in a later phase.","settings.pluginsEmpty":"No plugins are installed yet.","settings.pluginVersion":"{name} v{version}","settings.pluginEnabled":"Enabled","settings.pluginDisabled":"Disabled","settings.sourceSection":"Source and updates","settings.selfBuilt":"This is a locally built Bot and is not linked to a market template.","settings.sharePublish":"Share / publish","settings.sourceEnterprise":"Enterprise source","settings.sourceTeam":"Team source","settings.sourceTeamWithName":"Team source \xB7 {team}","settings.publisher":"By {name}","settings.packageId":"Package ID: {id}","settings.currentVersion":"Current version: v{version}","settings.generation":"Generation: {hash}","settings.updateAvailable":"New version v{version} available","settings.update":"Update","settings.updating":"Updating\u2026","settings.rollback":"Roll back","settings.rollingBack":"Rolling back\u2026","settings.updatePreserveHint":"Updating only replaces template content and keeps memory, sessions, secrets, and user settings.","settings.rollbackHint":"Restores the previous template; memory, sessions, and secrets are kept.","settings.detach":"Unlink template","settings.detachBusy":"Unlinking\u2026","settings.detachConfirm":"Unlink this template? The local Bot and template snapshot are kept, but it will stop following market template updates.","settings.detachConfirmButton":"Confirm unlink","settings.detachDone":"The template is no longer linked.","settings.updateDone":"Updated to v{version}.","settings.rollbackDone":"Rolled back to v{version}.","settings.dangerSection":"Danger zone","settings.delete":"Delete Bot","settings.deleting":"Deleting\u2026","settings.deleteConfirm":'Delete "{name}"? This cannot be undone.',"settings.deleteConfirmButton":"Confirm delete","phone.title":"Phone access","phone.securityNote":"End-to-end encrypted; the relay only forwards ciphertext; not routed through {host}","phone.disabled":"Phone access is disabled.","phone.toggle":"Enable phone access","phone.toggleOn":"On","phone.toggleOff":"Off","phone.needRelay":"Enter a Relay server address first","phone.needRelayAdmin":"Have an administrator configure the default Relay","phone.authRequired":"Sign in again under Settings \u2192 Account before connecting a phone.","phone.status.online":"Online","phone.status.connecting":"Connecting","phone.status.offline":"Offline","phone.status.off":"Off","phone.status.unconfigured":"Not configured","phone.sectionMode":"Connection mode","phone.mode.relay":"Self-hosted Relay","phone.mode.tailscale":"Tailscale","phone.mode.ssh":"SSH tunnel","phone.relayUrl":"Relay server","phone.relayPlaceholder":"wss://\u2026/v1/link","phone.testConnection":"Test connection","phone.testOk":"ok","phone.testOkLatency":"ok \xB7 {ms}ms","phone.testFailed":"The connection test did not pass.","phone.tailscaleServe":"Forward through Tailscale Serve","phone.servePort":"Serve port","phone.publicUrl":"Public URL (optional)","phone.sshManaged":"Let PengBao manage the SSH tunnel","phone.sshTarget":"SSH target","phone.sshTargetPlaceholder":"user@server","phone.remotePort":"Remote port","phone.sectionPair":"Pair a phone","phone.showPair":"Show pairing QR code","phone.regeneratePair":"Generate a new QR code","phone.pairExpired":"QR code expired. Generate a new one.","phone.pairNeedOn":"Turn on phone access first","phone.pairNeedOnline":"Wait until the connection is online before pairing","phone.pairQrAlt":"Pairing QR code","phone.copyUri":"Copy pairing link","phone.copyBrowser":"Copy browser remote link","phone.openBrowser":"Open in browser","phone.browserHint":"The browser remote link opens the Relay /web/ page with the pairing code prefilled. Keep it private.","phone.copied":"Copied","phone.copyFailed":"Could not copy; select the link and copy it manually.","phone.cancelPair":"Cancel pairing","phone.sectionDevices":"Paired devices","phone.empty":"No phones are paired yet.","phone.unnamed":"Unnamed device","phone.connected":"Connected","phone.disconnected":"Offline","phone.revoking":"Revoking\u2026","phone.remove":"Remove","phone.removeConfirm":"Remove this device? It will be disconnected immediately.","phone.removeConfirmAction":"Confirm remove","phone.error.network":"Network request failed. Check the local service and network.","error.invalid":"The request is invalid. Please retry.","error.notFound":"The requested item was not found.","error.stale":"The content has changed. Please try again.","error.refused":"This action is not allowed.","error.consentRequired":"This action requires confirmation before it can continue.","error.readOnly":"This action cannot be performed while read-only.","error.desktopTooOld":"This Bot requires a newer version of Pengbao AI Desktop.","error.relogin":"Sign in to your Pengbao account again and retry.","error.forbidden":"You do not have permission to do this.","error.tooLarge":"The content is too large to upload.","error.unavailable":"The service is temporarily unavailable. Please retry later.","error.failed":"The operation did not complete. Please retry."}},Es={"bot/invalid":"error.invalid","bot/not-found":"error.notFound","bot/stale":"error.stale","bot/refused":"error.refused","bot/consent-required":"error.consentRequired","bot/read-only":"error.readOnly","bot/desktop-too-old":"error.desktopTooOld"},Ds={401:"error.relogin",403:"error.forbidden",404:"error.notFound",413:"error.tooLarge",502:"error.unavailable",503:"error.unavailable"};function xr(e,t){return t==null?e:e.replace(/\{([a-zA-Z0-9_]+)\}/g,(s,o)=>{if(!Object.prototype.hasOwnProperty.call(t,o))return s;let r=t[o];return r==null?s:String(r)})}function He(e,t,s){let o=/^zh/i.test(String(e??""))?"zh":"en",r=ct[o]??ct.en,i=typeof r[t]=="string"?r[t]:typeof ct.en[t]=="string"?ct.en[t]:t;return xr(i,s)}function zt(e,t){return typeof e=="function"?e(t):He("en",t)}function Ue(e,t){if(t!==null&&typeof t=="object"){let s=typeof t.code=="string"?t.code:void 0;if(s!==void 0&&Object.prototype.hasOwnProperty.call(Es,s))return zt(e,Es[s]);if(t.name!=="BotRpcError"&&typeof t.status=="number"){let o=t.status;if(o===409)return(typeof t.serverError=="string"&&t.serverError.trim()!==""?t.serverError:typeof t.error=="string"&&t.error.trim()!==""?t.error:typeof t.message=="string"&&t.message.trim()!==""?t.message:"")||zt(e,"error.failed");if(Object.prototype.hasOwnProperty.call(Ds,o))return zt(e,Ds[o])}}return zt(e,"error.failed")}function ee(e){return typeof e=="string"&&e!==""?e:void 0}function Ps(e){if(typeof e=="string")return e===""?void 0:e;if(e!==null&&typeof e=="object"&&typeof e.botId=="string"&&e.botId!=="")return e.botId}function Ws(e){let t=[],s=ee(e?.sessionId);if(s!==void 0&&t.push(s),Array.isArray(e?.parts)){for(let o of e.parts)if(typeof o=="string"&&o!=="")t.push(o);else if(o!==null&&typeof o=="object"){let r=ee(o.sessionId);r!==void 0&&t.push(r)}}return t}function ts({bots:e=[],mappings:t={}}={}){let s=new Map;if(t instanceof Map)for(let[o,r]of t){let i=ee(o),a=Ps(r);i!==void 0&&a!==void 0&&s.set(i,a)}else if(t!==null&&typeof t=="object")for(let[o,r]of Object.entries(t)){let i=ee(o),a=Ps(r);i!==void 0&&a!==void 0&&s.set(i,a)}for(let o of Array.isArray(e)?e:[]){let r=ee(o?.id);if(r!==void 0)for(let i of Ws(o))s.set(i,r)}return{map:s,botOf(o){return typeof o=="string"?s.get(o):void 0},isBotSession(o){return typeof o=="string"&&s.has(o)}}}function Gs(e,t,s){if(Array.isArray(s)&&s.some(r=>r!==null&&typeof r=="object"&&r.botId===e))return{status:"approval"};let o=t!==null&&typeof t=="object"&&t.bots!==null&&typeof t.bots=="object"?t.bots[e]:void 0;if(o!=null){let r={status:"running"};return typeof o.tool=="string"&&o.tool!==""&&(r.tool=o.tool),typeof o.said=="string"&&o.said!==""&&(r.said=o.said),r}return{status:"idle"}}var Ms=/(?:\s*\(recommended\)|\s*[（(]推荐[）)])\s*$/iu;function Ls(e){let t=Array.isArray(e)?e:[],s=[];for(let o of t){let r=typeof o=="string"?o:o!==null&&typeof o=="object"&&typeof o.label=="string"?o.label:"",i=r.trim();if(i==="")continue;let a=o!==null&&typeof o=="object"&&o.recommended===!0;if(Ms.test(i)&&(a=!0,i=i.replace(Ms,"").trim()),i==="")continue;let d=o!==null&&typeof o=="object"&&typeof o.description=="string"&&o.description.trim()!==""?o.description.trim():void 0,c=o!==null&&typeof o=="object"&&typeof o.rawLabel=="string"&&o.rawLabel!==""?o.rawLabel:r,g=c===i?void 0:c;s.push({label:i,...g===void 0?{}:{rawLabel:g},...d===void 0?{}:{description:d},recommended:a})}return s.map((o,r)=>({option:o,index:r})).sort((o,r)=>Number(r.option.recommended)-Number(o.option.recommended)||o.index-r.index).map(o=>o.option)}function Sr(e){if(e===null||typeof e!="object"||Array.isArray(e))return{questions:[]};if(Array.isArray(e.questions)&&e.questions.length>0){let o=[];return e.questions.forEach((r,i)=>{if(r===null||typeof r!="object"||Array.isArray(r))return;let a=ee(r.id)??ee(e.id)??`question-${i+1}`,d=r.multiSelect!==void 0?r.multiSelect===!0:e.multiSelect===!0;o.push({id:a,header:typeof r.header=="string"?r.header.trim():typeof e.header=="string"?e.header.trim():"",question:typeof r.question=="string"?r.question:typeof r.title=="string"?r.title:"",options:Ls(r.options??e.options),multiSelect:d})}),{questions:o}}let t=ee(e.id);return t!==void 0||typeof e.question=="string"||typeof e.title=="string"||Array.isArray(e.options)?{questions:[{id:t??"question",header:typeof e.header=="string"?e.header.trim():"",question:typeof e.question=="string"?e.question:typeof e.title=="string"?e.title:"",options:Ls(e.options),multiSelect:e.multiSelect===!0}]}:{questions:[]}}function es(e,t){return Array.isArray(e)?e.map((s,o)=>[s!==null&&typeof s=="object"?ee(s.sessionId)??ee(s.botId)??`${t}-${o}`:`${t}-${o}`,s]):e!==null&&typeof e=="object"?Object.entries(e):[]}function Vs(e){if(e===null||typeof e!="object"||Array.isArray(e))return Array.isArray(e)?e:[];let t=[];if(e.groups!==null&&typeof e.groups=="object"&&!Array.isArray(e.groups))for(let s of Object.values(e.groups))Array.isArray(s)&&t.push(...s);return Array.isArray(e.items)&&t.push(...e.items),t}var Cr=new Set(["approval","question","view","connector","secret"]),Os=new Set(["paused","finished","deleted","disabled","cancelled","canceled","completed","expired","done"]),js=160;function pt(e,t=""){if(typeof e!="string")return t;let s=e.trim();return s===""?t:s.length>js?`${s.slice(0,js-1)}\u2026`:s}function Fs(e){if(e==null||typeof e!="object")return null;let t=e.bots;return t!==null&&typeof t=="object"&&!Array.isArray(t)&&("value"in t||"status"in t)?t.value!==null&&typeof t.value=="object"?t.value:null:e}function zs(e){return e===null||typeof e!="object"?null:e.inbox!==void 0&&e.inbox!==null?e.inbox:e.live?.inbox??null}function _s(e){let t=[];if(Array.isArray(e)){for(let s of e)t.push([void 0,s]);return t}if(e!==null&&typeof e=="object")for(let[s,o]of Object.entries(e))if(Array.isArray(o))for(let r of o)t.push([s,r]);else o!==null&&typeof o=="object"&&t.push([s,o]);return t}function Ys(e){return e!==null&&typeof e=="object"&&(e.status==="pending"||e.answerPending===!0)}function Hs(e){let t=new Set;for(let[,s]of _s(e)){if(!Ys(s))continue;let o=ee(s.id);o!==void 0&&t.add(o)}return t}function qs(e){let t=new Set;for(let[,s]of es(e,"card")){if(s===null||typeof s!="object"||Array.isArray(s))continue;let o=ee(s.id);o!==void 0&&t.add(o)}return t}function $s(e){if(e===null||typeof e!="object")return;let t=ee(e.id);if(t!==void 0)return t;let s=ee(e.kind),o=ee(e.ref);if(s!==void 0&&o!==void 0)return`${s}:${o}`}function Tr(e){let t=new Set;for(let s of Vs(e)){let o=$s(s);o!==void 0&&t.add(o)}return t}function Ar(e){return Array.isArray(e)?e:e!==null&&typeof e=="object"&&Array.isArray(e.tasks)?e.tasks:[]}function Nr(e){if(e===null||typeof e!="object"||e.enabled===!1||e.active===!1)return!1;let t=typeof e.state=="string"?e.state.trim().toLowerCase():void 0;if(t!==void 0&&Os.has(t))return!1;let s=typeof e.status=="string"?e.status.trim().toLowerCase():void 0;return!(s!==void 0&&Os.has(s))}function Ir(e,t){let s=new Set;for(let o of Ar(e)){if(!Nr(o))continue;let r=ee(o.sessionId),i=ee(o.botId)??ee(o.target)??(r===void 0?void 0:t.botOf(r));i!==void 0&&s.add(i)}return s}function Er(e,t){let s=new Set,o=new Set,r=(d,c)=>{let g=ee(d),B=ee(c);g!==void 0&&s.add(g),B!==void 0&&o.add(B)},i=t instanceof Set?[...t]:Array.isArray(t)?t:[];for(let d of i){if(typeof d=="string"){r(d,d);continue}d!==null&&typeof d=="object"&&r(d.botId??d.bot??d.target,d.sessionId)}let a=[e?.live?.notices,e?.notices,e?.work?.notices];for(let d of a)if(Array.isArray(d))for(let c of d){if(c===null||typeof c!="object")continue;let g=c.source;ee(g!==null&&typeof g=="object"?g.kind:g)!=="schedule"&&c.kind!=="schedule"&&c.type!=="schedule"||r(c.botId??c.bot??c.target,c.sessionId)}return{botIds:s,sessionIds:o}}function Us(e,t,s={}){let{bots:o,schedules:r,scheduleDeliveries:i}=s??{},a=Fs(t);if(a===null)return{added:[],completed:[]};let d=Fs(e)??{},c=Array.isArray(o)?o:Array.isArray(a.bots)?a.bots:[],g=new Map;for(let h of c){if(h===null||typeof h!="object")continue;let S=ee(h.id);S!==void 0&&g.set(S,h)}let B=ts({bots:c}),p=h=>{let S=g.get(h),Y=S!==null&&typeof S=="object"&&typeof S.name=="string"?S.name.trim():"";return Y!==""?Y:h||""},M=(h,S)=>ee(S)??(h!==void 0?B.botOf(h):void 0)??"",O=Array.isArray(d.work?.approvals)?d.work.approvals:[],T=new Set;for(let h of O){if(h===null||typeof h!="object")continue;let S=ee(h.id);S!==void 0&&T.add(S)}let _=qs(d.questions),n=qs(d.views),j=Hs(d.connectorRequests),W=Hs(d.secretRequests),q=Tr(zs(d)),v=[],F=new Set,H=h=>{h.key===""||F.has(h.key)||(F.add(h.key),v.push(h))},U=Array.isArray(a.work?.approvals)?a.work.approvals:[];for(let h of U){if(h===null||typeof h!="object")continue;let S=ee(h.id);if(S===void 0||T.has(S))continue;let Y=ee(h.sessionId),J=M(Y,h.botId),X=pt(h.tool),x=pt(h.reason);H({key:`approval:${S}`,kind:"approval",botId:J,...Y===void 0?{}:{sessionId:Y},titleKey:"notify.approvalTitle",bodyKey:"notify.approvalBody",params:{bot:p(J),tool:X!==""?X:x!==""?x:S}})}let G=Array.isArray(a.questions);for(let[h,S]of es(a.questions,"question")){if(S===null||typeof S!="object"||Array.isArray(S))continue;let Y=ee(S.id);if(Y===void 0||_.has(Y))continue;let J=ee(S.sessionId)??(G?void 0:ee(h)),X=M(J,S.botId),x=Sr(S).questions,le=pt(x[0]?.question||S.question||S.title,Y);H({key:`question:${Y}`,kind:"question",botId:X,...J===void 0?{}:{sessionId:J},titleKey:"notify.questionTitle",bodyKey:"notify.questionBody",params:{bot:p(X),question:le}})}let be=Array.isArray(a.views);for(let[h,S]of es(a.views,"view")){if(S===null||typeof S!="object"||Array.isArray(S))continue;let Y=ee(S.id);if(Y===void 0||n.has(Y))continue;let J=ee(S.sessionId)??(be?void 0:ee(h)),X=M(J,S.botId),x=pt(S.title,Y);H({key:`view:${Y}`,kind:"view",botId:X,...J===void 0?{}:{sessionId:J},titleKey:"notify.requestTitle",bodyKey:"notify.requestBody",params:{bot:p(X),name:x}})}let K=(h,S,Y)=>{for(let[J,X]of _s(h)){if(!Ys(X))continue;let x=ee(X.id);if(x===void 0||Y.has(x))continue;let le=ee(X.sessionId),Ie=ee(J)??ee(X.botId)??(le===void 0?void 0:B.botOf(le))??"",w=pt(X.name||X.connectorId||X.title,x);H({key:`${S}:${x}`,kind:S,botId:Ie,...le===void 0?{}:{sessionId:le},titleKey:"notify.requestTitle",bodyKey:"notify.requestBody",params:{bot:p(Ie),name:w}})}};K(a.connectorRequests,"connector",j),K(a.secretRequests,"secret",W);let ie=new Set;for(let h of Vs(zs(a))){let S=$s(h);if(S===void 0||q.has(S)||ie.has(S))continue;ie.add(S);let Y=ee(h.kind);if(Y===void 0||Cr.has(Y))continue;let J=ee(h.sessionId),X=M(J,h.botId),x=pt(h.text||h.name||h.connectorId||Y,S);H({key:S,kind:Y,botId:X,...J===void 0?{}:{sessionId:J},titleKey:"notify.requestTitle",bodyKey:"notify.requestBody",params:{bot:p(X),name:x}})}let te=[],pe=d.work?.bots,ke=a.work?.bots,C=pe!==null&&typeof pe=="object"&&!Array.isArray(pe)?pe:{},k=ke!==null&&typeof ke=="object"&&!Array.isArray(ke)?ke:{},Q=r!==void 0?r:a.schedules??a.live?.schedules??d.schedules??d.live?.schedules,$=Ir(Q,B),V=Er(a,i),E=(h,S)=>V.botIds.has(h)||$.has(h)?!0:V.sessionIds.size===0?!1:Ws(S).some(Y=>V.sessionIds.has(Y)),se=new Set(v.map(h=>h.botId).filter(h=>h!==""));for(let[h,S]of Object.entries(C)){if(ee(h)===void 0||S==null||k[h]!==void 0&&k[h]!==null||se.has(h))continue;let Y=g.get(h),J=ee(Y?.sessionId),X=E(h,Y),x=X?"schedule":"completed",le=`${x}:${h}`;F.has(le)||(F.add(le),te.push({key:le,kind:x,botId:h,...J===void 0?{}:{sessionId:J},titleKey:X?"notify.scheduleTitle":"notify.completedTitle",bodyKey:X?"notify.scheduleBody":"notify.completedBody",params:{bot:p(h)}}))}return{added:v,completed:te}}function Ht(e){return e instanceof Error&&e.message!==""?e.message:typeof e=="string"&&e!==""?e:e!==null&&typeof e=="object"&&typeof e.message=="string"&&e.message!==""?e.message:""}function ss(e){let t={errorStatus:0};return e!==null&&typeof e=="object"&&(typeof e.status=="number"&&Number.isFinite(e.status)&&e.status>=0&&(t.errorStatus=e.status),typeof e.code=="string"&&e.code.trim()!==""&&(t.errorCode=e.code.trim())),t}function os(e){try{let t=e?.status?.();return typeof t=="string"?t:"idle"}catch{return"idle"}}function Dr(e){return{bots:{status:"idle",value:null},catalog:{status:"idle",entries:[],categories:[],stale:!1},desktop:{status:"idle",sessions:{},onboarding:{guideSeen:!1},bindings:{},templates:[]},feedStatus:os(e),works:{status:"idle",items:[],calls:[],waiting:[]}}}function Pr(e){try{return JSON.stringify(e??{})}catch{return"{}"}}function Ks({runtime:e,feed:t,api:s,sessions:o,notifier:r,now:i=()=>Date.now()}={}){let a=Dr(t),d=new Set,c=!1,g=null,B=0,p=0,M=0,O=0,T=!1,_=new Map,n=new Set;function j(f,b){if(!(r==null||typeof r.notifySnapshot!="function")&&!T){T=!0;try{r.notifySnapshot(f,b,{bots:b?.bots?.value?.bots})}catch{}finally{T=!1}}}function W(f){if(f===a)return;let b=a;a=f,j(b,f);for(let L of[...d])try{L()}catch{}}function q(f){W(typeof f=="function"?f(a):f)}async function v(){let f=++B;q(b=>{let{error:L,errorStatus:fe,errorCode:qe,statusCode:Ee,...xe}=b.bots;return{...b,bots:{...xe,status:"loading"}}});try{let b=await e.state({avatars:"ref"});return f!==B||(q(L=>({...L,bots:{status:"ready",value:b}})),typeof e.works=="function"&&await F()),b}catch(b){if(f!==B)return;q(L=>({...L,bots:{...L.bots,status:"error",error:Ht(b),...ss(b)}}));return}}function F(f={}){let b=Pr(f),L=_.get(b);if(L)return L;let fe=++O,Ee=(async()=>{q(xe=>{let{error:we,errorStatus:Ne,errorCode:oe,statusCode:De,...Oe}=xe.works;return{...xe,works:{...Oe,status:"loading"}}});try{let xe=await e.works(f);if(fe!==O)return xe;let we=xe!==null&&typeof xe=="object"?xe:{};return q(Ne=>({...Ne,works:{status:"ready",items:Array.isArray(we.works)?we.works:[],calls:Array.isArray(we.calls)?we.calls:[],waiting:Array.isArray(we.waits)?we.waits:[]}})),xe}catch(xe){if(fe!==O)return;q(we=>({...we,works:{...we.works,status:"error",error:Ht(xe),...ss(xe)}}));return}})().finally(()=>{_.get(b)===Ee&&_.delete(b)});return _.set(b,Ee),Ee}async function H(){await Promise.allSettled([v(),F()])}async function U(f={}){let b=++p;q(L=>{let{error:fe,errorStatus:qe,errorCode:Ee,statusCode:xe,...we}=L.catalog;return{...L,catalog:{...we,status:"loading"}}});try{let L=await s.catalog({force:f?.force===!0,cache:f?.cache===!0});if(b!==p)return L;let fe=L!==null&&typeof L=="object"?L.catalog:null;return q(qe=>({...qe,catalog:{status:"ready",entries:Array.isArray(fe?.bots)?fe.bots:[],categories:Array.isArray(fe?.categories)?fe.categories:[],stale:L?.stale===!0}})),L}catch(L){if(b!==p)return;q(fe=>({...fe,catalog:{...fe.catalog,status:"error",error:Ht(L),...ss(L)}}));return}}async function G(){let f=++M;q(we=>{let{error:Ne,...oe}=we.desktop;return{...we,desktop:{...oe,status:"loading"}}});let b=await Promise.allSettled([s.sessions(),s.onboarding(),s.bindings(),s.templates()]);if(f!==M)return;let[L,fe,qe,Ee]=b,xe=b.filter(we=>we.status==="rejected");q(we=>{let Ne={...we.desktop,status:xe.length>0?"error":"ready"};if(delete Ne.error,xe.length>0&&(Ne.error=Ht(xe[0].reason)),L.status==="fulfilled"){let oe=L.value?.sessions;oe!==null&&typeof oe=="object"&&!Array.isArray(oe)&&(Ne.sessions=oe)}if(fe.status==="fulfilled"){let oe=fe.value,De=typeof oe?.guideSeen=="boolean"?oe.guideSeen:typeof oe=="boolean"?oe:void 0;De!==void 0&&(Ne.onboarding={...we.desktop.onboarding,guideSeen:De})}if(qe.status==="fulfilled"){let oe=qe.value?.bindings;oe!==null&&typeof oe=="object"&&!Array.isArray(oe)&&(Ne.bindings=oe)}if(Ee.status==="fulfilled"){let oe=Ee.value?.templates??Ee.value;Array.isArray(oe)&&(Ne.templates=oe)}return{...we,desktop:Ne}})}async function be(){await Promise.allSettled([v(),G(),U()])}function K(f){let b=f?.sessions;b===null||typeof b!="object"||Array.isArray(b)||q(L=>({...L,desktop:{...L.desktop,sessions:b}}))}async function ie(f){let b=await s.assignSession(f);return K(b),b}async function te(f){let b=await s.removeSessions(f);return K(b),b}async function pe(f){let b=await s.pruneSessions(f);return K(b),b}async function ke(f){let b=await s.setGuideSeen(f),L=typeof b?.guideSeen=="boolean"?b.guideSeen:!!f;return q(fe=>({...fe,desktop:{...fe.desktop,onboarding:{...fe.desktop.onboarding,guideSeen:L}}})),b}function C(f){let b=f?.bindings;b===null||typeof b!="object"||Array.isArray(b)||q(L=>({...L,desktop:{...L.desktop,bindings:b}}))}async function k(f,b){let L=await s.bindBot(f,b);return C(L),L}async function Q(f){let b=await s.unbindBot(f);return C(b),b}async function $(f){let b=await e.answerApproval(f);return await H(),b}async function V(f){let b=await e.answerQuestion(f);return await H(),b}async function E(f){let b=await e.answerView(f);return await H(),b}async function se(f){let b=await e.cancelWork(f);return await H(),b}async function h(f){let b=await e.resumeWork(f);return await H(),b}async function S(f){let b=await e.abandonWork(f);return await H(),b}async function Y(f){let b=await e.dismissBlocked(f);return await H(),b}async function J(f){let b=await e.resumeRoomPause(f);return await H(),b}function X(f,b){for(let L of[...n])try{L(f,b)}catch{}}function x(f){return typeof f!="function"?()=>{}:(n.add(f),()=>{n.delete(f)})}function le(f,b){X(f,b),f!=="hello"&&c&&(g!==null&&clearTimeout(g),g=setTimeout(()=>{g=null,c&&v()},150))}function Ie(f){typeof f!="string"||f===""||q(b=>b.feedStatus===f?b:{...b,feedStatus:f})}async function w(){if(!c){c=!0;try{t?.start?.()}catch{}q(f=>({...f,feedStatus:os(t)})),await Promise.allSettled([v(),G(),U()])}}function D(){c=!1,g!==null&&(clearTimeout(g),g=null),n.clear();try{t?.stop?.()}catch{}q(f=>({...f,feedStatus:os(t)}))}return typeof t?.setHandlers=="function"&&t.setHandlers({onEvent:(f,b)=>{if(r!=null&&typeof r.noteFeedEvent=="function")try{r.noteFeedEvent(f,b)}catch{}le(f,b)},onStatus:f=>{Ie(f)},refresh:()=>{v()}}),{getSnapshot(){return a},subscribe(f){return typeof f!="function"?()=>{}:(d.add(f),()=>{d.delete(f)})},start:w,stop:D,refreshAll:be,refreshBots:v,refreshWorks:F,refreshCatalog:U,refreshDesktop:G,assignSession:ie,removeSessions:te,pruneMappings:pe,setGuideSeen:ke,bindBot:k,unbindBot:Q,answerApproval:$,answerQuestion:V,answerView:E,cancelWork:se,resumeWork:h,abandonWork:S,dismissBlocked:Y,resumeRoomPause:J,onFeedEvent:x,handleFeedEvent:le,setFeedStatus:Ie,botSessionMap(){let f=a.bots.value?.bots;return ts({bots:Array.isArray(f)?f:[],mappings:a.desktop.sessions})},botStatus(f){let b=a.bots.value?.work??{},L=Array.isArray(b.approvals)?b.approvals:[];return Gs(f,b,L)}}}var Mr="pengbao.bot.notify",Lr=new Set(["group","done","message"]),Ct=Object.freeze({enabled:!0,includeUpdates:!0}),Rs=180;function Or(e){let t=e!==null&&typeof e=="object"&&!Array.isArray(e)?e:{};return{enabled:typeof t.enabled=="boolean"?t.enabled:Ct.enabled,includeUpdates:typeof t.includeUpdates=="boolean"?t.includeUpdates:Ct.includeUpdates}}function ns(e){if(e==null||typeof e.getItem!="function")return{...Ct};try{let t=e.getItem(Mr);return typeof t!="string"||t.trim()===""?{...Ct}:Or(JSON.parse(t))}catch{return{...Ct}}}function jr(e){let t=e!==null&&typeof e=="object"?e.kind:void 0;return Lr.has(t)?"update":"urgent"}function rs(e,t,s){if(e===null||typeof e!="object")return;let o=e[t];if(Array.isArray(o))return o.find(r=>r!==null&&typeof r=="object"&&r.id===s);if(o!==null&&typeof o=="object"&&Object.prototype.hasOwnProperty.call(o,s))return o[s]}function Zs(e,t={}){if(e===null||typeof e!="object")return null;let s=typeof e.roomId=="string"&&e.roomId!==""?e.roomId:"";if(s!==""&&rs(t,"rooms",s)!==void 0)return{kind:"room",roomId:s};let o=typeof e.botId=="string"&&e.botId!==""?e.botId:"";return o!==""&&rs(t,"bots",o)!==void 0?{kind:"bot",botId:o}:null}function Fr(e,t){let s=[];t!==null&&typeof t=="object"&&s.push(t,t.value,t.data),e!==null&&typeof e=="object"&&s.push(e,e.value,e.data);for(let o of s)if(!(o===null||typeof o!="object")){if(typeof o.boot=="string"&&o.boot!=="")return o.boot;if(typeof o.boot=="number"&&Number.isFinite(o.boot))return String(o.boot)}}function zr(e){if(typeof e=="string")return e;if(e!==null&&typeof e=="object"){if(typeof e.event=="string")return e.event;if(typeof e.type=="string")return e.type}return""}function Hr(e,t,s){let o=typeof e.title=="string"?e.title.trim():"",r=typeof e.name=="string"?e.name.trim():"",i="";if(o!==""&&r!==""&&o!==r?i=`${o} \xB7 ${r}`:i=o||r,i===""){let c=Zs(e,t),g=c===null?void 0:rs(t,c.kind==="room"?"rooms":"bots",c.kind==="room"?c.roomId:c.botId);g!==void 0&&typeof g.name=="string"&&g.name.trim()!==""&&(i=g.name.trim())}if(i!=="")return i;let d=`notify.title.${typeof e.kind=="string"&&e.kind!==""?e.kind:"alert"}`;if(typeof s=="function")try{let c=s(d);if(typeof c=="string"&&c.trim()!=="")return c}catch{}return d}function qr(e){let t=typeof e.text=="string"?e.text:"";return t.length>Rs?t.slice(0,Rs):t}function Qs({notify:e,prefsStorage:t,t:s,getState:o,onOpenTarget:r,now:i=()=>Date.now(),visibility:a=()=>typeof document<"u"&&document.visibilityState==="hidden"}={}){let d,c=0,g=new Set;function B(){try{let O=typeof o=="function"?o():{};return O!==null&&typeof O=="object"?O:{}}catch{return{}}}function p(){try{let O=typeof a=="function"?a():!1;return typeof O=="string"?O==="hidden":O===!0}catch{return!1}}function M(O,T){let _=T;_===void 0&&O!==null&&typeof O=="object"&&(_=O.data);let n=zr(O);if(n==="hello"){let G=Fr(O,_);return G!==void 0&&G!==d&&(d=G,g.clear(),c=0),!1}if(n!=="notice"||_===null||typeof _!="object")return!1;let j=_.seq;if(typeof j!="number"||!Number.isInteger(j)||j<=0||g.has(j))return!1;g.add(j),j>c&&(c=j);let W=ns(t);if(W.enabled===!1||jr(_)==="update"&&(W.includeUpdates===!1||!p()||_.botId===void 0&&_.roomId===void 0))return!1;let v=B(),F=Hr(_,v,s),H=qr(_),U=()=>{try{typeof r=="function"&&r(Zs(_,B()))}catch{}};if(typeof e!="function")return!1;try{return e({title:F,body:H,tag:`pengbao-bot-notice-${j}`,onClick:U}),!0}catch{return!1}}return{handle:M}}var Js=600*1e3,Wr=600*1e3,Gr=500;function Xs(e){if(typeof e=="string"&&e.trim()!=="")return e.trim();if(e===null||typeof e!="object")return"";try{if(typeof e.getSnapshot=="function"){let t=e.getSnapshot(),s=Xs(t);if(s!=="")return s}}catch{}return typeof e.active=="string"&&e.active.trim()!==""?e.active.trim():""}function Vr(e,t){if(t===null||typeof t!="object")return null;if(e==="message"){let s=t.item,o=s?.source,r=o!==null&&typeof o=="object"?o.kind:o,i=t.source,a=i!==null&&typeof i=="object"?i.kind:i;return r==="schedule"||a==="schedule"||s?.role==="schedule"||typeof s?.text=="string"&&s.text.startsWith("[Scheduled reminder]")?{botId:typeof t.botId=="string"&&t.botId!==""?t.botId:void 0,sessionId:typeof t.sessionId=="string"&&t.sessionId!==""?t.sessionId:void 0}:null}if(e==="notice"||e==="live"){let s=Array.isArray(t)?t:Array.isArray(t.notices)?t.notices:[t];for(let o of s){if(o===null||typeof o!="object")continue;let r=o.source;if(!((r!==null&&typeof r=="object"?r.kind:r)!=="schedule"&&o.kind!=="schedule"&&o.type!=="schedule"))return{botId:typeof o.botId=="string"&&o.botId!==""?o.botId:typeof o.bot=="string"&&o.bot!==""?o.bot:void 0,sessionId:typeof o.sessionId=="string"&&o.sessionId!==""?o.sessionId:void 0}}}return null}function eo(e={}){let t=e!==null&&typeof e=="object"?e:{},s=t.windowRef??t.window??globalThis.window,o=t.docRef??t.document??globalThis.document,r=typeof t.now=="function"?t.now:Date.now,i=typeof t.notify=="function",a=i?t.notify:(C,k)=>new s.Notification(C,k),d=typeof t.onOpen=="function"?t.onOpen:void 0,c=t.feedNotices===!0,g=new Map,B=new Set,p=new Map,M,O=!1;function T(){try{let C=r();return typeof C=="number"&&Number.isFinite(C)?C:Date.now()}catch{return Date.now()}}function _(C){for(let[k,Q]of g)C-Q>=Js&&g.delete(k);for(;g.size>Gr;){let k=g.keys().next().value;if(k===void 0)break;g.delete(k)}}function n(C){for(let[k,Q]of p)C-Q.at>=Wr&&p.delete(k)}function j(C,k){return k.botId!==""&&(C.botId===k.botId||C.sessionId===k.botId)||k.sessionId!==void 0&&(C.sessionId===k.sessionId||C.botId===k.sessionId)}function W(C,k,Q){if(C.botId!==void 0&&k.has(C.botId))return!0;if(C.sessionId===void 0)return!1;if(k.has(C.sessionId))return!0;for(let $ of Q){if($===null||typeof $!="object")continue;let V=typeof $.sessionId=="string"?$.sessionId:void 0,E=Array.isArray($.parts)?$.parts:[];if((V===C.sessionId||E.some(h=>h===C.sessionId||h?.sessionId===C.sessionId))&&typeof $.id=="string"&&k.has($.id))return!0}return!1}function q(){let C=[];for(let k of p.values())C.push({...k.botId===void 0?{}:{botId:k.botId},...k.sessionId===void 0?{}:{sessionId:k.sessionId}});return C}function v(){let C="";try{C=Xs(typeof t.locale=="function"?t.locale():t.locale)}catch{C=""}if(C!=="")return C;try{let k=o?.documentElement?.lang;if(typeof k=="string"&&k.trim()!=="")return k.trim()}catch{}try{let k=s?.navigator?.language??globalThis.navigator?.language;if(typeof k=="string"&&k.trim()!=="")return k.trim()}catch{}return"en"}function F(C,k){if(typeof C!="string"||C==="")return"";if(typeof t.t=="function")try{let Q=t.t(C,k);if(typeof Q=="string"&&Q!==""&&Q!==C)return Q}catch{}return He(v(),C,k)}function H(){if(i)return!0;if(typeof s?.Notification!="function")return!1;let C=s.Notification.permission;return!(typeof C=="string"&&C!==""&&C!=="granted")}function U(C,k,Q){if(Array.isArray(Q))return Q;if(typeof Q=="function")try{let $=Q();if(Array.isArray($))return $}catch{}if(Array.isArray(C?.bots?.value?.bots))return C.bots.value.bots;if(Array.isArray(k?.bots))return k.bots;if(Array.isArray(t.bots))return t.bots;if(typeof t.bots=="function")try{let $=t.bots();if(Array.isArray($))return $}catch{}return[]}function G(){let C=M!==void 0?M:t.schedules;if(typeof C=="function")try{return C()}catch{return}return C}function be(C,k,Q){if(C===null||typeof C!="object")return;let $=typeof k.sessionId=="string"&&k.sessionId!==""?k.sessionId:void 0;if($===void 0){for(let E of Q)if(!(E===null||typeof E!="object"||E.id!==k.botId)){typeof E.sessionId=="string"&&E.sessionId!==""&&($=E.sessionId);break}}let V=()=>{if(d!==void 0)try{d({botId:k.botId,sessionId:$})}catch{}};try{C.onclick=V}catch{}B.add(C)}function K(C,k){if(O)return!1;let Q=Vr(C,k);if(Q===null)return!1;let $=Q.botId??Q.sessionId;return $===void 0?!1:(p.set($,{...Q,at:T(),sawRunning:!1}),!0)}function ie(){if(t.prefsStorage!==void 0)return t.prefsStorage;try{return globalThis.localStorage}catch{return}}function te(C,k,Q={}){if(O)return{added:[],completed:[]};let $=T();_($),n($);let V=ns(ie()),E=k!==null&&typeof k=="object"&&k.bots&&typeof k.bots=="object"&&!Array.isArray(k.bots)?k.bots.value??null:k,se=U(k,E&&typeof E=="object"?E:null,Q?.bots),h=Us(C,k,{bots:se,schedules:G(),scheduleDeliveries:q()}),S=E!==null&&typeof E=="object"&&E.work&&typeof E.work=="object"?E.work.bots:void 0,Y=new Set(S!==null&&typeof S=="object"&&!Array.isArray(S)?Object.keys(S):[]),J=[...h.added,...h.completed];for(let[w,D]of p){if(J.some(f=>j(D,f))){p.delete(w);continue}if(W(D,Y,se)){D.sawRunning=!0;continue}D.sawRunning===!0&&p.delete(w)}if(V.enabled===!1)return h;let X=Q?.feedStatus??(k!==null&&typeof k=="object"?k.feedStatus:void 0),le=c&&X==="streaming"?h.completed:J,Ie=o?.hidden===!0;for(let w of le){let D=g.get(w.key);if(!(D!==void 0&&$-D<Js)&&(g.set(w.key,$),!(!Ie||!H())))try{let f=F(w.titleKey,w.params),b=w.bodyKey?F(w.bodyKey,w.params):"",L=a(f,{body:b,tag:w.key});be(L,w,se)}catch{}}return h}function pe(C){M=C}function ke(){if(!O){O=!0;for(let C of[...B]){try{C.onclick=null}catch{}try{typeof C.close=="function"&&C.close()}catch{}}B.clear(),g.clear(),p.clear()}}return{notifySnapshot:te,noteFeedEvent:K,setSchedules:pe,dispose:ke}}var to="dsh-bots-style",so=`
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
.dshBotsGroupChat {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  min-height: 100%;
  padding: 20px 24px 32px;
  color: var(--dsw-alias-label-primary);
  background: transparent;
  font-size: 14px;
  line-height: 1.5;
}
.dshBotsGroupChat * {
  box-sizing: border-box;
}
.dshBotsGroupChatHead {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.dshBotsGroupChatAvatar {
  width: 32px;
  height: 32px;
  font-size: 13px;
}
.dshBotsGroupMeta {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsGroupChatActions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-left: auto;
}
.dshBotsGroupProgress {
  font-size: 12px;
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsGroupChatBody {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}
.dshBotsLoadEarlier {
  align-self: center;
}
.dshBotsRoomMessages {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsMsgRow {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
}
.dshBotsMsgRowUser {
  justify-content: flex-end;
}
.dshBotsMsgRowBot {
  justify-content: flex-start;
}
.dshBotsMsgRowEvent {
  justify-content: center;
}
.dshBotsMsgEventText {
  padding: 2px 8px;
  font-size: 12px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  text-align: center;
}
.dshBotsMsgAvatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 28px;
  height: 28px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 50%;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  font-weight: 600;
}
.dshBotsMsgBubble {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 78%;
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  word-break: break-word;
}
.dshBotsMsgBubbleUser {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent);
  border-bottom-right-radius: 4px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
}
.dshBotsMsgBubbleBot {
  border-bottom-left-radius: 4px;
}
.dshBotsMsgMeta {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsMsgName {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsMsgText {
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
}
.dshBotsMsgFiles {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.dshBotsMsgFile {
  padding: 1px 6px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsMsgTime {
  flex: none;
  font-size: 11px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsMsgStatus {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
}
.dshBotsMsgSending {
  color: var(--dsw-alias-label-secondary);
}
.dshBotsMsgFailed {
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary) 12%);
}
.dshBotsMsgError {
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary) 12%);
}
.dshBotsRoomComposer {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsRoomComposerRow {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.dshBotsRoomComposerInput {
  flex: 1;
  min-height: 44px;
  max-height: 160px;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  resize: vertical;
}
.dshBotsRoomComposerInput::placeholder {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsRoomComposerInput:focus-visible {
  border-color: var(--dsw-alias-state-business-primary);
  outline: none;
}
.dshBotsMentionMenu {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-self: flex-start;
  min-width: 140px;
  max-height: 180px;
  overflow: auto;
  padding: 4px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsMentionItem {
  appearance: none;
  display: flex;
  align-items: center;
  min-height: 32px;
  padding: 6px 8px;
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
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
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
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsBadgeApproval {
  border-color: color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-600) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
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
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsStatusRunning {
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsStatusRunning::before {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsStatusApproval {
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
.dshBotsStatusApproval::before {
  background: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
.dshBotsStatusWaiting {
  color: color-mix(in srgb, var(--dsw-alias-label-secondary) 85%, var(--dsw-alias-label-primary) 15%);
}
.dshBotsStatusWaiting::before {
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 85%, var(--dsw-alias-label-primary) 15%);
}
.dshBotsStatusIdle {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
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
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary) 12%);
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
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsHint {
  margin: 0;
  font-size: 12px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsError {
  margin: 0;
  font-size: 12px;
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary) 12%);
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
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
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
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsSidebarStatusIdle {
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsSidebarStatusRunning {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsSidebarStatusApproval {
  background: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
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
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsSidebarBucket {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.dshBotsSidebarBucketTitle {
  padding: 4px 8px 2px;
  font-size: 11px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsRoomRow {
  appearance: none;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease;
}
.dshBotsRoomAvatar {
  flex: none;
  width: 22px;
  height: 22px;
  font-size: 11px;
}
.dshBotsRoomMain {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dshBotsRoomLine {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  min-width: 0;
}
.dshBotsRoomName {
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dshBotsRoomBadge {
  font-size: 11px;
}
.dshBotsRoomStatusBadge {
  font-size: 11px;
}
.dshBotsRoomStatus_running {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsRoomStatus_approval,
.dshBotsRoomStatus_needs_you {
  border-color: color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-600) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
body[data-ds-dark-theme] .dshBotsRoomStatus_approval,
body[data-ds-dark-theme] .dshBotsRoomStatus_needs_you {
  color: var(--dsw-static-amber-400);
}
.dshBotsRoomPreview {
  overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dshBotsRoomTime {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 11px;
}
.dshBotsSidebarEmpty {
  margin: 6px 4px;
  padding: 12px 10px;
  border: 1px dashed var(--dsw-alias-border-l3);
  border-radius: 10px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
}
.dshBotsSidebarLoading {
  padding: 10px 8px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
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
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 13px;
  text-align: center;
}
.dshBotsLoading {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 13px;
}
.dshBotsPage :focus-visible,
.dshBotsModal :focus-visible,
.dshBotsBtn:focus-visible,
.dshBotsChip:focus-visible,
.dshBotsSidebarTempBtn:focus-visible,
.dshBotsSidebarBotHead:focus-visible,
.dshBotsRoomRow:focus-visible,
.dshBotsMentionItem:focus-visible,
.dshBotsRoomInfoTab:focus-visible,
.dshBotsMenuItem:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
body[data-ds-dark-theme] .dshBotsStatusApproval,
body[data-ds-dark-theme] .dshBotsBadgeApproval {
  color: var(--dsw-static-amber-400);
}
body[data-ds-dark-theme] .dshBotsError,
body[data-ds-dark-theme] .dshBotsBtnDanger {
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 65%, var(--dsw-alias-label-primary) 35%);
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
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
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
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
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
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 12px;
  text-align: center;
}
.dshBotsSkillSection {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dshBotsSkillRow {
  flex-wrap: wrap;
  align-items: flex-start;
}
.dshBotsSkillMain {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dshBotsSkillName {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsSkillActions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsSkillConsent {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-static-amber-600) 8%, transparent);
  color: var(--dsw-alias-label-primary);
}
.dshBotsModalForm {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.dshBotsConnectorSection {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsConnectorRow {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsConnectorHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsConnectorName {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsConnectorPending,
.dshBotsConnectorRequest {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.dshBotsConnectorInline {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsConnectorActions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsConnectorForm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.dshBotsConnectorField {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsConnectorCheck {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dshBotsConnectorInput {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 5px 8px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 1.5;
}
.dshBotsConnectorInline .dshBotsConnectorInput {
  flex: 1;
  width: auto;
  min-width: 160px;
}
.dshBotsConnectorInput::placeholder {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsConnectorPairs {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsConnectorPair {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsConnectorPair .dshBotsConnectorInput {
  flex: 1;
  width: auto;
  min-width: 120px;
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
.dshBotsTaskSection {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsTaskGroup {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsTaskGroupTitle {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsTaskRow {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsTaskHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsTaskTitle {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsTaskActions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsTaskForm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.dshBotsTaskUnavailable {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.dshBotsTaskWeekdays {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsTaskWeekday {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dshBotsSchedules {
  min-width: 0;
}
.dshBotsScheduleSummary {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsScheduleToneOk {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsScheduleToneWarn {
  border-color: color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-600) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
.dshBotsScheduleToneMuted {
  color: var(--dsw-alias-label-secondary);
}
.dshBotsScheduleToneDanger {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary) 12%);
}
.dshBotsJobOutput {
  box-sizing: border-box;
  margin: 0;
  max-height: 240px;
  overflow: auto;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsBrowserSection {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsBrowserStatus {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsBrowserStatus[data-browser-status="fallback"] {
  background: var(--dsw-alias-bg-layer-1);
}
.dshBotsBrowserHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBrowserNotes {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsBrowserForm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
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
  .dshBotsRoomRow:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsMentionItem:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsMenuItem:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsHistoryRow:hover {
    border-color: var(--dsw-alias-border-l4);
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dshBotsSidebarNeedsYou {
  padding: 2px 4px 6px;
}
.dshBotsSidebarNeedsYouBtn {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-static-amber-600) 10%, transparent);
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}
.dshBotsNeedsYouItem {
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsBadgeRecommended {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsApprovalCard,
.dshBotsQuestionCard,
.dshBotsViewCard,
.dshBotsRequestCard {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsQuestionBlock {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsQuestionTitle {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsQuestionOptions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsQuestionOption {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
}
.dshBotsQuestionOptionBtn {
  appearance: none;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}
.dshBotsQuestionOptionSelected {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
}
.dshBotsQuestionOptionLabel {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsQuestionOptionDesc {
  flex-basis: 100%;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsQuestionCustom {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsQuestionInput {
  box-sizing: border-box;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsQuestionInput::placeholder {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsViewBody {
  margin: 0;
}
.dshBotsViewActions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsViewActionGroup {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsSidebarNeedsYouBtn:focus-visible,
.dshBotsQuestionOptionBtn:focus-visible,
.dshBotsQuestionInput:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dshBotsCollab {
  gap: 12px;
}
.dshBotsCollabInbox {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsCollabSubHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsCollabSubTitle {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsCollabInboxItem {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsCollabSuggest {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsCollabWorks {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsCollabWorksError {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsCollabList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsCollabRecent {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsCollabWork {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dshBotsCollabWorkMain {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-width: 0;
}
.dshBotsCollabWorkHead {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsCollabWorkRef {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsCollabSep {
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsCollabBotName,
.dshBotsCollabRoomName {
  color: var(--dsw-alias-label-secondary);
}
.dshBotsCollabWorkTitle {
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dshBotsCollabLink {
  appearance: none;
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--dsw-alias-state-business-primary);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.dshBotsCollabWorkMeta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsCollabState-needs_you {
  border-color: color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-600) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
.dshBotsCollabWorkSummary {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dshBotsCollabTime {
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsCollabWorkActions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsCollab .dshBotsBtn,
.dshBotsDecisionCard .dshBotsBtn {
  min-height: 32px;
}
.dshBotsDecisionCard {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsDecisionHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsDecisionBackground,
.dshBotsDecisionQuestion {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dshBotsDecisionLabel {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsDecisionText {
  margin: 0;
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.dshBotsDecisionOptions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsOptBtn {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-height: 32px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}
.dshBotsOptBtn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.dshBotsOptBtnRecommended {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
}
.dshBotsOptBtnSelected {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
}
.dshBotsOptBtnLabel {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsOptBtnDesc {
  flex-basis: 100%;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsOptBtn:focus-visible,
.dshBotsDecisionInput:focus-visible,
.dshBotsCollabLink:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dshBotsDecisionCustom {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsDecisionInput {
  box-sizing: border-box;
  width: 100%;
  min-height: 32px;
  padding: 6px 8px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsDecisionInput::placeholder {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsDecisionActions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsModalWide {
  width: min(620px, calc(100vw - 48px));
}
.dshBotsMemberList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 220px;
  overflow: auto;
  padding: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsMemberRow {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
}
.dshBotsMemberRowDisabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.dshBotsMemberName {
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsMemberMeta {
  margin-left: auto;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsDeleteBox {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 6%, transparent);
}
.dshBotsModalRoomInfo {
  width: min(600px, calc(100vw - 32px));
  padding: 16px 20px;
}
.dshBotsRoomInfoMeta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsRoomInfoBadge {
  font-size: 11px;
}
.dshBotsRoomInfoNotice {
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  white-space: pre-wrap;
}
.dshBotsRoomInfoTabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
}
.dshBotsRoomInfoTab {
  appearance: none;
  min-height: 32px;
  padding: 6px 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: color 0.16s ease, border-color 0.16s ease;
}
.dshBotsRoomInfoTabActive {
  border-bottom-color: var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.dshBotsRoomInfoBody {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 160px;
}
.dshBotsRoomInfoMembers {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsRoomInfoMember {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-height: 32px;
  padding: 6px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  font-size: 13px;
}
.dshBotsRoomInfoMemberName {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsRoomInfoMemberRole {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsRoomInfoMemberStatus {
  margin-left: auto;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsRoomInfoDirectory {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsRoomInfoFolderPath {
  display: block;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  word-break: break-all;
}
.dshBotsRoomInfoMemory {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsRoomInfoMemoryError {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsMemorySummary {
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsMemorySummaryTitle,
.dshBotsMemoryTopic {
  margin: 0 0 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsMemorySummaryText {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
}
.dshBotsMemoryGroup {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsMemoryList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsMemoryEntry {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsMemoryEntryExpired {
  opacity: 0.6;
}
.dshBotsMemoryText {
  font-size: 13px;
  line-height: 1.5;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsMemoryMeta {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsMemoryExpiredTag {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsMemoryRow {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dshBotsMemoryRow input:not([type=checkbox]) {
  flex: 1;
  width: auto;
  min-width: 0;
}
.dshBotsModalRoomBoard {
  width: min(640px, calc(100vw - 32px));
  max-height: min(80vh, 720px);
  padding: 16px 20px;
  overflow: auto;
}
.dshBotsBoardTabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
}
.dshBotsBoardTab {
  appearance: none;
  min-height: 32px;
  padding: 6px 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: color 0.16s ease, border-color 0.16s ease;
}
.dshBotsBoardTabActive {
  border-bottom-color: var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.dshBotsBoardPanel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 12px;
  min-height: 200px;
}
.dshBotsBoardTasks,
.dshBotsBoardGoal {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsBoardTodos,
.dshBotsBoardSection,
.dshBotsBoardGoalSection {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsBoardSectionHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardSectionTitle {
  margin: 0;
  flex: 1;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsBoardTodoList,
.dshBotsBoardTaskList,
.dshBotsBoardWorkList,
.dshBotsBoardStages,
.dshBotsBoardStageTasks,
.dshBotsBoardNotes,
.dshBotsBoardRules,
.dshBotsBoardEvents {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsBoardTodo,
.dshBotsBoardTask,
.dshBotsBoardWorkRow,
.dshBotsBoardStage {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  font-size: 13px;
}
.dshBotsBoardTodo,
.dshBotsBoardWorkRow {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardTodoLabel {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  cursor: pointer;
}
.dshBotsBoardTodoText {
  color: var(--dsw-alias-label-primary);
  word-break: break-word;
}
.dshBotsBoardTaskHead,
.dshBotsBoardStageHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardTaskId {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsBoardTaskOwner,
.dshBotsBoardWorkTitle {
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.dshBotsBoardTaskGoal {
  margin: 0;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsBoardTaskProgress,
.dshBotsBoardTaskResult,
.dshBotsBoardStageAcceptance,
.dshBotsBoardGoalText {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsBoardTaskBlocked {
  margin: 0;
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
}
.dshBotsBoardTaskReason {
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
}
.dshBotsBoardNotes {
  padding-left: 10px;
  border-left: 2px solid var(--dsw-alias-border-l2);
}
.dshBotsBoardNote {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsBoardNoteBy,
.dshBotsBoardEventBy {
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsBoardTaskActions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardNoteForm {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  flex: 1;
  min-width: 0;
}
.dshBotsBoardNoteForm input {
  flex: 1;
  min-width: 0;
  min-height: 32px;
  padding: 4px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
}
.dshBotsBoardConfirm {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsBoardGoalHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardGoalTitle {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsBoardGoalLabel {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsBoardGoalBrief {
  margin: 0;
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsBoardStageIndex {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  border-radius: 999px;
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-weight: 600;
}
.dshBotsBoardStageTitle {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsBoardStageTask,
.dshBotsBoardEvent {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  word-break: break-word;
}
.dshBotsBoardGoalActions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardCheck {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dshBotsBoardGoalHint {
  margin: 0;
}
.dshBotsTasks {
  gap: 10px;
}
.dshBotsTasks .dshBotsSectionHead {
  flex-wrap: wrap;
  justify-content: flex-start;
}
.dshBotsTasks .dshBotsBtn {
  min-height: 32px;
}
.dshBotsTaskOverviewCounts {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsTaskOverviewSourceCounts {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dshBotsTaskOverviewSourceGroup {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsTaskOverviewSourceLabel {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsTaskOverviewError {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsTaskOverviewList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsTaskOverviewItem {
  display: flex;
  min-width: 0;
}
.dshBotsTaskOverviewRow {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  flex: 1;
  min-width: 0;
  min-height: 32px;
  padding: 8px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  text-align: left;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.dshBotsTaskOverviewRow[data-task-open] {
  cursor: pointer;
}
.dshBotsTaskOverviewRow[data-task-open]:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dshBotsTaskOverviewRowStatic {
  cursor: default;
}
.dshBotsTaskOverviewTitle {
  flex: 1;
  min-width: 80px;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dshBotsTaskOverviewSource,
.dshBotsTaskOverviewTime {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dshBotsTaskOverviewTime {
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsTaskOverviewRecent {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsTaskOverviewRecentHead {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsTaskOverviewEmpty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.dshBotsPhone {
  gap: 14px;
}
.dshBotsPhoneHead {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.dshBotsPhoneHead .dshBotsTitle {
  margin: 0;
}
.dshBotsPhoneStatus {
  margin-left: auto;
}
.dshBotsPhoneNote {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsPhoneSection {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dshBotsPhoneRow {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsPhoneModes {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsPhoneModeBtn {
  appearance: none;
  min-height: 32px;
  padding: 6px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.dshBotsPhoneModeBtn[aria-pressed="true"] {
  border-color: var(--dsw-alias-state-business-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);
}
.dshBotsPhoneModeBtn:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dshBotsPhoneModeBtn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.dshBotsPhonePair {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}
.dshBotsPhoneQr {
  display: block;
  width: 220px;
  height: 220px;
  padding: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-static-neutral-00);
}
.dshBotsPhoneCountdown {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
}
.dshBotsPhoneLink {
  text-decoration: none;
}
.dshBotsPhoneDeviceMain {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  flex: 1;
  min-width: 0;
}
.dshBotsPhoneDeviceName {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  overflow-wrap: anywhere;
}
.dshBotsPhoneDisabled {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsAuditDialog {
  width: min(600px, calc(100vw - 32px));
}
.dshBotsAuditError {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsAuditList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsAuditEvent {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dshBotsAuditEventHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsAuditTime {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsAuditActor {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsAuditBody {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsAuditLabel {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsAuditText {
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dshBotsAuditMeta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 8px;
  border-top: 1px solid var(--dsw-alias-border-l2);
}
.dshBotsAuditMetaRow {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
}
.dshBotsAuditMetaLabel {
  min-width: 64px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsAuditMetaValue {
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dshBotsChannelsItem {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 7px 8px;
  border-radius: 10px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsChannelsName {
  font-weight: 500;
  overflow-wrap: anywhere;
}
@media (max-width: 480px) {
  .dshBotsModalRoomInfo {
    width: calc(100vw - 16px);
    padding: 14px;
  }
  .dshBotsRoomInfoTab {
    flex: 1;
  }
  .dshBotsModalRoomBoard {
    width: calc(100vw - 16px);
    padding: 14px;
  }
  .dshBotsBoardTab {
    flex: 1;
  }
}
@media (hover: hover) {
  .dshBotsSidebarNeedsYouBtn:hover {
    background: color-mix(in srgb, var(--dsw-static-amber-600) 16%, transparent);
  }
  .dshBotsQuestionOptionBtn:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
  .dshBotsOptBtn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
  .dshBotsTaskOverviewRow[data-task-open]:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
  .dshBotsPhoneModeBtn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dshBotsCard,
  .dshBotsBtn,
  .dshBotsChip,
  .dshBotsListItem,
  .dshBotsSidebarTempBtn,
  .dshBotsSidebarBotHead,
  .dshBotsRoomRow,
  .dshBotsMentionItem,
  .dshBotsSidebarNeedsYouBtn,
  .dshBotsQuestionOptionBtn,
  .dshBotsOptBtn,
  .dshBotsMenuItem,
  .dshBotsHistoryRow,
  .dshBotsRoomInfoTab,
  .dshBotsBoardTab,
  .dshBotsTaskOverviewRow,
  .dshBotsPhoneModeBtn {
    transition: none;
  }
}
`;var oo="dsh-bots-shell-style",ro=`
/* Hide imagegen's native two-tab switcher everywhere; the unified shell switcher replaces it. */
[data-dsh-imagegen-session-tabs] {
  display: none !important;
}

.pb-mode-row {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
  margin: 0 0 4px;
}
.pb-mode-row *,
.pb-mode-row *::before,
.pb-mode-row *::after {
  box-sizing: border-box;
}
.pb-mode-tabs {
  display: flex;
  align-items: stretch;
  gap: 2px;
  width: 100%;
  min-width: 0;
  padding: 3px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
}
.pb-mode-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 0;
  min-width: 0;
  height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}
.pb-mode-tab:hover {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-hover);
}
.pb-mode-tab[aria-selected="true"] {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-3);
  font-weight: 600;
}
.pb-mode-tab:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: -2px;
}
.pb-mode-glyph {
  display: none;
  align-items: center;
  justify-content: center;
  flex: none;
}
.pb-mode-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pb-mode-children {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.pb-mode-row[data-pb-mode-wide="false"] .pb-mode-tabs {
  flex-direction: column;
  gap: 6px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}
.pb-mode-row[data-pb-mode-wide="false"] .pb-mode-tab {
  flex: none;
  width: 34px;
  height: 34px;
  padding: 0;
}
.pb-mode-row[data-pb-mode-wide="false"] .pb-mode-glyph {
  display: inline-flex;
}
.pb-mode-row[data-pb-mode-wide="false"] .pb-mode-text {
  display: none;
}

/* Bot mode hides the DSH-native sidebar rows; only brand, switcher and the UI plugin content remain. */
html[data-dsh-bot-active] [data-slot-children="sidebar.session.action"],
html[data-dsh-bot-active] [data-dsh-sidebar-new-session] {
  display: none;
}
html[data-dsh-bot-active] [data-dsh-sidebar-quick-switcher],
html[data-dsh-bot-active] [data-slot="sidebar.primaryNavigation"],
html[data-dsh-bot-active] [class*="_quickSwitcher"],
html[data-dsh-bot-active] [class*="_panelList"],
html[data-dsh-bot-active] [class*="_footArea"],
html[data-dsh-bot-active] [class*="_scrollFade"] {
  display: none;
}
html[data-dsh-bot-active] [data-slot="sidebar.workspaces"] > :not([data-pb-bot-side]),
html[data-dsh-bot-active] [data-sidebar-list-area],
html[data-dsh-bot-active] [data-sidebar-workspace-header] {
  display: none;
}
html[data-dsh-bot-active] [class*="_regionArea"] {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}
html[data-dsh-bot-active] [data-slot="sidebar.workspaces"] [data-pb-bot-side] {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
}
`;var m=dt(require("react"),1);var fo=16e4,_r="data:image/jpeg;base64,",Yr=Math.floor((fo-_r.length)/4)*3,no=Object.freeze(["image/png","image/jpeg","image/webp"]),cs=40,io=24;function Z(e){return e!==null&&typeof e=="object"&&!Array.isArray(e)}function ao(e,t){return Z(t)&&(t.code==="bot/refused"||t.code==="bot/invalid")&&typeof t.message=="string"&&t.message.trim()!==""&&/avatar/iu.test(t.message)?e("create.avatarRejected",{reason:t.message.trim()}):Ue(e,t)}function mo(){if(typeof navigator<"u"&&typeof navigator.language=="string"&&navigator.language.trim()!=="")return navigator.language.trim();let e=typeof globalThis<"u"?globalThis.window:void 0;return e&&e.navigator&&typeof e.navigator.language=="string"&&e.navigator.language.trim()!==""?e.navigator.language.trim():"en"}function $r(e){if(typeof e=="string"&&e.trim()!=="")return e.trim();if(!Z(e))return"";try{if(typeof e.getSnapshot=="function"){let t=e.getSnapshot();if(typeof t=="string"&&t.trim()!=="")return t.trim();if(Z(t)&&typeof t.active=="string"&&t.active.trim()!=="")return t.active.trim()}}catch{}return typeof e.active=="string"&&e.active.trim()!==""?e.active.trim():typeof e.language=="string"&&e.language.trim()!==""?e.language.trim():""}function Ur(e){if(typeof e!="function")return"";try{let t=e("create.tabBlank");return typeof t!="string"||t===""?"":t===He("zh","create.tabBlank")?"zh-CN":t===He("en","create.tabBlank")?"en":/[\u3400-\u9fff]/u.test(t)?"zh-CN":"en"}catch{return""}}function Kr(e){let t=m.default.useCallback(o=>{if(e&&typeof e.subscribe=="function"){let r=e.subscribe(o);return typeof r=="function"?r:()=>{}}return()=>{}},[e]),s=m.default.useCallback(()=>$r(e),[e]);return m.default.useSyncExternalStore(t,s,s)}function Rr(e){return/^zh/i.test(String(e??""))}function Zr(e,t){return(s,o)=>{if(typeof e=="function")try{let r=e(s,o);if(typeof r=="string"&&r!==""&&r!==s)return r}catch{}return He(t||mo(),s,o)}}function is(e){return Array.from(e).length}function as(e){return Array.from(typeof e=="string"?e:"").slice(0,cs).join("")}function qt(e){return`~/\u9E4F\u5B9D Bot/${typeof e=="string"?e.trim():""}`}function ae(...e){for(let t of e)if(typeof t=="string"&&t.trim()!=="")return t.trim();return""}function lo(e){if(typeof e!="string")return null;let t=e.trim();if(t==="")return null;let s=t.indexOf("+"),o=s>=0?t.slice(0,s):t,r=o.indexOf("-"),i=r>=0?o.slice(0,r):o,a=r>=0?o.slice(r+1):"",d=i.split(".");if(d.length!==3)return null;let c=[];for(let g of d){if(!/^\d+$/.test(g))return null;let B=Number(g);if(!Number.isSafeInteger(B))return null;c.push(B)}return{major:c[0],minor:c[1],patch:c[2],prerelease:a}}function Qr(e,t){if(e===t)return 0;if(e==="")return 1;if(t==="")return-1;let s=e.split("."),o=t.split("."),r=Math.max(s.length,o.length);for(let i=0;i<r;i+=1){let a=s[i],d=o[i];if(a===void 0)return-1;if(d===void 0)return 1;let c=/^\d+$/.test(a),g=/^\d+$/.test(d);if(c&&g){let B=Number(a)-Number(d);if(B!==0)return B<0?-1:1}else{if(c)return-1;if(g)return 1;if(a!==d)return a<d?-1:1}}return 0}function us(e,t){let s=lo(e),o=lo(t);return s===null||o===null?!1:s.major!==o.major?s.major<o.major:s.minor!==o.minor?s.minor<o.minor:s.patch!==o.patch?s.patch<o.patch:Qr(s.prerelease,o.prerelease)<0}function Jr(e){if(Array.isArray(e))return e.filter(Z);if(Z(e)){if(Array.isArray(e.entries))return e.entries.filter(Z);if(Array.isArray(e.bots))return e.bots.filter(Z)}return[]}function Xr(e){return Z(e)&&Array.isArray(e.categories)?e.categories:[]}function en(e){return typeof e=="string"?e:Z(e)&&typeof e.id=="string"?e.id:""}function tn(e,t){if(typeof e=="string")return e;if(!Z(e))return"";if(typeof e.name=="string"&&e.name.trim()!=="")return e.name.trim();if(Z(e.name)){let s=t?ae(e.name.zh,e.name.en):ae(e.name.en,e.name.zh);if(s!=="")return s}return ae(e.label,e.id)}function ft(e){return Z(e)?ae(e.title,e.name,e.packageId,e.id):""}function ls(e,t=!0){return Z(e)?t?ae(e.descriptionZh,e.descriptionEn,e.description):ae(e.descriptionEn,e.descriptionZh,e.description):""}function Tt(...e){for(let t of e)if(Array.isArray(t)){let s=t.filter(Z);if(s.length>0)return s}return[]}function tt(e,t){let s=Number(e?.[t]);return Number.isFinite(s)&&s>0?Math.floor(s):0}function ho(e,t){if(!Z(e))return{skills:[],connectors:[],tasks:[],workdirInit:[],summary:{},minDesktopVersion:"",teamName:"",updatedAt:void 0,owner:""};let s=Z(e.detail)?e.detail:{},o=Z(t)?t:Z(e.manifest)?e.manifest:Z(s.manifest)?s.manifest:{},r=Z(e.summary)?e.summary:{},i=Tt(e.skills,s.skills,o.skills),a=Tt(e.connectors,s.connectors,o.connectors),d=Tt(e.tasks,e.exampleTasks,s.tasks,o.tasks),c=Tt(e.workdirInit,s.workdirInit,o.workdirInit);return{skills:i,connectors:a,tasks:d,workdirInit:c,summary:r,minDesktopVersion:ae(e.minDesktopVersion,s.minDesktopVersion,o.minDesktopVersion),teamName:ae(e.teamName,s.teamName,o.teamName),updatedAt:e.updatedAt??s.updatedAt??o.updatedAt,owner:ae(e.owner,e.publisher,s.owner)}}function sn(e){if(!Z(e))return!1;let t=ho(e);return t.skills.length===0&&tt(t.summary,"skills")>0||t.connectors.length===0&&tt(t.summary,"connectors")>0||t.tasks.length===0&&tt(t.summary,"tasks")>0||t.workdirInit.length===0&&tt(t.summary,"workdirInit")>0}function on(e,t){if(e==null||e==="")return"";let s=new Date(typeof e=="number"?e:String(e));if(Number.isNaN(s.getTime()))return typeof e=="string"?e:"";try{return new Intl.DateTimeFormat(t||"en",{year:"numeric",month:"short",day:"numeric"}).format(s)}catch{return s.toISOString()}}function rn(){if(typeof globalThis.atob=="function")return globalThis.atob.bind(globalThis);let e=typeof globalThis<"u"?globalThis.window:void 0;return e&&typeof e.atob=="function"?e.atob.bind(e):null}function co(e){if(typeof e!="string")return null;let t=rn(),s=typeof globalThis.TextDecoder=="function"?globalThis.TextDecoder:typeof TextDecoder=="function"?TextDecoder:null;if(t===null||s===null)return null;try{let o=t(e),r=new Uint8Array(o.length);for(let i=0;i<o.length;i+=1)r[i]=o.charCodeAt(i);return new s("utf-8",{fatal:!0}).decode(r)}catch{return null}}function nn(e){let t=new Set;if(!Z(e)||!Array.isArray(e.skills))return t;for(let s of e.skills){if(!Z(s))continue;let o=ae(s.name),r=ae(s.path)||(o!==""?`skills/${o}/SKILL.md`:"");r!==""&&t.add(r)}return t}function an(e,t,s){let o=s.has(e);if(Z(t)){if(typeof t.data!="string")return null;if(o&&t.encoding==="base64"){let r=co(t.data);return r!==null?{encoding:"utf8",data:r}:{encoding:"base64",data:t.data}}return t.encoding==="utf8"||t.encoding==="base64"?{encoding:t.encoding,data:t.data}:{encoding:"base64",data:t.data}}if(typeof t!="string")return null;if(o){let r=co(t);if(r!==null)return{encoding:"utf8",data:r}}return{encoding:"base64",data:t}}function ln(e,t){if(!Z(e))return{};let s=nn(t),o={};for(let[r,i]of Object.entries(e)){let a=an(r,i,s);a!==null&&(o[r]=a)}return o}function dn(e){return Z(e)?ae(e.botId,e.bot?.id,e.created?.bot?.id):""}function cn(e){if(!Z(e))return e;let t={...e};return(t.avatar===null||t.avatar===void 0)&&delete t.avatar,t.distribution!==void 0&&delete t.distribution,t}function ds(){let e=new Error("The Bot service returned an invalid result.");return e.code="bot/invalid",e}function uo(e){if(typeof e=="string"&&e.trim()!=="")return e.trim();if(!Z(e))return null;let t=e.desktopVersion;return typeof t=="string"&&t.trim()!==""?t.trim():Z(e.value)&&typeof e.value.desktopVersion=="string"&&e.value.desktopVersion.trim()!==""?e.value.desktopVersion.trim():null}function un(e){return new Promise((t,s)=>{let o=typeof globalThis<"u"?globalThis.window:void 0,r=typeof o?.FileReader=="function"?o.FileReader:typeof FileReader=="function"?FileReader:null;if(r!==null){let i=new r;i.onload=()=>t(typeof i.result=="string"?i.result:""),i.onerror=()=>s(i.error??new Error("avatar read failed")),i.onabort=()=>s(new Error("avatar read aborted")),i.readAsDataURL(e);return}if(e&&typeof e.arrayBuffer=="function"){Promise.resolve(e.arrayBuffer()).then(i=>{let a=new Uint8Array(i),d="",c=32768;for(let p=0;p<a.length;p+=c)d+=String.fromCharCode(...a.subarray(p,p+c));let g=typeof globalThis.btoa=="function"?globalThis.btoa:void 0;if(typeof g!="function"){s(new Error("base64 unavailable"));return}let B=typeof e.type=="string"&&e.type!==""?e.type:"image/png";t(`data:${B};base64,${g(d)}`)},s);return}s(new Error("FileReader unavailable"))})}async function po(e,{desktop:t=!1}={}){if(e){if(typeof e.refreshBots=="function")try{await e.refreshBots()}catch{}if(t&&typeof e.refreshDesktop=="function")try{await e.refreshDesktop()}catch{}}}function pn(e){return typeof e=="string"?e.trim():Z(e)?ae(e.path,e.directory,e.dir,e.value,e.folder):""}function bo({open:e=!1,mode:t="blank",entry:s=null,bots:o,catalog:r,store:i,runtime:a,api:d,ui:c,locale:g,t:B,onClose:p,onCreated:M}){let T=Kr(g)||Ur(B)||mo(),_=Rr(T),n=m.default.useMemo(()=>Zr(B,T),[B,T]),j=t==="market"?"market":"blank",W=t==="market"&&Z(s)?s:null,q=W!==null?as(ft(W)):"",v=Z(s)?ae(s.id,s.packageId,s.title):"",[F,H]=m.default.useState(j),[U,G]=m.default.useState(W),[be,K]=m.default.useState(q),[ie,te]=m.default.useState(""),[pe,ke]=m.default.useState(""),[C,k]=m.default.useState(()=>qt(q)),[Q,$]=m.default.useState(!1),[V,E]=m.default.useState(""),[se,h]=m.default.useState(""),[S,Y]=m.default.useState(""),[J,X]=m.default.useState("all"),[x,le]=m.default.useState(!1),[Ie,w]=m.default.useState(""),[D,f]=m.default.useState({status:"idle",version:null}),[b,L]=m.default.useState({key:"",status:"idle",manifest:null}),[fe,qe]=m.default.useState(0),Ee=m.default.useRef(0),xe=m.default.useRef(s);xe.current=s;let we=m.default.useRef(U);we.current=U;let Ne=m.default.useRef(null),oe=m.default.useRef(null),De=m.default.useRef({key:"",status:"idle"}),Oe=m.default.useCallback(()=>{Ee.current+=1,Ne.current=null,oe.current=null,De.current={key:"",status:"idle"},K(""),te(""),ke(""),E(""),h(""),k(""),$(!1),Y(""),X("all"),le(!1),w(""),f({status:"idle",version:null}),L({key:"",status:"idle",manifest:null}),qe(0),G(null)},[]);m.default.useEffect(()=>{if(!e){Oe();return}let I=t==="market"?"market":"blank",A=xe.current,ne=t==="market"&&Z(A)?A:null,Te=ne!==null?as(ft(ne)):"";Ee.current+=1,Ne.current=null,oe.current=null,De.current={key:"",status:"idle"},H(I),G(ne),K(Te),te(""),ke(""),k(qt(Te)),$(!1),E(""),h(""),Y(""),X("all"),le(!1),w(""),f({status:"idle",version:null}),L({key:"",status:"idle",manifest:null}),qe(0)},[e,t,v,Oe]);let Ke=m.default.useMemo(()=>Jr(r),[r]),N=m.default.useMemo(()=>{let I=Xr(r);if(I.length>0)return I;let A=new Set,ne=[];for(let Te of Ke){let Ae=typeof Te.category=="string"?Te.category.trim():"";Ae===""||A.has(Ae)||(A.add(Ae),ne.push({id:Ae,name:Ae}))}return ne},[r,Ke]),Ce=U!==null?ae(U.id,U.packageId):"",me=U!==null?`${ae(U.id,U.packageId)}@${ae(U.version)}`:"",We=U!==null&&sn(U);if(m.default.useEffect(()=>{if(!e||F!=="market")return;if(!d||typeof d.health!="function"){f({status:"unknown",version:null});return}let I=!1;return f(A=>A.status==="ok"&&uo(A.version)!==null?A:{status:"loading",version:null}),Promise.resolve().then(()=>d.health()).then(A=>{if(I)return;let ne=uo(A);f(ne===null?{status:"unknown",version:null}:{status:"ok",version:ne})},()=>{I||f({status:"unknown",version:null})}),()=>{I=!0}},[e,F,d]),m.default.useEffect(()=>{if(!e||F!=="market")return;let I=we.current;if(!Z(I)||We===!1||me===""||De.current.key===me&&De.current.status==="ready")return;let A=me;if(!d||typeof d.download!="function"){De.current={key:A,status:"error"},L({key:A,status:"error",manifest:null});return}let ne=!1;return De.current={key:A,status:"loading"},L({key:A,status:"loading",manifest:null}),Promise.resolve().then(()=>d.download({id:I.id,version:I.version})).then(Te=>{if(ne)return;let Ae=Z(Te?.manifest)?Te.manifest:null;if(Ae===null){De.current={key:A,status:"error"},L({key:A,status:"error",manifest:null});return}oe.current={key:A,dl:Te},De.current={key:A,status:"ready"},L({key:A,status:"ready",manifest:Ae})},()=>{ne||(De.current={key:A,status:"error"},L({key:A,status:"error",manifest:null}))}),()=>{ne=!0}},[e,F,me,We,d,fe]),!e)return null;let Le=be.trim(),it=ie.trim(),Pt=pe.trim(),at=C.trim(),bt=is(Le)>=1&&is(Le)<=cs,Rt=is(it)<=io,Mt=at!=="",Lt=bt&&Rt&&Mt&&se==="",Ot=b.key===me&&me!=="",Zt=Ot&&b.status==="ready"&&Z(b.manifest)?b.manifest:null,Qt=Ot&&b.status==="loading",ye=ho(U,Zt),u=D.status==="ok"?D.version:null,P=D.status==="unknown",z=u!==null&&ye.minDesktopVersion!==""&&us(u,ye.minDesktopVersion),re=U!==null&&bt&&Mt&&!z,Be=!x&&(F==="blank"?Lt:re);function je(I){K(I),w(""),Q||k(qt(I))}function Fe(I){k(I),$(!0),w("")}function $e(I){x||I===F||(H(I),w(""),h(""))}function Xe(){x||(Oe(),H(t==="market"?"market":"blank"),p?.())}function Qe(I){if(!Z(I)||x)return;let A=as(ft(I));oe.current=null,De.current={key:"",status:"idle"},L({key:"",status:"idle",manifest:null}),qe(ne=>ne+1),G(I),K(A),k(qt(A)),$(!1),w(""),h("")}async function et(){if(!(x||!c||typeof c.pickDirectory!="function"))try{let I=pn(await c.pickDirectory());I!==""&&(k(I),$(!0),w(""))}catch{}}function gt(I){let A=I?.target,ne=A&&A.files&&A.files.length>0?A.files[0]:null;Ee.current+=1;let Te=Ee.current;if(h(""),w(""),!ne){E("");return}let Ae=Number(ne.size);if(Number.isFinite(Ae)&&Ae>Yr){E(""),h(n("create.avatarTooLarge"));return}let he=typeof ne.type=="string"?ne.type.toLowerCase():"",Ve=typeof ne.name=="string"?ne.name.toLowerCase():"";if(!(no.includes(he)||he===""&&/\.(png|jpe?g|webp)$/.test(Ve))){E(""),h(n("create.avatarInvalidType"));return}un(ne).then(de=>{if(Ee.current===Te)if(typeof de=="string"&&de.startsWith("data:image/")){if(de.length>fo){E(""),h(n("create.avatarTooLarge"));return}E(de),h("")}else E(""),h(n("create.avatarInvalidType"))},()=>{Ee.current===Te&&(E(""),h(n("create.avatarReadFailed")))})}async function yt(I){if(I&&typeof I.preventDefault=="function"&&I.preventDefault(),!x){if(F==="blank"){if(!Lt)return;le(!0),w("");try{let A={name:Le,role:it,instructions:Pt,workDir:at};V!==""&&(A.avatar={image:V});let ne=await a.createBot(A),Te=Z(ne)&&Z(ne.bot)?ne.bot:ne;await po(i),le(!1),Oe();try{await M?.(Te)}catch{}}catch(A){le(!1),w(ao(n,A))}return}if(!(!re||U===null)){le(!0),w("");try{let A=Ne.current;if(!Z(A)||A.entryKey!==me){let he=null,Ve=oe.current;if(Ve&&Ve.key===me&&Z(Ve.dl)&&(he=Ve.dl,oe.current=null),Z(he)||(he=await d.download({id:U.id,version:U.version})),!Z(he)||!Z(he.manifest))throw ds();let _e=cn(he.manifest),de=await a.importTemplate({manifest:_e,files:ln(he.files,he.manifest),bot:{workDir:at},source:he.source}),Pe=dn(de);if(Pe==="")throw ds();let Me=ae(he.manifest.name);A={entryKey:me,botId:Pe,version:ae(he.manifest.version,U.version),source:Z(he.source)?{...he.source}:{},generationId:ae(he.generationId,he.source?.generationId),manifest:he.manifest,appliedName:Me,bot:{id:Pe,name:Me||Le}},Ne.current=A}if(A.appliedName!==Le){if(!a||typeof a.updateBot!="function")throw ds();let he=await a.updateBot(A.botId,{name:Le});A.appliedName=Le,A.bot=Z(he)?{...he,id:A.botId,name:Le}:{...A.bot,id:A.botId,name:Le}}await d.bindBot(A.botId,{...Z(A.source)?A.source:{},generationId:A.generationId});let Te=(Array.isArray(A.manifest?.connectors)?A.manifest.connectors:[]).length>0,Ae={...A.bot,id:A.botId,name:A.appliedName||Le};await po(i,{desktop:!0}),Ne.current=null,le(!1),Oe();try{await M?.(Ae,{credentialsHint:Te})}catch{}}catch(A){le(!1),w(ao(n,A))}}}}let st=Ke.filter(I=>{if(J!=="all"&&(typeof I.category=="string"?I.category:"")!==J)return!1;let A=S.trim().toLowerCase();return A===""?!0:[ft(I),ls(I),ae(I.owner,I.publisher),ae(I.packageId,I.id),ae(I.teamName),ae(I.category)].join(" ").toLowerCase().includes(A)});function vt(){return m.default.createElement("div",{className:"dshBotsField"},m.default.createElement("label",{htmlFor:"dsh-bots-create-name"},n("create.name")),m.default.createElement("input",{id:"dsh-bots-create-name","data-create-field":"name",type:"text",value:be,maxLength:cs,placeholder:n("create.namePlaceholder"),required:!0,disabled:x,onChange:I=>je(I.target.value)}))}function kt(){return m.default.createElement("div",{className:"dshBotsField"},m.default.createElement("label",{htmlFor:"dsh-bots-create-workdir"},n("create.workDir")),m.default.createElement("div",{className:"dshBotsRow"},m.default.createElement("input",{id:"dsh-bots-create-workdir","data-create-field":"workDir",type:"text",value:C,placeholder:n("create.workDirPlaceholder"),disabled:x,onChange:I=>Fe(I.target.value)}),m.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-pick-dir":!0,disabled:x,onClick:()=>{et()}},n("create.pickDirectory"))))}function Jt(){return m.default.createElement("div",{"data-create-blank":!0},vt(),m.default.createElement("div",{className:"dshBotsField"},m.default.createElement("label",{htmlFor:"dsh-bots-create-role"},n("create.role")),m.default.createElement("input",{id:"dsh-bots-create-role","data-create-field":"role",type:"text",value:ie,maxLength:io,placeholder:n("create.rolePlaceholder"),disabled:x,onChange:I=>{te(I.target.value),w("")}})),m.default.createElement("div",{className:"dshBotsField"},m.default.createElement("label",{htmlFor:"dsh-bots-create-avatar"},n("create.avatar")),m.default.createElement("div",{className:"dshBotsRow"},V!==""?m.default.createElement("span",{className:"dshBotsAvatar","aria-hidden":"true"},m.default.createElement("img",{src:V,alt:""})):null,m.default.createElement("input",{id:"dsh-bots-create-avatar","data-create-field":"avatar",type:"file",accept:no.join(","),disabled:x,onChange:gt})),m.default.createElement("span",{className:"dshBotsHint"},n("create.avatarHint")),se!==""?m.default.createElement("p",{className:"dshBotsError",role:"alert","data-create-avatar-error":!0},se):null),m.default.createElement("div",{className:"dshBotsField"},m.default.createElement("label",{htmlFor:"dsh-bots-create-instructions"},n("create.instructions")),m.default.createElement("textarea",{id:"dsh-bots-create-instructions","data-create-field":"instructions",value:pe,placeholder:n("create.instructionsPlaceholder"),disabled:x,onChange:I=>{ke(I.target.value),w("")}})),kt())}function ze(){return m.default.createElement("div",{"data-create-market-list":!0},m.default.createElement("div",{className:"dshBotsField"},m.default.createElement("label",{htmlFor:"dsh-bots-create-search"},n("create.search")),m.default.createElement("input",{id:"dsh-bots-create-search","data-create-search":!0,type:"search",className:"dshBotsHistorySearchInput",value:S,placeholder:n("create.searchPlaceholder"),disabled:x,onChange:I=>Y(I.target.value)})),m.default.createElement("div",{className:"dshBotsChips"},m.default.createElement("button",{type:"button",className:`dshBotsChip${J==="all"?" dshBotsChipActive":""}`,"data-create-category":"all",disabled:x,onClick:()=>X("all")},n("create.allCategories")),N.map(I=>{let A=en(I);return A===""?null:m.default.createElement("button",{key:A,type:"button",className:`dshBotsChip${J===A?" dshBotsChipActive":""}`,"data-create-category":A,disabled:x,onClick:()=>X(A)},tn(I,_))})),st.length===0?m.default.createElement("p",{className:"dshBotsHint","data-create-catalog-empty":!0},Ke.length===0?n("create.emptyCatalog"):n("create.emptySearch")):m.default.createElement("div",{className:"dshBotsGrid","data-create-catalog-list":!0},st.map(I=>{let A=ae(I.id,I.packageId),ne=ft(I)||A,Te=ls(I,_),Ae=ae(I.owner,I.publisher),he=ae(I.version),Ve=[Ae!==""?n("create.publisher",{owner:Ae}):"",he!==""?n("create.versionLabel",{version:he}):"",I.sourceType==="team"?ae(I.teamName)!==""?n("create.sourceTeamWithName",{team:ae(I.teamName)}):n("create.sourceTeam"):n("create.sourceEnterprise")].filter(Boolean).join(" \xB7 ");return m.default.createElement("div",{key:A,className:"dshBotsCard","data-create-entry":A,onClick:()=>Qe(I)},m.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-entry-open":A,disabled:x,onClick:_e=>{_e.stopPropagation(),Qe(I)}},ne),m.default.createElement("p",{className:"dshBotsCardDesc"},Te),m.default.createElement("p",{className:"dshBotsCardMeta"},Ve),m.default.createElement("div",{className:"dshBotsCardActions"},m.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall","data-create-entry-view":A,disabled:x,onClick:_e=>{_e.stopPropagation(),Qe(I)}},n("create.viewDetail"))))})))}function wt(){x||(oe.current=null,De.current={key:"",status:"idle"},L({key:"",status:"idle",manifest:null}),G(null),w(""))}function Bt(){let I=ft(U)||Ce,A=ls(U,_),ne=ye.owner,Te=ae(U.version),Ae=on(ye.updatedAt,T),he=n(Qt?"common.loading":"create.detailAfterCreate"),_e=U.sourceType==="enterprise"?n("create.sourceEnterprise"):ye.teamName!==""?n("create.sourceTeamWithName",{team:ye.teamName}):n("create.sourceTeam"),de=ye.skills.length>0?ye.skills.length:tt(ye.summary,"skills"),Pe=ye.connectors.length>0?ye.connectors.length:tt(ye.summary,"connectors"),Me=ye.tasks.length>0?ye.tasks.length:tt(ye.summary,"tasks"),lt=ye.workdirInit.length>0?ye.workdirInit.length:tt(ye.summary,"workdirInit");return m.default.createElement("div",{className:"dshBotsModalBody","data-create-detail":!0},m.default.createElement("div",{className:"dshBotsRow"},m.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-back":!0,disabled:x,onClick:wt},n("create.backToList")),m.default.createElement("span",{className:"dshBotsBadge","data-create-source":!0},_e),Te!==""?m.default.createElement("span",{className:"dshBotsBadge","data-create-version":!0},n("create.versionLabel",{version:Te})):null),m.default.createElement("h4",{className:"dshBotsCardTitle","data-create-detail-title":!0},I),m.default.createElement("div",{className:"dshBotsRow"},ne!==""?m.default.createElement("span",{className:"dshBotsCardMeta"},n("create.publisher",{owner:ne})):null,Ae!==""?m.default.createElement("span",{className:"dshBotsCardMeta","data-create-updated-at":!0},m.default.createElement("time",{dateTime:String(ye.updatedAt??"")},n("create.updatedAtLabel",{time:Ae}))):null),A!==""?m.default.createElement("p",{className:"dshBotsCardDesc"},A):null,m.default.createElement("div",{className:"dshBotsRow"},ye.minDesktopVersion!==""?m.default.createElement("span",{className:"dshBotsCardMeta","data-create-min-version":ye.minDesktopVersion},n("create.minDesktopVersion",{version:ye.minDesktopVersion})):null,m.default.createElement("span",{className:"dshBotsCardMeta","data-create-workdir-init":String(lt)},n("create.workdirInitCount",{count:lt}))),P?m.default.createElement("p",{className:"dshBotsHint",role:"status","data-create-version-unverified":!0},n("create.versionUnverified")):null,m.default.createElement("div",{className:"dshBotsGroup","data-create-skills":!0},m.default.createElement("div",{className:"dshBotsGroupTitle"},n("create.skills")," \xB7 ",n("home.skillsLabel",{count:de})),ye.skills.length>0?m.default.createElement("ul",{className:"dshBotsList"},ye.skills.map((Ge,Ye)=>{let Re=ae(Ge.name,Ge.title)||`#${Ye+1}`,Xt=ae(Ge.description);return m.default.createElement("li",{key:`${Re}-${Ye}`,className:"dshBotsListItem","data-create-skill":Re},m.default.createElement("span",null,Re),Xt!==""?m.default.createElement("span",{className:"dshBotsCardMeta"},Xt):null)})):de===0?m.default.createElement("p",{className:"dshBotsHint"},n("create.skillsEmpty")):m.default.createElement("p",{className:"dshBotsHint","data-create-placeholder":"skills"},he)),m.default.createElement("div",{className:"dshBotsGroup","data-create-connectors":!0},m.default.createElement("div",{className:"dshBotsGroupTitle"},n("create.connectors")," \xB7 ",n("home.connectorsLabel",{count:Pe})),ye.connectors.length>0?m.default.createElement("ul",{className:"dshBotsList"},ye.connectors.map((Ge,Ye)=>{let Re=ae(Ge.name,Ge.id)||`#${Ye+1}`,xs=Tt(Ge.requiredSecrets).map(jt=>ae(jt.name,jt.label)).filter(jt=>jt!=="");return m.default.createElement("li",{key:`${Re}-${Ye}`,className:"dshBotsListItem","data-create-connector":ae(Ge.id,Re)},m.default.createElement("span",null,Re),xs.length>0?m.default.createElement("span",{className:"dshBotsCardMeta","data-create-secrets":!0},n("create.secretsLabel",{names:xs.join(", ")})):null)})):Pe===0?m.default.createElement("p",{className:"dshBotsHint"},n("create.connectorsEmpty")):m.default.createElement("p",{className:"dshBotsHint","data-create-placeholder":"connectors"},he)),m.default.createElement("div",{className:"dshBotsGroup","data-create-tasks":!0},m.default.createElement("div",{className:"dshBotsGroupTitle"},n("create.tasks")),ye.tasks.length>0?m.default.createElement("ul",{className:"dshBotsList"},ye.tasks.map((Ge,Ye)=>{let Re=ae(Ge.title,Ge.name,Ge.key)||`#${Ye+1}`;return m.default.createElement("li",{key:`${ae(Ge.key)||Re}-${Ye}`,className:"dshBotsListItem","data-create-task":ae(Ge.key)||Re},m.default.createElement("span",null,Re),m.default.createElement("span",{className:"dshBotsBadge","data-create-task-off":!0},n("create.tasksDefaultOff")))})):Me>0?m.default.createElement("p",{className:"dshBotsHint","data-create-placeholder":"tasks"},he):m.default.createElement("p",{className:"dshBotsHint"},n("create.tasksEmpty"))),vt(),kt(),z?m.default.createElement("p",{className:"dshBotsError",role:"alert","data-create-too-old":!0},n("create.tooOld")):null)}return m.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"create-wizard",role:"presentation"},m.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-create-title","data-bot-dialog":"create"},m.default.createElement("div",{className:"dshBotsModalHead"},m.default.createElement("h3",{id:"dsh-bots-create-title",className:"dshBotsModalTitle"},n("create.title")),m.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-create-close":!0,disabled:x,onClick:Xe},n("common.close"))),m.default.createElement("div",{className:"dshBotsChips",role:"tablist","aria-label":n("create.title")},m.default.createElement("button",{type:"button",role:"tab","aria-selected":F==="blank",className:`dshBotsChip${F==="blank"?" dshBotsChipActive":""}`,"data-create-tab":"blank",disabled:x,onClick:()=>$e("blank")},n("create.tabBlank")),m.default.createElement("button",{type:"button",role:"tab","aria-selected":F==="market",className:`dshBotsChip${F==="market"?" dshBotsChipActive":""}`,"data-create-tab":"market",disabled:x,onClick:()=>$e("market")},n("create.tabMarket"))),m.default.createElement("form",{className:"dshBotsModalForm",onSubmit:yt,noValidate:!0},m.default.createElement("div",{className:"dshBotsModalBody"},F==="blank"?Jt():U!==null?Bt():ze(),Ie!==""?m.default.createElement("p",{className:"dshBotsError",role:"alert","data-create-error":!0},Ie):null),m.default.createElement("div",{className:"dshBotsModalFooter"},m.default.createElement("button",{type:"button",className:"dshBotsBtn","data-create-cancel":!0,disabled:x,onClick:Xe},n("create.cancel")),m.default.createElement("button",{type:"submit",className:"dshBotsBtn dshBotsBtnPrimary","data-create-submit":!0,disabled:x||!Be},n(x?"create.busy":"create.submit"))))))}var l=dt(require("react"),1);function ce(e){return e!==null&&typeof e=="object"&&!Array.isArray(e)}function R(...e){for(let t of e)if(typeof t=="string"&&t.trim()!=="")return t.trim();return""}function fn(){if(typeof navigator<"u"&&typeof navigator.language=="string"&&navigator.language.trim()!=="")return navigator.language.trim();let e=typeof globalThis<"u"?globalThis.window:void 0;return e&&e.navigator&&typeof e.navigator.language=="string"&&e.navigator.language.trim()!==""?e.navigator.language.trim():"en"}function mn(e){if(typeof e=="string"&&e.trim()!=="")return e.trim();if(!ce(e))return"";try{if(typeof e.getSnapshot=="function"){let t=e.getSnapshot();if(typeof t=="string"&&t.trim()!=="")return t.trim();if(ce(t)&&typeof t.active=="string"&&t.active.trim()!=="")return t.active.trim()}}catch{}return typeof e.active=="string"&&e.active.trim()!==""?e.active.trim():typeof e.language=="string"&&e.language.trim()!==""?e.language.trim():""}function hn(e){if(typeof e!="function")return"";try{let t=e("market.tabAll");return typeof t!="string"||t===""?"":t===He("zh","market.tabAll")?"zh-CN":t===He("en","market.tabAll")?"en":/[\u3400-\u9fff]/u.test(t)?"zh-CN":"en"}catch{return""}}function bn(e,t){let s=l.default.useCallback(i=>{if(e&&typeof e.subscribe=="function"){let a=e.subscribe(i);return typeof a=="function"?a:()=>{}}return()=>{}},[e]),o=l.default.useCallback(()=>mn(e),[e]);return l.default.useSyncExternalStore(s,o,o)||hn(t)||fn()}function gn(e,t){return l.default.useCallback((s,o)=>{if(typeof t=="function")try{let r=t(s,o);if(typeof r=="string"&&r!==""&&r!==s)return r}catch{}return He(e,s,o)},[t,e])}function ms(e){return/^zh/i.test(String(e??""))}function mt(e){return R(e?.title,e?.name,e?.packageId,e?.id)}function Wt(e,t){return ce(e)?ms(t)?R(e.descriptionZh,e.descriptionEn,e.description):R(e.descriptionEn,e.descriptionZh,e.description):""}function Je(e,t){let s=Number(e?.summary?.[t]);return Number.isFinite(s)&&s>0?Math.floor(s):0}function ps(e,t){let s=R(e?.teamName,e?.team);return e?.sourceType==="team"?s!==""?t("market.sourceTeamWithName",{team:s}):t("market.sourceTeam"):t("market.sourceEnterprise")}function Bo(e){return typeof e=="string"?e:ce(e)&&typeof e.id=="string"?e.id:""}function xo(e,t){if(typeof e=="string")return e;if(!ce(e))return"";if(typeof e.name=="string"&&e.name.trim()!=="")return e.name.trim();if(ce(e.name)){let s=t?R(e.name.zh,e.name.en):R(e.name.en,e.name.zh);if(s!=="")return s}return R(e.label,e.id)}function yn(e,t,s){let o=t.find(r=>Bo(r)===e);return o&&xo(o,s)||e}function go(e,t){if(e==null||e==="")return"";let s=e instanceof Date?e:new Date(typeof e=="number"?e:String(e));if(Number.isNaN(s.getTime()))return typeof e=="string"?e:"";try{return new Intl.DateTimeFormat(ms(t)?"zh-CN":"en",{year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(s)}catch{return s.toISOString()}}function vn(e){return Array.isArray(e)?e.filter(ce):ce(e)?Object.values(e).filter(ce):[]}function yo(e,t){let s=R(e?.packageId);if(s==="")return!1;let o=R(e?.version);return o===""?!1:t.some(r=>{if(R(r.packageId)!==s)return!1;let i=R(r.version);return i===""||us(i,o)})}function vo(e,t){let s=R(e?.packageId),o=R(e?.id);return t.some(r=>s!==""&&R(r.packageId)===s||o!==""&&R(r.entryId)===o)}function At(...e){for(let t of e)if(Array.isArray(t)){let s=t.filter(ce);if(s.length>0)return s}return[]}function So(e,t){let s=ce(e)?e:{},o=ce(s.detail)?s.detail:{},r=ce(s.manifest)?s.manifest:ce(o.manifest)?o.manifest:null,i=ce(t)?t:null;return{skills:At(s.skills,o.skills,r?.skills,i?.skills),connectors:At(s.connectors,o.connectors,r?.connectors,i?.connectors),tasks:At(s.tasks,s.exampleTasks,o.tasks,r?.tasks,i?.tasks),workdirInit:At(s.workdirInit,o.workdirInit,r?.workdirInit,i?.workdirInit)}}function kn(e){if(!ce(e))return!1;let t=So(e,null);return t.skills.length===0&&Je(e,"skills")>0||t.connectors.length===0&&Je(e,"connectors")>0||t.tasks.length===0&&Je(e,"tasks")>0||t.workdirInit.length===0&&Je(e,"workdirInit")>0}function ko(e){if(!ce(e))return"";let t=R(e.id,e.packageId);return t===""?"":`${t}@${R(e.version)}`}function wn(e,t){let s=R(e?.id,e?.packageId),o=R(e?.version);if(typeof t?.iconUrl=="function"&&s!==""&&o!=="")try{let i=t.iconUrl(s,o);if(typeof i=="string"&&i.trim()!=="")return i.trim()}catch{}let r=R(e?.avatarUrl);return r.startsWith("data:")||/^https?:\/\//i.test(r)?r:""}function Bn(e,t){let s=t?.error;if(ce(s))return Ue(e,s);let o=Number(t?.errorStatus??t?.statusCode),r=t?.errorStatus!==void 0&&t?.errorStatus!==null||t?.statusCode!==void 0&&t?.statusCode!==null,i=typeof t?.errorCode=="string"&&t.errorCode.trim()!==""?t.errorCode.trim():void 0,a=typeof s=="string"?s.trim():"";return a!==""||r||i!==void 0?Ue(e,{code:i,status:Number.isFinite(o)&&o>=0?o:0,message:a,serverError:a!==""?a:void 0}):e("market.loadFailed")}function xn(e){if(typeof e?.status=="string"&&e.status==="error")return!0;let t=e?.error;return!!(ce(t)||typeof t=="string"&&t.trim()!=="")}function Sn({src:e}){let[t,s]=l.default.useState(!1);return l.default.useEffect(()=>{s(!1)},[e]),typeof e!="string"||e===""||t?null:l.default.createElement("span",{className:"dshBotsAvatar","aria-hidden":"true"},l.default.createElement("img",{src:e,alt:"",onError:()=>s(!0)}))}function Cn(e){if(Array.isArray(e))return e.filter(ce);if(ce(e)){if(Array.isArray(e.bots))return e.bots.filter(ce);if(Array.isArray(e.entries))return e.entries.filter(ce);if(Array.isArray(e.items))return e.items.filter(ce)}return[]}function Tn(e){return(Array.isArray(e)?e:ce(e)&&Array.isArray(e.versions)?e.versions:[]).filter(ce)}function An(e){return e==="active"?"market.statusActive":e==="withdrawn"?"market.statusWithdrawn":e==="delisted"?"market.statusDelisted":""}function Nn(e,t){let s=An(t);return s!==""?e(s):t}function fs(e){let t=[];typeof globalThis<"u"&&typeof globalThis.confirm=="function"&&t.push(globalThis.confirm),typeof window<"u"&&typeof window.confirm=="function"&&window.confirm!==globalThis.confirm&&t.push(window.confirm);for(let s of t)try{return s(e)!==!1}catch{return!1}return!1}function wo(e){try{let t=e();t!==null&&typeof t=="object"&&typeof t.catch=="function"&&t.catch(()=>{})}catch{}}function In(e){let t=l.default.useCallback(o=>{if(e&&typeof e.subscribe=="function"){let r=e.subscribe(o);return typeof r=="function"?r:()=>{}}return()=>{}},[e]),s=l.default.useCallback(()=>{if(e&&typeof e.getSnapshot=="function")try{let o=e.getSnapshot();return o&&typeof o=="object"?o:null}catch{return null}return null},[e]);return l.default.useSyncExternalStore(t,s,s)}function Co({store:e,api:t,sessions:s,ui:o,t:r,locale:i,onOpenCreate:a,onOpenPublish:d,onBackHome:c,refreshCatalog:g,onTabChange:B,onDismissNotice:p,notice:M,publishRevision:O=0}){let T=In(e),_=bn(i,r),n=gn(_,r),j=ms(_),[W,q]=l.default.useState(null),[v,F]=l.default.useState("all"),[H,U]=l.default.useState(""),[G,be]=l.default.useState("all"),[K,ie]=l.default.useState(null),[te,pe]=l.default.useState({key:"",status:"idle",manifest:null}),[ke,C]=l.default.useState(null),[k,Q]=l.default.useState({status:"idle",entries:[],error:null}),[$,V]=l.default.useState(null),[E,se]=l.default.useState(""),[h,S]=l.default.useState(null),[Y,J]=l.default.useState({}),X=l.default.useRef(0),x=l.default.useRef({}),le=l.default.useRef(O),Ie=l.default.useRef(new Map),w=l.default.useRef(null),D=K!==null?ko(K):"";l.default.useEffect(()=>{let u=!0;return!t||typeof t.audience!="function"?()=>{u=!1}:(Promise.resolve().then(()=>t.audience()).then(P=>{u&&q(ce(P)?P:null)},()=>{u&&q(null)}),()=>{u=!1})},[t]),l.default.useEffect(()=>()=>{X.current+=1},[]),l.default.useEffect(()=>{if(!ce(K)||D==="")return;let u=K;if(!kn(u)){pe({key:D,status:"ready",manifest:null});return}let P=Ie.current.get(D);if(ce(P)){pe({key:D,status:"ready",manifest:P});return}if(!t||typeof t.download!="function"){pe({key:D,status:"error",manifest:null});return}let z=!1;return pe({key:D,status:"loading",manifest:null}),Promise.resolve().then(()=>t.download({id:u.id,version:u.version})).then(re=>{if(z)return;let Be=ce(re?.manifest)?re.manifest:null;if(Be===null){pe({key:D,status:"error",manifest:null});return}Ie.current.set(D,Be),pe({key:D,status:"ready",manifest:Be})},()=>{z||pe({key:D,status:"error",manifest:null})}),()=>{z=!0}},[D,t]),l.default.useEffect(()=>{if(K===null)return;let u=typeof document<"u"?document:void 0,P=typeof window<"u"?window:void 0,z=u&&u.activeElement?u.activeElement:null,re=w.current;if(re&&typeof re.focus=="function")try{re.focus()}catch{}function Be(je){if(je&&(je.key==="Escape"||je.key==="Esc")){if(typeof je.preventDefault=="function")try{je.preventDefault()}catch{}ie(null)}}return u&&typeof u.addEventListener=="function"&&u.addEventListener("keydown",Be),P&&P!==u&&typeof P.addEventListener=="function"&&P.addEventListener("keydown",Be),()=>{if(u&&typeof u.removeEventListener=="function"&&u.removeEventListener("keydown",Be),P&&P!==u&&typeof P.removeEventListener=="function"&&P.removeEventListener("keydown",Be),z&&typeof z.focus=="function")try{z.focus()}catch{}}},[K]);let f=l.default.useCallback(()=>{if(e&&typeof e.refreshCatalog=="function")return e.refreshCatalog({force:!0});if(typeof g=="function")return g({force:!0})},[e,g]),b=l.default.useCallback(()=>{if(typeof g=="function")return g({force:!0});if(e&&typeof e.refreshCatalog=="function")return e.refreshCatalog({force:!0})},[e,g]),L=l.default.useCallback(async u=>{let P=++X.current;Q({status:"loading",entries:[],error:null});try{let z=await t.manage(u);if(P!==X.current)return;Q({status:"ready",entries:Cn(z),error:null})}catch(z){if(P!==X.current)return;Q({status:"error",entries:[],error:z})}},[t]),fe=l.default.useCallback(async u=>{let P=(x.current[u]??0)+1;x.current[u]=P,J(z=>({...z,[u]:{status:"loading",versions:Array.isArray(z[u]?.versions)?z[u].versions:[],error:null}}));try{let z=await t.versions(u);if(x.current[u]!==P)return;J(re=>({...re,[u]:{status:"ready",versions:Tn(z),error:null}}))}catch(z){if(x.current[u]!==P)return;J(re=>({...re,[u]:{status:"error",versions:[],error:z}}))}},[t]);l.default.useEffect(()=>{if(O===le.current)return;le.current=O,x.current={},J({});let u=v==="admin"?"all":v==="mine"?"mine":null;u!==null&&L(u),typeof h=="string"&&h!==""&&fe(h)},[O,v,h,L,fe]);let qe=l.default.useCallback(async u=>{let P;try{P=Promise.resolve(f())}catch{P=Promise.resolve()}await Promise.allSettled([L(u),P])},[L,f]),Ee=l.default.useCallback(u=>{F(u),V(null),typeof B=="function"&&B(u),u==="mine"?(C("mine"),L("mine")):u==="admin"&&(C("all"),L("all"))},[L,B]);async function xe(u){let P=R(u?.id,u?.packageId);if(P!==""){if(h===P){S(null);return}S(P),await fe(P)}}async function we(u){let P=R(u?.id);if(!(P===""||!t||typeof t.withdraw!="function")&&fs(n("market.withdrawConfirm",{title:mt(u)}))){V(null),se(`withdraw:${P}`);try{await t.withdraw({id:P,reason:void 0}),await qe(ke??"mine")}catch(z){V(z)}finally{se("")}}}async function Ne(u,P){if(!(u===""||P===""||!t||typeof t.deleteVersion!="function")&&fs(n("market.deleteVersionConfirm",{version:P}))){V(null),se(`delete-version:${u}:${P}`);try{await t.deleteVersion({id:u,version:P}),await fe(u),await qe(ke??"mine")}catch(z){V(z)}finally{se("")}}}async function oe(u,P){let z=R(u?.id);if(!(z===""||!t||typeof t.setStatus!="function"||!fs(n(P==="delisted"?"market.delistConfirm":"market.restoreConfirm",{title:mt(u)})))){V(null),se(`status:${z}`);try{await t.setStatus({id:z,status:P,reason:void 0}),await qe("all")}catch(Be){V(Be)}finally{se("")}}}function De(){let u=v==="all"||v==="enterprise"||v==="team";wo(()=>{let P;try{P=Promise.resolve(f())}catch{P=Promise.resolve()}return!u&&ke!==null?Promise.allSettled([P,L(ke)]):P})}let Oe=ce(T?.catalog)?T.catalog:{},Ke=typeof Oe.status=="string"?Oe.status:"idle",N=xn(Oe),Ce=N?Bn(n,Oe):"",me=Array.isArray(Oe.entries)?Oe.entries.filter(ce):[],We=Array.isArray(Oe.categories)?Oe.categories:[],Le=vn(T?.desktop?.bindings),it=W?.user?.role==="admin",Pt=H.trim().toLowerCase(),at=me.filter(u=>v==="enterprise"&&u.sourceType!=="enterprise"||v==="team"&&u.sourceType!=="team"||G!=="all"&&R(u.category)!==G?!1:Pt===""?!0:[mt(u),Wt(u,"zh"),Wt(u,"en"),R(u.owner,u.publisher),R(u.packageId,u.id),R(u.teamName,u.team),R(u.category)].join(" ").toLowerCase().includes(Pt)),bt=[["all",n("market.tabAll")],["enterprise",n("market.tabEnterprise")],["team",n("market.tabTeam")],["mine",n("market.tabMine")]];it&&bt.push(["admin",n("market.tabAdmin")]);let Rt=v==="all"||v==="enterprise"||v==="team";function Mt(u){let P=R(u.id,u.packageId),z=mt(u),re=Wt(u,_),Be=R(u.owner,u.publisher),je=R(u.version),Fe=go(u.updatedAt??u.createdAt,_),$e=Je(u,"skills"),Xe=Je(u,"connectors"),Qe=yo(u,Le),et=vo(u,Le),gt=u.mine===!0,yt=wn(u,t),st=[Be!==""?n("market.publisher",{owner:Be}):"",je!==""?n("market.version",{version:je}):"",Fe!==""?n("market.updatedAt",{time:Fe}):""].filter(Boolean).join(" \xB7 ");return l.default.createElement("div",{key:P,className:"dshBotsCard","data-market-card":P},l.default.createElement("div",{className:"dshBotsRow"},l.default.createElement(Sn,{src:yt}),l.default.createElement("h4",{className:"dshBotsCardTitle"},z),l.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeSource","data-market-source":R(u.sourceType)},ps(u,n)),et?l.default.createElement("span",{className:"dshBotsBadge","data-market-created":!0},n("market.created")):null,gt?l.default.createElement("span",{className:"dshBotsBadge","data-market-published":!0},n("market.published")):null,Qe?l.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain","data-market-updatable":!0},n("market.updatable")):null),re!==""?l.default.createElement("p",{className:"dshBotsCardDesc"},re):null,st!==""?l.default.createElement("p",{className:"dshBotsCardMeta"},st):null,l.default.createElement("p",{className:"dshBotsCardMeta","data-market-counts":!0},n("market.skills",{count:$e})," \xB7 ",n("market.connectors",{count:Xe})),l.default.createElement("div",{className:"dshBotsCardActions"},l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-market-detail-open":P,onClick:()=>ie(u)},n("market.detail")),l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall","data-market-create":P,onClick:()=>a?.("market",u)},n("market.create"))))}function Lt(){let u=me.length>0,P;return Ke==="error"||N&&!u?P=l.default.createElement("div",{className:"dshBotsEmpty","data-market-catalog-error":!0},l.default.createElement("p",{className:"dshBotsError",role:"alert"},Ce),l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-market-retry":!0,onClick:()=>wo(b)},n("common.retry"))):u?at.length===0?P=l.default.createElement("div",{className:"dshBotsEmpty","data-market-empty":!0},n("market.emptySearch")):P=l.default.createElement("div",{className:"dshBotsGrid","data-market-grid":!0},at.map(z=>Mt(z))):P=Ke==="loading"||Ke==="idle"?l.default.createElement("div",{className:"dshBotsLoading"},n("common.loading")):l.default.createElement("div",{className:"dshBotsEmpty","data-market-empty":!0},n("market.empty")),l.default.createElement(l.default.Fragment,null,l.default.createElement("div",{className:"dshBotsRow","data-market-toolbar":!0},l.default.createElement("label",{className:"dshBotsField",htmlFor:"dsh-bots-market-search"},l.default.createElement("span",{className:"dshBotsHint"},n("market.search")),l.default.createElement("input",{id:"dsh-bots-market-search",type:"search",className:"dshBotsHistorySearchInput","data-market-search":!0,value:H,placeholder:n("market.searchPlaceholder"),onChange:z=>U(z.target.value)}))),l.default.createElement("div",{className:"dshBotsChips","data-market-categories":!0},l.default.createElement("button",{type:"button",className:`dshBotsChip${G==="all"?" dshBotsChipActive":""}`,"data-market-category":"all",onClick:()=>be("all")},n("market.allCategories")),We.map(z=>{let re=Bo(z);return re===""?null:l.default.createElement("button",{key:re,type:"button",className:`dshBotsChip${G===re?" dshBotsChipActive":""}`,"data-market-category":re,onClick:()=>be(re)},xo(z,j))})),P)}function Ot(u,P){let z=ce(P)?P:{status:"idle",versions:[],error:null},re;return z.status==="loading"||z.status==="idle"?re=l.default.createElement("p",{className:"dshBotsHint"},n("common.loading")):z.status==="error"?re=l.default.createElement("div",{className:"dshBotsRow"},l.default.createElement("p",{className:"dshBotsError",role:"alert"},Ue(n,z.error)),l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-market-versions-retry":u,onClick:()=>{fe(u)}},n("common.retry"))):!Array.isArray(z.versions)||z.versions.length===0?re=l.default.createElement("p",{className:"dshBotsHint"},n("market.versionsEmpty")):re=l.default.createElement("ul",{className:"dshBotsList"},z.versions.map((Be,je)=>{let Fe=R(Be.version);if(Fe==="")return null;let $e=E===`delete-version:${u}:${Fe}`;return l.default.createElement("li",{key:`${Fe}-${je}`,className:"dshBotsListItem","data-market-version":Fe},l.default.createElement("span",null,n("market.version",{version:Fe})),Be.latest===!0?l.default.createElement("span",{className:"dshBotsBadge","data-market-latest":!0},n("market.latest")):null,l.default.createElement("span",{className:"dshBotsSpacer"}),l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger","data-market-delete-version":Fe,disabled:$e,onClick:()=>{Ne(u,Fe)}},n("market.deleteVersion")))})),l.default.createElement("div",{className:"dshBotsGroup","data-market-versions":u},l.default.createElement("div",{className:"dshBotsGroupTitle"},n("market.versions")),re)}function Zt(u,P){let z=R(u.id,u.packageId),re=mt(u),Be=R(u.status,"active"),je=R(u.statusReason,u.reason),Fe=R(u.latestVersion,u.version),$e=R(u.owner,u.publisher),Xe=h===z,Qe=E===`withdraw:${z}`,et=E===`status:${z}`;return l.default.createElement("div",{key:z,className:"dshBotsCard","data-market-manage-row":z,"data-market-manage-mode":P},l.default.createElement("div",{className:"dshBotsRow"},l.default.createElement("h4",{className:"dshBotsCardTitle"},re),l.default.createElement("span",{className:"dshBotsBadge","data-market-status":Be},Nn(n,Be)),l.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeSource"},ps(u,n))),je!==""?l.default.createElement("p",{className:"dshBotsCardMeta","data-market-status-reason":!0},n("market.reason",{reason:je})):null,l.default.createElement("p",{className:"dshBotsCardMeta"},[$e!==""?n("market.publisher",{owner:$e}):"",Fe!==""?n("market.latestVersion",{version:Fe}):""].filter(Boolean).join(" \xB7 ")),l.default.createElement("div",{className:"dshBotsCardActions"},P==="mine"?l.default.createElement(l.default.Fragment,null,l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-market-versions-toggle":z,onClick:()=>{xe(u)}},n("market.versions")),Be==="delisted"?l.default.createElement("span",{className:"dshBotsHint","data-market-delisted-hint":!0},n("market.delistedHint")):l.default.createElement(l.default.Fragment,null,l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall","data-market-publish-new":z,onClick:()=>d?.(null,{entry:u})},n("market.publishNewVersion")),l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnDanger dshBotsBtnSmall","data-market-withdraw":z,disabled:Qe,onClick:()=>{we(u)}},n("market.withdraw")))):l.default.createElement(l.default.Fragment,null,Be==="delisted"?l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall","data-market-restore":z,disabled:et,onClick:()=>{oe(u,"active")}},n("market.restore")):l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnDanger dshBotsBtnSmall","data-market-delist":z,disabled:et,onClick:()=>{oe(u,"delisted")}},n("market.delist")),l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-market-versions-toggle":z,onClick:()=>{xe(u)}},n("market.versions")))),Xe?Ot(z,Y[z]):null)}function Qt(){let u=ke??(v==="admin"?"all":"mine"),P=u==="all"?"admin":"mine",z=Array.isArray(k.entries)?k.entries:[],re;return k.status==="loading"||k.status==="idle"?re=l.default.createElement("div",{className:"dshBotsLoading","data-market-manage-loading":!0},n("common.loading")):k.status==="error"?re=l.default.createElement("div",{className:"dshBotsEmpty","data-market-manage-error":!0},l.default.createElement("p",{className:"dshBotsError",role:"alert"},k.error!==null&&k.error!==void 0?Ue(n,k.error):n("market.manageFailed")),l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-market-manage-retry":!0,onClick:()=>{L(u)}},n("common.retry"))):z.length===0?re=l.default.createElement("div",{className:"dshBotsEmpty","data-market-manage-empty":!0},n(P==="admin"?"market.adminEmpty":"market.mineEmpty")):re=l.default.createElement("div",{className:"dshBotsList","data-market-manage-list":!0},z.map(Be=>Zt(Be,P))),l.default.createElement(l.default.Fragment,null,$!=null?l.default.createElement("p",{className:"dshBotsError",role:"alert","data-market-error":!0},Ue(n,$)):null,re)}function ye(){let u=K;if(!ce(u))return null;let P=mt(u),z=Wt(u,_),re=R(u.owner,u.publisher),Be=R(u.version),je=go(u.updatedAt??u.createdAt,_),Fe=R(u.category),$e=Fe!==""?yn(Fe,We,j):"",Xe=R(u.license),Qe=R(u.minDesktopVersion),et=yo(u,Le),gt=vo(u,Le),yt=u.mine===!0,st=ko(u),vt=te.key===st,kt=vt&&te.status==="ready"&&ce(te.manifest)?te.manifest:null,Jt=!kt&&(!vt||te.status==="idle"||te.status==="loading"),ze=So(u,kt),wt=ze.skills.length>0?ze.skills.length:Je(u,"skills"),Bt=ze.connectors.length>0?ze.connectors.length:Je(u,"connectors"),I=ze.tasks.length>0?ze.tasks.length:Je(u,"tasks"),A=ze.workdirInit.length>0?ze.workdirInit.length:Je(u,"workdirInit"),ne=n(Jt?"common.loading":"create.detailAfterCreate"),Te=[re!==""?n("market.publisher",{owner:re}):"",je!==""?n("market.updatedAt",{time:je}):"",$e!==""?n("market.category",{category:$e}):"",Xe!==""?n("market.license",{license:Xe}):"",Qe!==""?n("market.minDesktopVersion",{version:Qe}):""].filter(Boolean),Ae;ze.skills.length>0?Ae=l.default.createElement("ul",{className:"dshBotsList"},ze.skills.map((de,Pe)=>{let Me=R(de.name,de.title)||`#${Pe+1}`,lt=R(de.description);return l.default.createElement("li",{key:`${Me}-${Pe}`,className:"dshBotsListItem","data-market-skill":Me},l.default.createElement("span",null,Me),lt!==""?l.default.createElement("span",{className:"dshBotsCardMeta"},lt):null)})):wt===0?Ae=l.default.createElement("p",{className:"dshBotsHint"},n("create.skillsEmpty")):Ae=l.default.createElement("p",{className:"dshBotsHint","data-market-detail-placeholder":"skills"},ne);let he;ze.connectors.length>0?he=l.default.createElement("ul",{className:"dshBotsList"},ze.connectors.map((de,Pe)=>{let Me=R(de.name,de.id)||`#${Pe+1}`,Ge=At(de.requiredSecrets).map(Ye=>R(Ye.name,Ye.label)).filter(Ye=>Ye!=="");return l.default.createElement("li",{key:`${Me}-${Pe}`,className:"dshBotsListItem","data-market-connector":R(de.id,Me)},l.default.createElement("span",null,Me),Ge.length>0?l.default.createElement("span",{className:"dshBotsCardMeta","data-market-secrets":!0},n("create.secretsLabel",{names:Ge.join(", ")})):null)})):Bt===0?he=l.default.createElement("p",{className:"dshBotsHint"},n("create.connectorsEmpty")):he=l.default.createElement("p",{className:"dshBotsHint","data-market-detail-placeholder":"connectors"},ne);let Ve;ze.tasks.length>0?Ve=l.default.createElement("ul",{className:"dshBotsList"},ze.tasks.map((de,Pe)=>{let Me=R(de.title,de.name,de.key)||`#${Pe+1}`;return l.default.createElement("li",{key:`${R(de.key)||Me}-${Pe}`,className:"dshBotsListItem","data-market-task":R(de.key)||Me},l.default.createElement("span",null,Me),l.default.createElement("span",{className:"dshBotsBadge","data-market-task-off":!0},n("create.tasksDefaultOff")))})):I===0?Ve=l.default.createElement("p",{className:"dshBotsHint"},n("create.tasksEmpty")):Ve=l.default.createElement("p",{className:"dshBotsHint","data-market-detail-placeholder":"tasks"},ne);let _e;return ze.workdirInit.length>0?_e=l.default.createElement("ul",{className:"dshBotsList"},ze.workdirInit.map((de,Pe)=>{let Me=R(de.path,de.name)||`#${Pe+1}`;return l.default.createElement("li",{key:`${Me}-${Pe}`,className:"dshBotsListItem","data-market-workdir-file":Me},l.default.createElement("span",null,Me))})):A===0?_e=l.default.createElement("p",{className:"dshBotsHint"},n("market.workdirEmpty")):_e=l.default.createElement("p",{className:"dshBotsHint","data-market-detail-placeholder":"workdir"},ne),l.default.createElement("div",{className:"dshBotsModalBackdrop",role:"presentation","data-market-detail-backdrop":!0,onClick:de=>{de.target===de.currentTarget&&ie(null)}},l.default.createElement("div",{ref:w,tabIndex:-1,className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-market-detail-title","data-market-detail":!0,"data-bot-dialog":"market-detail"},l.default.createElement("div",{className:"dshBotsModalHead"},l.default.createElement("h3",{id:"dsh-bots-market-detail-title",className:"dshBotsModalTitle","data-market-detail-title":!0},P),l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-market-detail-close":!0,onClick:()=>ie(null)},n("common.close"))),l.default.createElement("div",{className:"dshBotsModalBody"},l.default.createElement("div",{className:"dshBotsRow"},l.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeSource","data-market-detail-source":!0},ps(u,n)),Be!==""?l.default.createElement("span",{className:"dshBotsBadge"},n("market.version",{version:Be})):null,gt?l.default.createElement("span",{className:"dshBotsBadge","data-market-detail-created":!0},n("market.created")):null,yt?l.default.createElement("span",{className:"dshBotsBadge","data-market-detail-published":!0},n("market.published")):null,et?l.default.createElement("span",{className:"dshBotsBadge dshBotsBadgeMain","data-market-detail-updatable":!0},n("market.updatable")):null),z!==""?l.default.createElement("p",{className:"dshBotsCardDesc"},z):l.default.createElement("p",{className:"dshBotsHint"},n("market.descriptionEmpty")),l.default.createElement("div",{className:"dshBotsGroup","data-market-detail-summary":!0},l.default.createElement("div",{className:"dshBotsGroupTitle"},n("market.summary")),l.default.createElement("ul",{className:"dshBotsList"},l.default.createElement("li",{className:"dshBotsListItem","data-market-summary-skill":!0},n("market.skills",{count:wt})),l.default.createElement("li",{className:"dshBotsListItem","data-market-summary-connector":!0},n("market.connectors",{count:Bt})),l.default.createElement("li",{className:"dshBotsListItem","data-market-summary-task":!0},n("market.tasks",{count:I})),l.default.createElement("li",{className:"dshBotsListItem","data-market-summary-workdir":!0},n("market.workdirInit",{count:A})))),Te.length>0?l.default.createElement("div",{className:"dshBotsGroup","data-market-detail-info":!0},l.default.createElement("div",{className:"dshBotsGroupTitle"},n("market.info")),l.default.createElement("ul",{className:"dshBotsList"},Te.map((de,Pe)=>l.default.createElement("li",{key:`${de}-${Pe}`,className:"dshBotsListItem"},de)))):null,l.default.createElement("div",{className:"dshBotsGroup","data-market-detail-skills":!0},l.default.createElement("div",{className:"dshBotsGroupTitle"},n("create.skills")," \xB7 ",n("market.skills",{count:wt})),Ae),l.default.createElement("div",{className:"dshBotsGroup","data-market-detail-connectors":!0},l.default.createElement("div",{className:"dshBotsGroupTitle"},n("create.connectors")," \xB7 ",n("market.connectors",{count:Bt})),he),l.default.createElement("div",{className:"dshBotsGroup","data-market-detail-tasks":!0},l.default.createElement("div",{className:"dshBotsGroupTitle"},n("create.tasks")," \xB7 ",n("market.tasks",{count:I})),Ve),l.default.createElement("div",{className:"dshBotsGroup","data-market-detail-workdir":!0},l.default.createElement("div",{className:"dshBotsGroupTitle"},n("market.workdirFiles")," \xB7 ",n("market.workdirInit",{count:A})),_e)),l.default.createElement("div",{className:"dshBotsModalFooter"},l.default.createElement("button",{type:"button",className:"dshBotsBtn","data-market-detail-cancel":!0,onClick:()=>ie(null)},n("common.close")),l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary","data-market-detail-create":!0,onClick:()=>{let de=K;ie(null),a?.("market",de)}},n("market.create")))))}return l.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"market"},l.default.createElement("header",{className:"dshBotsHeader"},l.default.createElement("div",null,l.default.createElement("h2",{className:"dshBotsTitle"},n("market.title")),l.default.createElement("p",{className:"dshBotsSubtitle"},n("market.subtitle"))),l.default.createElement("div",{className:"dshBotsRow"},typeof c=="function"?l.default.createElement("button",{type:"button",className:"dshBotsBtn","data-market-back":!0,onClick:()=>c()},n("market.backHome")):null,l.default.createElement("button",{type:"button",className:"dshBotsBtn","data-market-refresh":!0,onClick:De},n("common.refresh")),l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary","data-market-new-bot":!0,onClick:()=>a?.("blank")},n("market.newBot")))),typeof M=="string"&&M!==""?l.default.createElement("div",{className:"dshBotsRow","data-market-notice-row":!0},l.default.createElement("p",{className:"dshBotsHint",role:"status","data-market-notice":!0},M),typeof p=="function"?l.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-market-notice-close":!0,onClick:()=>p()},n("common.close")):null):null,l.default.createElement("div",{className:"dshBotsChips",role:"tablist","aria-label":n("market.title"),"data-market-tabs":!0},bt.map(([u,P])=>l.default.createElement("button",{key:u,type:"button",role:"tab","aria-selected":v===u,className:`dshBotsChip${v===u?" dshBotsChipActive":""}`,"data-market-tab":u,onClick:()=>Ee(u)},P))),Rt?Lt():Qt(),K!==null?ye():null)}var y=dt(require("react"),1);var En=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u,To=/^[a-z][a-z0-9._-]{2,99}$/u,Dn=80,Ao=2e3,Pn=64,Mn=Object.freeze([{id:"general",labelKey:"publish.categoryGeneral"},{id:"office",labelKey:"publish.categoryOffice"},{id:"data",labelKey:"publish.categoryData"},{id:"design",labelKey:"publish.categoryDesign"},{id:"development",labelKey:"publish.categoryDevelopment"},{id:"sales",labelKey:"publish.categorySales"},{id:"finance",labelKey:"publish.categoryFinance"},{id:"hr",labelKey:"publish.categoryHr"},{id:"other",labelKey:"publish.categoryOther"}]),hs=Object.freeze({scope:"",teamId:"",title:"",descriptionZh:"",descriptionEn:"",category:"",license:"",version:""}),No=Object.freeze({status:"idle",manifest:null,files:null,error:null}),Io=Object.freeze({status:"idle",data:null,error:null});function Se(e){return e!==null&&typeof e=="object"&&!Array.isArray(e)}function ue(...e){for(let t of e)if(typeof t=="string"&&t.trim()!=="")return t.trim();return""}function bs(e){let t=/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/u.exec(typeof e=="string"?e.trim():"");return t?`${t[1]}.${t[2]}.${Number(t[3])+1}`:""}function Ln(e,t){let s=ue(t?.packageId);if(To.test(s))return s;let o=ue(e).toLowerCase().replace(/[^a-z0-9._-]+/gu,"-").replace(/^[^a-z]+/u,"").replace(/-{2,}/gu,"-");return o===""&&(o="bot"),o.length<3&&(o=`${o}-bot`),o=o.slice(0,100).replace(/[-._]+$/u,""),To.test(o)?o:"bot"}function On(e){if(Se(e)){let t=bs(e.version);if(t!=="")return t}return"0.1.0"}function Do(e){if(typeof e=="string"&&e.trim()!=="")return e.trim();if(!Se(e))return"";try{if(typeof e.getSnapshot=="function"){let t=e.getSnapshot();if(typeof t=="string"&&t.trim()!=="")return t.trim();if(Se(t)&&typeof t.active=="string"&&t.active.trim()!=="")return t.active.trim()}}catch{}return typeof e.active=="string"&&e.active.trim()!==""?e.active.trim():typeof e.language=="string"&&e.language.trim()!==""?e.language.trim():""}function Po(e){if(typeof e!="function")return"";try{let t=e("market.tabAll");return typeof t!="string"||t===""?"":t===He("zh","market.tabAll")?"zh-CN":t===He("en","market.tabAll")?"en":/[\u3400-\u9fff]/u.test(t)?"zh-CN":"en"}catch{return""}}function Mo(e,t){let s=y.default.useCallback(i=>{if(e&&typeof e.subscribe=="function"){let a=e.subscribe(i);return typeof a=="function"?a:()=>{}}return()=>{}},[e]),o=y.default.useCallback(()=>Do(e),[e]),r=y.default.useSyncExternalStore(s,o,o);return y.default.useCallback((i,a)=>{if(typeof t=="function")try{let d=t(i,a);if(typeof d=="string"&&d!==""&&d!==i)return d}catch{}return He(r||Po(t)||"en",i,a)},[t,r])}function Gt(e){return typeof e=="string"?e.trim():Se(e)?ue(e.detail,e.serverError,e.error,e.message):""}function gs(e){if(!Se(e))return!1;let t=typeof e.status=="number"&&Number.isFinite(e.status)?e.status:0,s=typeof e.code=="string"&&e.code.trim()!==""?e.code.trim():"";return t>0?!1:s===""||s==="bot/error"}function jn(e,t){if(Se(t)){if(t.status===401)return e("error.relogin");let s=Ue(e,t);if(s!==e("error.failed")&&s!=="error.failed")return s;if(gs(t))return e("error.failed");let o=Gt(t);if(o!=="")return`${e("publish.exportFailed")} ${o}`}return e("publish.exportFailed")}function Fn(e,t){if(Se(t)){if(t.status===401)return e("error.relogin");let s=Ue(e,t);if(s!==e("error.failed")&&s!=="error.failed")return s;if(gs(t))return e("error.failed");let o=Gt(t);if(o!=="")return`${e("publish.audienceFailed")} ${o}`}return e("publish.audienceFailed")}function zn(e,t){if(!Se(t))return e("error.failed");if(t.status===401)return e("error.relogin");if(t.status===403||t.status===409){let r=Gt(t);if(r!=="")return r}let s=Ue(e,t);if(s!==e("error.failed")&&s!=="error.failed")return s;if(gs(t))return e("error.failed");let o=Gt(t);return o!==""?o:e("error.failed")}function Hn(e){return typeof e=="string"?e.trim():Se(e)&&typeof e.id=="string"?e.id.trim():""}function qn(e,t){if(typeof e=="string")return e;if(!Se(e))return"";if(typeof e.name=="string"&&e.name.trim()!=="")return e.name.trim();if(Se(e.name)){let s=t?ue(e.name.zh,e.name.en):ue(e.name.en,e.name.zh);if(s!=="")return s}return ue(e.label,e.id)}function Wn(e,t,s){if(Array.isArray(e)&&e.length>0){let o=[];for(let r of e){let i=Hn(r);i!==""&&o.push({id:i,label:qn(r,t)||i})}if(o.length>0)return o}return Mn.map(o=>({id:o.id,label:s(o.labelKey)}))}function Gn(e,t){return t(e==="enterprise"?"publish.scopeEnterprise":"publish.scopeTeam")}function Eo(e){return Se(e)?{scope:ue(e.scope,e.sourceType),teamId:ue(e.teamId),title:ue(e.title,e.name),descriptionZh:"",descriptionEn:ue(e.descriptionEn),category:"",license:"",version:bs(e.version)}:{...hs}}function Vn(e,t,s,o){let r={...e},i=(p,M)=>{o.has(p)||typeof r[p]=="string"&&r[p].trim()!==""||typeof M=="string"&&M!==""&&(r[p]=M)};i("title",ue(s?.title,s?.name,t.name)),i("descriptionZh",ue(t.description,s?.descriptionZh)),i("descriptionEn",ue(s?.descriptionEn,t.descriptionEn));let a=ue(t.category),d=a!==""&&a!=="other"?a:ue(s?.category,a,"other");i("category",d);let c=ue(t.license),g=c!==""&&c!=="Internal"?c:ue(s?.license,c,"Internal");i("license",g);let B=s&&bs(s.version)||ue(t.version);return i("version",B),r}function _n(e,t){let s=Se(e)&&Array.isArray(e.teams)?e.teams:[],o=[],r=new Set;for(let d of s){if(!Se(d))continue;let c=ue(d.id);c===""||r.has(c)||(r.add(c),o.push({id:c,name:ue(d.name,c)}))}let i=ue(e?.user?.role).toLowerCase()==="admin",a=ue(t?.teamId);return a!==""&&!r.has(a)&&i&&o.unshift({id:a,name:ue(t?.teamName,t?.team,a)}),o}function Yn(e){if(!Se(e))return[];let s=ue(e.user?.role).toLowerCase()==="admin",o=Array.isArray(e.capabilities?.botScopes)?e.capabilities.botScopes:[],r=[];for(let i of o)i!=="team"&&i!=="enterprise"||i==="enterprise"&&!s||r.includes(i)||r.push(i);return r}function Lo({open:e,bot:t,existing:s=null,bots:o,runtime:r,api:i,t:a,locale:d,categories:c,onClose:g,onPublished:B}){let p=Mo(d,a),M=/^zh/i.test(String(Do(d)||Po(a)||"")),O=Se(t)?ue(t.id):"",T=Se(s)?`${ue(s.packageId,s.id)}@${ue(s.version)}`:"",_=y.default.useRef(s);_.current=s;let[n,j]=y.default.useState(0),[W,q]=y.default.useState(0),[v,F]=y.default.useState(No),[H,U]=y.default.useState(Io),[G,be]=y.default.useState(()=>e?Eo(s):{...hs}),[K,ie]=y.default.useState(!1),[te,pe]=y.default.useState(""),ke=y.default.useRef(new Set);y.default.useEffect(()=>{if(!e){ke.current=new Set,F(No),U(Io),be({...hs}),ie(!1),pe("");return}ke.current=new Set,ie(!1),pe(""),be(Eo(_.current))},[e,O,T]),y.default.useEffect(()=>{if(!e)return;let N=!1;if(F({status:"loading",manifest:null,files:null,error:null}),O===""||!r||typeof r.exportTemplate!="function"){F({status:"error",manifest:null,files:null,error:null});return}let Ce={packageId:Ln(O,_.current),version:On(_.current)};return Promise.resolve().then(()=>r.exportTemplate(O,Ce)).then(me=>{if(N)return;if(!Se(me)||!Se(me.manifest)||!Se(me.files)){F({status:"error",manifest:null,files:null,error:null});return}let We=me.files;F({status:"ready",manifest:me.manifest,files:We,error:null}),be(Le=>Vn(Le,me.manifest,_.current,ke.current))},me=>{N||F({status:"error",manifest:null,files:null,error:me??null})}),()=>{N=!0}},[e,O,r,n]),y.default.useEffect(()=>{if(!e)return;let N=!1;if(U({status:"loading",data:null,error:null}),!i||typeof i.audience!="function"){U({status:"error",data:null,error:null});return}return Promise.resolve().then(()=>i.audience()).then(Ce=>{if(!N){if(!Se(Ce)){U({status:"error",data:null,error:null});return}U({status:"ready",data:Ce,error:null})}},Ce=>{N||U({status:"error",data:null,error:Ce??null})}),()=>{N=!0}},[e,i,W]);let C=H.status==="ready"?H.data:null,k=y.default.useMemo(()=>Yn(C),[C]),Q=k.join("|"),$=y.default.useMemo(()=>_n(C,s),[C,T]),V=$.map(N=>N.id).join("|");y.default.useEffect(()=>{!e||H.status!=="ready"||be(N=>{if(k.includes(N.scope))return N;let Ce=ue(_.current?.scope,_.current?.sourceType),me=k.includes(Ce)?Ce:k[0]??"";return me===N.scope?N:{...N,scope:me}})},[e,H.status,H.data,Q]),y.default.useEffect(()=>{!e||H.status!=="ready"||be(N=>N.scope!=="team"||N.teamId===""||$.some(Ce=>Ce.id===N.teamId)?N:{...N,teamId:""})},[e,H.status,H.data,V]),y.default.useEffect(()=>{if(!e)return;let N=typeof document<"u"?document:void 0;if(!N||typeof N.addEventListener!="function")return;function Ce(me){if(me&&(me.key==="Escape"||me.key==="Esc")&&!K){if(typeof me.preventDefault=="function")try{me.preventDefault()}catch{}g?.()}}return N.addEventListener("keydown",Ce),()=>{N.removeEventListener("keydown",Ce)}},[e,K,g]);let E=v.status==="ready"&&Se(v.manifest)?v.manifest:null,se=E!==null&&Se(v.files),h=H.status==="ready",S=Array.isArray(E?.skills)?E.skills.length:0,Y=Array.isArray(E?.connectors)?E.connectors.length:0,J=Array.isArray(E?.tasks)?E.tasks.length:0,X=Array.isArray(E?.workdirInit)?E.workdirInit.length:0,x={teamId:G.teamId.trim(),title:G.title.trim(),descriptionZh:G.descriptionZh.trim(),descriptionEn:G.descriptionEn.trim(),category:G.category.trim(),license:G.license.trim(),version:G.version.trim()},le=x.title.length>=1&&x.title.length<=Dn,Ie=x.descriptionZh.length>=1&&x.descriptionZh.length<=Ao,w=x.descriptionEn.length<=Ao,D=x.license.length>=1&&x.license.length<=Pn,f=En.test(x.version),b=k.includes(G.scope),L=G.scope==="team"?$.length>0&&x.teamId!==""&&$.some(N=>N.id===x.teamId):!0,fe=!K&&se&&h&&b&&L&&le&&Ie&&w&&D&&f&&x.category!==""&&typeof i?.publish=="function",qe=y.default.useMemo(()=>{let N=Wn(c,M,p);return x.category!==""&&!N.some(Ce=>Ce.id===x.category)?[...N,{id:x.category,label:x.category}]:N},[c,M,p,x.category]);if(!e)return null;let Ee=te,xe=v.status==="error"?jn(p,v.error):"",we=H.status==="error"?Fn(p,H.error):"",Ne=Ee!==""?Ee:xe!==""?xe:we;function oe(N,Ce){ke.current.add(N),pe(""),be(me=>({...me,[N]:Ce}))}function De(){K||g?.()}async function Oe(N){if(N&&typeof N.preventDefault=="function"&&N.preventDefault(),!fe||K)return;ie(!0),pe("");let Ce={packageId:ue(s?.packageId,E.id),version:x.version,scope:G.scope,...G.scope==="team"?{teamId:x.teamId}:{},title:x.title,descriptionZh:x.descriptionZh,descriptionEn:x.descriptionEn,category:x.category,license:x.license},me={manifest:E,files:v.files};try{let We=await i.publish({template:me,meta:Ce}),Le=Se(We)&&Se(We.bot)?We.bot:t,it=Se(We)&&typeof We.version=="string"&&We.version.trim()!==""?We.version.trim():Ce.version;ie(!1);try{await B?.({bot:Le,version:it,scope:Ce.scope})}catch{}g?.()}catch(We){ie(!1),pe(zn(p,We))}}let Ke=ue(t?.name,s?.title);return y.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"publish",role:"presentation",onClick:N=>{N.target===N.currentTarget&&De()}},y.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-publish-title","data-bot-dialog":"publish"},y.default.createElement("div",{className:"dshBotsModalHead"},y.default.createElement("h3",{id:"dsh-bots-publish-title",className:"dshBotsModalTitle"},p("publish.title")),y.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-publish-close":!0,disabled:K,onClick:De},p("common.close"))),y.default.createElement("form",{className:"dshBotsModalForm",onSubmit:Oe,noValidate:!0},y.default.createElement("div",{className:"dshBotsModalBody"},Ke!==""?y.default.createElement("p",{className:"dshBotsHint","data-publish-bot":!0},p("publish.botLabel",{name:Ke})):null,v.status==="loading"||v.status==="idle"?y.default.createElement("p",{className:"dshBotsHint",role:"status","data-publish-export-status":"loading"},p("publish.exporting")):null,v.status==="error"?y.default.createElement("div",{className:"dshBotsRow","data-publish-export-error":!0},y.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-publish-export-retry":!0,disabled:K,onClick:()=>j(N=>N+1)},p("publish.retryExport"))):null,E!==null?y.default.createElement("div",{className:"dshBotsGroup","data-publish-preview":!0},y.default.createElement("div",{className:"dshBotsGroupTitle"},p("publish.previewTitle")),y.default.createElement("ul",{className:"dshBotsList"},y.default.createElement("li",{className:"dshBotsListItem","data-publish-count":"skills"},p("publish.previewSkills",{count:S})),y.default.createElement("li",{className:"dshBotsListItem","data-publish-count":"connectors"},p("publish.previewConnectors",{count:Y})),y.default.createElement("li",{className:"dshBotsListItem","data-publish-count":"tasks"},p("publish.previewTasks",{count:J})),y.default.createElement("li",{className:"dshBotsListItem","data-publish-count":"workdir"},p("publish.previewWorkdir",{count:X})))):null,y.default.createElement("p",{className:"dshBotsHint","data-publish-excluded":!0},p("publish.excludedNote")),y.default.createElement("div",{className:"dshBotsField","data-publish-scope-field":!0},y.default.createElement("label",{htmlFor:"dsh-bots-publish-scope"},p("publish.scope")),H.status==="loading"||H.status==="idle"?y.default.createElement("p",{className:"dshBotsHint"},p("common.loading")):null,H.status==="error"?y.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-publish-audience-retry":!0,disabled:K,onClick:()=>q(N=>N+1)},p("publish.retryAudience")):null,H.status==="ready"&&k.length>0?y.default.createElement("select",{id:"dsh-bots-publish-scope","data-publish-field":"scope","data-publish-scope-fixed":k.length===1?k[0]:void 0,value:k.length===1?k[0]:G.scope,disabled:K||k.length===1,onChange:N=>oe("scope",N.target.value)},k.map(N=>y.default.createElement("option",{key:N,value:N},Gn(N,p)))):null,H.status==="ready"&&k.length===0?y.default.createElement("p",{className:"dshBotsHint","data-publish-no-scopes":!0},p("publish.noScopes")):null),G.scope==="team"?y.default.createElement("div",{className:"dshBotsField","data-publish-team-field":!0},y.default.createElement("label",{htmlFor:"dsh-bots-publish-team"},p("publish.team")),$.length===0?y.default.createElement("p",{className:"dshBotsHint","data-publish-no-teams":!0},p("publish.noTeams")):y.default.createElement(y.default.Fragment,null,y.default.createElement("select",{id:"dsh-bots-publish-team","data-publish-field":"teamId",value:x.teamId,disabled:K,onChange:N=>oe("teamId",N.target.value)},y.default.createElement("option",{value:""},p("publish.teamPlaceholder")),$.map(N=>y.default.createElement("option",{key:N.id,value:N.id},N.name))),x.teamId===""?y.default.createElement("p",{className:"dshBotsHint","data-publish-team-required":!0},p("publish.teamRequired")):null)):null,y.default.createElement("div",{className:"dshBotsField"},y.default.createElement("label",{htmlFor:"dsh-bots-publish-title-input"},p("publish.fieldTitle")),y.default.createElement("input",{id:"dsh-bots-publish-title-input",type:"text","data-publish-field":"title",value:G.title,disabled:K,placeholder:p("publish.titlePlaceholder"),onChange:N=>oe("title",N.target.value)}),G.title.trim()!==""&&!le?y.default.createElement("p",{className:"dshBotsError","data-publish-field-error":"title"},p("publish.titleInvalid")):null),y.default.createElement("div",{className:"dshBotsField"},y.default.createElement("label",{htmlFor:"dsh-bots-publish-description-zh"},p("publish.fieldDescriptionZh")),y.default.createElement("textarea",{id:"dsh-bots-publish-description-zh","data-publish-field":"descriptionZh",value:G.descriptionZh,disabled:K,placeholder:p("publish.descriptionZhPlaceholder"),onChange:N=>oe("descriptionZh",N.target.value)}),G.descriptionZh.trim()!==""&&!Ie?y.default.createElement("p",{className:"dshBotsError","data-publish-field-error":"descriptionZh"},p("publish.descriptionZhInvalid")):null),y.default.createElement("div",{className:"dshBotsField"},y.default.createElement("label",{htmlFor:"dsh-bots-publish-description-en"},p("publish.fieldDescriptionEn")),y.default.createElement("textarea",{id:"dsh-bots-publish-description-en","data-publish-field":"descriptionEn",value:G.descriptionEn,disabled:K,placeholder:p("publish.descriptionEnPlaceholder"),onChange:N=>oe("descriptionEn",N.target.value)}),w?null:y.default.createElement("p",{className:"dshBotsError","data-publish-field-error":"descriptionEn"},p("publish.descriptionEnInvalid"))),y.default.createElement("div",{className:"dshBotsField"},y.default.createElement("label",{htmlFor:"dsh-bots-publish-category"},p("publish.fieldCategory")),y.default.createElement("select",{id:"dsh-bots-publish-category","data-publish-field":"category",value:x.category,disabled:K,onChange:N=>oe("category",N.target.value)},y.default.createElement("option",{value:""},p("publish.categoryPlaceholder")),qe.map(N=>y.default.createElement("option",{key:N.id,value:N.id},N.label)))),y.default.createElement("div",{className:"dshBotsField"},y.default.createElement("label",{htmlFor:"dsh-bots-publish-license"},p("publish.fieldLicense")),y.default.createElement("input",{id:"dsh-bots-publish-license",type:"text","data-publish-field":"license",value:G.license,disabled:K,placeholder:p("publish.licensePlaceholder"),onChange:N=>oe("license",N.target.value)}),G.license.trim()!==""&&!D?y.default.createElement("p",{className:"dshBotsError","data-publish-field-error":"license"},p("publish.licenseInvalid")):null),y.default.createElement("div",{className:"dshBotsField"},y.default.createElement("label",{htmlFor:"dsh-bots-publish-version"},p("publish.fieldVersion")),y.default.createElement("input",{id:"dsh-bots-publish-version",type:"text","data-publish-field":"version",value:G.version,disabled:K,placeholder:p("publish.versionPlaceholder"),onChange:N=>oe("version",N.target.value)}),G.version.trim()!==""&&!f?y.default.createElement("p",{className:"dshBotsError","data-publish-field-error":"version"},p("publish.versionInvalid")):null),y.default.createElement("p",{className:"dshBotsHint","data-publish-immediate":!0},p("publish.immediateHint")),Ne!==""?y.default.createElement("p",{className:"dshBotsError",role:"alert","data-publish-error":!0},Ne):null),y.default.createElement("div",{className:"dshBotsModalFooter"},y.default.createElement("button",{type:"button",className:"dshBotsBtn","data-publish-cancel":!0,disabled:K,onClick:De},p("publish.cancel")),y.default.createElement("button",{type:"submit",className:"dshBotsBtn dshBotsBtnPrimary","data-publish-submit":!0,disabled:K||!fe},p(K?"publish.busy":"publish.submit"))))))}function Oo({open:e,bots:t,existing:s=null,t:o,locale:r,onClose:i,onSelect:a}){let d=Mo(r,o),c=y.default.useMemo(()=>Array.isArray(t)?t.filter(T=>Se(T)&&ue(T.id)!==""):[],[t]),g=c.map(T=>T.id).join("|"),[B,p]=y.default.useState("");if(y.default.useEffect(()=>{if(!e){p("");return}p(T=>T!==""&&c.some(_=>_.id===T)?T:ue(c[0]?.id))},[e,g]),!e)return null;let M=c.find(T=>T.id===B)??null,O=ue(s?.title,s?.name,s?.packageId);return y.default.createElement("div",{className:"dshBotsModalBackdrop","data-dsh-bots":"publish-picker",role:"presentation",onClick:T=>{T.target===T.currentTarget&&i?.()}},y.default.createElement("div",{className:"dshBotsModal",role:"dialog","aria-modal":"true","aria-labelledby":"dsh-bots-publish-picker-title","data-bot-dialog":"publish-picker"},y.default.createElement("div",{className:"dshBotsModalHead"},y.default.createElement("h3",{id:"dsh-bots-publish-picker-title",className:"dshBotsModalTitle"},d("publish.pickBotTitle")),y.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnSmall","data-publish-picker-close":!0,onClick:()=>i?.()},d("common.close"))),y.default.createElement("div",{className:"dshBotsModalBody"},O!==""?y.default.createElement("p",{className:"dshBotsHint","data-publish-picker-existing":!0},d("publish.pickBotExisting",{title:O})):null,y.default.createElement("p",{className:"dshBotsHint"},d("publish.pickBotHint")),c.length===0?y.default.createElement("p",{className:"dshBotsHint","data-publish-picker-empty":!0},d("publish.noLocalBots")):y.default.createElement("div",{className:"dshBotsField"},y.default.createElement("label",{htmlFor:"dsh-bots-publish-target"},d("publish.pickBotLabel")),y.default.createElement("select",{id:"dsh-bots-publish-target","data-publish-picker-select":!0,value:B,onChange:T=>p(T.target.value)},y.default.createElement("option",{value:""},d("publish.pickBotPlaceholder")),c.map(T=>y.default.createElement("option",{key:T.id,value:T.id},ue(T.name,T.id)))))),y.default.createElement("div",{className:"dshBotsModalFooter"},y.default.createElement("button",{type:"button",className:"dshBotsBtn","data-publish-picker-cancel":!0,onClick:()=>i?.()},d("publish.cancel")),y.default.createElement("button",{type:"button",className:"dshBotsBtn dshBotsBtnPrimary","data-publish-picker-next":!0,disabled:M===null,onClick:()=>{M!==null&&a?.(M)}},d("publish.pickBotNext")))))}var Vt=Object.freeze({tabs:"[data-dsh-imagegen-session-tabs]",tabImage:'[data-dsh-imagegen-tab="image"]',tabSession:'[data-dsh-imagegen-tab="session"]',view:"[data-dsh-imagegen-view]"}),Fo="data-dsh-imagegen-active";function ys(e){if(e!=null)return e;try{return typeof document>"u"?void 0:document}catch{return}}function zo(e,t){let s=ys(e);if(!s||typeof s.querySelector!="function")return null;try{return s.querySelector(t)}catch{return null}}function Ze(e){let s=ys(e)?.documentElement;if(!s||typeof s.hasAttribute!="function")return!1;try{return s.hasAttribute(Fo)}catch{return!1}}function Ho(e){return zo(e,Vt.tabs)!==null}function jo(e){return Ho(e)||Ze(e)}function $n(e,t){let s=t==="session"?Vt.tabSession:Vt.tabImage;return zo(e,s)}function ht(e,t){let s=$n(e,t);if(s===null||typeof s.click!="function")return!1;try{return s.click(),!0}catch{return!1}}function qo(e){return ht(e,"image")}function vs(e){return ht(e,"session")}function _t(e={}){let t=e!==null&&typeof e=="object"?e:{},s=ys(t.documentRef??t.document),o=t.windowRef??s?.defaultView,r=t.MutationObserver??o?.MutationObserver??globalThis.MutationObserver,i=t.setInterval??globalThis.setInterval,a=t.clearInterval??globalThis.clearInterval,d=Number.isFinite(t.intervalMs)&&t.intervalMs>0?t.intervalMs:1e3,c=new Set,g=!1,B=!1,p=null,M=null,O=!1,T=()=>{try{return jo(s)}catch{return!1}},_=()=>{for(let v of[...c])try{v()}catch{}},n=()=>{let v=T();return v===g?!1:(g=v,_(),!0)},j=()=>{n()},W=()=>{if(B)return;B=!0,g=T();let v=s?.documentElement;if(typeof r=="function"&&(v||s?.body))try{p=new r(()=>n()),v&&typeof p.observe=="function"&&(p.observe(v,{attributes:!0,attributeFilter:[Fo]}),O=!0);let F=s.body??v;F&&typeof p.observe=="function"&&(p.observe(F,{childList:!0,subtree:!0}),O=!0),O||(p=null)}catch{p=null,O=!1}if(typeof s?.addEventListener=="function")try{s.addEventListener("dsh-panel-activate",j)}catch{}if(!O&&typeof i=="function"&&typeof a=="function"&&typeof s?.querySelector=="function")try{M=i(()=>n(),d)}catch{M=null}};return{selectors:Vt,start:W,destroy:()=>{if(B){if(B=!1,p!==null){try{p.disconnect()}catch{}p=null}if(O=!1,M!==null){try{a(M)}catch{}M=null}if(typeof s?.removeEventListener=="function")try{s.removeEventListener("dsh-panel-activate",j)}catch{}}},refresh:n,isActive(){return Ze(s)},hasTabs(){return Ho(s)},isAvailable(){return jo(s)},getSnapshot(){return g=T(),g},subscribe(v){return typeof v!="function"?()=>{}:(c.add(v),W(),()=>{c.delete(v)})},click(v){let F=ht(s,v==="session"?"session":"image");return F&&n(),F},open(){if(Ze(s))return!0;let v=ht(s,"image");return v&&n(),v},close(){if(!Ze(s))return!0;let v=ht(s,"session");return v&&n(),v},waitForInactive(v=300){if(!Ze(s))return Promise.resolve(!0);let F=Number.isFinite(v)&&v>=0?v:300,H=t.pollMs??30,U=Date.now()+F;return new Promise(G=>{let be=()=>{if(!Ze(s)){n(),G(!0);return}if(Date.now()>=U){G(!1);return}ht(s,"session"),setTimeout(be,H)};be()})}}}function Nt(e){if(typeof e!="string")return;let t=e.trim();return t===""?void 0:t}function Un(e,t){if(Array.isArray(t)){for(let s of t)if(typeof s=="string"){let o=Nt(s);o!==void 0&&e.add(o)}else if(s!==null&&typeof s=="object"){let o=Nt(s.sessionId)??Nt(s.id);o!==void 0&&e.add(o)}}}function Wo(e,t){if(t===null||typeof t!="object")return;let s=Nt(t.sessionId);s!==void 0&&e.add(s),Un(e,t.parts)}function Kn(e){let t=new Set;if(e===null||typeof e!="object")return t;let s=Array.isArray(e.bots)?e.bots:Array.isArray(e.value?.bots)?e.value.bots:[],o=Array.isArray(e.rooms)?e.rooms:Array.isArray(e.value?.rooms)?e.value.rooms:[];for(let r of s)Wo(t,r);for(let r of o)Wo(t,r);return t}function ks(e){let t=new Set;if(e==null)return t;let s=typeof e=="string"?[e]:typeof e[Symbol.iterator]=="function"?e:[];for(let o of s){let r=Nt(o);r!==void 0&&t.add(r)}return t}function Rn(e,t){if(e===t)return!0;if(e.size!==t.size)return!1;for(let s of e)if(!t.has(s))return!1;return!0}function Yt(){let e=new Set,t=!1,s=null,o=new Set,r=()=>{for(let p of[...o])try{p()}catch{}},i=p=>typeof p=="string"&&e.has(p),a=p=>!i(p),d=p=>typeof p!="function"?()=>{}:(o.add(p),()=>{o.delete(p)}),c=(p,{source:M="ui"}={})=>{if(M!=="ui"&&t)return!1;M==="ui"&&(t=!0);let O=p instanceof Set?new Set(p):ks(p);return Rn(e,O)?!1:(e=O,r(),!0)};return{getIds:()=>e,getSnapshot:()=>e,has:i,isVisible:a,isUiPublished:()=>t,subscribe:d,setIds:c,refreshFromState:p=>t||!p||typeof p.state!="function"?Promise.resolve(!1):(s!==null||(s=Promise.resolve().then(()=>p.state()).then(M=>(s=null,t?!1:c(Kn(M),{source:"fallback"}))).catch(()=>(s=null,!1))),s),dispose:()=>{o.clear(),s=null}}}function Go(e,t){if(typeof t=="function")try{t();return}catch{}if(e){for(let s of["refreshSessionVisibility","refreshSessionFilter","publish"])if(typeof e[s]=="function")try{e[s]();return}catch{}}}function It(e,{workbenches:t=null,uiWorkspace:s=null,refreshSessionFilter:o}={}){let r=g=>!e.has(g),i=!1,a=null,d=null,c=()=>{if(!i){if(i=!0,typeof d=="function")try{d()}catch{}if(typeof a=="function")try{a()}catch{}}};if(t&&typeof t.addSessionFilter=="function")try{let g=t.addSessionFilter(r);return a=typeof g=="function"?g:null,d=e.subscribe(()=>Go(t,o)),{mode:"workbenches",filter:r,dispose:c}}catch{}if(t&&typeof t.setExternalSessionFilter=="function")try{let g=t.setExternalSessionFilter(r);return a=typeof g=="function"?g:null,d=e.subscribe(()=>Go(t,o)),{mode:"workbenches",filter:r,dispose:c}}catch{}if(s&&typeof s.registerSessionFilter=="function")try{let g=s.registerSessionFilter(r,B=>e.subscribe(B));return a=typeof g=="function"?g:null,{mode:"uiWorkspace",filter:r,dispose:c}}catch{return{mode:"unavailable",filter:r,dispose:c}}return{mode:"none",filter:r,dispose:c}}var _o=Object.freeze(["session","imagegen","bot"]),Yo="pengbao:shell:mode",Zn="pengbao:desktop-mode",$t="data-dsh-bot-active",$o="data-dsh-mode",Qn="data-dsh-imagegen-active";function ot(e){if(typeof e!="string")return;let t=e.trim();return t===""?void 0:t}function Uo(e,t){if(e.documentRef!==void 0)return e.documentRef;if(e.document!==void 0)return e.document;if(t?.document!==void 0)return t.document;try{return typeof document>"u"?void 0:document}catch{return}}function Jn(e,t,s){if(e.windowRef!==void 0)return e.windowRef;if(e.window!==void 0)return e.window;if(t?.window!==void 0)return t.window;try{return typeof window>"u"?s?.defaultView:window}catch{return s?.defaultView}}function Xn(e,t){if(e.storage!==void 0)return e.storage;if(e.settings&&e.settings.storage!==void 0)return e.settings.storage;try{if(t?.localStorage)return t.localStorage}catch{}try{return typeof localStorage>"u"?void 0:localStorage}catch{return}}function ei(e){if(!e||typeof e.getItem!="function")return"session";for(let t of[Yo,Zn])try{let s=e.getItem(t);if(_o.includes(s))return s}catch{}return"session"}function ti(e,t){if(!(!e||typeof e.setItem!="function"))try{e.setItem(Yo,t)}catch{}}function Vo(e,t){let s=e?.documentElement;if(!s)return;let o=t==="bot";try{typeof s.toggleAttribute=="function"?s.toggleAttribute($t,o):o&&typeof s.setAttribute=="function"?s.setAttribute($t,""):!o&&typeof s.removeAttribute=="function"&&s.removeAttribute($t),typeof s.setAttribute=="function"&&s.setAttribute($o,t)}catch{}}function si(e){let t=e?.documentElement;if(t)try{typeof t.removeAttribute=="function"&&(t.removeAttribute($t),t.removeAttribute($o))}catch{}}function oi(e,t){if(!e||typeof e.dispatchEvent!="function")return;let s;try{let o=e.defaultView?.CustomEvent??globalThis.CustomEvent;s=typeof o=="function"?new o("dsh-panel-activate",{detail:t}):{type:"dsh-panel-activate",detail:t}}catch{s={type:"dsh-panel-activate",detail:t}}try{e.dispatchEvent(s)}catch{}}function Et(e,t){if(!e||typeof e.querySelector!="function")return null;try{return e.querySelector(t)}catch{return null}}function ri(e,t,s){let o=Et(e,'[data-shortcut-modal="settings"]')??Et(e,'div[role="dialog"][aria-modal="true"]');if(!o||typeof o.querySelectorAll!="function")return!1;let r="";try{let d=typeof t?.entries=="function"?t.entries("settings.section"):[];for(let c of Array.isArray(d)?d:[]){if(c?.options?.id!==s)continue;let g=c.options.label,B=typeof g=="function"?g():g;typeof B=="string"&&(r=B);break}}catch{r=""}let a=[...o.querySelectorAll("button")].find(d=>{let c=(d.textContent??"").trim();return r!==""&&c===r?!0:(d.getAttribute?.("data-section-id")??d.getAttribute?.("aria-current"))===s});if(a&&typeof a.click=="function")try{return a.click(),!0}catch{return!1}return!1}function ni({documentRef:e,shortcuts:t=null,slots:s=null,sectionId:o,schedule:r}={}){let i=e??Uo({},null),a=!1;try{let c=t?.registry;if(c&&typeof c.invoke=="function"){let g=t?.catalog?.getSnapshot?.();(!Array.isArray(g)||g.some(p=>p?.id==="settings.open"))&&(c.invoke("settings.open",{modal:null}),a=!0)}}catch{a=!1}if(!a){let c=Et(i,'[data-dsh-sidebar-settings] button[aria-haspopup="dialog"]')??Et(i,"[data-dsh-sidebar-settings] button")??Et(i,'button[aria-haspopup="dialog"][aria-label]');if(c&&typeof c.click=="function")try{c.click(),a=!0}catch{a=!1}}let d=ot(o);if(d!==void 0){let c=()=>ri(i,s,d);typeof r=="function"?r(c):typeof setTimeout=="function"&&setTimeout(()=>{try{c()}catch{}},0)}return a}function Ko(e={},t={}){let o={...t?.settings&&typeof t.settings=="object"?t.settings:{},...t&&typeof t=="object"?t:{}},r=Uo(o,e),i=Jn(o,e,r),a=Xn(o,i),d=o.layout??e?.layout??null,c=o.uiWorkspace??e?.uiWorkspace??null,g=o.sessions??e?.sessions??null,B=o.slots??e?.slots??null,p=o.shortcuts??(typeof e?.get=="function"?e.get("shortcuts"):e?.shortcuts)??null,M=o.sessionScope??Yt(),O=o.sessionScope===void 0,T=o.imagegen??_t({documentRef:r,windowRef:i}),_=o.MutationObserver??r?.defaultView?.MutationObserver??globalThis.MutationObserver,n=new Set,j=new Set,W=new Set,q=null,v=null,F=!1,H=null,U=0,G=null,be=!1,K=(w,D)=>{if(typeof setTimeout!="function")return null;let f=null;return f=setTimeout(()=>{if(n.delete(f),!be)try{w()}catch{}},D),n.add(f),f},ie=w=>{if(!_o.includes(w))return!1;let D=te!==w;if(te=w,ti(a,te),Vo(r,te),D)for(let f of[...j])try{f()}catch{}return D},te=ei(a);if(te==="imagegen"&&!T.isActive())if(T.isAvailable())try{T.open()}catch{}else G=K(()=>{if(G=null,!(te!=="imagegen"||T.isActive())){if(T.isAvailable()){try{T.open()}catch{}return}ie("session")}},2e3);Vo(r,te);let pe=w=>{try{if(d&&typeof d.selectPanel=="function")return d.selectPanel(w),!0}catch{}return!1},ke=()=>{try{let D=g?.list?.getSnapshot?.()?.byId;if(D&&typeof D=="object"){for(let f of Object.keys(D))if((D[f]?.retainedBy?.mainView??0)>0)return f}}catch{}},C=(w,{skipIfCurrent:D=!1}={})=>{let f=ot(w);if(f===void 0)return!1;if(D&&ke()===f)return!0;try{if(c&&typeof c.openSession=="function"){let b=c.openSession(f,"explicit-session");return b&&typeof b.catch=="function"&&b.catch(()=>{}),!0}}catch{}return!1},k=w=>{let D=!1;try{D=T.isActive?.()===!0}catch{D=Ze(r)}if(!D)return!0;try{T.close?.()}catch{vs(r)}let f=++U,b=Date.now(),L=()=>{if(be||f!==U||te!==w)return;let fe=!1;try{fe=T.isActive?.()===!0}catch{fe=Ze(r)}if(fe&&!(Date.now()-b>300)){try{T.close?.()}catch{vs(r)}K(L,40)}};return K(L,40),!0},Q=(w,D)=>{let f=ot(w);if(f===void 0)return!1;let b=D===void 0?null:D;if(q&&typeof q.showDetails=="function")try{return q.showDetails(f,b),!0}catch{return!1}return v={id:f,tab:b},!1},$=w=>{let D=w!==null&&typeof w=="object"?w:{};k("bot"),pe(null),ie("bot"),oi(r,"pengbao-bot");let f=ot(D.sessionId);f!==void 0&&C(f,{skipIfCurrent:!0});let b=ot(D.details);b!==void 0&&Q(b,D.tab)},V=()=>{k("session"),pe(null),ie("session")},E=()=>{let w=!1,D=!1;try{w=T.isActive?.()===!0,D=w||T.isAvailable?.()===!0}catch{w=Ze(r),D=w}if(!w&&!D)return!1;pe(null);let f=w;if(!f)try{f=T.open?.()===!0}catch{f=qo(r)}return f?(ie("imagegen"),!0):!1},se=(w,D)=>{let f=ot(w);if(f===void 0)return!1;let b=D!==null&&typeof D=="object"?D:{};return $({sessionId:f}),b.details===!0&&Q(ot(b.detailsId)??f,b.tab??null),!0},h=()=>(k("bot"),ie("bot"),pe("bot-market")),S=w=>{let D=w!==!1,f=F!==D;if(F=D,f)for(let b of[...W])try{b()}catch{}return F},Y=w=>{let D=w!==null&&typeof w=="object"?w:{},f={showDetails:typeof D.showDetails=="function"?D.showDetails:void 0,closeDetails:typeof D.closeDetails=="function"?D.closeDetails:void 0};if(q=f,v!==null&&f.showDetails){let b=v;v=null;try{f.showDetails(b.id,b.tab)}catch{}}return()=>{q===f&&(q=null)}},J=w=>ni({documentRef:r,shortcuts:p,slots:B,sectionId:w}),X=()=>{let w=Ze(r);w&&te!=="imagegen"?ie("imagegen"):!w&&te==="imagegen"&&ie("session")},x=w=>{let D=w?.detail;if(D==="imagegen"){te!=="imagegen"&&ie("imagegen");return}if(D==="pengbao-bot"){te!=="bot"&&ie("bot");return}te==="imagegen"&&ie("session")},le=r?.documentElement;if(typeof _=="function"&&le&&typeof le.hasAttribute=="function")try{H=new _(()=>X()),typeof H.observe=="function"&&H.observe(le,{attributes:!0,attributeFilter:[Qn]})}catch{H=null}if(typeof r?.addEventListener=="function")try{r.addEventListener("dsh-panel-activate",x)}catch{}if(typeof T.start=="function")try{T.start()}catch{}let Ie={getMode:()=>te,subscribe(w){return typeof w!="function"?()=>{}:(j.add(w),()=>{j.delete(w)})},enterBot:$,registerUi:Y,enterSession:V,enterImagegen:E,openBotSession:se,openMarket:h,openCapabilities:S,getCapabilitiesOpen:()=>F,subscribeCapabilities(w){return typeof w!="function"?()=>{}:(W.add(w),()=>{W.delete(w)})},setBotSessionIds(w){return M.setIds(ks(w),{source:"ui"})},getBotSessionIds:()=>M.getIds(),openSettings:J,getPanel:()=>{try{return d?.panelInfo?.getSnapshot?.()?.activePanelId??null}catch{return null}},getActivePanelId(){return Ie.getPanel()},showDetails:(w,D)=>Q(w,D),closeDetails(){if(q&&typeof q.closeDetails=="function")try{return q.closeDetails(),!0}catch{return!1}return!1},isBotMode:()=>te==="bot",dispose(){if(!be){be=!0,U+=1;for(let w of n)try{clearTimeout(w)}catch{}if(n.clear(),G!==null){try{clearTimeout(G)}catch{}G=null}if(H!==null){try{H.disconnect()}catch{}H=null}if(typeof r?.removeEventListener=="function")try{r.removeEventListener("dsh-panel-activate",x)}catch{}if(typeof T.destroy=="function")try{T.destroy()}catch{}si(r),j.clear(),W.clear(),q=null,v=null,O&&M.dispose()}},scope:M,imagegen:T};return Ie}var ve=dt(require("react"),1);function ii(e){let t=ve.default.useCallback(o=>{try{let r=e?.subscribe?.(o);return typeof r=="function"?r:()=>{}}catch{return()=>{}}},[e]),s=ve.default.useCallback(()=>{try{let o=e?.getMode?.();return o==="bot"||o==="imagegen"?o:"session"}catch{return"session"}},[e]);return ve.default.useSyncExternalStore(t,s,s)}function ai(e){let t=ve.default.useCallback(o=>{try{let r=e?.subscribe?.(o);return typeof r=="function"?r:()=>{}}catch{return()=>{}}},[e]),s=ve.default.useCallback(()=>{try{return e?.getSnapshot?.()===!0}catch{return!1}},[e]);return ve.default.useSyncExternalStore(t,s,s)}function li(e){let t=ve.default.useCallback(o=>{try{let r=e?.subscribe?.(o);return typeof r=="function"?r:()=>{}}catch{return()=>{}}},[e]),s=ve.default.useCallback(()=>{try{let o=e?.getSnapshot?.();if(typeof o=="string")return o;if(o&&typeof o=="object")return`${o.active??""}:${o.revision??""}`}catch{}return""},[e]);return ve.default.useSyncExternalStore(t,s,s)}function di({kind:e}){return e==="imagegen"?ve.default.createElement("svg",{width:"14",height:"14",viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.3",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},ve.default.createElement("rect",{x:"2",y:"2.5",width:"12",height:"11",rx:"1.5"}),ve.default.createElement("circle",{cx:"5.6",cy:"5.8",r:"1"}),ve.default.createElement("path",{d:"M2.5 12.5l3.6-3.4 2.4 2.2 3-3 2 2.4"})):e==="bot"?ve.default.createElement("svg",{width:"14",height:"14",viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.3",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},ve.default.createElement("rect",{x:"3",y:"4.5",width:"10",height:"8",rx:"2"}),ve.default.createElement("path",{d:"M8 2.5v2"}),ve.default.createElement("circle",{cx:"6",cy:"8.5",r:"0.8",fill:"currentColor",stroke:"none"}),ve.default.createElement("circle",{cx:"10",cy:"8.5",r:"0.8",fill:"currentColor",stroke:"none"})):ve.default.createElement("svg",{width:"14",height:"14",viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.3",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},ve.default.createElement("path",{d:"M2.5 3h11v8H7l-3 2.4V11H2.5z"}))}function Ro(e){let{wide:t,children:s,service:o,bridge:r,translate:i,t:a,locale:d}=e??{},c=ii(o),g=ai(r),B=li(d),p=t!==!1,M=g||c==="imagegen",O=ve.default.useCallback((n,j)=>{for(let W of[i,a])if(typeof W=="function")try{let q=W(n,j);if(typeof q=="string"&&q!==""&&q!==n)return q}catch{}return n},[i,a]),T=ve.default.useCallback(n=>{try{n==="bot"?o?.enterBot?.():n==="imagegen"?o?.enterImagegen?.():o?.enterSession?.()}catch{}},[o]),_=[{key:"session",label:O("mode.session")},...M?[{key:"imagegen",label:O("mode.imagegen")}]:[],{key:"bot",label:O("mode.bot")}];return ve.default.createElement("div",{className:"pb-mode-row","data-pengbao-mode-row":"","data-pb-mode-row":"","data-mode":c,"data-pb-mode-wide":p?"true":"false"},ve.default.createElement("div",{className:"pb-mode-tabs pb-mode-switch",role:"tablist","aria-label":O("mode.switch")},_.map(n=>{let j=c===n.key;return ve.default.createElement("button",{key:n.key,type:"button",role:"tab",className:"pb-mode-tab","data-pb-mode-tab":n.key,"aria-selected":j,"aria-label":n.label,title:p?void 0:n.label,onClick:()=>T(n.key)},ve.default.createElement("span",{className:"pb-mode-glyph","aria-hidden":"true"},ve.default.createElement(di,{kind:n.key})),ve.default.createElement("span",{className:"pb-mode-text"},n.label))})),ve.default.createElement("div",{className:"pb-mode-children","data-slot-children":"sidebar.session.action"},s))}var Zo=dt(require("react"),1);function Qo({work:e,resizeHandle:t}){return Zo.default.createElement("div",{"data-pengbao-mode-content":"",className:"pbModeContent",style:{display:"contents"}},e,t)}var ci=["slots","locale","sessions","uiWorkspace","layout"],er=null,ws=null,rt=null,tr=null,sr=null,nt=null,Ut=null,Kt=null;function Jo(e,t){if(typeof document>"u")return()=>{};let s=document.getElementById(e);if(s!=null)return()=>{try{s.remove()}catch{}};let o=document.createElement("style");return o.id=e,o.textContent=t,document.head.appendChild(o),()=>{try{o.remove()}catch{}}}function or(e){if(e===null||typeof e!="object")return"";if(typeof e.sessionId=="string"&&e.sessionId.trim()!=="")return e.sessionId.trim();if(Array.isArray(e.parts))for(let t of e.parts){if(typeof t=="string"&&t.trim()!=="")return t.trim();if(t!==null&&typeof t=="object"&&typeof t.sessionId=="string"&&t.sessionId.trim()!=="")return t.sessionId.trim()}return""}function rr(e){let t=e?.bots?.value;return t!==null&&typeof t=="object"?t:{}}function Xo(e,t){let s=rr(e),r=(Array.isArray(s.bots)?s.bots:[]).find(i=>i&&i.id===t);return or(r)}function ui(e,t){let s=rr(e),r=(Array.isArray(s.rooms)?s.rooms:[]).find(i=>i&&i.id===t);if(r){let i=or(r);if(i!=="")return i}return typeof t=="string"&&t.trim()!==""?t.trim():""}async function pi({sessions:e,ui:t,sessionId:s}){if(typeof e?.refresh=="function")try{await e.refresh()}catch{}if(t&&typeof t.openSession=="function")return t.openSession(s,"explicit-session")}function fi(e){er=e.locale,ws=e.layout??null,rt=e.uiWorkspace??null;let t=e.locale.bind(ut),s=(n,j)=>Dt(e.locale,t,n,j);e.effect(()=>e.locale.register(ut,ct)),e.effect(()=>Jo(to,so)),e.effect(()=>Jo(oo,ro));let o=Is(),r=Ns(),i=Ts(),a;try{a=typeof globalThis>"u"?void 0:globalThis.localStorage}catch{a=void 0}let d=typeof document>"u"?void 0:document,c=_t({documentRef:d}),g=Yt(),B=Ko(e,{documentRef:d,imagegen:c,sessionScope:g,layout:ws,uiWorkspace:rt,sessions:e.sessions,slots:e.slots,shortcuts:typeof e.get=="function"?e.get("shortcuts"):e.shortcuts});Kt=B,e.effect(()=>{let n=e.reflect;try{if(n&&typeof n.provide=="function")return n.provide("pengbaoBotShell",B);if(typeof e.provide=="function")return e.provide("pengbaoBotShell",B)}catch{}},"pengbao-bot: shell service"),e.effect(()=>()=>{try{B.dispose()}catch{}Kt===B&&(Kt=null)},"pengbao-bot: mode service");let p=eo({windowRef:typeof window>"u"?void 0:window,docRef:typeof document>"u"?void 0:document,prefsStorage:a,feedNotices:!0,locale:()=>Bs(e.locale),onOpen:({botId:n,sessionId:j})=>{try{let W=typeof j=="string"&&j.trim()!==""?j.trim():"";if(W==="")try{W=Xo(M?.getSnapshot?.(),n)}catch{W=""}W!==""?B.openBotSession(W):B.enterBot()}catch{}}}),M=Ks({runtime:o,feed:i,api:r,sessions:e.sessions,now:Date.now,notifier:p}),T=Qs({notify:({title:n,body:j,tag:W,onClick:q}={})=>{let v=null;try{typeof window<"u"&&window&&typeof window.Notification=="function"?v=window.Notification:typeof globalThis<"u"&&typeof globalThis.Notification=="function"&&(v=globalThis.Notification)}catch{v=null}if(typeof v!="function")return null;try{let F=v.permission;if(typeof F=="string"&&F!==""&&F!=="granted")return null;let H=new v(typeof n=="string"?n:"",{body:typeof j=="string"?j:"",tag:typeof W=="string"?W:""});return H&&typeof H=="object"&&(H.onclick=()=>{try{typeof H.close=="function"&&H.close()}catch{}try{typeof q=="function"&&q()}catch{}}),H}catch{return null}},prefsStorage:a,t:(n,j)=>{try{let W=t(n,j);if(typeof W=="string"&&W!==""&&W!==n)return W}catch{}return He(Bs(e.locale)||"en",n,j)},getState:()=>nt?.getSnapshot()?.bots?.value??{},onOpenTarget:n=>{if(!(n===null||typeof n!="object"))try{if(n.kind==="room"&&typeof n.roomId=="string"&&n.roomId!==""){let W=ui(nt?.getSnapshot?.(),n.roomId);W!==""?B.openBotSession(W):B.enterBot();return}if(n.kind!=="bot"||typeof n.botId!="string"||n.botId==="")return;let j=Xo(nt?.getSnapshot?.(),n.botId);j!==""?B.openBotSession(j):B.enterBot()}catch{}}});tr=o,sr=r,nt=M,Ut=p,e.effect(()=>{let n=M.onFeedEvent((j,W)=>{try{T.handle(j,W)}catch{}if(j==="revision"||j==="hello")try{g.refreshFromState(o)}catch{}});return()=>{typeof n=="function"&&n()}},"pengbao-bot: notice feed"),e.effect(()=>{M.start();try{g.refreshFromState(o)}catch{}return()=>{M.stop(),p.dispose(),g.dispose(),nt===M&&(nt=null),Ut===p&&(Ut=null)}},"pengbao-bot: store lifecycle"),e.effect(()=>{let n=null,j=null,W=v=>{n===null&&(n=It(g,{workbenches:v}))},q;try{q=(typeof e.get=="function"?e.get("desktopWorkbenches"):void 0)??e.desktopWorkbenches}catch{q=void 0}if(q!=null)W(q);else if(typeof e.inject=="function")try{j=e.inject(["desktopWorkbenches"],v=>{let F;try{F=v?.desktopWorkbenches??(typeof v?.get=="function"?v.get("desktopWorkbenches"):void 0)}catch{F=void 0}return F!=null?W(F):n=It(g,{uiWorkspace:rt}),()=>{n!==null&&(n.dispose(),n=null)}})}catch{n=It(g,{uiWorkspace:rt})}else n=It(g,{uiWorkspace:rt});return()=>{n!==null&&(n.dispose(),n=null);try{if(j&&typeof j.dispose=="function"){let v=j.dispose();v&&typeof v.catch=="function"&&v.catch(()=>{})}}catch{}}},"pengbao-bot: session scope");let _=e.sessions;e.slots.inject("sidebar.session.action",()=>{let n=e.slots.register({name:"sidebar.session.action",id:"pengbao-mode-switcher",order:100,locale:ut,inject:()=>({service:B,bridge:c,translate:s,locale:e.locale})},Ro);return()=>{typeof n=="function"&&n()}}),e.slots.inject("desktop.mode.content",()=>{let n=e.slots.register({name:"desktop.mode.content",locale:ut},Qo);return()=>{typeof n=="function"&&n()}}),e.slots.inject("main",()=>{let n=e.slots.register({name:"main",key:"bot-market",locale:ut,inject:()=>({store:M,api:r,runtime:o,sessions:_,ui:rt,t,locale:e.locale,shell:B})},ir);return()=>{typeof n=="function"&&n()}})}function Bs(e){if(typeof e=="string"&&e.trim()!=="")return e.trim();if(e&&typeof e=="object"){try{if(typeof e.getSnapshot=="function"){let t=e.getSnapshot();if(typeof t=="string"&&t.trim()!=="")return t.trim();if(t&&typeof t=="object"&&typeof t.active=="string"&&t.active.trim()!=="")return t.active.trim()}}catch{}if(typeof e.active=="string"&&e.active.trim()!=="")return e.active.trim()}return""}function Dt(e,t,s,o){if(typeof t=="function")try{let r=t(s,o);if(typeof r=="string"&&r!==""&&r!==s)return r}catch{}return He(Bs(e)||"en",s,o)}function mi(e,t){let s=typeof t?.sessionId=="string"&&t.sessionId.trim()!==""?t.sessionId.trim():"",o=typeof t?.id=="string"?t.id.trim():"";if(o==="")return s;try{let i=(e&&typeof e.getSnapshot=="function"?e.getSnapshot():null)?.bots?.value?.bots,a=Array.isArray(i)?i.find(d=>d&&d.id===o):null;a&&typeof a.sessionId=="string"&&a.sessionId.trim()!==""&&(s=a.sessionId.trim())}catch{}if(s!=="")return s;try{let r=e&&typeof e.botSessionMap=="function"?e.botSessionMap():null,i=r instanceof Map?r:r&&r.map instanceof Map?r.map:null;if(i){for(let[a,d]of i.entries())if(d===o&&typeof a=="string"&&a.trim()!=="")return a.trim()}}catch{}return""}function nr({store:e,api:t,runtime:s,sessions:o,ui:r,locale:i,t:a,layout:d,shell:c}){let g=ge.default.useCallback(V=>{if(e&&typeof e.subscribe=="function"){let E=e.subscribe(V);return typeof E=="function"?E:()=>{}}return()=>{}},[e]),B=ge.default.useCallback(()=>{if(e&&typeof e.getSnapshot=="function")try{let V=e.getSnapshot();return V&&typeof V=="object"?V:null}catch{return null}return null},[e]),p=ge.default.useSyncExternalStore(g,B,B),M=ge.default.useMemo(()=>{let V=p?.bots?.value??null;return Array.isArray(V?.bots)?V.bots.filter(E=>E&&typeof E=="object"&&typeof E.id=="string"&&E.id!==""):[]},[p]),[O,T]=ge.default.useState({open:!1,mode:"blank",entry:null}),[_,n]=ge.default.useState(""),[j,W]=ge.default.useState({open:!1,existing:null}),[q,v]=ge.default.useState({open:!1,bot:null,existing:null}),[F,H]=ge.default.useState(0),U=ge.default.useCallback((V,E)=>{let se=V==="market"?"market":"blank";W({open:!1,existing:null}),v(h=>({...h,open:!1})),n(""),T({open:!0,mode:se,entry:E??null})},[]),G=ge.default.useCallback(()=>{T(V=>({...V,open:!1}))},[]),be=ge.default.useCallback(async(V,E)=>{T(h=>({...h,open:!1})),E&&E.credentialsHint===!0&&n(Dt(i,a,"create.credentialsHint"));let se=mi(e,V);if(se!=="")try{if(c&&typeof c.openBotSession=="function"){c.openBotSession(se);return}await pi({sessions:o,ui:r,sessionId:se});return}catch{}n(Dt(i,a,"create.botNotFound"));try{c&&typeof c.enterBot=="function"?c.enterBot():d?.selectPanel?.("bots")}catch{}},[i,a,e,r,o,d,c]),K=ge.default.useCallback((V,E)=>{let se=E&&typeof E=="object"&&!Array.isArray(E)?E:null,h=se&&se.entry&&typeof se.entry=="object"&&!Array.isArray(se.entry)?se.entry:se;if(n(""),V&&typeof V=="object"&&!Array.isArray(V)){W({open:!1,existing:null}),v({open:!0,bot:V,existing:h});return}v(S=>({...S,open:!1})),W({open:!0,existing:h})},[]),ie=ge.default.useCallback(()=>{W({open:!1,existing:null})},[]),te=ge.default.useCallback(V=>{let E=j.existing;W({open:!1,existing:null}),v({open:!0,bot:V,existing:E})},[j.existing]),pe=ge.default.useCallback(()=>{v(V=>({...V,open:!1}))},[]),ke=ge.default.useCallback(async V=>{v(S=>({...S,open:!1}));let E=typeof V?.version=="string"?V.version:"",se=V?.scope==="enterprise"?"enterprise":"team",h=Dt(i,a,se==="enterprise"?"publish.publishedScopeEnterprise":"publish.publishedScopeTeam");n(Dt(i,a,"publish.published",{version:E,scope:h})),H(S=>S+1);try{e&&typeof e.refreshCatalog=="function"&&await e.refreshCatalog({force:!0})}catch{}},[i,a,e]),C=ge.default.useCallback(()=>{n(""),W({open:!1,existing:null}),v(V=>({...V,open:!1}))},[]),k=ge.default.useCallback(()=>{n("")},[]),Q=ge.default.useCallback(()=>{try{c&&typeof c.enterBot=="function"?c.enterBot():d?.selectPanel?.("bots")}catch{}},[d,c]),$=_;return ge.default.createElement(ge.default.Fragment,null,ge.default.createElement(Co,{store:e,api:t,sessions:o,ui:r,locale:i,t:a,notice:$,onOpenCreate:U,onOpenPublish:K,onTabChange:C,onDismissNotice:k,onBackHome:Q,publishRevision:F}),ge.default.createElement(bo,{open:O.open,mode:O.mode,entry:O.entry,bots:M,catalog:p?.catalog??null,store:e,runtime:s,api:t,ui:r,locale:i,t:a,onClose:G,onCreated:be}),ge.default.createElement(Oo,{open:j.open,bots:M,existing:j.existing,locale:i,t:a,onClose:ie,onSelect:te}),ge.default.createElement(Lo,{open:q.open,bot:q.bot,existing:q.existing,bots:M,runtime:s,api:t,locale:i,t:a,categories:p?.catalog?.categories??null,onClose:pe,onPublished:ke}))}function ir(e){return ge.default.createElement(nr,{...e,locale:ar(),layout:lr(),shell:e.shell??dr()})}function hi({t:e}){let t=typeof e=="function"?e:s=>s;return ge.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"market"},ge.default.createElement("h2",{className:"dshBotsTitle"},t("home.market")),ge.default.createElement("p",{className:"dshBotsHint"},t("home.marketPlaceholder")))}function bi({children:e}){return ge.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"root"},e)}function gi(){return nt}function yi(){return Ut}function vi(){return tr}function ki(){return sr}function ar(){return er}function lr(){return ws}function wi(){return rt}function dr(){return Kt}
if (typeof module.exports.apply !== "function") {
  throw new Error("pengbao-desktop-bots client bundle is missing apply");
}
if (exports !== module.exports) { exports.apply = module.exports.apply; exports.inject = module.exports.inject; }

    return module.exports;
  }
})
