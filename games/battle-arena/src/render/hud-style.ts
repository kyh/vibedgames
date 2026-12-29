/** Every rule for the in-match interface. Colours and fonts come from `ui-theme.ts`. */
export const HUD_STYLE = `
[hidden]{display:none!important}
#hud{font-family:var(--ba-body);font-weight:800}
#hud.ba-ended>:not(#ba-end){visibility:hidden;pointer-events:none}
body:has(#hud.ba-ended) #ba-touch{display:none!important}
#ba-plates{position:absolute;inset:0}
.ba-plate{position:absolute;transform:translateX(-50%);text-align:center;pointer-events:none;will-change:left,top}
.ba-pname{max-width:116px;overflow:hidden;text-overflow:ellipsis;font:900 13px/17px var(--ba-body);-webkit-text-stroke:3px rgba(40,22,10,.9);paint-order:stroke fill;white-space:nowrap}
.ba-plate.compact .ba-pname{display:none}
.ba-plate.compact .ba-php{width:32px;height:7px;opacity:.9}
.ba-php{width:60px;height:10px;margin:1px auto 0;background:#4a2413;border:2px solid #fff;border-radius:7px;overflow:hidden;box-shadow:0 2px 0 rgba(40,22,10,.5)}
.ba-phpfill{height:100%;width:100%;border-radius:4px;box-shadow:inset 0 2px 0 rgba(255,255,255,.4);transition:width .12s}
#ba-top{position:fixed;top:calc(10px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none}
#ba-timer{font:400 32px/1 var(--ba-display);color:#fff;min-width:124px;padding:8px 14px 9px;background:var(--ba-bark);border:4px solid #fff;border-radius:18px;box-shadow:0 5px 0 var(--ba-bark-deep),0 10px 16px rgba(30,18,6,.3);pointer-events:auto;cursor:pointer;touch-action:none}
#ba-timer.low{background:var(--ba-berry);box-shadow:0 5px 0 var(--ba-berry-deep),0 10px 16px rgba(30,18,6,.3)}
#ba-goal{font:900 13px var(--ba-body);letter-spacing:.5px;color:#fff;margin-top:11px;-webkit-text-stroke:4px var(--ba-bark-deep);paint-order:stroke fill}
#ba-objective{display:flex;gap:6px;justify-content:center;margin-top:4px;font:900 12px var(--ba-body);font-variant-numeric:tabular-nums}
#ba-objective span:not(:empty){padding:2px 10px 3px;border-radius:12px;white-space:nowrap;background:rgba(53,32,15,.82);border:2px solid rgba(255,255,255,.85);color:#fff}
#ba-objective .coin{color:#ffd95e!important}
#ba-objective .drop{color:#8ff5c8!important}
#ba-objective .live{animation:ba-obj .5s infinite alternate}
@keyframes ba-obj{from{transform:none}to{transform:scale(1.08)}}
#ba-board{position:fixed;top:calc(12px + env(safe-area-inset-top));left:calc(12px + env(safe-area-inset-left));display:flex;flex-direction:column;gap:5px;pointer-events:none}
.ba-row{display:flex;align-items:center;gap:8px;background:rgba(53,32,15,.8);border:2px solid rgba(255,255,255,.55);border-radius:13px;padding:2px 11px 3px 7px;font:900 14px/20px var(--ba-body);color:#fff;min-width:164px}
.ba-row.x{min-width:244px}
.ba-row.me{background:var(--ba-sky-deep);border-color:#fff}
.ba-dot{width:13px;height:13px;border-radius:50%;border:2px solid #fff;flex:0 0 auto}
.ba-rn{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ba-rk{font:400 15px/20px var(--ba-display);min-width:18px;text-align:right}
.ba-rg{font-variant-numeric:tabular-nums;color:#ffd95e}
.ba-ri{font-variant-numeric:tabular-nums;opacity:.8;font-size:12px}
#ba-rank{display:none;align-items:center;gap:6px;padding:2px 10px 3px;background:rgba(53,32,15,.82);border:2px solid rgba(255,255,255,.85);border-radius:13px;font:400 15px/20px var(--ba-display);color:#fff;pointer-events:none}
#ba-rank b{color:#ffd95e;font-weight:400}
#ba-rank i{margin-left:6px}
#ba-feed{position:fixed;top:calc(12px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));display:flex;flex-direction:column;gap:5px;align-items:flex-end;pointer-events:none}
.ba-kill{display:flex;align-items:center;gap:6px;background:rgba(53,32,15,.8);border:2px solid rgba(255,255,255,.55);border-radius:13px;padding:2px 10px 3px 6px;font:800 13px/20px var(--ba-body);color:#fff;animation:ba-in .2s cubic-bezier(.2,1.5,.5,1)}
.ba-kill b{color:#ffd95e;font-weight:900}
.ba-kill.leader{border-color:var(--ba-gold)}
.ba-ks{width:20px;height:20px;border-radius:7px;border:2px solid #fff}
.ba-kw{width:15px;height:15px;opacity:.95}
.ba-side-btn{position:fixed;right:calc(64px + env(safe-area-inset-right));height:44px;padding:0 14px;pointer-events:auto;background:var(--ba-bark);border:3px solid #fff;border-radius:15px;color:#fff;font:400 13px var(--ba-display);letter-spacing:.5px;box-shadow:0 4px 0 var(--ba-bark-deep);cursor:pointer;z-index:6}
.ba-side-btn:hover{background:#74492b}
.ba-side-btn:focus-visible{outline:4px solid var(--ba-sky);outline-offset:2px}
#ba-kit-btn{top:calc(168px + env(safe-area-inset-top))}
#ba-menu-btn{top:calc(222px + env(safe-area-inset-top))}
#ba-toasts{position:fixed;top:24%;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none}
.ba-toast{font:400 27px var(--ba-display);color:#fff;-webkit-text-stroke:7px var(--ba-bark-deep);paint-order:stroke fill;filter:drop-shadow(0 4px 0 rgba(53,32,15,.7));animation:ba-pop .36s cubic-bezier(.2,1.7,.4,1);text-align:center}
.ba-toast.leader{color:#ff7b6b}
.ba-toast.delivery{color:#8ff5c8}
.ba-toast.streak{color:#ffb648}
.ba-toast.sudden,.ba-toast.matchend{color:#ffd95e}
.ba-toast.matchend{font-size:36px}
#ba-bottom{display:contents;pointer-events:none}
#ba-left{position:fixed;left:calc(16px + env(safe-area-inset-left));bottom:calc(16px + env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:flex-start;gap:8px;pointer-events:none}
#ba-buffs{display:flex;gap:5px}
.ba-buff{position:relative;width:32px;height:32px;border-radius:11px;overflow:hidden;border:3px solid var(--ba-leaf);background:var(--ba-bark-deep)}
.ba-buff.debuff{border-color:var(--ba-berry)}
.ba-buff img{position:absolute;inset:0;width:100%;height:100%}
.ba-buff .ba-bglyph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:16px}
.ba-buff .ring{position:absolute;inset:0;background:conic-gradient(transparent calc(var(--t,100)*1%),rgba(40,22,10,.72) 0)}
.ba-buff b{position:absolute;bottom:-1px;right:1px;font:900 11px var(--ba-body);color:#fff;-webkit-text-stroke:3px var(--ba-bark-deep);paint-order:stroke fill;font-variant-numeric:tabular-nums}
#ba-vitals{width:356px}
#ba-vrow{display:flex;align-items:center}
#ba-lvlbadge{position:relative;z-index:1;width:46px;height:46px;flex:0 0 auto;margin-right:-13px;border-radius:50%;background:linear-gradient(rgba(255,255,255,.35),rgba(255,255,255,0) 55%),var(--ba-gold-deep);border:4px solid #fff;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 0 var(--ba-bark-deep)}
#ba-lvlbadge span{font:400 19px/1 var(--ba-display);color:#fff;-webkit-text-stroke:4px #8a4a06;paint-order:stroke fill}
#ba-lvlbadge.lvlup{animation:ba-lvlup .6s cubic-bezier(.2,1.7,.4,1)}
@keyframes ba-lvlup{30%{transform:scale(1.5) rotate(-10deg)}}
.ba-bar{position:relative;overflow:hidden}
.ba-bar.hp{flex:1;height:30px;background:#4a2413;border:4px solid #fff;border-radius:16px;box-shadow:0 4px 0 var(--ba-bark-deep)}
#ba-hpghost{position:absolute;inset:0;width:100%;background:#fff0c0}
#ba-hpfill{position:absolute;inset:0;width:100%;transition:none;box-shadow:inset 0 5px 0 rgba(255,255,255,.32),inset 0 -4px 0 rgba(0,0,0,.14)}
#ba-hpfill.hi{background:#5fcc3a}
#ba-hpfill.mid{background:#ffb52e}
#ba-hpfill.low{background:#f0364d}
#ba-ticks{position:absolute;inset:0;background:linear-gradient(90deg,rgba(60,30,10,.35) 2px,transparent 2px) repeat-x}
.ba-bar.hp span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:900 14px var(--ba-body);color:#fff;-webkit-text-stroke:3px rgba(50,28,10,.9);paint-order:stroke fill;font-variant-numeric:tabular-nums}
.ba-bar.xp{height:9px;margin:-1px 12px 0 50px;border-radius:0 0 8px 8px;background:var(--ba-bark-deep);border:2px solid #fff;border-top:0}
#ba-xpfill{height:100%;width:0;background:var(--ba-gold)}
#ba-abilities{position:fixed;right:calc(16px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom));display:flex;gap:9px;align-items:flex-end}
.ba-abil{position:relative;width:60px;height:60px;background:var(--ba-bark-deep);border:4px solid #fff;border-radius:18px;box-shadow:0 5px 0 var(--ba-bark-deep),0 9px 12px rgba(30,18,6,.3)}
.ba-abil.ult{width:70px;height:70px;border-color:var(--ba-gold);border-radius:21px}
.ba-abil.util{width:48px;height:48px;border-radius:15px;border-color:#cdeaff}
.ba-abil-gap{width:8px;flex:0 0 auto}
.ba-abil .ba-ic,.ba-abil .ba-cd{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:13px}
.ba-abil.util .ba-ic,.ba-abil.util .ba-cd{border-radius:10px}
.ba-abil.oncd .ba-ic{filter:saturate(.6) brightness(.88)}
.ba-abil.locked .ba-ic{filter:grayscale(1) brightness(.5)}
.ba-abil.locked{border-color:#c9b99b}
.ba-abil.blocked .ba-ic{filter:saturate(.3) brightness(.68)}
.ba-abil.blocked .ba-cdtext,.ba-abil.queued .ba-cdtext{font:900 11px/1.1 var(--ba-body);white-space:pre-line;text-align:center;-webkit-text-stroke-width:3px}
.ba-abil.queued{border-color:var(--ba-gold)}
.ba-cd{background:conic-gradient(rgba(40,22,10,.5) calc(var(--cd,0)*1%),transparent 0)}
.ba-key{position:absolute;z-index:1;top:-11px;left:-9px;min-width:22px;padding:1px 4px 2px;text-align:center;border-radius:9px;background:#fff;color:var(--ba-ink);font:400 13px/17px var(--ba-display);box-shadow:0 2px 0 rgba(53,32,15,.6)}
.ba-abil.util .ba-key{font:900 13px/17px system-ui,sans-serif}
.ba-cdtext{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:400 22px var(--ba-display);color:#fff;-webkit-text-stroke:5px var(--ba-bark-deep);paint-order:stroke fill}
.ba-pips{position:absolute;bottom:-7px;left:0;right:0;display:flex;gap:2px;justify-content:center}
.ba-pips i{flex:0 0 auto;width:10px;height:10px;box-sizing:border-box;border-radius:50%;background:#8f745a;border:2px solid var(--ba-bark-deep)}
.ba-pips i.on{background:var(--ba-gold)}
.ba-abil.ready{animation:ba-ready .34s cubic-bezier(.2,1.8,.4,1)}
@keyframes ba-ready{0%{transform:scale(1.22);filter:brightness(1.5)}100%{transform:none;filter:none}}
/* MOUSE mode (menus own the cursor): swap the gameplay crosshair for a pointer */
body.ba-mouse-mode canvas{cursor:default}
#ba-items{display:flex;gap:5px;min-height:2px}
.ba-item-chip{position:relative;width:42px;height:42px;background:var(--ba-bark-deep);border:3px solid #fff;border-radius:13px;overflow:hidden;pointer-events:auto;touch-action:none}
.ba-item-chip.active{border-color:var(--ba-leaf)}
.ba-item-chip.active.rdy{border-color:#a6f56b}
.ba-item-chip.empty{background:rgba(53,32,15,.45);border:3px dashed rgba(255,255,255,.45)}
.ba-item-chip.empty .ba-ii{display:none}
.ba-item-chip[hidden]{display:none}
.ba-ii{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ba-ik{position:absolute;top:0;left:0;padding:0 5px;border-radius:0 0 8px 0;background:#fff;font:900 10px/14px var(--ba-body);color:var(--ba-ink)}
.ba-item-chip.empty .ba-ik{background:none;color:#fff;opacity:.7}
.ba-icd{position:absolute;left:0;bottom:0;width:100%;height:0;background:rgba(40,22,10,.75);display:flex;align-items:center;justify-content:center;font:900 13px var(--ba-body);color:#fff}
#ba-meta{display:flex;gap:14px}
#ba-gold{font:400 20px/1 var(--ba-display);color:#ffd95e;-webkit-text-stroke:5px var(--ba-bark-deep);paint-order:stroke fill}
body{--ba-card-top:max(calc(124px + env(safe-area-inset-top)),17vh)}
#ba-goal-banner{position:fixed;top:var(--ba-card-top);left:50%;transform:translateX(-50%);background:var(--ba-cream);color:var(--ba-ink);border:5px solid var(--ba-bark);border-radius:20px;box-shadow:0 6px 0 var(--ba-bark-deep);padding:10px 26px 13px;font:900 17px var(--ba-body);text-align:center;white-space:nowrap;pointer-events:none;transition:opacity .5s}
#ba-goal-banner b{display:block;font:400 26px var(--ba-display);color:var(--ba-berry-deep)}
#ba-hint{display:none;max-width:340px;padding:6px 14px 7px;font:900 15px/1.3 var(--ba-body);color:#fff;background:rgba(53,32,15,.88);border:3px solid rgba(255,255,255,.85);border-radius:15px;pointer-events:none}
#ba-hint.show{display:block}
#ba-hint.quiet,body:has(#ba-respawn:not([hidden])) #ba-hint{visibility:hidden}
#ba-hint b{color:#ffd95e}
#ba-intro{position:fixed;top:calc(var(--ba-card-top) + 142px);left:50%;transform:translate(-50%,-50%);font:400 84px/1 var(--ba-display);color:#fff;-webkit-text-stroke:14px var(--ba-bark-deep);paint-order:stroke fill;filter:drop-shadow(0 7px 0 rgba(53,32,15,.75));pointer-events:none;z-index:9;opacity:0;white-space:nowrap}
#ba-intro.show{opacity:1}
#ba-intro.fight{color:#ffd95e}
#ba-intro.small{font-size:28px;-webkit-text-stroke-width:7px}
#ba-intro.pop{animation:ba-pop .34s cubic-bezier(.2,1.8,.4,1)}
#ba-cc{position:fixed;white-space:nowrap;top:79%;left:50%;transform:translateX(-50%);display:none;flex-direction:column;align-items:center;gap:5px;font:400 38px/1 var(--ba-display);color:#fff;-webkit-text-stroke:9px var(--ba-berry-deep);paint-order:stroke fill;filter:drop-shadow(0 4px 0 rgba(53,32,15,.7));pointer-events:none;z-index:5}
#ba-cc.show{display:flex;animation:ba-cc .22s cubic-bezier(.2,1.7,.4,1)}
@keyframes ba-cc{from{transform:translateX(-50%) scale(1.5)}}
#ba-cc i{width:150px;height:11px;border-radius:7px;border:3px solid #fff;background:linear-gradient(var(--ba-gold),var(--ba-gold)) left/calc(var(--t,100)*1%) 100% no-repeat var(--ba-bark-deep)}
.ba-arrow{position:fixed;left:0;top:0;font:900 26px var(--ba-body);-webkit-text-stroke:6px #fff;paint-order:stroke fill;filter:drop-shadow(0 2px 0 rgba(53,32,15,.7));pointer-events:none;will-change:transform;z-index:6;opacity:0;transition:opacity .15s}
.ba-arrow.on{opacity:1}
#ba-arrow-coin{color:#f0a010}
#ba-arrow-delivery{color:#18a877}
#ba-reticle{position:fixed;left:50%;top:50%;width:30px;height:30px;transform:translate(-50%,-50%);pointer-events:none;z-index:6;display:none}
#ba-reticle.show{display:block}
#ba-reticle i{position:absolute;background:#fff;border-radius:3px;box-shadow:0 0 0 1.5px rgba(53,32,15,.75);transition:transform .09s,background .1s}
#ba-reticle i:nth-child(1){left:13px;top:0;width:4px;height:8px}
#ba-reticle i:nth-child(2){left:13px;bottom:0;width:4px;height:8px}
#ba-reticle i:nth-child(3){left:0;top:13px;width:8px;height:4px}
#ba-reticle i:nth-child(4){right:0;top:13px;width:8px;height:4px}
#ba-reticle b{position:absolute;left:13px;top:13px;width:4px;height:4px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px rgba(53,32,15,.75)}
#ba-reticle{transition:rotate .1s,scale .1s}
#ba-reticle.blocked{rotate:45deg;scale:1.15}
#ba-reticle.blocked i{background:#e83a3a;box-shadow:0 0 0 1.5px #fff}
#ba-reticle.blocked b{opacity:0}
#ba-reticle.fire i{transform:scale(1.3)}
#ba-reticle.hit i{background:var(--ba-gold)}
#ba-reticle.hitcrit i{background:var(--ba-berry);transform:scale(1.5)}
#ba-hitdir{position:fixed;left:50%;top:50%;width:min(38vh,60vw);height:min(38vh,60vw);translate:-50% -50%;border-radius:50%;pointer-events:none;opacity:0;background:conic-gradient(from calc(var(--a,0deg) - 30deg),transparent 4deg,#ef3f56 30deg,transparent 56deg);-webkit-mask:radial-gradient(circle,transparent 63%,#000 63.8%,#000 69%,transparent 69.8%);mask:radial-gradient(circle,transparent 63%,#000 63.8%,#000 69%,transparent 69.8%)}
#ba-minimap{position:fixed;right:calc(12px + env(safe-area-inset-right));bottom:calc(112px + env(safe-area-inset-bottom));width:176px;height:156px;pointer-events:none;filter:drop-shadow(0 4px 0 rgba(53,32,15,.85))}
#ba-respawn{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle,rgba(70,20,20,.25),rgba(50,16,16,.68));color:#fff;pointer-events:none}
.ba-rtitle{font:400 62px/1 var(--ba-display);color:#ff6a6e;-webkit-text-stroke:11px #fff;paint-order:stroke fill;filter:drop-shadow(0 6px 0 rgba(53,16,16,.8))}
.ba-rslain{font:900 16px var(--ba-body);margin-top:10px}
.ba-rwrap{position:relative;width:84px;height:84px;margin-top:14px;border-radius:50%;background:var(--ba-bark-deep)}
.ba-rring{position:absolute;inset:0;border-radius:50%;background:conic-gradient(var(--ba-gold) calc(var(--cd,0)*1%),rgba(255,255,255,.25) 0);-webkit-mask:radial-gradient(circle,transparent 53%,#000 55%);mask:radial-gradient(circle,transparent 53%,#000 55%)}
.ba-rtimer{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:400 24px var(--ba-display)}
.ba-rtip{font:800 15px var(--ba-body);margin-top:14px}
#ba-respawn>*{animation:ba-after .3s .75s both}
@keyframes ba-after{from{opacity:0;translate:0 14px}}
#ba-shop{position:fixed;bottom:120px;left:50%;transform:translateX(-50%);width:min(92vw,600px);max-height:46vh;overflow-y:auto;background:var(--ba-cream);color:var(--ba-ink);border:5px solid var(--ba-bark);border-radius:24px;box-shadow:0 7px 0 var(--ba-bark-deep),0 18px 30px rgba(30,18,6,.35);padding:14px;pointer-events:auto;z-index:8}
.ba-shop-head{position:sticky;top:-14px;z-index:1;display:flex;align-items:center;gap:10px;font:400 21px var(--ba-display);color:var(--ba-berry-deep);background:var(--ba-cream);margin:-14px -14px 0;padding:14px 18px 10px}
.ba-shop-close{margin-left:auto;padding:9px 14px!important;font-size:13px!important}
.ba-shop-hint{font:800 13px var(--ba-body);color:var(--ba-ink);opacity:.75}
/* minmax(0,…): grid items default to min-width:auto, so plain 1fr columns
   refuse to shrink below their content and the right column's price is clipped
   by the panel edge on a phone. */
.ba-shop-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.ba-item{display:flex;flex-direction:row;align-items:center;text-align:left;gap:10px;background:#fff;border:3px solid var(--ba-cream-deep);border-radius:16px;padding:7px 10px 7px 7px;color:var(--ba-ink);cursor:pointer;font-family:var(--ba-body)}
.ba-item:focus-visible{outline:4px solid var(--ba-sky);outline-offset:1px}
.ba-item.afford{border-color:var(--ba-leaf)}
.ba-item.afford:hover{background:#f1ffe6}
.ba-item[aria-disabled="true"]{background:#f3e6c8;cursor:not-allowed}
.ba-item[aria-disabled="true"] .ba-si{filter:grayscale(.8);opacity:.65}
.ba-item[aria-disabled="true"] .ba-icost{color:#8d7358}
.ba-si{width:40px;height:40px;border-radius:12px;flex:0 0 auto;object-fit:cover}
.ba-icol{display:flex;flex-direction:column;gap:1px;min-width:0}
.ba-iname{font-weight:900;font-size:15px}
.ba-item.active-item .ba-iname::after{content:" ⚡"}
.ba-idesc{font-size:12px;font-weight:800;line-height:1.25;opacity:.8}
.ba-icost{font:400 15px var(--ba-display);color:#b86a00;margin-left:auto;flex:0 0 auto}
#ba-end{position:fixed;inset:0;display:grid;grid-template-columns:1fr minmax(0,430px);grid-template-rows:auto 1fr;gap:0 24px;padding:calc(3vh + env(safe-area-inset-top)) calc(4vw + env(safe-area-inset-right)) calc(3vh + env(safe-area-inset-bottom)) calc(3vw + env(safe-area-inset-left));z-index:20;pointer-events:none}
.ba-end-head{grid-column:1/-1;text-align:center;color:#fff}
.ba-end-title{font:400 clamp(46px,10.5vw,124px)/1 var(--ba-display);-webkit-text-stroke:16px var(--ba-bark-deep);paint-order:stroke fill;filter:drop-shadow(0 9px 0 rgba(53,32,15,.8));animation:ba-pop .5s cubic-bezier(.2,1.8,.4,1)}
.ba-end-title.win{color:#ffd23e}
.ba-end-title.loss{color:#ff6a6e}
.ba-end-sub{font:900 20px var(--ba-body);margin-top:12px;display:flex;align-items:center;justify-content:center;gap:9px;-webkit-text-stroke:5px var(--ba-bark-deep);paint-order:stroke fill}
.ba-es{width:34px;height:34px;border-radius:11px;border:3px solid #fff}
.ba-end-card{grid-column:2;align-self:center;padding:16px 18px 20px;pointer-events:auto;animation:ba-in .4s .5s cubic-bezier(.2,1.3,.5,1) backwards}
.ba-sts{display:flex;flex-direction:column;gap:5px}
.ba-st{display:grid;grid-template-columns:20px 34px minmax(0,1fr) 48px 52px 52px;align-items:center;gap:8px;padding:3px 8px 3px 6px;border-radius:14px;background:#fff;font:900 16px var(--ba-body)}
.ba-st.me{background:#cfeeff}
.ba-st:nth-child(2){background:#ffe48f}
.ba-st.head{background:none;padding-block:0;font-size:10px;letter-spacing:.3px;opacity:.75}
.ba-st b{font:400 15px var(--ba-display);color:var(--ba-berry-deep);text-align:center}
.ba-st img{width:32px;height:32px;border-radius:10px;border:3px solid}
.ba-st span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ba-st em{font:400 20px var(--ba-display);text-align:center}
.ba-st i{font-style:normal;text-align:center;opacity:.75}
.ba-st.head em,.ba-st.head i{font:900 10px var(--ba-body);opacity:1}
.ba-end-best{font:900 14px var(--ba-body);margin-top:12px;text-align:center}
.ba-end-best.nb{color:var(--ba-berry-deep);font-size:17px}
.ba-end-btns{display:flex;gap:14px;justify-content:center;margin-top:14px}
.ba-end-btns .ba-btn{padding:14px 18px;white-space:nowrap;transition:opacity .2s}
#ba-end.fresh .ba-end-btns .ba-btn{opacity:.45}
@keyframes ba-in{from{opacity:0;transform:translateX(24px)}}
@keyframes ba-pop{from{opacity:0;scale:.4}}
/* touch mode (any viewport): the touch grid (bottom-right) duplicates the
   ability tiles (icons + cooldown sweeps), so hide the desktop row and pin the
   remaining vitals/belt cluster bottom-LEFT, clear of the 3-column button grid. */
body.ba-touch-on #ba-left{left:calc(12px + env(safe-area-inset-left));bottom:calc(16px + env(safe-area-inset-bottom));max-width:184px}
body.ba-touch-on #ba-abilities{display:none}
body.ba-touch-on #ba-kit-btn{display:none}
body.ba-touch-on #ba-vitals{width:166px}
/* keep the hint and belt clear of the bottom-right button grid */
body.ba-touch-on #ba-hint{position:fixed;top:calc(112px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:max-content;max-width:230px;font-size:12px;text-align:center}
body.ba-touch-on .ba-ik{display:none}
body.ba-touch-on .ba-item-chip{width:28px;height:28px;border-width:2px;border-radius:9px}
/* the shared @repo/embed pause+mute cluster owns the top-right corner on a
   coarse pointer, so the kill feed starts below it */
body.ba-touch-on #ba-feed{top:calc(76px + env(safe-area-inset-top))}
/* phone compaction — narrow (portrait) OR short (landscape) viewports */
@media (min-width:721px) and (min-height:501px){
body.ba-touch-on #ba-minimap{left:calc(16px + env(safe-area-inset-left));right:auto;top:calc(222px + env(safe-area-inset-top));bottom:auto;width:140px;height:124px}
body.ba-touch-on #ba-hint{top:calc(142px + env(safe-area-inset-top))}
}
@media (max-width:720px),(max-height:500px){
#ba-board{display:none}
/* the tapped-timer scoreboard drops below #ba-top instead of over it — the
   timer is also the toggle back off, so it has to stay readable */
#ba-board.force{display:flex;top:calc(116px + env(safe-area-inset-top))}
#ba-rank{display:flex;position:fixed;top:calc(12px + env(safe-area-inset-top));left:calc(12px + env(safe-area-inset-left))}
#ba-minimap{top:calc(46px + env(safe-area-inset-top));left:calc(10px + env(safe-area-inset-left));right:auto;bottom:auto;width:88px;height:78px}
.ba-side-btn{height:44px;font-size:12px;padding:0 11px}
#ba-menu-btn{top:calc(12px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));left:auto}
#ba-kit-btn{top:calc(62px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));left:auto}
#ba-feed,body.ba-touch-on #ba-feed{top:calc(66px + env(safe-area-inset-top))}
.ba-kill:nth-last-child(n+4){display:none}
.ba-abil{width:50px;height:50px;border-width:3px}
.ba-abil.ult{width:56px;height:56px}
.ba-abil.util{width:40px;height:40px}
.ba-abil-gap{width:2px}
#ba-vitals{width:260px}
.ba-bar.hp{height:26px;border-width:3px}
#ba-lvlbadge{width:38px;height:38px;border-width:3px}
#ba-lvlbadge span{font-size:16px}
.ba-item-chip{width:32px;height:32px}
.ba-buff{width:26px;height:26px}
#ba-objective{gap:3px;font-size:10px}
#ba-goal{font-size:11px;margin-top:8px}
#ba-goal-banner{font-size:14px;padding:7px 14px 9px;border-width:4px}
#ba-goal-banner b{font-size:19px}
#ba-hint{max-width:250px;font-size:12px}
#ba-intro{top:calc(var(--ba-card-top) + 96px);font-size:58px;-webkit-text-stroke-width:10px}
#ba-cc{font-size:27px;-webkit-text-stroke-width:7px}
#ba-cc i{width:110px;height:9px}
#ba-timer{font-size:22px;min-width:92px;padding:6px 10px 7px;border-width:3px;border-radius:14px}
.ba-toast{font-size:19px;-webkit-text-stroke-width:5px}
.ba-end-title{-webkit-text-stroke-width:10px}
.ba-end-sub{font-size:15px;margin-top:8px}
.ba-end-btns .ba-btn{padding:11px 18px;font-size:15px}
.ba-rtitle{font-size:42px;-webkit-text-stroke-width:8px}
body:not(.ba-touch-on) #ba-feed{top:calc(114px + env(safe-area-inset-top))}
body:has(#ba-board.force) :is(#ba-left,#ba-minimap,#ba-hint,#ba-feed,#ba-abilities,#ba-kit-btn,#ba-objective){visibility:hidden}
}
@media (max-width:520px){
body:not(.ba-touch-on) #ba-feed,body.ba-touch-on #ba-feed{top:calc(140px + env(safe-area-inset-top))}
.ba-kill:nth-last-child(n+3){display:none}
}
@media (min-width:721px) and (max-width:1180px){
#ba-cc{font-size:28px;-webkit-text-stroke-width:7px}
#ba-cc i{width:110px;height:9px}
}
@media (max-height:620px) and (min-width:521px){
#ba-end{padding-block:6px}
.ba-end-title{font-size:64px}
.ba-end-card{padding:8px 14px 12px}
.ba-sts{gap:3px}
.ba-st{padding-block:2px}
.ba-end-best{margin-top:6px}
.ba-end-btns{margin-top:8px}
.ba-end-btns .ba-btn{padding:10px 16px}
}
@media (max-height:500px) and (min-width:521px){
body{--ba-card-top:calc(112px + env(safe-area-inset-top))}
#ba-toasts{top:var(--ba-card-top)}
body.ba-touch-on #ba-hint{top:auto;bottom:calc(10px + env(safe-area-inset-bottom))}
#ba-respawn{padding-top:48px}
body:has(#ba-respawn:not([hidden])) #ba-toasts{visibility:hidden}
#ba-end{padding-block:6px;grid-template-columns:1fr minmax(0,380px)}
.ba-end-head{grid-column:1;grid-row:1}
.ba-end-card{grid-row:1/-1;padding:8px 12px 12px}
.ba-end-title{font-size:52px}
.ba-sts{gap:2px}
.ba-st{padding-block:1px;font-size:13px}
.ba-st img{width:22px;height:22px;border-width:2px}
.ba-end-best{margin-top:5px;font-size:12px}
.ba-end-btns{margin-top:7px}
.ba-end-btns .ba-btn{padding:10px 16px}
#ba-shop{top:8px;bottom:8px;max-height:none}
#ba-abilities{display:grid;grid-template-columns:repeat(3,56px);align-items:end}
#ba-abilities .ba-abil-gap{display:none}
}
@media (max-height:500px) and (min-width:521px) and (max-width:700px){
#ba-end{column-gap:10px;padding-inline:8px}
.ba-st{grid-template-columns:14px 24px minmax(0,1fr) 34px 42px 44px;gap:4px;font-size:12px}
.ba-st.head em,.ba-st.head i{font-size:9px;letter-spacing:0}
.ba-end-btns{gap:8px}
.ba-end-btns .ba-btn{padding:10px;font-size:13px}
}
@media (prefers-reduced-motion:reduce){
.ba-kill,.ba-toast,.ba-rtitle,.ba-end-title,.ba-end-best.nb,.ba-abil.ready,#ba-intro.pop,#ba-cc.show,#ba-objective .live{animation:none}
}
/* portrait phones: two shop columns leave ~100px for a name + a description,
   so the grid collapses to one readable column and scrolls instead */
@media (max-width:520px){
#ba-end{grid-template-columns:1fr;grid-template-rows:auto 1fr auto;padding-inline:12px}
.ba-end-card{grid-column:1;grid-row:3;padding:10px 10px 14px;border-radius:20px}
.ba-st{grid-template-columns:16px 28px minmax(0,1fr) 40px 46px 48px;gap:6px;padding-block:2px;font-size:14px}
.ba-st img{width:26px;height:26px;border-width:2px}
#ba-shop{top:calc(150px + env(safe-area-inset-top));bottom:auto;max-height:46vh}
body{--ba-card-top:max(calc(202px + env(safe-area-inset-top)),22vh)}
#ba-minimap{top:calc(92px + env(safe-area-inset-top))}
#ba-objective{flex-direction:column;align-items:center}
body.ba-touch-on #ba-hint{top:calc(152px + env(safe-area-inset-top))}
.ba-shop-grid{grid-template-columns:minmax(0,1fr)}
#ba-left{bottom:calc(100px + env(safe-area-inset-bottom))}
#ba-abilities{left:50%;right:auto;transform:translateX(-50%);gap:6px}
body.ba-touch-on #ba-abilities{display:none}
}
@media (max-width:389px){
body.ba-touch-on #ba-left{max-width:132px}
body.ba-touch-on #ba-vitals{width:122px}
.ba-st{grid-template-columns:14px 24px minmax(0,1fr) 32px 36px 38px;gap:4px;font-size:12px}
.ba-end-btns .ba-btn{padding:10px;font-size:13px}
}
@media (max-width:389px){
#ba-toasts{top:calc(178px + env(safe-area-inset-top));width:max-content;max-width:92vw}
body.ba-touch-on #ba-hint{top:calc(228px + env(safe-area-inset-top))}
}
@media (max-width:389px) and (max-height:600px){
#ba-respawn{padding-bottom:34px}
.ba-rtitle{font-size:36px}
.ba-rwrap{width:68px;height:68px;margin-top:8px}
.ba-rtimer{font-size:19px}
.ba-rtip{margin-top:8px;font-size:13px}
}
@media (max-width:339px){
body.ba-touch-on .ba-item-chip{width:26px;height:26px}
#ba-items{gap:2px}
body.ba-touch-on #ba-vitals{width:102px}
body.ba-touch-on #ba-hptext{padding-left:12px;font-size:10px}
body.ba-touch-on #ba-hint{left:auto;right:8px;transform:none;max-width:200px}
.ba-st{grid-template-columns:14px 24px minmax(0,1fr) 30px 40px 42px}
.ba-st.head em,.ba-st.head i{font-size:9px;letter-spacing:0}
}
`;
