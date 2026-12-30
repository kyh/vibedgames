export const style = `
:host {
  position:fixed;inset:0;pointer-events:none;z-index:2147483646;
  --bg:#fdfdfd;--ink:#0d0d0d;--surface:#ebebeb;--muted:#636363;--border:#e2e2e2;
  --quiet:color-mix(in srgb,var(--ink) 70%,transparent);
  --rule:color-mix(in srgb,var(--ink) 6%,transparent);
  --fill-color:color-mix(in srgb,var(--ink) 11%,transparent);
  --hover:color-mix(in srgb,var(--ink) 5%,transparent);
  --error:#b03321;--pass:#167053;--play:#e5484d;
  color:var(--ink);color-scheme:light;
  font:500 13px/1.45 Inter,ui-sans-serif,system-ui,sans-serif;
  font-variant-numeric:tabular-nums;letter-spacing:-.01em;
}
@media(prefers-color-scheme:dark){
  :host{--bg:#121212;--ink:#fff;--surface:#2a2a2a;--muted:#999;--border:#ffffff1a;--error:#ffa590;--pass:#89ddba;color-scheme:dark}
}
*{box-sizing:border-box}
[hidden],:is(.results,p):empty{display:none!important}
aside,footer,.show,.modal,.menu{background:var(--bg);pointer-events:auto;color:inherit}
aside,footer{position:absolute;border:0 solid var(--border)}
aside{top:0;bottom:var(--bottom,0px);max-width:34vw;display:flex;flex-direction:column}
aside.left{left:0;border-right-width:1px}
aside.right{right:0;border-left-width:1px}
header{flex:none;display:flex;align-items:center;gap:10px;height:52px;padding:0 10px 0 14px;border-bottom:1px solid var(--border)}
header div{flex:1;min-width:0}
header :is(strong,small){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.left header button svg{transform:scaleX(-1)}
strong{font-size:14px;font-weight:600}
small,p{display:block;color:var(--muted);font-weight:450;font-size:12px}
p{white-space:pre-line;overflow-wrap:anywhere;margin:3px 2px}
.panel,.choices{flex:1;min-height:0;overflow:auto;scrollbar-width:thin;overscroll-behavior:contain}
.panel>:not(:empty)~*{border-top:1px solid var(--border)}
.panel>*{padding:8px 14px 12px;margin:0}
.group>.summary+div{padding-top:2px}
.left>.rows{flex:none;margin:12px 14px 8px}
input.filter{flex:none;height:34px;margin:0 14px 12px;padding:0 10px;background:var(--surface);border-radius:8px}
.choices .group{border-top:1px solid var(--border);padding:6px 8px}
.choices .summary{padding:0 7px 0 8px;font-weight:600;color:var(--ink)}
.choices[class] .group:not(:has([aria-expanded=true])) .summary{color:var(--quiet)}
.choices .summary{position:sticky;top:0;z-index:1;background:var(--bg)}
.choices .summary:hover{background:linear-gradient(var(--hover),var(--hover)),var(--bg)}
.choices .summary.current[aria-expanded=false]{background:var(--fill-color);color:var(--ink)}
.summary small{margin-left:auto;margin-right:10px}
.choices .rows{background:none;padding:2px 0 6px;border-radius:0}
.choices .rows>button[data-choice][data-choice]{border:0}
.choices .rows>button{height:auto;min-height:30px;padding:4px 10px 4px 18px;border-radius:6px;overflow-wrap:anywhere}
.choices .rows>button:after{display:none}
.choices .rows>button[aria-pressed=true]{background:var(--fill-color);color:var(--ink);font-weight:600}
.choices>small{padding:12px 16px}
.actions{display:flex;flex-wrap:wrap;gap:8px;padding:10px 14px;border-top:1px solid var(--border)}
.actions button{display:grid;place-items:center;width:36px;height:36px;background:var(--surface);border-radius:8px}
.actions button:last-child{flex:1}
.actions output{flex-basis:100%;color:var(--muted);font-size:12px;overflow-wrap:anywhere}
button,input{font:inherit;letter-spacing:inherit;color:inherit;background:transparent;border:0;min-width:0}
button,.summary{cursor:pointer;transition:background-color .15s,color .15s}
button{padding:0}
button:disabled{cursor:default;opacity:.38}
button:enabled:hover,.summary:hover{color:var(--ink);background:var(--hover)}
:focus-visible{outline:2px solid var(--quiet);outline-offset:-2px}
svg{display:block;width:16px;height:16px;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;fill:none}
header button,.transport button,.show{display:grid;place-items:center;width:30px;height:30px;border-radius:6px}
.show{position:absolute;z-index:2;top:12px;width:38px;height:38px;border:1px solid var(--border);border-radius:9px;box-shadow:0 2px 10px #0002}
.show:enabled:hover{background:var(--surface)}
.resize{position:absolute;inset:0 -4px 0 auto;width:8px;z-index:6;cursor:ew-resize;touch-action:none}
.right .resize{inset:0 auto 0 -4px}
footer .resize{inset:-4px 0 auto;width:auto;height:8px;cursor:ns-resize}
.resize:hover,.resize:active{background:var(--fill-color)}
.summary{width:100%;height:32px;display:flex;align-items:center;justify-content:space-between;padding:0 5px 0 2px;font-weight:550;color:var(--quiet);list-style:none;border-radius:6px}
.summary:after,.picker:after{content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(-45deg);transition:transform .25s;color:var(--muted);margin-right:2px}
.summary[aria-expanded=true]:after,.picker[aria-expanded=true]:after{transform:rotate(225deg) translate(-1px,-1px)}
.rows{background:var(--surface);border-radius:8px;overflow:hidden;color:var(--quiet)}
.row,.rows>button,.results button{display:flex;align-items:center;justify-content:space-between;width:100%;height:36px;gap:12px;padding:0 10px;text-align:left}
.rows>:not([hidden],:empty)~:is(.row,button,.results):not(:empty),.results button+button{border-top:1px solid var(--rule)}
.rows>button:not(.picker):after{content:"";width:5px;height:5px;transform:rotate(-45deg);border:solid var(--muted);border-width:0 1.5px 1.5px 0;margin-right:3px}
.row>span,.menu [role=option]{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.picker>span+span{margin-left:auto;color:var(--ink);max-width:65%}
.picker:after{transform:rotate(45deg) translate(-1px,-1px)}
.menu,.modal{border:1px solid var(--border);box-shadow:0 8px 32px #0002;border-radius:12px}
.popup{z-index:5;pointer-events:auto}.menu{width:var(--anchor-width);margin:0;padding:4px;max-height:min(310px,94dvh);overflow:hidden}
.menu input{width:100%;height:34px;padding:0 8px;border-bottom:1px solid var(--border);border-radius:5px}
.menu [role=listbox]{overflow:auto;max-height:min(260px,calc(94dvh - 48px));overscroll-behavior:contain;scrollbar-width:thin}
.menu small{padding:8px 8px 4px;font-size:11px}
.menu [role=option]{display:block;min-height:32px;text-align:left;width:100%;padding:6px 8px;border-radius:6px}
.menu [role=option][data-highlighted]{background:var(--surface)}
.segments{margin-right:-6px;position:relative;display:flex;padding:2px}
.segments:before{content:"";background:var(--fill-color);position:absolute;inset:2px auto 2px 2px;width:calc(50% - 2px);transition:transform .2s cubic-bezier(.22,1,.36,1);border-radius:6px}
.segments.on:before{transform:translateX(100%)}
.segments button{width:43px;position:relative;height:26px;border-radius:6px}
.segments button[aria-pressed=true]{color:var(--ink)}
.scrub{position:relative;isolation:isolate}
.scrub>div{position:absolute;inset:0}
.track{position:absolute;inset:0;cursor:ew-resize;touch-action:none}
.track>div{height:100%;position:relative}
.fill{height:100%;background:var(--fill-color)}
.thumb{width:3px;height:20px;border-radius:2px;background:currentColor;opacity:0}
.scrub:hover .thumb,.scrub:focus-within .thumb{opacity:.5}
.scrub>span{pointer-events:none;position:relative}
.scrub:hover,.scrub:focus-within{background:var(--hover);color:var(--ink)}
.scrub:has(:focus-visible){outline:2px solid var(--quiet);outline-offset:-2px}
.scrub input[type=number]{position:relative;text-align:right;appearance:textfield;font-size:12px;padding:5px;margin-right:-5px;border-radius:6px;width:8ch}
.scrub input::-webkit-inner-spin-button{display:none}
.scrub input[type=number]:is(:hover,:focus){background:var(--fill-color);outline:none}
.results{overflow:auto;max-height:250px;scrollbar-width:thin}
.results button{display:block;height:auto;padding:8px 10px;overflow-wrap:anywhere}
.fail{color:var(--error)}.pass{color:var(--pass)}
.modal{position:fixed;z-index:8;left:50%;top:50%;transform:translate(-50%,-50%);overflow:auto;width:92vw;max-height:90dvh;padding:12px}
.backdrop{position:fixed;inset:0;pointer-events:auto;z-index:7;background:#0008}
.modal button{width:100%;padding:8px;margin-bottom:6px}
img{width:50%;vertical-align:top;object-fit:contain;max-height:calc(90dvh - 74px)}
.modal img:only-of-type{image-rendering:pixelated}

.show.left{left:12px}
.show.right{right:12px}
.show.bottom{top:auto;bottom:12px;left:50%;translate:-50% 0}
kbd{font:500 11px system-ui;color:var(--muted)}
footer{--names:max(var(--left,0px),180px);inset:auto 0 0;max-height:60dvh;border-top-width:1px;display:flex;flex-direction:column}
.tracks,.transport{user-select:none}
.transport{flex:none;height:44px;padding:0 10px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px}
.transport>div{display:flex;align-items:center;gap:6px;min-width:0}
.transport strong{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar{background:var(--surface);border-radius:8px;padding:2px}
.bar [aria-label=Loop]{color:var(--muted)}
.bar [aria-label=Loop][aria-pressed=true]{background:var(--fill-color);color:var(--ink)}
.time input{width:7ch;height:34px;text-align:right;appearance:textfield;background:var(--surface);border-radius:8px;padding:0 8px;box-sizing:content-box}
.time input::-webkit-inner-spin-button{display:none}
::placeholder{color:var(--muted);opacity:1}
.time small{white-space:nowrap}
.tracks{flex:1;min-height:0;overflow:hidden auto;border-top:1px solid var(--border);scrollbar-width:thin;overscroll-behavior:contain}
.sheet{position:relative;min-height:100%;padding-bottom:8px}
.line{display:grid;grid-template-columns:var(--names) 1fr;height:26px;align-items:center}
.line>span,.sheet .summary{padding-left:14px;font-size:12px;color:var(--quiet);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sheet .summary{width:var(--names);height:26px;border-radius:0;position:relative;z-index:3}
.lane{position:relative;height:22px;margin:0 16px}
.lane:before{content:"";position:absolute;inset:0 -16px;background:var(--hover)}
.lane i{position:absolute;top:0;height:100%;padding:0 7px;border-radius:4px;overflow:hidden;white-space:nowrap;font:550 11px/22px inherit;font-style:normal;font-size:11px;line-height:22px;background:var(--track);border-inline:1px solid var(--bg)}
.lane svg{position:absolute;inset:0;width:100%;height:100%}
.lane path{fill:var(--track);stroke:none}
[data-kind=clip]{--track:color-mix(in srgb,var(--ink) 20%,var(--bg))}
[data-kind=frames]{--track:color-mix(in srgb,#5b8cff 40%,var(--bg))}
[data-kind=contact]{--track:color-mix(in srgb,#2fbf9b 45%,var(--bg))}
[data-kind=joint]{--track:color-mix(in srgb,#a07bff 60%,var(--bg))}
[data-kind=event]{--track:#d99a1c}[data-kind=failed]{--track:var(--error)}
.ruler{position:sticky;top:0;z-index:4;height:24px;background:var(--bg);pointer-events:none}
.ruler .lane:before{display:none}
.ruler small{position:absolute;top:3px;translate:-50% 0;font-size:11px}
.ruler small:after{content:"";position:absolute;left:50%;top:17px;height:4px;border-left:1px solid var(--muted)}
.ruler b,.needle:after{position:absolute;background:var(--play);content:""}
.ruler b{top:12px;width:9px;height:12px;translate:-50% 0;clip-path:polygon(0 0,100% 0,100% 55%,50% 100%,0 55%)}
[data-kind=clip]>span{display:flex;align-items:center;justify-content:space-between;padding-right:8px}
[data-kind=clip]>span button{display:grid;place-items:center;width:22px;height:22px;border-radius:5px}
[data-kind=clip]>span svg{width:12px;height:12px}
.range,.range .track{position:absolute;inset:0;pointer-events:none}
.range{z-index:3}
.range .track>div{height:100%;position:relative}
.part{height:100%}
.range [data-index]{pointer-events:auto;width:20px;height:100%;cursor:ew-resize;touch-action:none}
.range [data-index]:before{content:"";position:absolute;inset:0 7px;border-radius:3px;background:var(--quiet)}
.range [data-index]:hover:before{background:var(--ink)}
.range [data-index]:has(:focus-visible){outline:2px solid var(--quiet);border-radius:4px}
.outside{position:absolute;inset:24px 16px 0 calc(var(--names) + 16px);z-index:1;pointer-events:none}
.outside b{position:absolute;top:0;bottom:0;background:color-mix(in srgb,var(--bg) 65%,transparent)}
.playhead{position:absolute;inset:0 0 0 var(--names);z-index:2}
.playhead .track{inset:0}
.playhead .track>div{margin:0 16px}
.needle{width:11px;height:100%}
.needle:after{inset:0 5px}
.needle:has(:focus-visible){outline:2px solid var(--quiet);outline-offset:-2px}
.mark{position:absolute;z-index:3;top:0;height:22px;display:flex;align-items:center;gap:5px;translate:-6px 0;border-radius:4px;font-size:11px;white-space:nowrap}
.mark:before{content:"";width:9px;height:9px;margin:0 1px;rotate:45deg;border-radius:1px;background:var(--track)}
[data-kind=failed] .mark{width:12px}[data-kind=failed] .mark span{display:none}
.storage{position:absolute;bottom:100%;background:var(--bg);padding:6px;border-radius:8px}
output:not(:empty){display:block;padding:6px}

@media(max-width:760px),(max-height:500px){
  footer .summary small{display:none}
  [data-kind=contact] i{font-size:0}
  .resize{display:none}
  aside{max-width:none}
  footer{--names:96px;height:min(var(--size,190px),46dvh)!important}
  footer.still{height:auto!important}
  .transport{grid-template-columns:auto 1fr auto;padding:0 6px}
  .transport strong{display:none}
  .bar{justify-self:center}
}
@media(max-height:500px){
  aside{overflow:auto}
  aside .panel,.choices{flex:none;overflow:visible}
}
@media(pointer:coarse){
  .playhead,.playhead .track{pointer-events:none}
  .playhead .track:before{content:"";display:block;position:sticky;top:0;height:28px;pointer-events:auto}
  .playhead .track>div{margin-top:-28px}
}
@media(max-width:760px) and (orientation:portrait){
  aside.left:not([hidden])~.show.right,div:has(>aside.right:not([hidden]))>.show.left{display:none}
  aside{width:100%!important;bottom:auto;height:44dvh;border-width:0 0 1px!important}
}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{transition:none!important}}
`;
