import { buildPalette, paletteCss } from "@/lib/theme";
import { xmasTheme, type XmasPublic } from "@/lib/xmas";

// Christmas mode CSS, sent with the page (no flash): festive colours, Santa hat on the logo,
// warm fairy lights under the header, snow caps on Add to bag, and the little animations.

const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
const HAT = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 54"><defs><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d23a44"/><stop offset="1" stop-color="#8f1a25"/></linearGradient></defs><path d="M8 40C14 18 30 4 46 6c8 1 12 8 10 16-3-6-8-8-12-6 4 6 6 14 6 24z" fill="url(#r)"/><rect x="2" y="36" width="54" height="12" rx="6" fill="#fffaf2" stroke="#eadfcf"/><circle cx="56" cy="22" r="7" fill="#fffaf2" stroke="#eadfcf"/></svg>`);
// Snow resting inside the top of the button and dripping down onto it (reads on any dark colour).
const CAP = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 10" preserveAspectRatio="none"><path d="M0 0H60V3C58 6 55 7 53 4S48 1 45 4 40 8 37 4 32 1 29 4 24 7 21 4 16 1 13 4 8 8 5 4 1 2 0 4Z" fill="#fffdf8"/></svg>`);
const BUTTONS: Record<string, [string, string] | null> = { cranberry: ["#a32d2d", "#8a2323"], pine: ["#1f4a35", "#173a29"], dark: null };
const FLAKES = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140"><g fill="none" stroke="#b8925a" stroke-width="1.1" stroke-linecap="round" opacity=".22"><g transform="translate(30 34)"><path d="M0-9V9M-8-4.5 8 4.5M-8 4.5 8-4.5M-2-7 0-5 2-7M-2 7 0 5 2 7"/></g><g transform="translate(104 92) scale(.75)"><path d="M0-9V9M-8-4.5 8 4.5M-8 4.5 8-4.5M-2-7 0-5 2-7M-2 7 0 5 2 7"/></g><g transform="translate(96 24) scale(.5)"><path d="M0-9V9M-8-4.5 8 4.5M-8 4.5 8-4.5"/></g><g transform="translate(36 114) scale(.55)"><path d="M0-9V9M-8-4.5 8 4.5M-8 4.5 8-4.5"/></g></g><g fill="#c9a15e" opacity=".18"><circle cx="70" cy="60" r="1.3"/><circle cx="14" cy="80" r="1"/><circle cx="124" cy="130" r="1.2"/></g></svg>`);
const BAUBLES = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 200"><defs><radialGradient id="a" cx=".35" cy=".35" r=".75"><stop offset="0" stop-color="#ff7d86"/><stop offset=".55" stop-color="#c8323d"/><stop offset="1" stop-color="#7d1420"/></radialGradient><radialGradient id="b" cx=".35" cy=".35" r=".75"><stop offset="0" stop-color="#fff2c4"/><stop offset=".55" stop-color="#e8c06a"/><stop offset="1" stop-color="#a8792c"/></radialGradient><radialGradient id="c" cx=".35" cy=".35" r=".75"><stop offset="0" stop-color="#8fd1ad"/><stop offset=".55" stop-color="#2f7a55"/><stop offset="1" stop-color="#16402d"/></radialGradient></defs><g stroke="#e8c06a" stroke-width="1.2" opacity=".85"><path d="M22 0V92M62 0V132M100 0V72"/></g><g><rect x="17" y="89" width="10" height="7" rx="1.5" fill="#d9b25e"/><circle cx="22" cy="112" r="17" fill="url(#a)"/><path d="M8 110q14 6 28 0" stroke="#f7dc95" stroke-width="1.6" fill="none" opacity=".8"/></g><g><rect x="56" y="129" width="12" height="8" rx="1.5" fill="#d9b25e"/><circle cx="62" cy="158" r="22" fill="url(#b)"/><path d="M45 152q17 8 34 0M44 163q18 8 36 0" stroke="#fffaf0" stroke-width="1.4" fill="none" opacity=".7"/></g><g><rect x="95" y="69" width="10" height="7" rx="1.5" fill="#d9b25e"/><circle cx="100" cy="91" r="15" fill="url(#c)"/><path d="M100 81l2.6 5.4 6 .8-4.3 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.3-4.2 6-.8z" fill="#f7dc95" opacity=".9"/></g></svg>`);
const WIRE = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 14"><path d="M0 2Q24 13 48 2" fill="none" stroke="#5b4636" stroke-width=".9" opacity=".55"/></svg>`);

