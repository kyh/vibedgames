import "@fontsource/titan-one/latin-400.css";
import "@fontsource/nunito/latin-800.css";
import "@fontsource/nunito/latin-900.css";

/** Chunky rounded face for titles, numbers and buttons. */
export const DISPLAY_FONT = `"Titan One","Arial Rounded MT Bold",system-ui,sans-serif`;

const STYLE_ID = "ba-theme";

const THEME = `
:root{
  --ba-display:${DISPLAY_FONT};
  --ba-body:"Nunito","Arial Rounded MT Bold",system-ui,sans-serif;
  --ba-bark:#5b3820;--ba-bark-deep:#35200f;--ba-cream:#fff5da;--ba-cream-deep:#ecd3a0;
  --ba-ink:#4a2d18;--ba-gold:#ffca3a;--ba-gold-deep:#e08a12;--ba-leaf:#6fd13f;--ba-leaf-deep:#3d9a24;
  --ba-berry:#ef3f56;--ba-berry-deep:#b21d3a;--ba-sky:#4db8ff;--ba-sky-deep:#1f7fd0;
}
.ba-ink-text{-webkit-text-stroke:5px var(--ba-bark-deep);paint-order:stroke fill;stroke-linejoin:round}
.ba-sign{background:var(--ba-cream);color:var(--ba-ink);border:5px solid var(--ba-bark);border-radius:24px;
  box-shadow:inset 0 0 0 3px var(--ba-cream-deep),0 8px 0 var(--ba-bark-deep),0 18px 30px rgba(30,18,6,.35)}
.ba-btn{pointer-events:auto;cursor:pointer;font:400 18px/1 var(--ba-display);letter-spacing:.5px;color:#fff;
  -webkit-text-stroke:4px var(--edge);paint-order:stroke fill;
  --face:var(--ba-gold);--edge:var(--ba-gold-deep);
  background:linear-gradient(rgba(255,255,255,.32),rgba(255,255,255,0) 48%),var(--face);
  border:4px solid #fff;border-radius:18px;padding:14px 26px;
  box-shadow:0 6px 0 var(--edge),0 12px 18px rgba(30,18,6,.35);
  transition:transform .12s cubic-bezier(.3,1.6,.5,1),box-shadow .12s}
.ba-btn.green{--face:var(--ba-leaf);--edge:var(--ba-leaf-deep)}
.ba-btn.blue{--face:var(--ba-sky);--edge:var(--ba-sky-deep)}
.ba-btn:hover{transform:translateY(-2px);box-shadow:0 8px 0 var(--edge),0 14px 20px rgba(30,18,6,.35)}
.ba-btn:active{transform:translateY(5px);box-shadow:0 1px 0 var(--edge),0 3px 6px rgba(30,18,6,.35)}
.ba-btn:focus-visible{outline:4px solid var(--ba-sky);outline-offset:3px}
.ba-btn:disabled{filter:grayscale(.7);cursor:wait;transform:none}
@media (prefers-reduced-motion:reduce){.ba-btn{transition:none}}`;

/** Put the shared colours, fonts, sign panels and buttons on the page once. */
export const ensureTheme = () => {
  if (document.querySelector(`#${STYLE_ID}`)) {
    return;
  }

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = THEME;
  document.head.append(style);
};
