window.__ModuleLoader__.load({
  id: 'pengbao-desktop-ecombus',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";var P=Object.create;var k=Object.defineProperty;var $=Object.getOwnPropertyDescriptor;var Y=Object.getOwnPropertyNames;var K=Object.getPrototypeOf,W=Object.prototype.hasOwnProperty;var G=(o,e)=>{for(var t in e)k(o,t,{get:e[t],enumerable:!0})},U=(o,e,t,i)=>{if(e&&typeof e=="object"||typeof e=="function")for(let s of Y(e))!W.call(o,s)&&s!==t&&k(o,s,{get:()=>e[s],enumerable:!(i=$(e,s))||i.enumerable});return o};var J=(o,e,t)=>(t=o!=null?P(K(o)):{},U(e||!o||!o.__esModule?k(t,"default",{value:o,enumerable:!0}):t,o)),Q=o=>U(k({},"__esModule",{value:!0}),o);var ie={};G(ie,{apply:()=>re,inject:()=>oe});module.exports=Q(ie);var v=class extends Error{constructor(e,t){super(typeof e=="string"&&e!==""?e:"ecombus \u7ED1\u5B9A\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002"),this.name="EcombusBindingClientError",this.status=typeof t=="number"?t:void 0}};function V(){let o=typeof window<"u"&&window.dshDesktop&&window.dshDesktop.ecombusBinding;return!o||typeof o.request!="function"?null:o.request}function g(o,e=512){if(typeof o!="string")return;let t=o.replace(/[\u0000-\u001f\u007f]+/g," ").trim();if(t!=="")return t.length>e?t.slice(0,e):t}function X(o){if(typeof o=="string"){let i=g(o);return i===void 0?void 0:{id:i}}if(!o||typeof o!="object"||Array.isArray(o))return;let e=g(o.id);if(e===void 0)return;let t=g(o.name);return t===void 0||t===e?{id:e}:{id:e,name:t}}function N(o){let e=o&&typeof o=="object"&&!Array.isArray(o)?o:{},t=Array.isArray(e.shops)?e.shops:[],i=[],s=new Set;for(let f of t){let p=X(f);if(!(!p||s.has(p.id))&&(s.add(p.id),i.push(p),i.length>=200))break}let a=e.phase==="bound"||e.phase==="expired"?e.phase:"unbound",d=e.bound===!0&&a!=="unbound",r=g(e.ecombusUserId),c=g(e.ecombusUsername),u=g(e.orgId),l=g(e.orgName),b=g(e.updatedAt),y=g(e.lastSyncedAt);return{bound:d,phase:d?"bound":a,status:g(e.status)??(d?"bound":a==="expired"?"expired":"unbound"),...r===void 0?{}:{ecombusUserId:r},...c===void 0?{}:{ecombusUsername:c},...u===void 0?{}:{orgId:u},...l===void 0?{}:{orgName:l},shops:i,...b===void 0?{}:{updatedAt:b},...y===void 0?{}:{lastSyncedAt:y}}}function T(){async function o(e,t){let i=V();if(i===null)throw new v("\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301 ecombus \u7ED1\u5B9A\u670D\u52A1\u3002");let s;try{s=await i(e,t??{})}catch(a){throw new v(a instanceof Error?a.message:"ecombus \u7ED1\u5B9A\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002")}if(!s||s.ok!==!0)throw new v(s?.error,s?.status);return s.result}return{async getBinding(){return N(await o("binding.get",{}))},async bind(e){if(typeof e!="string"||e.trim()==="")throw new v("\u8BF7\u586B\u5199 ecombus \u8BBF\u95EE\u4EE4\u724C\u3002");return N(await o("binding.bind",{accessToken:e.trim()}))},async refreshBinding(){return N(await o("binding.refresh",{}))},async unbind(){return N(await o("binding.unbind",{}))}}}var C="pengbao-desktop-ecombus",S={zh:{title:"ecombus",description:"\u7ED1\u5B9A\u4F60\u7684 ecombus \u8D26\u53F7\uFF0C\u5BF9\u8BDD\u4E2D\u7684\u67E5\u8BE2\u4E0E\u64CD\u4F5C\u5C06\u6309\u4F60\u7684 ecombus \u6743\u9650\u6267\u884C\u3002",statusLoading:"\u6B63\u5728\u8BFB\u53D6 ecombus \u7ED1\u5B9A\u72B6\u6001\u2026",statusConnected:"\u5DF2\u6388\u6743",statusDisconnected:"\u672A\u8FDE\u63A5",statusExpired:"\u6388\u6743\u5DF2\u5931\u6548",retry:"\u91CD\u8BD5",loadFailed:"\u65E0\u6CD5\u8BFB\u53D6 ecombus \u7ED1\u5B9A\u72B6\u6001\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",disconnectedHint:"\u5C1A\u672A\u7ED1\u5B9A ecombus \u8D26\u53F7\u3002\u7ED1\u5B9A\u540E\uFF0C\u5BF9\u8BDD\u4E2D\u7684\u67E5\u8BE2\u4E0E\u6570\u636E\u64CD\u4F5C\u5C06\u6309\u4F60\u5728 ecombus \u7684\u6743\u9650\u751F\u6548\u3002",expiredHint:"ecombus \u6388\u6743\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u8FDE\u63A5\u5E76\u63D0\u4EA4\u65B0\u7684\u8BBF\u95EE\u4EE4\u724C\u3002",connect:"\u8FDE\u63A5 ecombus",connectTitle:"\u8FDE\u63A5 ecombus",connectHint:"\u7C98\u8D34\u4F60\u7684 ecombus \u8BBF\u95EE\u4EE4\u724C\uFF08accessToken\uFF09\u3002\u684C\u9762\u7AEF\u4F1A\u5C06\u5B83\u63D0\u4EA4\u5230\u9E4F\u5B9D\u6570\u667A\u670D\u52A1\u5B8C\u6210\u7ED1\u5B9A\uFF0C\u4E0D\u4F1A\u4FDD\u5B58\u5728\u672C\u673A\u65E5\u5FD7\u4E2D\u3002",tokenLabel:"ecombus \u8BBF\u95EE\u4EE4\u724C",tokenPlaceholder:"\u7C98\u8D34 ecombus accessToken",tokenRequired:"\u8BF7\u586B\u5199 ecombus \u8BBF\u95EE\u4EE4\u724C\u3002",cancel:"\u53D6\u6D88",connecting:"\u6B63\u5728\u8FDE\u63A5\u2026",connectAction:"\u8FDE\u63A5",connectedNotice:"ecombus \u8D26\u53F7\u5DF2\u7ED1\u5B9A\u3002",boundAccount:"\u7ED1\u5B9A\u8D26\u53F7",boundUserId:"ecombus \u7528\u6237 ID",boundOrg:"\u6240\u5C5E\u7EC4\u7EC7",boundShops:"\u6388\u6743\u5E97\u94FA\u8303\u56F4",shopsEmpty:"\u670D\u52A1\u7AEF\u672A\u8FD4\u56DE\u5E97\u94FA\u8303\u56F4",updatedAt:"\u7ED1\u5B9A\u65F6\u95F4",lastSyncedAt:"\u6700\u8FD1\u540C\u6B65",refresh:"\u91CD\u65B0\u540C\u6B65",refreshing:"\u6B63\u5728\u540C\u6B65\u2026",refreshedNotice:"\u5DF2\u91CD\u65B0\u540C\u6B65 ecombus \u7ED1\u5B9A\u72B6\u6001\u3002",unbind:"\u89E3\u7ED1",unbindTitle:"\u89E3\u7ED1 ecombus\uFF1F",unbindBody:"\u89E3\u7ED1\u540E\u5C06\u65E0\u6CD5\u518D\u6309\u4F60\u7684 ecombus \u6743\u9650\u67E5\u8BE2\u6570\u636E\uFF0C\u4F60\u53EF\u4EE5\u968F\u65F6\u91CD\u65B0\u8FDE\u63A5\u3002",unbindConfirm:"\u786E\u8BA4\u89E3\u7ED1",unbinding:"\u6B63\u5728\u89E3\u7ED1\u2026",unboundNotice:"\u5DF2\u89E3\u7ED1 ecombus \u8D26\u53F7\u3002",bindFailed:"\u7ED1\u5B9A\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u8BBF\u95EE\u4EE4\u724C\u540E\u91CD\u8BD5\u3002",refreshFailed:"\u540C\u6B65\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",unbindFailed:"\u89E3\u7ED1\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",close:"\u5173\u95ED"},en:{title:"ecombus",description:"Bind your ecombus account so queries and actions in conversations use your ecombus permissions.",statusLoading:"Reading the ecombus binding status\u2026",statusConnected:"Authorized",statusDisconnected:"Not connected",statusExpired:"Authorization expired",retry:"Retry",loadFailed:"Could not read the ecombus binding status. Try again later.",disconnectedHint:"Your ecombus account is not bound yet. After binding, queries and data actions use your ecombus permissions.",expiredHint:"The ecombus authorization expired. Connect again with a new access token.",connect:"Connect ecombus",connectTitle:"Connect ecombus",connectHint:"Paste your ecombus access token. The desktop submits it to Pengbao Data to finish binding and never writes it to this computer's logs.",tokenLabel:"ecombus access token",tokenPlaceholder:"Paste the ecombus accessToken",tokenRequired:"Enter the ecombus access token.",cancel:"Cancel",connecting:"Connecting\u2026",connectAction:"Connect",connectedNotice:"The ecombus account is bound.",boundAccount:"Bound account",boundUserId:"ecombus user ID",boundOrg:"Organization",boundShops:"Authorized shops",shopsEmpty:"The server returned no shop scope",updatedAt:"Bound at",lastSyncedAt:"Last synced",refresh:"Resync",refreshing:"Syncing\u2026",refreshedNotice:"Resynced the ecombus binding status.",unbind:"Unbind",unbindTitle:"Unbind ecombus?",unbindBody:"After unbinding, queries no longer run with your ecombus permissions. You can connect again at any time.",unbindConfirm:"Unbind",unbinding:"Unbinding\u2026",unboundNotice:"The ecombus account is unbound.",bindFailed:"Binding failed. Check the access token and try again.",refreshFailed:"Sync failed. Try again later.",unbindFailed:"Unbinding failed. Try again later.",close:"Close"}};function L(o,e,t){let i=String(o||"").trim().toLowerCase().startsWith("zh")?"zh":"en",a=S[i]?.[e]??S.zh[e]??e;if(t&&typeof t=="object")for(let[d,r]of Object.entries(t))a=a.split(`{${d}}`).join(String(r));return a}var n=J(require("react"),1);function Z({size:o=28}){return n.default.createElement("svg",{width:o,height:o,viewBox:"0 0 36 36",fill:"none","aria-hidden":"true"},n.default.createElement("rect",{x:"1.5",y:"1.5",width:"33",height:"33",rx:"9",stroke:"currentColor",strokeWidth:"1.5"}),n.default.createElement("path",{d:"M11.5 18.2a6.5 6.5 0 1 1 6.5 6.5h-1.3",stroke:"currentColor",strokeWidth:"2.4",strokeLinecap:"round"}),n.default.createElement("circle",{cx:"22.8",cy:"18.2",r:"1.7",fill:"currentColor"}))}function E(o,e){return o instanceof Error&&typeof o.message=="string"&&o.message.trim()!==""?o.message:e}function M({title:o,onClose:e,busy:t=!1,labelledBy:i,children:s,closeLabel:a}){let d=n.default.useRef(null);return n.default.useEffect(()=>{let r=d.current;if(!r)return;let c=r.querySelector("input:not([disabled]),select:not([disabled]),textarea:not([disabled])")??r.querySelector("button:not([disabled]),a[href]");c&&typeof c.focus=="function"?c.focus():r.focus?.()},[]),n.default.useEffect(()=>{let r=c=>{if(c.key==="Escape"){c.stopPropagation(),t||e?.();return}if(c.key!=="Tab"||!d.current)return;let u=[...d.current.querySelectorAll("input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href]")];if(u.length===0)return;let l=u[0],b=u[u.length-1];c.shiftKey&&document.activeElement===l?(c.preventDefault(),b.focus()):!c.shiftKey&&document.activeElement===b&&(c.preventDefault(),l.focus())};return window.addEventListener("keydown",r),()=>window.removeEventListener("keydown",r)},[e,t]),n.default.createElement("div",{className:"pb-ecombus-modal-backdrop",role:"presentation",onClick:r=>{!t&&r.target===r.currentTarget&&e?.()}},n.default.createElement("div",{ref:d,tabIndex:-1,className:"pb-ecombus-modal",role:"dialog","aria-modal":"true","aria-labelledby":i},n.default.createElement("div",{className:"pb-ecombus-modal-head"},n.default.createElement("h3",{id:i,className:"pb-ecombus-modal-title"},o),n.default.createElement("button",{type:"button",className:"pb-ecombus-modal-close","aria-label":a,disabled:t,onClick:e},"\xD7")),s))}function R({api:o,t:e,onClose:t,onBound:i}){let[s,a]=n.default.useState(""),[d,r]=n.default.useState(!1),[c,u]=n.default.useState(""),l=n.default.useId(),b=n.default.useId();async function y(f){if(f.preventDefault(),!d){if(s.trim()===""){u(e("tokenRequired"));return}r(!0),u("");try{let p=await o.bind(s);i(p)}catch(p){u(E(p,e("bindFailed"))),r(!1)}}}return n.default.createElement(M,{title:e("connectTitle"),onClose:t,busy:d,labelledBy:l,closeLabel:e("close")},n.default.createElement("form",{className:"pb-ecombus-form",onSubmit:y},n.default.createElement("p",{id:b,className:"pb-ecombus-hint"},e("connectHint")),n.default.createElement("div",{className:"pb-ecombus-field"},n.default.createElement("label",{htmlFor:`${l}-token`},e("tokenLabel")),n.default.createElement("input",{id:`${l}-token`,className:"pb-ecombus-input",type:"password",name:"accessToken",autoComplete:"off",autoCapitalize:"off",autoCorrect:"off",spellCheck:!1,placeholder:e("tokenPlaceholder"),"aria-describedby":b,"aria-invalid":c!==""?!0:void 0,disabled:d,value:s,onChange:f=>{a(f.target.value)}})),c!==""?n.default.createElement("div",{className:"pb-ecombus-error",role:"alert"},c):null,n.default.createElement("div",{className:"pb-ecombus-modal-actions"},n.default.createElement("button",{type:"button",className:"pb-ecombus-btn",disabled:d,onClick:t},e("cancel")),n.default.createElement("button",{type:"submit",className:"pb-ecombus-btn pb-ecombus-btn-primary",disabled:d||s.trim()===""},e(d?"connecting":"connectAction")))))}function ee({api:o,t:e,onClose:t,onUnbound:i}){let[s,a]=n.default.useState(!1),[d,r]=n.default.useState(""),c=n.default.useId();async function u(){if(!s){a(!0),r("");try{let l=await o.unbind();i(l)}catch(l){r(E(l,e("unbindFailed"))),a(!1)}}}return n.default.createElement(M,{title:e("unbindTitle"),onClose:t,busy:s,labelledBy:c,closeLabel:e("close")},n.default.createElement("p",{className:"pb-ecombus-hint"},e("unbindBody")),d!==""?n.default.createElement("div",{className:"pb-ecombus-error",role:"alert"},d):null,n.default.createElement("div",{className:"pb-ecombus-modal-actions"},n.default.createElement("button",{type:"button",className:"pb-ecombus-btn",disabled:s,onClick:t},e("cancel")),n.default.createElement("button",{type:"button",className:"pb-ecombus-btn pb-ecombus-btn-danger",disabled:s,onClick:u},e(s?"unbinding":"unbindConfirm"))))}function ne({shops:o,t:e}){return!Array.isArray(o)||o.length===0?n.default.createElement(n.default.Fragment,null,e("shopsEmpty")):n.default.createElement("span",{className:"pb-ecombus-shops"},o.map(t=>t.name?`${t.name}\uFF08${t.id}\uFF09`:t.id).join("\u3001"))}function j({api:o,t:e}){let[t,i]=n.default.useState(!0),[s,a]=n.default.useState(null),[d,r]=n.default.useState(""),[c,u]=n.default.useState(null),[l,b]=n.default.useState(""),[y,f]=n.default.useState(""),[p,x]=n.default.useState(null),h=n.default.useRef(!0);n.default.useEffect(()=>(h.current=!0,()=>{h.current=!1}),[]);let A=n.default.useCallback(async()=>{i(!0),r("");try{let m=await o.getBinding();if(!h.current)return;a(m),i(!1)}catch(m){if(!h.current)return;r(E(m,e("loadFailed"))),i(!1)}},[o,e]);n.default.useEffect(()=>{A()},[A]);async function q(){if(c===null){u("refresh"),b(""),f("");try{let m=await o.refreshBinding();if(!h.current)return;a(m),f(e("refreshedNotice"))}catch(m){if(!h.current)return;b(E(m,e("refreshFailed")));try{let H=await o.getBinding();h.current&&a(H)}catch{}}finally{h.current&&u(null)}}}function F(m){a(m),x(null),b(""),f(e("connectedNotice"))}function O(m){a(m),x(null),b(""),f(e("unboundNotice"))}let w=s===null?"unbound":s.phase==="bound"&&s.bound?"bound":s.phase==="expired"?"expired":"unbound",I=e(w==="bound"?"statusConnected":w==="expired"?"statusExpired":"statusDisconnected"),_=w==="bound"?"pb-ecombus-badge pb-ecombus-badge-bound":w==="expired"?"pb-ecombus-badge pb-ecombus-badge-expired":"pb-ecombus-badge",z=c!==null||t;return n.default.createElement("div",{className:"pb-ecombus-page","data-connector-page":"ecombus"},n.default.createElement("div",{className:"pb-ecombus-head"},n.default.createElement("span",{className:"pb-ecombus-icon","aria-hidden":"true"},n.default.createElement(Z,null)),n.default.createElement("div",{className:"pb-ecombus-head-main"},n.default.createElement("h3",{className:"pb-ecombus-title"},e("title")),n.default.createElement("p",{className:"pb-ecombus-description"},e("description")))),n.default.createElement("div",{className:"pb-ecombus-card"},t?n.default.createElement("p",{className:"pb-ecombus-hint","aria-live":"polite"},e("statusLoading")):null,!t&&d!==""?n.default.createElement("div",{className:"pb-ecombus-error",role:"alert"},n.default.createElement("span",null,d),n.default.createElement("button",{type:"button",className:"pb-ecombus-btn",onClick:()=>{A()}},e("retry"))):null,!t&&d===""&&s!==null?n.default.createElement(n.default.Fragment,null,n.default.createElement("div",{className:"pb-ecombus-status-row"},n.default.createElement("span",{className:"pb-ecombus-status-text","aria-live":"polite"},I),n.default.createElement("span",{className:_},I)),w==="bound"?n.default.createElement(n.default.Fragment,null,n.default.createElement("dl",{className:"pb-ecombus-details"},s.ecombusUsername?n.default.createElement("div",null,n.default.createElement("dt",null,e("boundAccount")),n.default.createElement("dd",null,s.ecombusUsername)):null,s.ecombusUserId?n.default.createElement("div",null,n.default.createElement("dt",null,e("boundUserId")),n.default.createElement("dd",null,s.ecombusUserId)):null,s.orgName||s.orgId?n.default.createElement("div",null,n.default.createElement("dt",null,e("boundOrg")),n.default.createElement("dd",null,s.orgName&&s.orgId?`${s.orgName}\uFF08${s.orgId}\uFF09`:s.orgName||s.orgId)):null,n.default.createElement("div",null,n.default.createElement("dt",null,e("boundShops")),n.default.createElement("dd",null,n.default.createElement(ne,{shops:s.shops,t:e}))),s.updatedAt?n.default.createElement("div",null,n.default.createElement("dt",null,e("updatedAt")),n.default.createElement("dd",null,s.updatedAt)):null,s.lastSyncedAt?n.default.createElement("div",null,n.default.createElement("dt",null,e("lastSyncedAt")),n.default.createElement("dd",null,s.lastSyncedAt)):null),n.default.createElement("div",{className:"pb-ecombus-actions"},n.default.createElement("button",{type:"button",className:"pb-ecombus-btn",disabled:z,onClick:()=>{q()}},e(c==="refresh"?"refreshing":"refresh")),n.default.createElement("button",{type:"button",className:"pb-ecombus-btn pb-ecombus-btn-danger",disabled:z,onClick:()=>{x("unbind")}},e("unbind")))):n.default.createElement(n.default.Fragment,null,n.default.createElement("p",{className:"pb-ecombus-hint"},e(w==="expired"?"expiredHint":"disconnectedHint")),n.default.createElement("div",{className:"pb-ecombus-actions"},n.default.createElement("button",{type:"button",className:"pb-ecombus-btn pb-ecombus-btn-primary",disabled:z,onClick:()=>{x("bind")}},e("connect")))),l!==""?n.default.createElement("div",{className:"pb-ecombus-error",role:"alert"},l):null,y!==""?n.default.createElement("p",{className:"pb-ecombus-notice","aria-live":"polite"},y):null):null),p==="bind"?n.default.createElement(R,{api:o,t:e,onClose:()=>{x(null)},onBound:F}):null,p==="unbind"?n.default.createElement(ee,{api:o,t:e,onClose:()=>{x(null)},onUnbound:O}):null)}var B="dsh-ecombus-style",D=`
.pb-ecombus-page,
.pb-ecombus-modal-backdrop {
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 14px;
  line-height: 1.5;
}
.pb-ecombus-page *,
.pb-ecombus-page *::before,
.pb-ecombus-page *::after,
.pb-ecombus-modal-backdrop *,
.pb-ecombus-modal-backdrop *::before,
.pb-ecombus-modal-backdrop *::after { box-sizing: border-box; }

.pb-ecombus-page { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.pb-ecombus-head { display: flex; align-items: flex-start; gap: 14px; min-width: 0; }
.pb-ecombus-icon {
  display: inline-flex; flex: none; align-items: center; justify-content: center;
  width: 48px; height: 48px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: 12px;
  color: var(--dsw-alias-label-secondary);
}
.pb-ecombus-head-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pb-ecombus-title { margin: 0; font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
.pb-ecombus-description { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }

.pb-ecombus-card {
  display: flex; flex-direction: column; gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 14px;
  background: var(--dsw-alias-bg-layer-1);
}
.pb-ecombus-status-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-ecombus-badge {
  display: inline-flex; align-items: center;
  padding: 2px 9px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 999px;
  font-size: 12px; line-height: 18px; font-weight: 550;
  color: var(--dsw-alias-label-secondary);
}
.pb-ecombus-badge-bound {
  color: var(--dsw-alias-state-success-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
}
.pb-ecombus-badge-expired {
  color: var(--dsw-alias-state-warn-label);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
}
.pb-ecombus-status-text { font-size: 13px; color: var(--dsw-alias-label-secondary); }
.pb-ecombus-hint { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }

.pb-ecombus-details {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px 16px; margin: 0;
}
.pb-ecombus-details > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pb-ecombus-details dt { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.pb-ecombus-details dd { margin: 0; font-size: 13px; overflow-wrap: anywhere; }

.pb-ecombus-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-ecombus-btn {
  appearance: none;
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  min-height: 32px; padding: 5px 12px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit; font-size: 13px; white-space: nowrap; cursor: pointer;
}
.pb-ecombus-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.pb-ecombus-btn:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }
.pb-ecombus-btn:disabled { opacity: .55; cursor: default; }
.pb-ecombus-btn-primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
.pb-ecombus-btn-danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent); }

.pb-ecombus-notice {
  margin: 0; padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
  font-size: 13px;
}
.pb-ecombus-error {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent);
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px; overflow-wrap: anywhere;
}

.pb-ecombus-modal-backdrop {
  position: fixed; inset: 0; z-index: 1100;
  display: flex; align-items: center; justify-content: center; padding: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, .45)) 70%, transparent);
}
.pb-ecombus-modal {
  width: min(480px, calc(100vw - 40px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  display: flex; flex-direction: column; gap: 12px;
  padding: 20px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  box-shadow: 0 18px 48px color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent);
}
.pb-ecombus-modal:focus { outline: none; }
.pb-ecombus-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.pb-ecombus-modal-title { margin: 0; font-size: 16px; font-weight: 650; overflow-wrap: anywhere; }
.pb-ecombus-modal-close {
  appearance: none; border: 0; background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 20px; line-height: 1; cursor: pointer; padding: 2px 6px; border-radius: 6px;
}
.pb-ecombus-modal-close:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary, inherit); }
.pb-ecombus-modal-close:disabled { opacity: .5; cursor: default; }
.pb-ecombus-form { display: flex; flex-direction: column; gap: 12px; }
.pb-ecombus-field { display: flex; flex-direction: column; gap: 5px; font-size: 13px; }
.pb-ecombus-field > label { font-size: 12px; color: var(--dsw-alias-label-secondary); font-weight: 550; }
.pb-ecombus-input {
  box-sizing: border-box;
  min-height: 34px; width: 100%;
  padding: 6px 10px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit; font-size: 13px;
}
.pb-ecombus-input:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }
.pb-ecombus-modal-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }

