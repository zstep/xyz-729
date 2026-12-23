window.__ModuleLoader__.load({
  id: 'pengbao-desktop-bots',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";var we=Object.create;var H=Object.defineProperty;var Be=Object.getOwnPropertyDescriptor;var Se=Object.getOwnPropertyNames;var ke=Object.getPrototypeOf,Te=Object.prototype.hasOwnProperty;var Ae=(r,o)=>{for(var t in o)H(r,t,{get:o[t],enumerable:!0})},ee=(r,o,t,e)=>{if(o&&typeof o=="object"||typeof o=="function")for(let n of Se(o))!Te.call(r,n)&&n!==t&&H(r,n,{get:()=>o[n],enumerable:!(e=Be(o,n))||e.enumerable});return r};var Ie=(r,o,t)=>(t=r!=null?we(ke(r)):{},ee(o||!r||!r.__esModule?H(t,"default",{value:r,enumerable:!0}):t,r)),je=r=>ee(H({},"__esModule",{value:!0}),r);var $e={};Ae($e,{BotsRoot:()=>qe,apply:()=>Ne,currentBotsApi:()=>Ue,currentBotsRuntime:()=>He,currentBotsStore:()=>Ge,currentHostLocale:()=>Ye,currentLayout:()=>Ve,currentWorkspaceUi:()=>We,inject:()=>Le});module.exports=je($e);var fe=Ie(require("react"),1);var Oe=new Set(["revision","live","message","send-confirmed"]),Ee=300,Pe=3e4;function Ce(r){if(!r)return null;let o="message",t,e=[],n=!1;for(let i of r.split(/\r?\n/)){if(i===""||i.startsWith(":"))continue;let d=i.indexOf(":"),c=d===-1?i:i.slice(0,d),u=d===-1?"":i.slice(d+1);u.startsWith(" ")&&(u=u.slice(1)),c==="event"?(o=u===""?"message":u,n=!0):c==="data"?(e.push(u),n=!0):c==="id"&&(u!==""&&(t=u),n=!0)}return n?{...t!==void 0?{id:t}:{},event:o,data:e.join(`
`)}:null}function ze(r){let o=typeof r=="string"?r:String(r??""),t=[],e=o,n=/\r?\n\r?\n/;for(;;){let i=n.exec(e);if(!i)break;let d=e.slice(0,i.index);e=e.slice(i.index+i[0].length);let c=Ce(d);c&&t.push(c)}return{frames:t,rest:e}}function Fe(r){if(typeof r!="string")return r;if(r.trim()==="")return"";try{return JSON.parse(r)}catch{return r}}function te({fetchImpl:r=globalThis.fetch,url:o="/api/bot/feed",onEvent:t,onStatus:e,refresh:n,pollMs:i=2e3,helloTimeoutMs:d=5e3,reconnectMs:c=1e3}={}){let u="idle",f=!0,g="sse",w=0,T=null,m=null,B=null,S=null,k=null,A=null,I=null,j={onEvent:t,onStatus:e,refresh:n},z=b=>{if(u!==b){u=b;try{j.onStatus?.(b)}catch{}}},F=(b,...x)=>{if(typeof b=="function")try{let p=b(...x);p!==null&&typeof p=="object"&&typeof p.then=="function"&&p.catch(()=>{})}catch{}},O=()=>{m!==null&&(clearTimeout(m),m=null)},C=()=>{B!==null&&(clearTimeout(B),B=null)},L=()=>{A!==null&&(clearTimeout(A),A=null),I=null},R=()=>{S!==null&&(clearInterval(S),S=null),k!==null&&(clearInterval(k),k=null)},_=()=>{if(T!==null){try{T.abort()}catch{}T=null}},N=b=>{let x=b.event||"message",p=Fe(b.data);if(Oe.has(x)){I={event:x,data:p},A===null&&(A=setTimeout(()=>{A=null;let v=I;I=null,!(f||v===null)&&F(j.onEvent,v.event,v.data)},Ee));return}F(j.onEvent,x,p)},q=()=>{f||g!=="polling"||globalThis.document?.hidden!==!0&&F(j.refresh)},V=()=>{f||g!=="polling"||l()},G=()=>{f||(g!=="polling"&&(g="polling",z("polling")),S===null&&(S=setInterval(q,i)),k===null&&(k=setInterval(V,Pe)))},a=()=>{O(),g==="polling"&&R(),g="sse",z("streaming")},s=()=>{f||(O(),w+=1,z("connecting"),C(),B=setTimeout(()=>{B=null,!f&&l()},c))};function l(){if(f)return;let b=++w;O(),C(),_();let x=new AbortController;T=x;let p=!1,v=!1;m=setTimeout(()=>{if(m=null,!(f||b!==w||p)){w+=1;try{x.abort()}catch{}T===x&&(T=null),G()}},d),(async()=>{try{let P=await r(o,{method:"GET",credentials:"same-origin",cache:"no-store",headers:{accept:"text/event-stream"},signal:x.signal});if(f||b!==w)return;if(!P||P.ok===!1||!P.body||typeof P.body.getReader!="function")throw new Error("Bot feed stream is unavailable.");v=!0;let Z=P.body.getReader(),he=new TextDecoder,W="";for(;;){let{done:xe,value:ve}=await Z.read();if(f||b!==w){try{await Z.cancel()}catch{}return}if(xe)break;W+=he.decode(ve,{stream:!0});let Q=ze(W);W=Q.rest;for(let X of Q.frames){if(f||b!==w)return;if(X.event==="hello"){if(p)continue;p=!0,a();continue}N(X)}}if(f||b!==w||g==="polling"&&!p)return;s()}catch{if(f||b!==w||x.signal.aborted&&g==="polling"||(O(),g==="polling"&&!p))return;v||p?s():G()}})().catch(()=>{})}function h(){f&&(f=!1,g="sse",O(),C(),R(),L(),z("connecting"),l())}function E(){f=!0,w+=1,O(),C(),R(),L(),_(),g="sse",u="stopped"}return{start:h,stop:E,status(){return u},setHandlers(b={}){j={...j,...b}}}}var re="/api/desktop-bots",D=class extends Error{constructor(o,t,e){if(typeof o=="number"){let n=o,i=typeof t=="string"?t:"";super(i),this.status=n,typeof e=="string"&&e!==""&&(this.code=e)}else super(typeof o=="string"?o:""),this.status=typeof t=="number"&&Number.isFinite(t)?t:0,typeof e=="string"&&e!==""&&(this.code=e);this.name="BotsApiError"}};function Re(r,o){let t=new URLSearchParams;for(let[n,i]of Object.entries(o??{}))i!=null&&t.append(n,String(i));let e=t.toString();return`${re}${r}${e===""?"":`?${e}`}`}function oe({fetchImpl:r=globalThis.fetch}={}){async function o(t,{method:e="GET",query:n,body:i}={}){if(typeof r!="function")throw new D("fetch is unavailable",0);let d={method:e,credentials:"same-origin",cache:"no-store"};i!==void 0&&(d.headers={"content-type":"application/json"},d.body=JSON.stringify(i));let c=await r(Re(t,n),d),u=null,f=!0;try{if(typeof c?.text=="function"){let g=await c.text();g!==""&&(u=JSON.parse(g))}else typeof c?.json=="function"&&(u=await c.json())}catch{f=!1,u=null}if(c?.ok!==!0){let g=typeof u?.error=="string"&&u.error.trim()!==""?u.error:typeof u?.message=="string"&&u.message.trim()!==""?u.message:typeof c?.statusText=="string"&&c.statusText!==""?c.statusText:"Bots API request failed.";throw new D(g,typeof c?.status=="number"?c.status:0,typeof u?.code=="string"?u.code:void 0)}if(!f)throw new D("Invalid Bots API response.",typeof c?.status=="number"?c.status:0);return u}return{health(){return o("/health")},catalog({force:t=!1,cache:e=!1}={}){return o("/catalog",{query:t?{force:"1"}:e?{cache:"1"}:void 0})},audience(){return o("/audience")},manage(t="mine"){return o("/manage",{query:{scope:t??"mine"}})},versions(t){return o("/versions",{query:{id:t}})},iconUrl(t,e){return`${re}/icon?id=${encodeURIComponent(t)}&version=${encodeURIComponent(e??"")}`},download({id:t,version:e}={}){return o("/download",{method:"POST",body:{id:t,...e===void 0?{}:{version:e}}})},templates(){return o("/templates")},rollback(t){return o("/rollback",{method:"POST",body:{botId:t}})},publish({template:t,meta:e}={}){return o("/publish",{method:"POST",body:{template:t,meta:e}})},withdraw({id:t,reason:e}={}){return o("/withdraw",{method:"POST",body:{id:t,...e===void 0?{}:{reason:e}}})},setStatus({id:t,status:e,reason:n}={}){return o("/status",{method:"POST",body:{id:t,status:e,...n===void 0?{}:{reason:n}}})},deleteVersion({id:t,version:e}={}){return o("/delete-version",{method:"POST",body:{id:t,version:e}})},plugins(){return o("/plugins")},sessions(){return o("/sessions")},assignSession({sessionId:t,botId:e,source:n}={}){return o("/sessions",{method:"POST",body:{sessionId:t,botId:e,source:n}})},removeSessions({sessionId:t,botId:e}={}){return o("/sessions",{method:"DELETE",query:{sessionId:t,botId:e}})},pruneSessions(t){return o("/sessions/prune",{method:"POST",body:{keep:t}})},onboarding(){return o("/onboarding")},setGuideSeen(t){return o("/onboarding",{method:"POST",body:{guideSeen:!!t}})},bindings(){return o("/bindings")},bindBot(t,e){return o("/bindings",{method:"POST",body:{botId:t,binding:e}})},unbindBot(t){return o("/bindings/unbind",{method:"POST",body:{botId:t}})}}}var U=class extends Error{constructor(o="bot/error",t="",e=0){super(typeof t=="string"&&t!==""?t:String(o??"bot/error")),this.name="BotRpcError",this.code=typeof o=="string"&&o!==""?o:"bot/error",this.status=typeof e=="number"&&Number.isFinite(e)?e:0}};function ne({fetchImpl:r=globalThis.fetch,baseUrl:o="/api/bot"}={}){async function t(e,n={}){if(typeof r!="function")throw new U("bot/error","fetch is unavailable",0);let i=await r(o,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({endpoint:e,payload:n})}),d;try{d=await i?.json?.()}catch{d=void 0}if(i?.ok!==!0||d===null||typeof d!="object"||d.ok!==!0){let c=d!==null&&typeof d=="object"&&d.error!==null&&typeof d.error=="object"?d.error:{};throw new U(typeof c.code=="string"&&c.code!==""?c.code:"bot/error",typeof c.message=="string"?c.message:"",typeof i?.status=="number"?i.status:0)}return d.value}return{hello(){return t("hello",{})},state({avatars:e="ref"}={}){return t("state",{avatars:e})},models(){return t("models",{})},presets(){return t("presets",{})},efforts(e){return t("efforts",{ref:e})},createBot(e){return t("create-bot",e??{})},updateBot(e,n){return t("update-bot",{...n??{},id:e})},deleteBot(e){return t("delete-bot",{id:e})},exportTemplate(e){return t("bot-template-export",{botId:e})},importTemplate(e){return t("bot-template-import",e??{})},linkSession({botId:e,sessionId:n,makeCurrent:i}={}){return t("bot-link-session",{botId:e,sessionId:n,...i===void 0?{}:{makeCurrent:!!i}})},answerApproval({id:e,choice:n}={}){return t("approval-answer",{id:e,choice:n})},avatar(e){return t("avatar",{botId:e})},chat(e,n){return t("chat",{botId:e,...n===void 0?{}:{cursor:n}})}}}var se="pengbao-desktop-bots",ae={zh:{"nav.bots":"Bot","nav.market":"Bot \u5E02\u573A","common.loading":"\u6B63\u5728\u52A0\u8F7D\u2026","common.retry":"\u91CD\u8BD5","common.cancel":"\u53D6\u6D88","common.close":"\u5173\u95ED","common.confirm":"\u786E\u8BA4","common.save":"\u4FDD\u5B58","common.delete":"\u5220\u9664","common.refresh":"\u5237\u65B0","common.selected":"\u5DF2\u9009\u62E9 {count} \u9879","error.invalid":"\u8BF7\u6C42\u65E0\u6548\uFF0C\u8BF7\u91CD\u8BD5\u3002","error.notFound":"\u6CA1\u6709\u627E\u5230\u5BF9\u5E94\u7684\u5185\u5BB9\u3002","error.stale":"\u5185\u5BB9\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u518D\u8BD5\u4E00\u6B21\u3002","error.refused":"\u8BE5\u64CD\u4F5C\u672A\u88AB\u5141\u8BB8\u3002","error.desktopTooOld":"\u6B64 Bot \u9700\u8981\u66F4\u65B0\u7248\u672C\u7684\u9E4F\u5B9D AI \u684C\u9762\u7AEF\u3002","error.relogin":"\u8BF7\u91CD\u65B0\u767B\u5F55\u9E4F\u5B9D\u8D26\u53F7\u540E\u518D\u8BD5\u3002","error.forbidden":"\u4F60\u6CA1\u6709\u6743\u9650\u6267\u884C\u6B64\u64CD\u4F5C\u3002","error.tooLarge":"\u5185\u5BB9\u8FC7\u5927\uFF0C\u65E0\u6CD5\u4E0A\u4F20\u3002","error.unavailable":"\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","error.failed":"\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002"},en:{"nav.bots":"Bots","nav.market":"Bot Market","common.loading":"Loading\u2026","common.retry":"Retry","common.cancel":"Cancel","common.close":"Close","common.confirm":"Confirm","common.save":"Save","common.delete":"Delete","common.refresh":"Refresh","common.selected":"{count} selected","error.invalid":"The request is invalid. Please retry.","error.notFound":"The requested item was not found.","error.stale":"The content has changed. Please try again.","error.refused":"This action is not allowed.","error.desktopTooOld":"This Bot requires a newer version of Pengbao AI Desktop.","error.relogin":"Sign in to your Pengbao account again and retry.","error.forbidden":"You do not have permission to do this.","error.tooLarge":"The content is too large to upload.","error.unavailable":"The service is temporarily unavailable. Please retry later.","error.failed":"The operation did not complete. Please retry."}};function M(r){return typeof r=="string"&&r!==""?r:void 0}function ie(r){if(typeof r=="string")return r===""?void 0:r;if(r!==null&&typeof r=="object"&&typeof r.botId=="string"&&r.botId!=="")return r.botId}function De(r){let o=[],t=M(r?.sessionId);if(t!==void 0&&o.push(t),Array.isArray(r?.parts)){for(let e of r.parts)if(typeof e=="string"&&e!=="")o.push(e);else if(e!==null&&typeof e=="object"){let n=M(e.sessionId);n!==void 0&&o.push(n)}}return o}function le({bots:r=[],mappings:o={}}={}){let t=new Map;if(o instanceof Map)for(let[e,n]of o){let i=M(e),d=ie(n);i!==void 0&&d!==void 0&&t.set(i,d)}else if(o!==null&&typeof o=="object")for(let[e,n]of Object.entries(o)){let i=M(e),d=ie(n);i!==void 0&&d!==void 0&&t.set(i,d)}for(let e of Array.isArray(r)?r:[]){let n=M(e?.id);if(n!==void 0)for(let i of De(e))t.set(i,n)}return{map:t,botOf(e){return typeof e=="string"?t.get(e):void 0},isBotSession(e){return typeof e=="string"&&t.has(e)}}}function de(r,o,t){if(Array.isArray(t)&&t.some(n=>n!==null&&typeof n=="object"&&n.botId===r))return{status:"approval"};let e=o!==null&&typeof o=="object"&&o.bots!==null&&typeof o.bots=="object"?o.bots[r]:void 0;if(e!=null){let n={status:"running"};return typeof e.tool=="string"&&e.tool!==""&&(n.tool=e.tool),typeof e.said=="string"&&e.said!==""&&(n.said=e.said),n}return{status:"idle"}}function $(r){return r instanceof Error&&r.message!==""?r.message:typeof r=="string"&&r!==""?r:r!==null&&typeof r=="object"&&typeof r.message=="string"&&r.message!==""?r.message:"Request failed."}function J(r){try{let o=r?.status?.();return typeof o=="string"?o:"idle"}catch{return"idle"}}function Me(r){return{bots:{status:"idle",value:null},catalog:{status:"idle",entries:[],categories:[],stale:!1},desktop:{status:"idle",sessions:{},onboarding:{guideSeen:!1},bindings:{},templates:[]},feedStatus:J(r)}}function ue({runtime:r,feed:o,api:t,sessions:e,now:n=()=>Date.now()}={}){let i=Me(o),d=new Set,c=!1,u=null,f=0,g=0,w=0;function T(a){if(a!==i){i=a;for(let s of[...d])try{s()}catch{}}}function m(a){T(typeof a=="function"?a(i):a)}async function B(){let a=++f;m(s=>{let{error:l,...h}=s.bots;return{...s,bots:{...h,status:"loading"}}});try{let s=await r.state({avatars:"ref"});return a!==f||m(l=>({...l,bots:{status:"ready",value:s}})),s}catch(s){if(a!==f)return;m(l=>({...l,bots:{...l.bots,status:"error",error:$(s)}}));return}}async function S(a={}){let s=++g;m(l=>{let{error:h,...E}=l.catalog;return{...l,catalog:{...E,status:"loading"}}});try{let l=await t.catalog({force:a?.force===!0,cache:a?.cache===!0});if(s!==g)return l;let h=l!==null&&typeof l=="object"?l.catalog:null;return m(E=>({...E,catalog:{status:"ready",entries:Array.isArray(h?.bots)?h.bots:[],categories:Array.isArray(h?.categories)?h.categories:[],stale:l?.stale===!0}})),l}catch(l){if(s!==g)return;m(h=>({...h,catalog:{...h.catalog,status:"error",error:$(l)}}));return}}async function k(){let a=++w;m(p=>{let{error:v,...y}=p.desktop;return{...p,desktop:{...y,status:"loading"}}});let s=await Promise.allSettled([t.sessions(),t.onboarding(),t.bindings(),t.templates()]);if(a!==w)return;let[l,h,E,b]=s,x=s.filter(p=>p.status==="rejected");m(p=>{let v={...p.desktop,status:x.length>0?"error":"ready"};if(delete v.error,x.length>0&&(v.error=$(x[0].reason)),l.status==="fulfilled"){let y=l.value?.sessions;y!==null&&typeof y=="object"&&!Array.isArray(y)&&(v.sessions=y)}if(h.status==="fulfilled"){let y=h.value,P=typeof y?.guideSeen=="boolean"?y.guideSeen:typeof y=="boolean"?y:void 0;P!==void 0&&(v.onboarding={...p.desktop.onboarding,guideSeen:P})}if(E.status==="fulfilled"){let y=E.value?.bindings;y!==null&&typeof y=="object"&&!Array.isArray(y)&&(v.bindings=y)}if(b.status==="fulfilled"){let y=b.value?.templates??b.value;Array.isArray(y)&&(v.templates=y)}return{...p,desktop:v}})}async function A(){await Promise.allSettled([B(),k(),S()])}function I(a){let s=a?.sessions;s===null||typeof s!="object"||Array.isArray(s)||m(l=>({...l,desktop:{...l.desktop,sessions:s}}))}async function j(a){let s=await t.assignSession(a);return I(s),s}async function z(a){let s=await t.removeSessions(a);return I(s),s}async function F(a){let s=await t.pruneSessions(a);return I(s),s}async function O(a){let s=await t.setGuideSeen(a),l=typeof s?.guideSeen=="boolean"?s.guideSeen:!!a;return m(h=>({...h,desktop:{...h.desktop,onboarding:{...h.desktop.onboarding,guideSeen:l}}})),s}function C(a){let s=a?.bindings;s===null||typeof s!="object"||Array.isArray(s)||m(l=>({...l,desktop:{...l.desktop,bindings:s}}))}async function L(a,s){let l=await t.bindBot(a,s);return C(l),l}async function R(a){let s=await t.unbindBot(a);return C(s),s}async function _(a){let s=await r.answerApproval(a);return await B(),s}function N(){c&&(u!==null&&clearTimeout(u),u=setTimeout(()=>{u=null,c&&B()},150))}function q(a){typeof a!="string"||a===""||m(s=>s.feedStatus===a?s:{...s,feedStatus:a})}async function V(){if(!c){c=!0;try{o?.start?.()}catch{}m(a=>({...a,feedStatus:J(o)})),await Promise.allSettled([B(),k(),S()])}}function G(){c=!1,u!==null&&(clearTimeout(u),u=null);try{o?.stop?.()}catch{}m(a=>({...a,feedStatus:J(o)}))}return typeof o?.setHandlers=="function"&&o.setHandlers({onEvent:()=>{N()},onStatus:a=>{q(a)},refresh:()=>{B()}}),{getSnapshot(){return i},subscribe(a){return typeof a!="function"?()=>{}:(d.add(a),()=>{d.delete(a)})},start:V,stop:G,refreshAll:A,refreshBots:B,refreshCatalog:S,refreshDesktop:k,assignSession:j,removeSessions:z,pruneMappings:F,setGuideSeen:O,bindBot:L,unbindBot:R,answerApproval:_,handleFeedEvent:N,setFeedStatus:q,botSessionMap(){let a=i.bots.value?.bots;return le({bots:Array.isArray(a)?a:[],mappings:i.desktop.sessions})},botStatus(a){let s=i.bots.value?.work??{},l=Array.isArray(s.approvals)?s.approvals:[];return de(a,s,l)}}}var K="dsh-bots-style",ce=`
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
`;var Le=["slots","locale","sessions","uiWorkspace","layout"],pe=null,be=null,ge=null,me=null,ye=null,Y=null;function _e(){if(typeof document>"u")return()=>{};let r=document.getElementById(K);if(r!=null)return()=>{try{r.remove()}catch{}};let o=document.createElement("style");return o.id=K,o.textContent=ce,document.head.appendChild(o),()=>{try{o.remove()}catch{}}}function Ne(r){pe=r.locale,be=r.layout??null,ge=r.uiWorkspace??null,r.effect(()=>r.locale.register(se,ae)),r.effect(()=>_e());let o=ne(),t=oe(),e=te(),n=ue({runtime:o,feed:e,api:t,sessions:r.sessions,now:Date.now});me=o,ye=t,Y=n,r.effect(()=>(n.start(),()=>{n.stop(),Y===n&&(Y=null)}))}function qe({children:r}){return fe.default.createElement("div",{className:"dshBotsPage","data-dsh-bots":"root"},r)}function Ge(){return Y}function He(){return me}function Ue(){return ye}function Ye(){return pe}function Ve(){return be}function We(){return ge}
if (typeof module.exports.apply !== "function") {
  throw new Error("pengbao-desktop-bots client bundle is missing apply");
}
if (exports !== module.exports) { exports.apply = module.exports.apply; exports.inject = module.exports.inject; }

    return module.exports;
  }
})
