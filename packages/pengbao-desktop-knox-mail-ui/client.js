window.__ModuleLoader__.load({
  id: 'pengbao-desktop-knox-mail-ui',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";var B=Object.create;var y=Object.defineProperty;var j=Object.getOwnPropertyDescriptor;var G=Object.getOwnPropertyNames;var X=Object.getPrototypeOf,U=Object.prototype.hasOwnProperty;var W=(i,e)=>{for(var s in e)y(i,s,{get:e[s],enumerable:!0})},L=(i,e,s,l)=>{if(e&&typeof e=="object"||typeof e=="function")for(let t of G(e))!U.call(i,t)&&t!==s&&y(i,t,{get:()=>e[t],enumerable:!(l=j(e,t))||l.enumerable});return i};var F=(i,e,s)=>(s=i!=null?B(X(i)):{},L(e||!i||!i.__esModule?y(s,"default",{value:i,enumerable:!0}):s,i)),Y=i=>L(y({},"__esModule",{value:!0}),i);var R={};W(R,{apply:()=>Z,inject:()=>Q});module.exports=Y(R);var h=class extends Error{constructor(e){super(typeof e=="string"&&e!==""?e:"Knox Mail \u670D\u52A1\u8BF7\u6C42\u5931\u8D25\u3002"),this.name="KnoxMailBridgeError"}};function $(){let i=typeof window<"u"&&window.dshDesktop&&window.dshDesktop.knoxMail;return!i||typeof i.request!="function"?null:i.request}function E(){async function i(e,s={}){let l=$();if(l===null)throw new h("\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301 Knox Mail \u670D\u52A1\u3002");let t;try{t=await l(e,s)}catch(o){throw new h(o instanceof Error?o.message:"Knox Mail \u670D\u52A1\u8BF7\u6C42\u5931\u8D25\u3002")}if(!t||t.ok!==!0)throw new h(t?.error);return t.result}return{status(){return i("status",{})},login(){return i("login",{})},pluginStatus(){return i("plugin-status",{})},setEnabled(e){return i("set-enabled",{enabled:e===!0})}}}var S="pengbao-desktop-knox-mail",v={zh:{sectionTitle:"Knox Mail",sectionDesc:"Knox Mail \u901A\u8FC7\u72EC\u7ACB\u6D4F\u89C8\u5668\u914D\u7F6E\u8FDE\u63A5 Samsung Knox Portal \u90AE\u7BB1\uFF0C\u4E3A\u5BF9\u8BDD\u63D0\u4F9B\u6587\u4EF6\u5939\u3001\u5217\u8868\u3001\u641C\u7D22\u3001\u8BFB\u53D6\u3001\u9644\u4EF6\u4E0E\u53D1\u4FE1\u5DE5\u5177\u3002",pluginSwitchTitle:"\u542F\u7528 Knox Mail \u5DE5\u5177",pluginSwitchLabel:"Knox Mail \u5BBF\u4E3B\u63D2\u4EF6\u5F00\u5173",pluginSwitchDesc:"\u5173\u95ED\u540E\uFF0C\u4E0B\u6B21\u542F\u52A8\u4E0D\u4F1A\u6CE8\u518C\u4EFB\u4F55 Knox Mail \u5DE5\u5177\uFF0C\u4E5F\u4E0D\u4F1A\u68C0\u67E5\u767B\u5F55\u72B6\u6001\uFF1B\u8BBE\u7F6E\u9875\u4FDD\u6301\u53EF\u89C1\uFF0C\u53EF\u968F\u65F6\u91CD\u65B0\u5F00\u542F\u3002",pluginEnabled:"\u5DF2\u5F00\u542F",pluginDisabled:"\u5DF2\u5173\u95ED",pluginStatusLoading:"\u6B63\u5728\u8BFB\u53D6\u5F00\u5173\u72B6\u6001\u2026",pluginStatusSaving:"\u6B63\u5728\u4FDD\u5B58\u5F00\u5173\u72B6\u6001\u2026",pluginRestartRequired:"\u5F00\u5173\u5DF2\u4FDD\u5B58\uFF0C\u91CD\u542F\u540E\u751F\u6548\u3002",pluginDisabledHint:"Knox Mail \u5DF2\u5173\u95ED\uFF1A\u91CD\u542F\u540E\u4E0D\u6CE8\u518C\u4EFB\u4F55 Knox Mail \u5DE5\u5177\uFF0C\u4E5F\u4E0D\u518D\u68C0\u67E5\u767B\u5F55\u72B6\u6001\u3002\u91CD\u65B0\u5F00\u542F\u5E76\u91CD\u542F\u540E\u6062\u590D\u3002",loading:"\u6B63\u5728\u68C0\u67E5\u767B\u5F55\u72B6\u6001\u2026",loggedIn:"\u5DF2\u767B\u5F55",loggedOut:"\u672A\u767B\u5F55",account:"\u5F53\u524D\u8D26\u53F7",displayName:"\u59D3\u540D",profilePath:"\u72EC\u7ACB\u6D4F\u89C8\u5668\u914D\u7F6E\u76EE\u5F55",checkedAt:"\u72B6\u6001\u68C0\u67E5\u65F6\u95F4",loginButton:"\u6253\u5F00\u767B\u5F55\u7A97\u53E3",loggingIn:"\u7B49\u5F85\u767B\u5F55\u5B8C\u6210\u2026",refreshButton:"\u5237\u65B0\u72B6\u6001",loginHint:"\u70B9\u51FB\u540E\u4F1A\u6253\u5F00\u72EC\u7ACB\u7684\u6709\u5934\u6D4F\u89C8\u5668\u7A97\u53E3\u5E76\u8BBF\u95EE https://www.samsung.net/\uFF0C\u8BF7\u5728\u8BE5\u9875\u9762\u5B8C\u6210\u4E09\u661F SSO \u767B\u5F55\uFF08\u542B\u4E8C\u6B21\u9A8C\u8BC1\uFF09\uFF0C\u68C0\u6D4B\u5230\u767B\u5F55\u6210\u529F\u540E\u7A97\u53E3\u4F1A\u81EA\u52A8\u5173\u95ED\u5E76\u4FDD\u5B58\u914D\u7F6E\u3002",loginProgressHint:"\u8BF7\u5728\u5F39\u51FA\u7684\u6D4F\u89C8\u5668\u7A97\u53E3\uFF08https://www.samsung.net/\uFF09\u5B8C\u6210\u516C\u53F8 SSO \u4E0E\u4E8C\u6B21\u9A8C\u8BC1\uFF1B\u767B\u5F55\u6210\u529F\u540E\u7A97\u53E3\u4F1A\u81EA\u52A8\u5173\u95ED\u3002",securityNote:"\u5B89\u5168\u63D0\u793A\uFF1AKnox Mail \u53EA\u5728\u72EC\u7ACB\u7684\u6D4F\u89C8\u5668\u914D\u7F6E\u76EE\u5F55\u4E2D\u4FDD\u5B58\u4F1A\u8BDD\uFF0C\u4E0D\u4F1A\u8BFB\u53D6\u6216\u590D\u5236\u4F60\u65E5\u5E38 Edge/Chrome \u7684 Cookie\u3002\u4F7F\u7528\u7684\u662F\u516C\u53F8\u5185\u90E8\u975E\u516C\u5F00\u63A5\u53E3\uFF0C\u53EF\u80FD\u968F\u7CFB\u7EDF\u66F4\u65B0\u800C\u53D8\u5316\uFF0C\u8BF7\u9075\u5B88\u516C\u53F8\u4FE1\u606F\u5B89\u5168\u4E0E\u5408\u89C4\u8981\u6C42\u3002",toolsTitle:"\u53EF\u7528\u5DE5\u5177",toolsList:"list_folders \xB7 list_mails \xB7 search_mails \xB7 read_mail \xB7 list_attachments \xB7 download_attachment \xB7 send_mail \xB7 reply_mail \xB7 forward_mail \xB7 draft_mail \xB7 move_mail \xB7 copy_mail \xB7 delete_mail \xB7 mark_read \xB7 flag_mail \xB7 spam_mail",writeApprovalNote:"\u53D1\u9001\u3001\u56DE\u590D\u3001\u8F6C\u53D1\u3001\u4FDD\u5B58\u8349\u7A3F\u3001\u79FB\u52A8\u3001\u590D\u5236\u3001\u5220\u9664\u3001\u6807\u8BB0\u5DF2\u8BFB/\u672A\u8BFB\u3001\u52A0\u65D7\u6807\u548C\u5783\u573E\u90AE\u4EF6\u7B49\u5199\u64CD\u4F5C\u4F1A\u8BF7\u6C42\u4F60\u7684\u786E\u8BA4\uFF1B\u53EA\u8BFB\u5DE5\u5177\u53EF\u76F4\u63A5\u8C03\u7528\u3002",notLoggedInHint:"\u5C1A\u672A\u767B\u5F55 Knox Mail \u6216\u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u70B9\u51FB\u201C\u6253\u5F00\u767B\u5F55\u7A97\u53E3\u201D\u5E76\u5728 https://www.samsung.net/ \u5B8C\u6210\u516C\u53F8 SSO \u767B\u5F55\u3002",errorGeneric:"\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",resultEmailUnknown:"\uFF08\u672A\u8FD4\u56DE\u90AE\u7BB1\u5730\u5740\uFF09"},en:{sectionTitle:"Knox Mail",sectionDesc:"Knox Mail connects Samsung Knox Portal mail through an isolated browser profile and exposes folder, list, search, read, attachment and sending tools to conversations.",pluginSwitchTitle:"Enable Knox Mail tools",pluginSwitchLabel:"Knox Mail host plugin switch",pluginSwitchDesc:"When off, the next launch registers no Knox Mail tools and checks no sign-in status; this settings page stays available to switch it back on.",pluginEnabled:"Enabled",pluginDisabled:"Disabled",pluginStatusLoading:"Reading switch state\u2026",pluginStatusSaving:"Saving switch state\u2026",pluginRestartRequired:"Saved. Restart to apply.",pluginDisabledHint:"Knox Mail is off: after restart no Knox Mail tools are registered and no sign-in status is checked. Turn it on and restart to restore.",loading:"Checking sign-in status\u2026",loggedIn:"Signed in",loggedOut:"Signed out",account:"Account",displayName:"Name",profilePath:"Isolated browser profile",checkedAt:"Status checked at",loginButton:"Open sign-in window",loggingIn:"Waiting for sign-in\u2026",refreshButton:"Refresh status",loginHint:"A headed browser window opens on an isolated profile at https://www.samsung.net/. Complete Samsung SSO (including 2FA) on that page; once sign-in is detected the window closes and the profile is saved.",loginProgressHint:"Complete Samsung SSO and 2FA at https://www.samsung.net/ in the browser window. It closes automatically once sign-in succeeds.",securityNote:"Security: Knox Mail keeps its session only in an isolated browser profile and never reads or copies cookies from your everyday Edge/Chrome. It uses internal, non-public company APIs that may change; follow company security and compliance rules.",toolsTitle:"Available tools",toolsList:"list_folders \xB7 list_mails \xB7 search_mails \xB7 read_mail \xB7 list_attachments \xB7 download_attachment \xB7 send_mail \xB7 reply_mail \xB7 forward_mail \xB7 draft_mail \xB7 move_mail \xB7 copy_mail \xB7 delete_mail \xB7 mark_read \xB7 flag_mail \xB7 spam_mail",writeApprovalNote:"Send, reply, forward, draft, move, copy, delete, mark read/unread, flag and spam actions ask for your approval; read-only tools run directly.",notLoggedInHint:"Not signed in to Knox Mail or the session expired. Click \u201COpen sign-in window\u201D and complete Samsung SSO at https://www.samsung.net/.",errorGeneric:"The operation failed. Try again.",resultEmailUnknown:"(no email address returned)"}};function I(i){try{let e=typeof i?.getSnapshot=="function"?i.getSnapshot():i;if(typeof e=="string")return e;if(e&&typeof e=="object"&&typeof e.active=="string")return e.active}catch{}try{return typeof document<"u"&&document.documentElement.lang||""}catch{return""}}function A(i,e,s){let l=String(i||"").trim().toLowerCase().startsWith("zh")?"zh":"en",o=v[l]?.[e]??v.zh[e]??e;if(s&&typeof s=="object")for(let[r,d]of Object.entries(s))o=o.split(`{${r}}`).join(String(d));return o}var a=F(require("react"),1);function J(i){if(typeof i!="string"||i.trim()==="")return"\u2014";let e=new Date(i);if(Number.isNaN(e.getTime()))return i;try{return e.toLocaleString("zh-CN",{hour12:!1,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})}catch{return i}}function C({api:i,t:e}){let[s,l]=a.default.useState(null),[t,o]=a.default.useState(!0),[r,d]=a.default.useState(null),[w,u]=a.default.useState(!1),[m,_]=a.default.useState(!1),[b,M]=a.default.useState(!1),[T,D]=a.default.useState(!1),[K,p]=a.default.useState(""),g=s?.enabled!==!1,x=a.default.useCallback(async()=>{u(!0),p("");try{let n=await i.status();d(n)}catch(n){p(n?.message||e("errorGeneric"))}finally{u(!1)}},[i,e]);a.default.useEffect(()=>{let n=!0;return(async()=>{o(!0),p("");try{let c=await i.pluginStatus();if(!n)return;if(l(c),c?.enabled!==!1){u(!0);try{let f=await i.status();n&&d(f)}catch(f){n&&p(f?.message||e("errorGeneric"))}finally{n&&u(!1)}}else n&&(d(null),u(!1))}catch(c){n&&p(c?.message||e("errorGeneric"))}finally{n&&o(!1)}})(),()=>{n=!1}},[i,e]);let z=a.default.useCallback(async()=>{_(!0),p("");try{let n=await i.login();d(n)}catch(n){p(n?.message||e("errorGeneric"))}finally{_(!1)}},[i,e]),P=a.default.useCallback(async()=>{if(b||t)return;let n=!g;M(!0),p("");try{let c=await i.setEnabled(n);l(f=>({...f??{},enabled:n,effectiveSource:n?"host":"disabled",effectiveEnabled:n,reason:n?void 0:"host-disabled"})),D(c?.restartRequired!==!1),n?await x():(d(null),u(!1))}catch(c){p(c?.message||e("errorGeneric"))}finally{M(!1)}},[i,g,x,t,e,b]),ee=a.default.useCallback(async()=>{o(!0),p("");try{let n=await i.pluginStatus();l(n),n?.enabled!==!1?await x():(d(null),u(!1))}catch(n){p(n?.message||e("errorGeneric"))}finally{o(!1)}},[i,x,e]),k=r?.loggedIn===!0,H=e(t?"pluginStatusLoading":b?"pluginStatusSaving":g?"pluginEnabled":"pluginDisabled"),q=e(w?"loading":k?"loggedIn":"loggedOut");return a.default.createElement("section",{className:"pb-knox-mail-section","aria-labelledby":"pb-knox-mail-title"},a.default.createElement("header",null,a.default.createElement("h2",{id:"pb-knox-mail-title",className:"pb-knox-mail-title"},e("sectionTitle")),a.default.createElement("p",{className:"pb-knox-mail-desc"},e("sectionDesc"))),a.default.createElement("div",{className:"pb-knox-mail-card","data-plugin-switch-card":!0},a.default.createElement("div",{className:"pb-knox-mail-switch-row"},a.default.createElement("div",{className:"pb-knox-mail-switch-copy"},a.default.createElement("h3",{className:"pb-knox-mail-title"},e("pluginSwitchTitle")),a.default.createElement("p",{className:"pb-knox-mail-hint"},e("pluginSwitchDesc"))),a.default.createElement("button",{type:"button",role:"switch","aria-checked":g,"aria-label":e("pluginSwitchLabel"),className:"pb-knox-mail-switch","data-plugin-switch":!0,disabled:t||b,onClick:P},a.default.createElement("span",{className:"pb-knox-mail-switch-thumb","aria-hidden":"true"}))),a.default.createElement("div",{className:"pb-knox-mail-row"},a.default.createElement("span",{className:"pb-knox-mail-badge","data-state":g?"online":"offline","aria-live":"polite"},t||b?a.default.createElement("span",{className:"pb-knox-mail-spinner","aria-hidden":"true"}):null,H)),T?a.default.createElement("p",{className:"pb-knox-mail-restart",role:"status","data-restart-required":!0},e("pluginRestartRequired")):null),g?a.default.createElement(a.default.Fragment,null,a.default.createElement("div",{className:"pb-knox-mail-card","data-login-card":!0},a.default.createElement("div",{className:"pb-knox-mail-row"},a.default.createElement("span",{className:"pb-knox-mail-badge","data-state":k?"online":"offline","aria-live":"polite"},w||m?a.default.createElement("span",{className:"pb-knox-mail-spinner","aria-hidden":"true"}):null,m?e("loggingIn"):q),r?.profilePath?a.default.createElement("span",{className:"pb-knox-mail-hint"},r.profilePath):null),k?a.default.createElement("dl",{className:"pb-knox-mail-meta"},a.default.createElement("dt",null,e("account")),a.default.createElement("dd",null,r?.email||e("resultEmailUnknown")),a.default.createElement("dt",null,e("displayName")),a.default.createElement("dd",null,r?.name||"\u2014"),a.default.createElement("dt",null,e("profilePath")),a.default.createElement("dd",null,r?.profilePath||"\u2014"),a.default.createElement("dt",null,e("checkedAt")),a.default.createElement("dd",null,J(r?.checkedAt))):a.default.createElement("p",{className:"pb-knox-mail-hint",role:"note"},r?.hint||e("notLoggedInHint")),!k&&!w?a.default.createElement("p",{className:"pb-knox-mail-hint"},e("loginHint")):null,m?a.default.createElement("p",{className:"pb-knox-mail-hint",role:"status"},e("loginProgressHint")):null,a.default.createElement("div",{className:"pb-knox-mail-actions"},a.default.createElement("button",{type:"button",className:"pb-knox-mail-button","data-variant":"primary",disabled:m,onClick:z},e(m?"loggingIn":"loginButton")),a.default.createElement("button",{type:"button",className:"pb-knox-mail-button",disabled:m||w,onClick:x},e("refreshButton")))),a.default.createElement("div",{className:"pb-knox-mail-card"},a.default.createElement("h3",{className:"pb-knox-mail-title"},e("toolsTitle")),a.default.createElement("p",{className:"pb-knox-mail-hint"},e("toolsList")),a.default.createElement("p",{className:"pb-knox-mail-hint"},e("writeApprovalNote")))):a.default.createElement("div",{className:"pb-knox-mail-card","data-plugin-disabled-card":!0},a.default.createElement("p",{className:"pb-knox-mail-hint",role:"note"},e("pluginDisabledHint"))),a.default.createElement("div",{className:"pb-knox-mail-card"},a.default.createElement("p",{className:"pb-knox-mail-hint",role:"note"},e("securityNote"))),K!==""?a.default.createElement("p",{className:"pb-knox-mail-error",role:"alert"},K):null)}var N="dsh-knox-mail-style",O=`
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
.pb-knox-mail-switch-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.pb-knox-mail-switch-copy { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pb-knox-mail-switch {
  appearance: none;
  position: relative;
  flex: none;
  width: 40px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  cursor: pointer;
  transition: background-color .16s ease, border-color .16s ease;
}
.pb-knox-mail-switch[aria-checked="true"] {
  border-color: var(--dsw-alias-state-business-primary);
  background: var(--dsw-alias-state-business-primary);
}
.pb-knox-mail-switch:disabled { opacity: .55; cursor: default; }
.pb-knox-mail-switch:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
.pb-knox-mail-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--dsw-alias-bg-layer-1);
  transition: transform .16s ease;
}
.pb-knox-mail-switch[aria-checked="true"] .pb-knox-mail-switch-thumb { transform: translateX(16px); }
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
.pb-knox-mail-restart {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-state-business-primary);
}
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
  .pb-knox-mail-switch,
  .pb-knox-mail-switch-thumb { transition: none; }
}
`;var Q=["slots","locale"];function V(){if(typeof document>"u")return()=>{};let i=document.getElementById(N);if(i!=null)return()=>{};let e=document.createElement("style");return e.id=N,e.textContent=O,document.head.appendChild(e),()=>{try{e.remove()}catch{}}}function Z(i){i.effect(()=>V(),"knox-mail: styles"),i.effect(()=>i.locale.register(S,v),"knox-mail: locale");let e=E(),s=i.locale,l=typeof s?.bind=="function"?s.bind(S):void 0,t=(o,r)=>{if(typeof l=="function")try{let d=l(o,r);if(typeof d=="string"&&d!==""&&d!==o)return d}catch{}return A(I(s),o,r)};i.slots.inject("settings.section",()=>i.slots.register({name:"settings.section",id:"pengbao-knox-mail",order:22,locale:S,label:()=>t("sectionTitle"),inject:()=>({api:e,t})},C))}

    return module.exports;
  }
})
