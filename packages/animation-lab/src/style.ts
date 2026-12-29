export const style = `
:host {
  position:fixed;inset:0;pointer-events:none;z-index:2147483646;
  --gap:14px;--transport:54px;
  --bg:#fdfdfd;--ink:#0d0d0d;--surface:#ebebeb;--muted:#636363;--border:#e2e2e2;
  --quiet:color-mix(in srgb,var(--ink) 70%,transparent);
  --rule:color-mix(in srgb,var(--ink) 6%,transparent);
  --fill-color:color-mix(in srgb,var(--ink) 11%,transparent);
  --hover:color-mix(in srgb,var(--ink) 5%,transparent);
  --error:#b03321;--pass:#167053;
  color:var(--ink);color-scheme:light;
  font:500 13px/1.45 Inter,ui-sans-serif,system-ui,sans-serif;
  font-variant-numeric:tabular-nums;letter-spacing:-.01em;
}
@media(prefers-color-scheme:dark){
  :host{--bg:#121212;--ink:#fff;--surface:#2a2a2a;--muted:#999;--border:#ffffff1a;--error:#ffa590;--pass:#89ddba;color-scheme:dark}
}
*{box-sizing:border-box}
[hidden],:is(.events,.results,p):empty{display:none!important}
aside,footer,.show,.modal,.menu{background:var(--bg);pointer-events:auto;color:inherit}
aside,footer{border:1px solid var(--border);border-radius:14px;box-shadow:0 2px 5px #0002,0 8px 28px #0002}
aside{width:var(--width,320px);position:absolute;top:0;right:0;max-height:min(680px,calc(100dvh - 2 * var(--gap)));max-width:36vw}
aside.docked{height:100dvh;max-height:none;border-width:0 0 0 1px;border-radius:0;box-shadow:none}
.frame{display:flex;flex-direction:column;height:100%;max-height:inherit}
@media(min-width:761px){
  aside{translate:clamp(calc(100% - 100vw),var(--x,0px),0px) clamp(0px,var(--y,0px),100dvh - 100%)}
  :is(aside,footer):is(:focus-within,:active){z-index:1}
  header{cursor:grab;touch-action:none;user-select:none}
  header:active{cursor:grabbing}
}
header{display:grid;grid-template-columns:1fr auto;align-items:center;gap:12px 10px;padding:14px 16px}
.segments.tabs{grid-column:1/-1;margin:0;background:var(--surface);border-radius:8px}
.tabs button{flex:1;height:32px}
strong{font-size:14px;font-weight:600}
small,p{display:block;color:var(--muted);font-weight:450;font-size:12px}
p{white-space:pre-line;overflow-wrap:anywhere;margin:3px 2px}
.panel{display:flex;flex-direction:column;flex:1;min-height:0;padding:0 16px;overflow:auto;scrollbar-width:thin;overscroll-behavior:contain}
.panel>:not(p){padding:10px 0 14px;flex:none}
.panel>:not(p)+:not(p){border-top:1px solid var(--border)}
.panel>.rows,.panel>.events{background:none;border-radius:0}
.panel>.rows>*,.panel>.events>*{background:var(--surface);border-radius:8px}
.panel>p{flex:0 10 auto;min-height:44px;overflow:auto;margin:0;padding:10px 0 14px;border-top:1px solid var(--border)}
.panel>.grow{flex:0 1 auto;min-height:190px}
.grow,.grow>div,.grow .rows,.grow .filter{display:flex;flex-direction:column;min-height:0}
.grow>.summary,.filter>:not(.choices){flex:none}
.actions{display:flex;flex-wrap:wrap;gap:8px;padding:12px 16px;border-top:1px solid var(--border)}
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
header button,.bar button,.show{display:grid;place-items:center;width:30px;height:30px;border-radius:6px}
.show{position:absolute;z-index:2;top:12px;right:12px;width:38px;height:38px;border:1px solid var(--border);border-radius:9px;box-shadow:0 2px 10px #0002}
.show:enabled:hover{background:var(--surface)}
.resize{position:absolute;inset:12px auto 12px -4px;border-radius:4px;width:8px;z-index:1;cursor:ew-resize;touch-action:none}
.resize:hover,.resize:active{background:var(--fill-color)}
.summary{width:100%;height:32px;display:flex;align-items:center;justify-content:space-between;padding:0 5px 0 2px;font-weight:550;color:var(--quiet);list-style:none;border-radius:6px}
.summary:after,.picker:after{content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(-45deg);transition:transform .25s;color:var(--muted);margin-right:2px}
.summary[aria-expanded=true]:after,.picker[aria-expanded=true]:after{transform:rotate(225deg) translate(-1px,-1px)}
.rows{background:var(--surface);border-radius:8px;overflow:hidden;color:var(--quiet)}
.row,.bar,.rows>button,.events button,.results button{display:flex;align-items:center;justify-content:space-between;width:100%;height:36px;gap:12px;padding:0 10px;text-align:left}
.rows>:not([hidden],:empty)+:is(.row,.bar,button,.events,.results):not(:empty),.results button+button{border-top:1px solid var(--rule)}
.rows>button:not(.picker):after,.events button:after{content:"";width:5px;height:5px;transform:rotate(-45deg);border:solid var(--muted);border-width:0 1.5px 1.5px 0;margin-right:3px}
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
.segments button:is([aria-pressed=true],[aria-selected=true]){color:var(--ink)}
.bar{gap:2px;padding:0 4px}
.bar div{flex:1;min-width:0;padding:0 8px;line-height:1.25}
.bar div>*{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar strong{font-size:13px}.bar small{font-size:11px}
.live .bar+.scrub,.live .segments:before{display:none}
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

footer .resize{left:auto;right:-4px}
.show.bottom{top:auto;bottom:8px;right:calc(50% + var(--dock,0px) / 2);translate:50% 0}
.hide-bar{flex:none;display:grid;place-items:center;width:28px;height:36px;border-radius:6px;color:var(--quiet)}
header div{min-width:0}
header small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.filter{position:relative}
.count{position:absolute;right:10px;top:9px;pointer-events:none;font-size:12px;color:var(--muted)}
.filter>input[type=search]{width:100%;padding:0 42px 0 10px;height:36px;border-bottom:1px solid var(--rule)}
.choices{position:relative;overflow:auto;scrollbar-width:thin;scrollbar-color:var(--muted) transparent}
.choices>div>small{height:28px}
.choices small,.rows>small{padding:8px 10px 4px;font-size:11px}
.choices>div:not(:has(button:not([hidden]))){display:none}
.choices button{display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;padding:0 10px;min-height:36px;text-align:left;overflow-wrap:anywhere}
.choices button+button,.events button+button{border-top:1px solid var(--rule)}
.choices button[aria-pressed=true]{background:var(--fill-color);color:var(--ink);font-weight:600}
kbd{font:500 11px system-ui;color:var(--muted)}
.events{border-radius:8px;background:var(--surface)}
footer{--travel:calc((100vw - var(--dock,0px) - 100%) / 2 - var(--gap));display:flex;align-items:center;gap:8px;padding:8px;position:absolute;bottom:var(--gap);margin:auto;inset-inline:var(--gap) calc(var(--gap) + var(--dock,0px));max-width:var(--width,760px);height:var(--transport);translate:clamp(calc(-1 * var(--travel)),var(--x,0px),calc(var(--travel) + var(--dock,0px))) clamp(calc(2 * var(--gap) + 100% - 100dvh),var(--y,0px),0px)}
footer>:is(.bar,.row){background:var(--surface);border-radius:8px;overflow:hidden;width:120px;gap:5px}
footer .scrub input[type=number]{width:7ch}
footer>.row:not(.scrub){width:152px}
footer .bar{width:250px;flex:none}
.bar button{flex:none}
footer .bar+.scrub{flex:1}
footer.live{justify-content:center;max-width:var(--width,680px)}
footer.live .bar+.scrub+.scrub{flex:1}
.grip{cursor:grab;touch-action:none;display:grid;place-items:center;width:18px;height:36px;border-radius:6px;color:var(--muted);flex:none}
.grip:before{content:"";width:12px;height:18px;background:radial-gradient(currentColor 1.25px,transparent 1.5px) 0 0/6px 6px}
.grip:hover{background:var(--surface)}
.grip:focus-visible{outline:none}
.grip:focus-visible:before{outline:2px solid var(--quiet);outline-offset:3px}
.grip:active{cursor:grabbing}
.target{position:absolute;border:2px dashed #399bff;border-radius:14px;background:#399bff16;pointer-events:none}
.snapping{outline:2px solid #399bff}
.snapping:after{content:"Release to pin";position:absolute;left:50%;translate:-50% 0;top:100%;margin-top:6px;background:#1769c2;color:white;font-size:12px;padding:4px 9px;border-radius:7px;white-space:nowrap}
footer.snapping:after{top:auto;bottom:100%;margin:0 0 6px}
footer .scrub:hover,footer .scrub:focus-within{background:var(--surface)}
footer .bar+.scrub .thumb{opacity:.65}
.storage{position:absolute;bottom:100%;background:var(--bg);padding:6px;border-radius:8px}
output:not(:empty){display:block;padding:6px}
@container playback (max-width:640px){footer .bar{width:140px}footer .bar div{display:none}footer>.row:not(.scrub){width:128px}footer .segments button{width:34px}}
@container playback (max-width:580px){footer>.grip{display:none}footer .bar{width:128px}footer .bar button{width:28px}footer>.row{width:104px}footer>.row:not(.scrub){width:118px;padding:0 8px}}
@container playback (max-width:460px){footer>.row:not(.scrub){display:none}}
footer{container:playback / inline-size}

@media(max-width:760px){
  :host{--gap:8px;--transport:128px}
  aside{max-width:calc(100% - 72px)}
  .resize,header div:first-child{display:none}
  header{grid-template-columns:1fr auto;padding:10px 12px}
  .segments.tabs{grid-column:1;grid-row:1}
  .panel{padding:0 12px}
  .actions{padding:8px 12px}
  footer{display:grid;grid-template-columns:1fr 1fr;padding:40px 8px 8px;gap:6px}
  footer:focus-within{z-index:1}
  .hide-bar{position:absolute;left:4px;top:0;width:44px;height:40px}
  .grip{position:absolute;border-radius:13px 13px 0 0;top:0;left:50px;width:calc(100% - 100px);height:40px}
  .grip:focus-visible:before{background:var(--quiet);outline:none}
  .grip:before{width:40px;height:4px;border-radius:2px;background:var(--fill-color)}
  footer>:is(.row,.bar),footer>.row:not(.scrub){width:auto;min-width:0;gap:2px}
  footer .bar,footer .bar+.scrub{grid-column:1/-1}
  footer:not(.live) .bar{grid-column:1;grid-row:1}
  footer:not(.live) .bar+.scrub{grid-column:2;grid-row:1}
  footer>.row:not(.scrub){display:flex}
  footer>.grip{display:grid}
  footer .bar div{display:none}
  footer .bar button{flex:1}
}

@media(max-width:760px) and (orientation:portrait){
  aside.docked{width:100%;max-width:none;height:38dvh;border-width:0 0 1px}
  .panel>.grow{min-height:230px}
  footer .row{padding:0 6px}
  .segments:not(.tabs) button{width:36px}
}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{transition:none!important}}
`;
