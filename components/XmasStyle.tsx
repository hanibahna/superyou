import { buildPalette, paletteCss } from "@/lib/theme";
import { xmasTheme, type XmasPublic } from "@/lib/xmas";

// Christmas mode CSS, sent with the page (no flash): festive colours, Santa hat on the logo,
// warm fairy lights under the header, snow caps on Add to bag, and the little animations.

const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
const HAT = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 54"><defs><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d23a44"/><stop offset="1" stop-color="#8f1a25"/></linearGradient></defs><path d="M8 40C14 18 30 4 46 6c8 1 12 8 10 16-3-6-8-8-12-6 4 6 6 14 6 24z" fill="url(#r)"/><rect x="2" y="36" width="54" height="12" rx="6" fill="#fffaf2" stroke="#eadfcf"/><circle cx="56" cy="22" r="7" fill="#fffaf2" stroke="#eadfcf"/></svg>`);
const CAP = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 10" preserveAspectRatio="none"><path d="M0 6C3 1 8 1 11 4s7 3 10 0 8-3 11 1 6 4 10 1 7-4 10-1 6 3 8 1V10H0z" fill="#fffdf8"/></svg>`);
const FLAKES = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140"><g fill="none" stroke="#b8925a" stroke-width="1.1" stroke-linecap="round" opacity=".22"><g transform="translate(30 34)"><path d="M0-9V9M-8-4.5 8 4.5M-8 4.5 8-4.5M-2-7 0-5 2-7M-2 7 0 5 2 7"/></g><g transform="translate(104 92) scale(.75)"><path d="M0-9V9M-8-4.5 8 4.5M-8 4.5 8-4.5M-2-7 0-5 2-7M-2 7 0 5 2 7"/></g><g transform="translate(96 24) scale(.5)"><path d="M0-9V9M-8-4.5 8 4.5M-8 4.5 8-4.5"/></g><g transform="translate(36 114) scale(.55)"><path d="M0-9V9M-8-4.5 8 4.5M-8 4.5 8-4.5"/></g></g><g fill="#c9a15e" opacity=".18"><circle cx="70" cy="60" r="1.3"/><circle cx="14" cy="80" r="1"/><circle cx="124" cy="130" r="1.2"/></g></svg>`);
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
.pcard .buy{position:relative;overflow:visible}
.pcard .buy::before{content:"";position:absolute;left:4px;right:4px;top:-7px;height:12px;background:${CAP} no-repeat center/100% 100%;pointer-events:none;filter:drop-shadow(0 1px 1px rgba(60,30,20,.18))}
`;
  return <style id="xmas-theme" dangerouslySetInnerHTML={{ __html: css }} />;
}
