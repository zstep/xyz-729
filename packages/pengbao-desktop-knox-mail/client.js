window.__ModuleLoader__.load({
  id: 'pengbao-desktop-knox-mail',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";var L=Object.create;var u=Object.defineProperty;var C=Object.getOwnPropertyDescriptor;var O=Object.getOwnPropertyNames;var E=Object.getPrototypeOf,M=Object.prototype.hasOwnProperty;var z=(n,e)=>{for(var a in e)u(n,a,{get:e[a],enumerable:!0})},h=(n,e,a,r)=>{if(e&&typeof e=="object"||typeof e=="function")for(let i of O(e))!M.call(n,i)&&i!==a&&u(n,i,{get:()=>e[i],enumerable:!(r=C(e,i))||r.enumerable});return n};var T=(n,e,a)=>(a=n!=null?L(E(n)):{},h(e||!n||!n.__esModule?u(a,"default",{value:n,enumerable:!0}):a,n)),K=n=>h(u({},"__esModule",{value:!0}),n);var X={};z(X,{apply:()=>j,inject:()=>B});module.exports=K(X);var c=class extends Error{constructor(e){super(typeof e=="string"&&e!==""?e:"\u516C\u53F8\u90AE\u7BB1\u670D\u52A1\u8BF7\u6C42\u5931\u8D25\u3002"),this.name="KnoxMailBridgeError"}};function P(){let n=typeof window<"u"&&window.dshDesktop&&window.dshDesktop.knoxMail;return!n||typeof n.request!="function"?null:n.request}function k(){async function n(e,a={}){let r=P();if(r===null)throw new c("\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u516C\u53F8\u90AE\u7BB1\u670D\u52A1\u3002");let i;try{i=await r(e,a)}catch(t){throw new c(t instanceof Error?t.message:"\u516C\u53F8\u90AE\u7BB1\u670D\u52A1\u8BF7\u6C42\u5931\u8D25\u3002")}if(!i||i.ok!==!0)throw new c(i?.error);return i.result}return{status(){return n("status",{})},login(){return n("login",{})}}}var b="pengbao-desktop-knox-mail",g={zh:{sectionTitle:"\u516C\u53F8\u90AE\u7BB1\uFF08Knox Portal\uFF09",sectionDesc:"\u901A\u8FC7\u72EC\u7ACB\u6D4F\u89C8\u5668\u914D\u7F6E\u8FDE\u63A5 Samsung Knox Portal \u516C\u53F8\u90AE\u7BB1\uFF0C\u4E3A\u5BF9\u8BDD\u63D0\u4F9B\u6587\u4EF6\u5939\u3001\u5217\u8868\u3001\u641C\u7D22\u3001\u8BFB\u53D6\u3001\u9644\u4EF6\u4E0E\u53D1\u4FE1\u5DE5\u5177\u3002",loading:"\u6B63\u5728\u68C0\u67E5\u767B\u5F55\u72B6\u6001\u2026",loggedIn:"\u5DF2\u767B\u5F55",loggedOut:"\u672A\u767B\u5F55",account:"\u5F53\u524D\u8D26\u53F7",displayName:"\u59D3\u540D",profilePath:"\u72EC\u7ACB\u6D4F\u89C8\u5668\u914D\u7F6E\u76EE\u5F55",checkedAt:"\u72B6\u6001\u68C0\u67E5\u65F6\u95F4",loginButton:"\u6253\u5F00\u767B\u5F55\u7A97\u53E3",loggingIn:"\u7B49\u5F85\u767B\u5F55\u5B8C\u6210\u2026",refreshButton:"\u5237\u65B0\u72B6\u6001",loginHint:"\u70B9\u51FB\u540E\u4F1A\u6253\u5F00\u72EC\u7ACB\u7684\u6709\u5934\u6D4F\u89C8\u5668\u7A97\u53E3\uFF0C\u8BF7\u5728\u516C\u53F8 SSO \u9875\u9762\u5B8C\u6210\u767B\u5F55\uFF08\u542B\u4E8C\u6B21\u9A8C\u8BC1\uFF09\uFF0C\u68C0\u6D4B\u5230\u767B\u5F55\u6210\u529F\u540E\u7A97\u53E3\u4F1A\u81EA\u52A8\u5173\u95ED\u5E76\u4FDD\u5B58\u914D\u7F6E\u3002",loginProgressHint:"\u8BF7\u5728\u5F39\u51FA\u7684\u6D4F\u89C8\u5668\u7A97\u53E3\u5B8C\u6210\u516C\u53F8 SSO \u4E0E\u4E8C\u6B21\u9A8C\u8BC1\uFF1B\u767B\u5F55\u6210\u529F\u540E\u7A97\u53E3\u4F1A\u81EA\u52A8\u5173\u95ED\u3002",securityNote:"\u5B89\u5168\u63D0\u793A\uFF1A\u672C\u529F\u80FD\u53EA\u5728\u72EC\u7ACB\u7684\u6D4F\u89C8\u5668\u914D\u7F6E\u76EE\u5F55\u4E2D\u4FDD\u5B58\u4F1A\u8BDD\uFF0C\u4E0D\u4F1A\u8BFB\u53D6\u6216\u590D\u5236\u4F60\u65E5\u5E38 Edge/Chrome \u7684 Cookie\u3002\u4F7F\u7528\u7684\u662F\u516C\u53F8\u5185\u90E8\u975E\u516C\u5F00\u63A5\u53E3\uFF0C\u53EF\u80FD\u968F\u7CFB\u7EDF\u66F4\u65B0\u800C\u53D8\u5316\uFF0C\u8BF7\u9075\u5B88\u516C\u53F8\u4FE1\u606F\u5B89\u5168\u4E0E\u5408\u89C4\u8981\u6C42\u3002",toolsTitle:"\u53EF\u7528\u5DE5\u5177",toolsList:"list_folders \xB7 list_mails \xB7 search_mails \xB7 read_mail \xB7 list_attachments \xB7 download_attachment \xB7 send_mail \xB7 reply_mail \xB7 forward_mail \xB7 draft_mail \xB7 move_mail \xB7 copy_mail \xB7 delete_mail \xB7 mark_read \xB7 flag_mail \xB7 spam_mail",writeApprovalNote:"\u53D1\u9001\u3001\u56DE\u590D\u3001\u8F6C\u53D1\u3001\u4FDD\u5B58\u8349\u7A3F\u3001\u79FB\u52A8\u3001\u590D\u5236\u3001\u5220\u9664\u3001\u6807\u8BB0\u5DF2\u8BFB/\u672A\u8BFB\u3001\u52A0\u65D7\u6807\u548C\u5783\u573E\u90AE\u4EF6\u7B49\u5199\u64CD\u4F5C\u4F1A\u8BF7\u6C42\u4F60\u7684\u786E\u8BA4\uFF1B\u53EA\u8BFB\u5DE5\u5177\u53EF\u76F4\u63A5\u8C03\u7528\u3002",notLoggedInHint:"\u5C1A\u672A\u767B\u5F55\u6216\u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u70B9\u51FB\u201C\u6253\u5F00\u767B\u5F55\u7A97\u53E3\u201D\u5B8C\u6210\u516C\u53F8 SSO \u767B\u5F55\u3002",errorGeneric:"\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",resultEmailUnknown:"\uFF08\u672A\u8FD4\u56DE\u90AE\u7BB1\u5730\u5740\uFF09"},en:{sectionTitle:"Company Mail (Knox Portal)",sectionDesc:"Connect Samsung Knox Portal company mail through an isolated browser profile and expose folder, list, search, read, attachment and sending tools to conversations.",loading:"Checking sign-in status\u2026",loggedIn:"Signed in",loggedOut:"Signed out",account:"Account",displayName:"Name",profilePath:"Isolated browser profile",checkedAt:"Status checked at",loginButton:"Open sign-in window",loggingIn:"Waiting for sign-in\u2026",refreshButton:"Refresh status",loginHint:"A headed browser window opens on an isolated profile. Complete Samsung SSO (including 2FA); once sign-in is detected the window closes and the profile is saved.",loginProgressHint:"Complete Samsung SSO and 2FA in the browser window. It closes automatically once sign-in succeeds.",securityNote:"Security: this feature keeps its session only in an isolated browser profile and never reads or copies cookies from your everyday Edge/Chrome. It uses internal, non-public company APIs that may change; follow company security and compliance rules.",toolsTitle:"Available tools",toolsList:"list_folders \xB7 list_mails \xB7 search_mails \xB7 read_mail \xB7 list_attachments \xB7 download_attachment \xB7 send_mail \xB7 reply_mail \xB7 forward_mail \xB7 draft_mail \xB7 move_mail \xB7 copy_mail \xB7 delete_mail \xB7 mark_read \xB7 flag_mail \xB7 spam_mail",writeApprovalNote:"Send, reply, forward, draft, move, copy, delete, mark read/unread, flag and spam actions ask for your approval; read-only tools run directly.",notLoggedInHint:"Not signed in or the session expired. Click \u201COpen sign-in window\u201D to complete Samsung SSO.",errorGeneric:"The operation failed. Try again.",resultEmailUnknown:"(no email address returned)"}};function w(n){try{let e=typeof n?.getSnapshot=="function"?n.getSnapshot():n;if(typeof e=="string")return e;if(e&&typeof e=="object"&&typeof e.active=="string")return e.active}catch{}try{return typeof document<"u"&&document.documentElement.lang||""}catch{return""}}function v(n,e,a){let r=String(n||"").trim().toLowerCase().startsWith("zh")?"zh":"en",t=g[r]?.[e]??g.zh[e]??e;if(a&&typeof a=="object")for(let[l,d]of Object.entries(a))t=t.split(`{${l}}`).join(String(d));return t}var o=T(require("react"),1);function H(n){if(typeof n!="string"||n.trim()==="")return"\u2014";let e=new Date(n);if(Number.isNaN(e.getTime()))return n;try{return e.toLocaleString("zh-CN",{hour12:!1,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})}catch{return n}}function _({api:n,t:e}){let[a,r]=o.default.useState(null),[i,t]=o.default.useState(!0),[l,d]=o.default.useState(!1),[y,p]=o.default.useState(""),N=o.default.useCallback(async()=>{t(!0),p("");try{let s=await n.status();r(s)}catch(s){p(s?.message||e("errorGeneric"))}finally{t(!1)}},[n,e]);o.default.useEffect(()=>{let s=!0;return(async()=>{t(!0),p("");try{let f=await n.status();s&&r(f)}catch(f){s&&p(f?.message||e("errorGeneric"))}finally{s&&t(!1)}})(),()=>{s=!1}},[n,e]);let I=o.default.useCallback(async()=>{d(!0),p("");try{let s=await n.login();r(s)}catch(s){p(s?.message||e("errorGeneric"))}finally{d(!1)}},[n,e]),m=a?.loggedIn===!0,A=e(i?"loading":m?"loggedIn":"loggedOut");return o.default.createElement("section",{className:"pb-knox-mail-section","aria-labelledby":"pb-knox-mail-title"},o.default.createElement("header",null,o.default.createElement("h2",{id:"pb-knox-mail-title",className:"pb-knox-mail-title"},e("sectionTitle")),o.default.createElement("p",{className:"pb-knox-mail-desc"},e("sectionDesc"))),o.default.createElement("div",{className:"pb-knox-mail-card"},o.default.createElement("div",{className:"pb-knox-mail-row"},o.default.createElement("span",{className:"pb-knox-mail-badge","data-state":m?"online":"offline","aria-live":"polite"},i||l?o.default.createElement("span",{className:"pb-knox-mail-spinner","aria-hidden":"true"}):null,l?e("loggingIn"):A),a?.profilePath?o.default.createElement("span",{className:"pb-knox-mail-hint"},a.profilePath):null),m?o.default.createElement("dl",{className:"pb-knox-mail-meta"},o.default.createElement("dt",null,e("account")),o.default.createElement("dd",null,a?.email||e("resultEmailUnknown")),o.default.createElement("dt",null,e("displayName")),o.default.createElement("dd",null,a?.name||"\u2014"),o.default.createElement("dt",null,e("profilePath")),o.default.createElement("dd",null,a?.profilePath||"\u2014"),o.default.createElement("dt",null,e("checkedAt")),o.default.createElement("dd",null,H(a?.checkedAt))):o.default.createElement("p",{className:"pb-knox-mail-hint",role:"note"},a?.hint||e("notLoggedInHint")),!m&&!i?o.default.createElement("p",{className:"pb-knox-mail-hint"},e("loginHint")):null,l?o.default.createElement("p",{className:"pb-knox-mail-hint",role:"status"},e("loginProgressHint")):null,o.default.createElement("div",{className:"pb-knox-mail-actions"},o.default.createElement("button",{type:"button",className:"pb-knox-mail-button","data-variant":"primary",disabled:l,onClick:I},e(l?"loggingIn":"loginButton")),o.default.createElement("button",{type:"button",className:"pb-knox-mail-button",disabled:l||i,onClick:N},e("refreshButton"))),y!==""?o.default.createElement("p",{className:"pb-knox-mail-error",role:"alert"},y):null),o.default.createElement("div",{className:"pb-knox-mail-card"},o.default.createElement("h3",{className:"pb-knox-mail-title"},e("toolsTitle")),o.default.createElement("p",{className:"pb-knox-mail-hint"},e("toolsList")),o.default.createElement("p",{className:"pb-knox-mail-hint"},e("writeApprovalNote")),o.default.createElement("p",{className:"pb-knox-mail-hint",role:"note"},e("securityNote"))))}var x="dsh-knox-mail-style",S=`
.pb-knox-mail-section {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px 0 16px;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 14px;
  line-height: 1.5;
}
.pb-knox-mail-section *,
.pb-knox-mail-section *::before,
.pb-knox-mail-section *::after { box-sizing: border-box; }
.pb-knox-mail-title { margin: 0; font-size: 16px; font-weight: 650; }
.pb-knox-mail-desc { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.pb-knox-mail-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.pb-knox-mail-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knox-mail-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
}
.pb-knox-mail-badge[data-state="online"] {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);
  color: var(--dsw-alias-state-business-primary);
}
.pb-knox-mail-meta { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 12px; margin: 0; font-size: 13px; }
.pb-knox-mail-meta dt { color: var(--dsw-alias-label-secondary); }
.pb-knox-mail-meta dd { margin: 0; overflow-wrap: anywhere; }
.pb-knox-mail-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knox-mail-button {
  appearance: none;
  min-height: 32px;
  padding: 6px 14px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.pb-knox-mail-button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.pb-knox-mail-button:disabled { opacity: .55; cursor: default; }
.pb-knox-mail-button[data-variant="primary"] {
  border-color: var(--dsw-alias-state-business-primary);
  background: var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-label-on-business, var(--dsw-alias-label-primary, inherit));
}
.pb-knox-mail-button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
.pb-knox-mail-hint { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.pb-knox-mail-error {
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-state-danger-primary, var(--dsw-alias-border-l3));
  border-radius: 8px;
  font-size: 13px;
  color: var(--dsw-alias-state-danger-primary, inherit);
  background: color-mix(in srgb, var(--dsw-alias-state-danger-primary, transparent) 8%, transparent);
}
.pb-knox-mail-spinner {
  display: inline-block;
  width: 12px;
  height: 12px;
  border: 2px solid var(--dsw-alias-border-l3);
  border-top-color: var(--dsw-alias-state-business-primary);
  border-radius: 50%;
  animation: pb-knox-mail-spin .8s linear infinite;
}
@keyframes pb-knox-mail-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .pb-knox-mail-spinner { animation: none; }
}
`;var B=["slots","locale"];function D(){if(typeof document>"u")return()=>{};let n=document.getElementById(x);if(n!=null)return()=>{};let e=document.createElement("style");return e.id=x,e.textContent=S,document.head.appendChild(e),()=>{try{e.remove()}catch{}}}function j(n){n.effect(()=>D(),"knox-mail: styles"),n.effect(()=>n.locale.register(b,g),"knox-mail: locale");let e=k(),a=n.locale,r=typeof a?.bind=="function"?a.bind(b):void 0,i=(t,l)=>{if(typeof r=="function")try{let d=r(t,l);if(typeof d=="string"&&d!==""&&d!==t)return d}catch{}return v(w(a),t,l)};n.slots.inject("settings.section",()=>n.slots.register({name:"settings.section",id:"pengbao-knox-mail",order:22,locale:b,label:()=>i("sectionTitle"),inject:()=>({api:e,t:i})},_))}

    return module.exports;
  }
})