export function XmasStyle({ x }: { x: XmasPublic }) {
  if (!x.on) return null;
  let css = `
@keyframes xmas-fade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes xmas-bob{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-6px) rotate(4deg)}}
@keyframes xmas-glow{0%,100%{opacity:.55;transform:scale(.9)}50%{opacity:1;transform:scale(1.15)}}
@keyframes xmas-tick{from{opacity:.2;transform:translateY(-35%)}to{opacity:1;transform:none}}
@keyframes xmas-bell{0%,100%{transform:rotate(0)}20%{transform:rotate(14deg)}40%{transform:rotate(-12deg)}60%{transform:rotate(8deg)}80%{transform:rotate(-4deg)}}
@keyframes xmas-note{0%,100%{transform:translateY(0) rotate(-6deg)}50%{transform:translateY(-2px) rotate(6deg)}}
.xmas-note{animation:xmas-note 1.6s ease-in-out infinite;color:#f7dc95}
@keyframes xmas-flip-a{0%,40%{opacity:1;transform:rotateY(0)}50%,90%{opacity:0;transform:rotateY(180deg)}100%{opacity:1;transform:rotateY(360deg)}}
@keyframes xmas-flip-b{0%,40%{opacity:0;transform:rotateY(-180deg)}50%,90%{opacity:1;transform:rotateY(0)}100%{opacity:0;transform:rotateY(180deg)}}
.xmas-flip-a{animation:xmas-flip-a 4s ease-in-out infinite;color:#f7dc95}
.xmas-flip-b{animation:xmas-flip-b 4s ease-in-out infinite;font-size:.9em}
@media (prefers-reduced-motion:reduce){.xmas-flip-a{animation:none}.xmas-flip-b{display:none}}
@keyframes xmas-twinkle{0%,100%{opacity:1}50%{opacity:.35}}
.xmas-fade{animation:xmas-fade .5s ease both}
.xmas-bob{display:block;animation:xmas-bob 2.4s ease-in-out infinite;filter:drop-shadow(0 4px 6px rgba(80,20,20,.35))}
.xmas-gift-glow{background:radial-gradient(circle,rgba(255,214,140,.75),rgba(255,190,110,0) 70%);animation:xmas-glow 1.8s ease-in-out infinite}
.xmas-gift{cursor:pointer;transition:transform .2s}.xmas-gift:hover{transform:scale(1.12)}
.xmas-tick{display:inline-block;animation:xmas-tick .35s ease both}
.xmas-bell:hover,.xmas-bell:focus-visible{animation:xmas-bell .9s ease}
@media (prefers-reduced-motion:reduce){.xmas-fade,.xmas-bob,.xmas-gift-glow,.xmas-tick,.xmas-bell,.xmas-lights::before,.xmas-lights::after{animation:none!important}}
`;
  if (x.colours) css += paletteCss(buildPalette(xmasTheme), ":root:root:root");
  if (x.decor)
    css += `
.hdr-logo{position:relative}
.hdr-logo::before{content:"";position:absolute;left:-9px;top:-11px;width:25px;height:21px;background:${HAT} no-repeat center/contain;transform:rotate(-24deg);pointer-events:none;z-index:2;filter:drop-shadow(0 1px 1px rgba(0,0,0,.2))}
@media (min-width:768px){.hdr-logo::before{left:-11px;top:-14px;width:31px;height:26px}}
/* homepage hero: pine green, gold "super" in a Santa hat, hanging baubles */
:root:root .bf-hero:not(.has-video):not(.bf-live){background:${FLAKES.replace("%23b8925a", "%23f7dc95")},radial-gradient(120% 120% at 18% 0%,#2f6a50 0%,#1b4636 45%,#0f2b20 100%) !important;background-size:180px 180px,auto !important;color:#fbf2df !important}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-eyebrow{background:#a3202c;color:#f7dc95;box-shadow:0 0 0 1.5px rgba(247,220,149,.55)}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-eyebrow::before{content:"✦ "}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-title{color:#fbf2df;text-shadow:0 2px 14px rgba(0,0,0,.25)}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-title .text-sale{position:relative;color:#e8c06a;background:linear-gradient(100deg,#f7dc95 10%,#d4a24c 40%,#fff1c2 55%,#c99a3e 75%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;animation:xmas-shine 5s ease-in-out infinite}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-title .text-sale::before{content:"";position:absolute;left:-.2em;top:-.3em;width:.62em;height:.52em;background:${HAT} no-repeat center/contain;transform:rotate(-22deg);filter:drop-shadow(0 2px 2px rgba(0,0,0,.3));-webkit-text-fill-color:initial;pointer-events:none}
@keyframes xmas-shine{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-text{color:#fbf2df !important;opacity:.88}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-cta1{background:linear-gradient(135deg,#f7dc95,#e0b65d);color:#1b2a22;box-shadow:0 6px 20px rgba(232,192,106,.35)}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-cta1:hover{background:#f7dc95}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-cta2{background:transparent;color:#fbf2df;border-color:rgba(251,242,223,.7)}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-trust{color:#fbf2df !important}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-trust>span{border-color:rgba(232,192,106,.75)}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-count{background:rgba(255,255,255,.1);color:#fbf2df;box-shadow:inset 0 0 0 1px rgba(232,192,106,.5)}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-count+div{color:#e8c06a}
:root:root .bf-hero:not(.has-video):not(.bf-live) .hero-card{box-shadow:0 0 0 2px rgba(232,192,106,.6),0 10px 26px rgba(0,0,0,.28)}
:root:root .bf-hero:not(.has-video):not(.bf-live) .hero-hint{color:#f7dc95}
:root:root .bf-hero:not(.has-video):not(.bf-live)+.bf-ticker,:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-ticker{background:#7d1420}
:root:root .bf-hero:not(.has-video):not(.bf-live) .bf-ticker .text-sale{color:#f7dc95}
.bf-hero:not(.has-video):not(.bf-live)::after{content:"";position:absolute;top:0;width:96px;height:160px;right:14px;background:${BAUBLES} no-repeat top/contain;transform-origin:50% 0;animation:xmas-swing 4.5s ease-in-out infinite;pointer-events:none;z-index:1;filter:drop-shadow(0 6px 8px rgba(0,0,0,.3))}
@media (max-width:767px){.bf-hero:not(.has-video):not(.bf-live)::after{width:64px;height:107px;right:10px}}
@media (min-width:1024px){.bf-hero:not(.has-video):not(.bf-live)::after{right:auto;left:calc(50% - 150px);width:120px;height:200px}}
@keyframes xmas-swing{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}
@media (prefers-reduced-motion:reduce){.bf-hero::after,.bf-title .text-sale{animation:none!important}}
.site-header .xmas-lights{position:absolute;left:0;right:0;bottom:-9px;height:14px;pointer-events:none;background:${WIRE} repeat-x;background-size:48px 14px}
.site-header .xmas-lights::before,.site-header .xmas-lights::after{content:"";position:absolute;inset:0;background-repeat:repeat-x;background-size:96px 14px;animation:xmas-twinkle 2.6s ease-in-out infinite}
.site-header .xmas-lights::before{background-image:radial-gradient(circle at 24px 9px,#fff4d6 0 1.6px,rgba(255,206,120,.95) 2.4px,rgba(255,190,100,.35) 4px,transparent 6.5px)}
.site-header .xmas-lights::after{background-image:radial-gradient(circle at 72px 9px,#fff4d6 0 1.6px,rgba(255,180,90,.95) 2.4px,rgba(255,160,80,.35) 4px,transparent 6.5px);animation-delay:-1.3s}
.wa-launch{overflow:visible;box-shadow:0 0 0 3px rgba(232,192,106,.6),0 10px 24px rgba(0,0,0,.25)!important}
.wa-launch::before{content:"";position:absolute;left:-7px;top:-13px;width:30px;height:25px;background:${HAT} no-repeat center/contain;transform:rotate(-22deg);pointer-events:none;filter:drop-shadow(0 1px 1px rgba(0,0,0,.25))}
.wa-head{background:linear-gradient(120deg,#123528,#1d4a37 55%,#6d1420)!important;box-shadow:inset 0 -1px 0 rgba(232,192,106,.45)}
.wa-avatar::before{content:"";position:absolute;left:-6px;top:-10px;width:24px;height:20px;background:${HAT} no-repeat center/contain;transform:rotate(-22deg);pointer-events:none}
.wa-body{background-color:#f6efe3!important;background-image:${FLAKES};background-size:140px 140px}
.wa-xmas-note{display:block!important;background:#fffaf0;color:#5b3b1f;box-shadow:0 1px 1px rgba(0,0,0,.08)}
`;
  // Add to bag: Christmas colour + snow (Admin → Christmas mode → Add to bag buttons).
  if (x.buttons && x.buttons !== "plain") {
    const c = BUTTONS[x.buttons];
    css += `:root:root .pcard .buy{position:relative;overflow:hidden;padding-top:.6rem${c ? `;background:${c[0]}!important;color:#fff!important;border-color:${c[0]}!important` : ""}}
${c ? `:root:root .pcard .buy:hover{background:${c[1]}!important;border-color:${c[1]}!important}` : ""}
:root:root .pcard .buy::before{content:"";position:absolute;left:0;right:0;top:0;height:9px;background:${CAP} no-repeat center/100% 100%;pointer-events:none}
`;
  }
  return <style id="xmas-theme" dangerouslySetInnerHTML={{ __html: css }} />;
}