@media (prefers-reduced-motion: reduce) {
  .pb-ecombus-btn, .pb-ecombus-modal-close { transition: none; }
}
`;var oe=["slots","locale"];function se(){if(typeof document>"u")return()=>{};if(document.getElementById(B))return()=>{};let e=document.createElement("style");return e.id=B,e.textContent=D,document.head.appendChild(e),()=>{try{e.remove()}catch{}}}function te(o){try{let e=typeof o?.getSnapshot=="function"?o.getSnapshot():o;if(typeof e=="string")return e;if(e&&typeof e=="object"&&typeof e.active=="string")return e.active}catch{}try{return typeof document<"u"&&document.documentElement.lang||""}catch{return""}}function re(o){o.effect(()=>se(),"ecombus: styles"),o.effect(()=>o.locale.register(C,S),"ecombus: locale");let e=T(),t=o.locale,i=typeof t?.bind=="function"?t.bind(C):void 0,s=(a,d)=>{if(typeof i=="function")try{let r=i(a,d);if(typeof r=="string"&&r!==""&&r!==a)return r}catch{}return L(te(t),a,d)};o.slots.inject("connectors.connector",()=>o.slots.register({name:"connectors.connector",key:"ecombus",locale:C,inject:()=>({api:e,t:s})},j))}

    return module.exports;
  }
})
