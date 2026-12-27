export const style = `
:host{position:fixed;inset:0;pointer-events:none;z-index:2147483646;font:13px system-ui,sans-serif;color:#f1f6ff;--accent:#7bf5ce;--panel:#101622f5;--line:#334052}
*{box-sizing:border-box}
aside,footer,dialog{pointer-events:auto;position:absolute;background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:0 8px 26px #0003}
aside{top:14px;bottom:92px;width:clamp(178px,19vw,268px);padding:14px;overflow:auto;scrollbar-width:thin;scrollbar-color:#425064 transparent}
.actions{max-height:35vh;overflow:auto;scrollbar-width:thin;border-bottom:1px solid var(--line);padding-bottom:8px;margin-bottom:10px}
.actions h2{margin-top:10px}
.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(86px,1fr));gap:4px}
.controls button{font-size:12px;text-align:center;padding:6px 3px}
aside:first-of-type{left:14px}aside:last-of-type{right:14px}
h1{font-size:17px;margin:0 0 4px;letter-spacing:-.4px}
h1:before{content:"◈";margin-right:8px;color:var(--accent)}
h2{font:600 10px monospace;color:#aab9d0;letter-spacing:1.4px;text-transform:uppercase;margin:18px 0 8px}
strong{color:var(--accent)}
button,input,select{font:inherit;color:inherit;accent-color:var(--accent)}
button,select,input[type=search]{padding:8px 10px;border:1px solid transparent;border-radius:7px;background:#222c3c;cursor:pointer}
button:hover,select:hover{background:#35435b}
button:disabled,input:disabled{opacity:.42;cursor:default}
button[aria-pressed=true]{background:#163d3d;color:var(--accent);border-color:#307767}
aside button,aside input{width:100%;text-align:left;margin:2px 0;overflow-wrap:anywhere}
footer{bottom:14px;left:14px;right:14px;display:flex;gap:7px;padding:12px;align-items:center}
footer input{flex:1;min-width:36px}
output{font:12px monospace}
p{white-space:pre-line;color:#bbc9dc;line-height:1.5;overflow-wrap:anywhere}
small{display:block;color:#aab9d0}
.fail{color:#ffac92}.pass{color:var(--accent)}
dialog{width:92vw;color:white}dialog::backdrop{background:#090e19cf}img{width:50%;vertical-align:top}
@media(max-width:780px){aside{width:26%;padding:6px;font-size:11px;bottom:108px}aside:first-of-type{left:4px}aside:last-of-type{right:4px}footer{left:4px;right:4px;bottom:4px;flex-wrap:wrap;padding:6px}footer input{order:3;flex-basis:100%}button,select{padding:5px}h1{font-size:13px}}
`;
