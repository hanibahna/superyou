"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/site-context";
import { PLAYLIST, endShowMix, jingle, musicLength, musicPlaying, musicTime, playShowMix, seekMusic, playTune, startMusic, stopMusic } from "@/lib/xmas-sound";
import cues from "@/lib/dance-cues.json";
import { art, conductorTree, TREE_SPOTS } from "@/lib/xmas-art";
import { trackEvent } from "@/lib/track";
import { ContestCard } from "@/components/XmasContest";
import { MuteButton, openCarolPlayer } from "@/components/CarolPlayer";
import type { XmasPublic } from "@/lib/xmas";

// "Make it dance": the homepage (or a Christmas card) dances to a Christmas jingle. Every tap is a new dance,
// a new tune and a new opening flourish. At the end, the shopper can send it as a Christmas card link.

export const ROUTINES = [
  { id: "bounce", name: "Jingle Bells bounce", tune: 0, intro: "sparkle" },
  { id: "sway", name: "Christmas waltz", tune: 1, intro: "snow" },
  { id: "spin", name: "Deck the Halls spin", tune: 2, intro: "gold" },
  { id: "wave", name: "Joyful wave", tune: 3, intro: "sparkle" },
  { id: "shake", name: "Sleigh-bell shake", tune: 4, intro: "snow" },
  { id: "glow", name: "Silent Night glow", tune: 5, intro: "gold" },
  { id: "bounce", name: "Herald angels hop", tune: 6, intro: "gold" },
  { id: "wave", name: "Good King Wenceslas march", tune: 7, intro: "snow" },
  { id: "spin", name: "Gloria spin", tune: 8, intro: "sparkle" },
  { id: "sway", name: "First Noel waltz", tune: 9, intro: "gold" },
  { id: "shake", name: "Good tidings shimmy", tune: 10, intro: "sparkle" },
] as const;

const CSS = `
.xd{--amp:1}
@media (min-width:768px){.xd{--amp:1.9}}
.xd .xd-sec,.xd .xd-card,.xd .xd-head{backface-visibility:hidden}
.xd .hdr-logo{animation:xd-pop var(--beat) ease-in-out infinite}
.xd .site-header .xmas-lights::before,.xd .site-header .xmas-lights::after{animation-duration:calc(var(--beat)*2)}
@keyframes xd-pop{0%,100%{transform:scale(1)}50%{transform:scale(calc(1 + .07*var(--amp)))}}
@keyframes xd-pulse{0%,100%{transform:scale(1) translateY(0)}50%{transform:scale(calc(1 + .012*var(--amp))) translateY(calc(-6px*var(--amp)))}}
.xd-bounce .xd-sec{animation:xd-bounce var(--beat) ease-in-out calc(var(--i)*var(--beat)/4) infinite}
@keyframes xd-bounce{0%,100%{transform:translateY(0)}40%{transform:translateY(calc(-14px*var(--amp)))}60%{transform:translateY(calc(2px*var(--amp)))}}
.xd-bounce .xd-card{animation:xd-hop var(--beat) cubic-bezier(.3,.6,.4,1) calc(var(--i)*var(--beat)/2) infinite}
@keyframes xd-hop{0%,100%{transform:translateY(0) scale(1)}30%{transform:translateY(calc(-18px*var(--amp))) scale(1.04) rotate(calc(-2deg*var(--amp)))}55%{transform:translateY(0) scale(.98,1.02)}}
.xd-bounce .xd-head{animation:xd-pop calc(var(--beat)*2) ease-in-out infinite}
.xd-sway .xd-sec{transform-origin:50% 100%;animation:xd-sway calc(var(--beat)*3) ease-in-out calc(var(--i)*var(--beat)*-.5) infinite}
@keyframes xd-sway{0%,100%{transform:rotate(calc(-1.3deg*var(--amp)))}50%{transform:rotate(calc(1.3deg*var(--amp)))}}
.xd-sway .xd-card{transform-origin:50% 90%;animation:xd-rock calc(var(--beat)*3) ease-in-out calc(var(--i)*var(--beat)*.5) infinite}
@keyframes xd-rock{0%,100%{transform:rotate(calc(-4deg*var(--amp))) translateY(0)}50%{transform:rotate(calc(4deg*var(--amp))) translateY(calc(-6px*var(--amp)))}}
.xd-sway .xd-head{animation:xd-pop calc(var(--beat)*3) ease-in-out infinite}
.xd-spin .xd-card{animation:xd-spin calc(var(--beat)*4) cubic-bezier(.5,0,.3,1) calc(var(--i)*var(--beat)) infinite}
@keyframes xd-spin{0%{transform:perspective(800px) rotateY(0)}35%,100%{transform:perspective(800px) rotateY(360deg)}}
.xd-spin .xd-head{animation:xd-pop var(--beat) ease-in-out infinite}
.xd-spin .xd-sec{animation:xd-pulse calc(var(--beat)*2) ease-in-out calc(var(--i)*var(--beat)/3) infinite}
.xd-wave .xd-sec{animation:xd-wave calc(var(--beat)*2) ease-in-out calc(var(--i)*var(--beat)/3) infinite}
@keyframes xd-wave{0%,100%{transform:translateX(0)}25%{transform:translateX(calc(-12px*var(--amp)))}75%{transform:translateX(calc(12px*var(--amp)))}}
.xd-wave .xd-card{animation:xd-ripple calc(var(--beat)*2) ease-in-out calc(var(--i)*var(--beat)/3) infinite}
@keyframes xd-ripple{0%,100%{transform:translateY(0)}50%{transform:translateY(calc(-16px*var(--amp)))}}
.xd-wave .xd-head{animation:xd-pop calc(var(--beat)*2) ease-in-out infinite}
.xd-shake .xd-sec{animation:xd-jiggle var(--beat) ease-in-out calc(var(--i)*-.07s) infinite}
@keyframes xd-jiggle{0%,100%{transform:translate(0,0) rotate(0)}25%{transform:translate(calc(-3px*var(--amp)),1px) rotate(calc(-.6deg*var(--amp)))}75%{transform:translate(calc(3px*var(--amp)),-1px) rotate(calc(.6deg*var(--amp)))}}
.xd-shake .xd-card{animation:xd-jiggle2 var(--beat) ease-in-out calc(var(--i)*-.05s) infinite}
@keyframes xd-jiggle2{0%,100%{transform:rotate(0)}25%{transform:rotate(calc(-3deg*var(--amp))) scale(1.03)}75%{transform:rotate(calc(3deg*var(--amp))) scale(1.03)}}
.xd-shake .xd-head{animation:xd-jiggle2 calc(var(--beat)*2) ease-in-out infinite}
.xd-glow .xd-card{animation:xd-glow calc(var(--beat)*3) ease-in-out calc(var(--i)*var(--beat)*.6) infinite}
@keyframes xd-glow{0%,100%{transform:scale(1) translateY(0);box-shadow:0 0 0 rgba(232,192,106,0)}50%{transform:scale(calc(1 + .03*var(--amp))) translateY(calc(-8px*var(--amp)));box-shadow:0 0 34px rgba(232,192,106,.65)}}
.xd-glow .xd-sec{animation:xd-pulse calc(var(--beat)*3) ease-in-out calc(var(--i)*var(--beat)/2) infinite}
.xd-glow .xd-head{animation:xd-shimmer calc(var(--beat)*3) ease-in-out infinite}
@keyframes xd-shimmer{0%,100%{text-shadow:none;transform:scale(1)}50%{text-shadow:0 0 18px rgba(232,192,106,.9);transform:scale(calc(1 + .04*var(--amp)))}}
.xd-settle .xd-sec,.xd-settle .xd-card,.xd-settle .xd-head{transition:transform .6s ease,box-shadow .6s ease}
@keyframes xd-fall{from{transform:translateY(-10vh) rotate(0)}to{transform:translateY(110vh) rotate(360deg)}}
@keyframes xd-flash{0%{opacity:0}25%{opacity:1}100%{opacity:0}}
@keyframes xd-in{from{opacity:0;transform:translateY(16px) scale(.98)}to{opacity:1;transform:none}}
.xd-modal{animation:xd-in .35s cubic-bezier(.2,.8,.3,1) both}
@keyframes xd-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
/* ── the Christmas show ── */
.xs-layer{position:fixed;inset:0;z-index:9990;pointer-events:none;overflow:hidden}
.xs-canvas{position:absolute;inset:0;width:100%;height:100%}
.xs-pic{position:absolute;left:0;top:0;width:64px;height:64px;border-radius:50%;object-fit:cover;background:#fff;border:3px solid #e8c06a;box-shadow:0 6px 16px rgba(0,0,0,.35),0 0 18px rgba(255,214,120,.8)}
.xt-pic{position:absolute;width:17%;aspect-ratio:1;border-radius:50%;object-fit:cover;background:#fff;border:1.5px solid #e8c06a;transform:translate(-50%,-50%);box-shadow:0 1px 4px rgba(0,0,0,.4)}
.xs-tap{pointer-events:auto;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.xs-candle.xs-tap svg,.xs-knot.xs-tap svg{animation:xs-hint 1.2s ease-in-out infinite}
@keyframes xs-hint{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}
.xs-rib.xs-tap{animation:xs-shine 1.6s ease-in-out infinite}
@keyframes xs-shine{0%,100%{filter:brightness(1)}50%{filter:brightness(1.25)}}
.xs-tree.xs-tap .xt-svg{filter:drop-shadow(0 0 10px rgba(247,220,149,.9))}
.xs-cap{position:absolute;left:50%;bottom:calc(92px + env(safe-area-inset-bottom));max-width:88vw;text-align:center;font-family:var(--font-heading,inherit);font-weight:700;font-size:clamp(17px,2.6vw,26px);line-height:1.2;color:#fbf2df;background:rgba(18,53,40,.92);border:1px solid #e8c06a;padding:.5em 1.1em;box-shadow:0 8px 24px rgba(0,0,0,.3);width:max-content;border-radius:22px}
.xs-dark{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 30%,rgba(8,20,40,.75),rgba(3,8,20,.98));opacity:0;transition:opacity 2.2s ease}
.xs-swag{position:absolute;inset-inline:-10px;display:flex;justify-content:space-between;font-size:44px;line-height:1;filter:drop-shadow(0 3px 4px rgba(0,0,0,.3))}
.xs-swag svg:nth-child(odd){transform:translateY(7px) rotate(8deg)}.xs-swag svg:nth-child(even){transform:rotate(-8deg)}
.xs-bow{position:absolute;top:2px;inset-inline-end:2px;z-index:3;font-size:30px;line-height:1;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));animation:xs-bowin .5s cubic-bezier(.2,1.6,.4,1) both}
@keyframes xs-bowin{from{transform:scale(0) rotate(-40deg)}to{transform:scale(1) rotate(0)}}
.xs-paper{position:absolute;inset:0;background:radial-gradient(circle,rgba(247,220,149,.5) 1.6px,transparent 2px) 0 0/26px 26px,rgba(184,50,61,.2)}
.xs-rib{position:absolute;background:linear-gradient(90deg,#c99a3e,#f7dc95 45%,#e8c06a 55%,#c99a3e);box-shadow:0 2px 10px rgba(0,0,0,.25);opacity:.92}
.xs-rib.h{inset-inline:0;top:50%;height:34px;margin-top:-17px;background:linear-gradient(180deg,#c99a3e,#f7dc95 45%,#e8c06a 55%,#c99a3e)}
.xs-rib.v{top:0;bottom:0;left:50%;width:34px;margin-left:-17px}
.xs-knot{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:clamp(90px,16vw,150px);line-height:1;filter:drop-shadow(0 6px 10px rgba(0,0,0,.35))}
.xs-candle{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);font-size:clamp(80px,14vw,130px);line-height:1;filter:drop-shadow(0 0 40px rgba(255,214,120,.95)) drop-shadow(0 0 90px rgba(255,200,100,.6))}
.xs-ride main{animation:xs-ride calc(var(--beat)*4) ease-in-out infinite;transform-origin:50% 100%}
.xs-ride2 main{animation-duration:calc(var(--beat)*2)}
@keyframes xs-ride{0%,100%{transform:rotate(-.55deg) translateY(0)}50%{transform:rotate(.55deg) translateY(-5px)}}
.xs-tree{position:absolute;inset-inline-end:max(8px,2vw);bottom:calc(8px + env(safe-area-inset-bottom));height:min(34vh,270px);aspect-ratio:120/200;transform-origin:50% 100%;filter:drop-shadow(0 6px 14px rgba(0,0,0,.35));opacity:0;transition:opacity 1s;animation:xt-sway calc(var(--beat)*2) ease-in-out infinite}
.xs-on .xs-tree{opacity:1}.xs-tree.calm{animation:none}
.xt-svg{width:100%;height:100%;overflow:visible}
@keyframes xt-sway{0%,100%{transform:rotate(-2.5deg)}50%{transform:rotate(2.5deg)}}
.xt-orn{fill:var(--c);opacity:.45;transform-box:fill-box;transform-origin:center}
.xt-orn.lit{animation:xt-lit .7s ease-out both}
@keyframes xt-lit{0%{opacity:1;transform:scale(1.9);filter:drop-shadow(0 0 6px var(--c))}100%{opacity:.6;transform:scale(1);filter:none}}
.xs-tree[data-verse="2"] .xt-orn{opacity:.65}.xs-tree[data-verse="3"] .xt-orn{opacity:.85}
.xt-star{transform-box:fill-box;transform-origin:center;filter:drop-shadow(0 0 8px rgba(255,214,120,.9))}
.xs-bell{position:absolute;left:0;top:0;pointer-events:auto;cursor:pointer;background:none;border:0;padding:14px;font-size:clamp(46px,7vw,64px);line-height:1;touch-action:manipulation;-webkit-tap-highlight-color:transparent;filter:drop-shadow(0 3px 4px rgba(0,0,0,.45)) drop-shadow(0 0 14px rgba(255,214,120,.95))}
.xs-bell svg{position:relative;animation:xs-play var(--beat) ease-in-out infinite}
.xs-bell::before{content:"";position:absolute;inset:4px;border-radius:50%;border:2.5px solid #f7dc95;background:radial-gradient(circle,rgba(255,226,150,.55),rgba(255,226,150,0) 68%);animation:xs-ring 1.1s ease-out infinite}
@keyframes xs-ring{0%{transform:scale(.7);opacity:1}100%{transform:scale(1.25);opacity:0}}
.xs-bell small{position:absolute;left:50%;top:100%;transform:translate(-50%,-6px);white-space:nowrap;font:700 13px/1 var(--font-heading,inherit);letter-spacing:.06em;color:#fff;background:#123528;border:1px solid #e8c06a;border-radius:99px;padding:5px 10px}
@media (max-width:767px){.xs-tree{bottom:calc(78px + env(safe-area-inset-bottom));height:min(28vh,210px)}}
.xs-title small{display:block;margin-top:.35em;font-size:.34em;font-weight:600;letter-spacing:.14em;text-transform:uppercase;-webkit-text-stroke:0;color:#f7dc95}
.xs-merry svg{font-size:.9em}
.xs-snow{position:absolute;top:-6vh;color:#fff;text-shadow:0 0 2px rgba(20,50,80,.75),0 0 7px rgba(120,170,220,.8);animation:xs-snow linear infinite}
@keyframes xs-snow{0%{transform:translate3d(0,-6vh,0) rotate(0)}50%{transform:translate3d(var(--sx),52vh,0) rotate(180deg)}100%{transform:translate3d(calc(var(--sx)*-1),112vh,0) rotate(360deg)}}
.xs-bulbs{position:absolute;inset-inline:0;top:0;display:flex;justify-content:space-around;padding-top:2px}
.xs-bulbs.b{top:auto;bottom:0;padding:0 0 2px}
.xs-bulb{width:14px;height:18px;border-radius:50% 50% 50% 50%/40% 40% 60% 60%;background:var(--c);opacity:.25;transition:opacity .12s,box-shadow .12s,transform .12s}
.xs-bulb.on{opacity:1;box-shadow:0 0 14px 5px var(--c),0 0 40px 12px var(--c);transform:scale(1.25)}
.xs-beam{position:absolute;top:-10vh;width:38vmax;height:130vh;transform-origin:50% 0;background:linear-gradient(180deg,var(--c),transparent 75%);opacity:.1;filter:blur(14px);clip-path:polygon(44% 0,56% 0,100% 100%,0 100%);animation:xs-beam calc(var(--beat)*8) ease-in-out infinite alternate}
@keyframes xs-beam{from{transform:rotate(-28deg)}to{transform:rotate(28deg)}}
.xs-layer[data-mood=intro] .xs-beam{opacity:.04}.xs-layer[data-mood=box] .xs-beam{opacity:.07}.xs-layer[data-mood=bells] .xs-beam{opacity:.11}.xs-layer[data-mood=lift] .xs-beam{opacity:.16}.xs-layer[data-mood=end] .xs-beam{opacity:.08}.xs-layer[data-mood=rest] .xs-beam{opacity:.03}
.xs-beam{transition:opacity 1.2s ease}
.xs-bulb.hit{opacity:1;box-shadow:0 0 18px 7px var(--c),0 0 54px 16px var(--c);transform:scale(1.45)}
.xs-tint{position:absolute;inset:0;background:radial-gradient(circle at var(--tx,50%) var(--ty,40%),var(--c,#e8c06a),transparent 60%);opacity:0;transition:opacity .7s ease-out}
.xs-fly{position:absolute;left:0;top:0;white-space:nowrap;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45)) drop-shadow(0 0 10px rgba(255,220,140,.9))}
.xs-inst{position:absolute;left:0;top:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45)) drop-shadow(0 0 8px rgba(255,220,150,.85))}
.xs-inst>span{display:inline-block;animation:xs-play var(--beat) ease-in-out infinite}
@keyframes xs-play{0%,100%{transform:rotate(-14deg) scale(.82)}50%{transform:rotate(14deg) scale(1)}}
.xs-note{position:absolute;color:#e8b23a;text-shadow:0 0 2px rgba(0,0,0,.7),0 0 8px rgba(255,210,120,.9);pointer-events:none}
.xs-star{position:absolute;width:var(--s);height:var(--s);border-radius:50%;background:#fff;box-shadow:0 0 6px 1px rgba(255,255,255,.9);opacity:0;animation:xs-twinkle ease-in-out infinite}
.xs-on .xs-star{opacity:1}
@keyframes xs-twinkle{0%,100%{transform:scale(.5);opacity:.35}50%{transform:scale(1.25);opacity:1}}
.xs-fw{position:absolute;width:7px;height:7px;border-radius:50%;background:var(--c);box-shadow:0 0 0 1px rgba(0,0,0,.18),0 0 8px 3px var(--c)}
.xs-drop{position:absolute;top:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))}
.xs-plain>span{animation:xs-float calc(var(--beat)*2) ease-in-out infinite}
@keyframes xs-float{0%,100%{transform:translateY(-6px) rotate(-8deg)}50%{transform:translateY(6px) rotate(8deg)}}
.xs-title{position:absolute;left:50%;top:17vh;max-width:92vw;text-align:center;font-family:var(--font-heading,inherit);font-weight:800;letter-spacing:-.01em;font-size:clamp(26px,5.2vw,58px);line-height:1.1;color:#fff;-webkit-text-stroke:1px rgba(18,53,40,.5);text-shadow:0 2px 0 #123528,0 0 22px rgba(18,53,40,.75)}
.xs-merry{position:absolute;left:50%;top:44%;width:max-content;max-width:94vw;text-align:center;font-family:var(--font-heading,inherit);font-weight:800;letter-spacing:-.02em;font-size:clamp(34px,7.5vw,92px);line-height:1.05;color:#fff;-webkit-text-stroke:1px rgba(18,53,40,.5);text-shadow:0 3px 0 #123528,0 0 30px rgba(18,53,40,.8)}
.xs-moon{position:absolute;top:7vh;inset-inline-end:8vw;width:13vmin;height:13vmin;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fffbe8,#f3e3a8 60%,#d9c57a);box-shadow:0 0 60px 20px rgba(255,240,180,.45);opacity:0;transition:opacity 1.5s}
.xs-night{position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,16,30,.36),rgba(5,16,30,.12) 38%,transparent 70%);opacity:0;transition:opacity 1.5s}
.xs-bank{position:absolute;inset-inline:-5vw;bottom:-2px;height:0;opacity:.92;background:radial-gradient(60% 100% at 20% 100%,#fff 60%,transparent 61%),radial-gradient(50% 90% at 55% 100%,#f4f8fc 60%,transparent 61%),radial-gradient(55% 100% at 88% 100%,#fff 60%,transparent 61%);filter:drop-shadow(0 -4px 12px rgba(255,255,255,.35));transition:height linear}
.xs-on .xs-moon,.xs-on .xs-night{opacity:1}
.xs .site-header{animation:xd-pop calc(var(--beat)*2) ease-in-out infinite;transform-origin:50% 0}
.xs footer>*{animation:xd-wave calc(var(--beat)*4) ease-in-out infinite}
.xs-bar{position:fixed;inset-inline:0;bottom:calc(1rem + env(safe-area-inset-bottom));z-index:9995;display:flex;justify-content:center;pointer-events:none}
.xs-bar>div{pointer-events:auto}
@media (prefers-reduced-motion:reduce){.xs-beam{animation:none}}
.xd-launch{animation:xd-bob 2.4s ease-in-out infinite}
.xd-gold{background:linear-gradient(135deg,#f7dc95,#e8c06a 45%,#c99a3e);border:2px solid #fff3cf}
.xd-gold::after{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.65) 48%,transparent 66%);transform:translateX(-120%);animation:xd-shine 3.2s ease-in-out infinite}
@keyframes xd-shine{0%,55%{transform:translateX(-120%)}85%,100%{transform:translateX(120%)}}
.xd-bubble{animation:xd-pop .45s cubic-bezier(.2,1.5,.4,1) both,xd-bob 2.4s ease-in-out .5s infinite}
@keyframes xd-pop{from{opacity:0;transform:translateY(10px) scale(.9)}to{opacity:1;transform:none}}
.xd-glow{animation:xd-bob 2.4s ease-in-out infinite,xd-glow 1.6s ease-in-out infinite}
@keyframes xd-glow{0%,100%{box-shadow:0 8px 22px rgba(0,0,0,.3),0 0 0 0 rgba(232,192,106,.75)}50%{box-shadow:0 8px 22px rgba(0,0,0,.3),0 0 18px 6px rgba(232,192,106,.85),0 0 0 9px rgba(232,192,106,0)}}
`;

function burst(x: number, y: number, n = 28) {
  const glyphs = ["✦", "❄", "✧", "•", "❅"];
  for (let i = 0; i < n; i++) {
    const el = document.createElement("span");
    const g = glyphs[i % glyphs.length], gold = !"❄❅".includes(g);
    el.textContent = g;
    el.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:9999;pointer-events:none;font-size:${10 + Math.random() * 12}px;color:${gold ? "#e8c06a" : "#fffaf0"};text-shadow:0 0 6px ${gold ? "rgba(255,200,120,.9)" : "rgba(80,60,40,.4)"}`;
    document.body.appendChild(el);
    const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 180;
    el.animate([{ transform: "translate(-50%,-50%) scale(.3)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px),calc(-50% + ${Math.sin(a) * d + 60}px)) scale(1) rotate(${Math.random() * 300}deg)`, opacity: 0 }], { duration: 1200 + Math.random() * 700, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => el.remove();
  }
}
function intro(kind: string) {
  const W = window.innerWidth, H = window.innerHeight;
  if (kind === "sparkle") { burst(W / 2, H * 0.4, 40); setTimeout(() => burst(W * 0.25, H * 0.55, 20), 250); setTimeout(() => burst(W * 0.75, H * 0.55, 20), 450); }
  if (kind === "snow") for (let i = 0; i < 45; i++) {
    const el = document.createElement("span");
    el.textContent = i % 3 ? "❄" : "❅";
    el.style.cssText = `position:fixed;left:${Math.random() * 100}vw;top:0;z-index:9999;pointer-events:none;color:#fffaf0;text-shadow:0 0 5px rgba(80,60,40,.45);font-size:${12 + Math.random() * 18}px;animation:xd-fall ${2.2 + Math.random() * 2}s linear ${Math.random() * 1.2}s both`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }
  if (kind === "gold") {
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;inset:0;z-index:9998;pointer-events:none;background:radial-gradient(circle at 50% 45%,rgba(255,214,140,.55),rgba(255,190,110,.15) 45%,transparent 70%);animation:xd-flash 1.2s ease both";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1300);
    burst(W / 2, H * 0.45, 30);
  }
}

/** Run dance i on the page (or inside root). Resolves when the jingle ends. */
export function dance(i: number, root?: Element | null): Promise<void> {
  const r = ROUTINES[i % ROUTINES.length];
  const html = document.documentElement;
  const resume = musicPlaying();
  if (resume) stopMusic();
  const { secs, beat } = playTune(r.tune);
  const scope = root ?? document.querySelector("main") ?? document.body;
  const near = (el: Element) => { const b = el.getBoundingClientRect(); return b.bottom > -300 && b.top < window.innerHeight + 300 && b.height < 2200; };
  const pick = (sel: string, cls: string, max: number) => [...scope.querySelectorAll(sel)].filter(near).slice(0, max).map((el, k) => { const e = el as HTMLElement; e.classList.add(cls); e.style.setProperty("--i", String(k)); return e; });
  const secsEls = root ? pick("[data-dance=sec]", "xd-sec", 20) : pick(":scope > *, :scope > * > section", "xd-sec", 20);
  // The advent calendar doors on the homepage banner dance too, one after the other.
  const doors = root ? [] : pick(".advent-door", "xd-card", 24);
  let cards = pick(root ? "[data-dance=card]" : ".pcard, .hero-card, .promo-tile", "xd-card", 36);
  // Not many cards in view (top of the homepage): buttons, chips and pictures dance too.
  if (!root && cards.length < 24) cards = [...cards, ...[...scope.querySelectorAll("a[class*=rounded], button[class*=rounded], img")].filter((el) => near(el) && !el.closest(".xd-card")).slice(0, 24 - cards.length).map((el, k) => { const e = el as HTMLElement; e.classList.add("xd-card"); e.style.setProperty("--i", String(cards.length + k)); if (getComputedStyle(e).display === "inline") e.style.display = "inline-block"; return e; })];
  const heads = pick(root ? "[data-dance=head]" : "h1, h2", "xd-head", 12);
  html.style.setProperty("--beat", `${beat}s`);
  html.classList.add("xd", `xd-${r.id}`);
  intro(r.intro);
  return new Promise((done) => setTimeout(() => {
    html.classList.add("xd-settle");
    html.classList.remove("xd", `xd-${r.id}`);
    burst(window.innerWidth / 2, window.innerHeight * 0.45, 34);
    setTimeout(() => {
      html.classList.remove("xd-settle");
      for (const e of [...secsEls, ...cards, ...doors, ...heads]) { e.classList.remove("xd-sec", "xd-card", "xd-head"); e.style.removeProperty("--i"); }
      if (resume) startMusic();
      done();
    }, 650);
  }, Math.max(3000, secs * 1000 + 200)));
}

// ── The Christmas show ───────────────────────────────────────────────────────
// A chosen upbeat carol from the playlist, short / medium / full. Short and medium never repeat a passage: they
// play the carol's biggest verse (short) or the verse before it and then the biggest (medium), and end on that
// verse's last note. The show has its own mixes of the carols: fast, an octave up, bright, over drums (public/audio/dance). Each carol has its own look
// (colours, what flies and falls, which dances). Everything follows the carol's exact beats, bars, melody notes
// and verses. Nothing flashes faster than about twice a second.
const DANCES = ["bounce", "sway", "spin", "wave", "shake", "glow"] as const;
const LIGHTS = ["#ff4d4d", "#ffd24d", "#4dd27a", "#4da3ff", "#ff7ad1", "#fff3c4"];
const INSTR = ["trumpet", "violin", "drum", "horn", "violin", "accordion", "keys", "bell", "flute", "horn"];
const RATE = 1; // the dance mixes are already fast and high
const CUES = cues as unknown as Record<string, [number, number, number, number]>;
export type ShowMode = "short" | "medium" | "full";
/** [start, end] of the show in the carol's own time. */
export function showSpan(i: number, mode: ShowMode): [number, number] {
  const c = CUES[PLAYLIST[i].id];
  if (!c) return mode === "full" ? [0, 0] : [0, mode === "short" ? 30 : 60];
  return mode === "short" ? [c[0], c[2]] : mode === "medium" ? [c[1], c[2]] : [0, c[3]];
}
/** How long the show lasts for the shopper, in seconds. */
export const showSeconds = (i: number, mode: ShowMode) => { const [a, b] = showSpan(i, mode); return Math.round((b - a) / RATE); };

// Exact timing of each carol (made with the audio): b = beat times, d = which beats start a bar, n = melody notes,
// s = verses [start, end, style, seconds per beat, first bar start].
type BeatMap = { b: number[]; d: number[]; n: number[]; s: [number, number, string, number, number][] };
// What each carol looks like: light colours, instruments, what flies across, what falls, and its dances.
type Theme = { colors: string[]; instr: string[]; flyers: string[]; rain: string[]; lively: string[]; gentle: string[]; santa: boolean };
const BASE: Theme = { colors: LIGHTS, instr: INSTR, flyers: ["star", "gift"], rain: ["gift", "star"], lively: ["bounce", "spin", "shake"], gentle: ["sway", "wave"], santa: true };
const GOLD = ["#ffd24d", "#fff3c4", "#ffb84d", "#ffe9a8"], ICE = ["#8fd3ff", "#e6f6ff", "#b9a6ff", "#ffffff"], HOLLY = ["#ff4d4d", "#4dd27a", "#ffd24d", "#2fbf71"];
const THEMES: Record<string, Partial<Theme>> = {
  "jingle-bells": { instr: ["bell", "bell", "trumpet", "drum"], flyers: ["deer", "deer", "bell"], rain: ["bell", "snowflake"], lively: ["bounce", "shake", "spin"] },
  "deck-the-halls": { colors: HOLLY, instr: ["violin", "flute", "trumpet", "accordion"], flyers: ["ornament", "holly", "tree"], rain: ["holly", "ornament", "ornament"], lively: ["spin", "bounce", "wave"] },
  "carol-of-the-bells": { colors: ICE, instr: ["bell", "bell", "violin", "keys"], flyers: ["bell", "star", "star"], rain: ["bell", "star"], lively: ["shake", "glow", "spin"], gentle: ["glow", "sway"], santa: false },
  "pat-a-pan": { instr: ["drum", "flute", "drum", "horn"], flyers: ["drum", "flute", "gift"], rain: ["drum", "star"], lively: ["wave", "bounce", "shake"] },
  "good-king-wenceslas": { colors: GOLD, instr: ["horn", "trumpet", "drum", "violin"], flyers: ["crown", "star", "candle"], rain: ["crown", "snowflake"], lively: ["wave", "bounce", "spin"] },
  "three-ships": { colors: ICE, instr: ["accordion", "violin", "flute", "bell"], flyers: ["ship", "ship", "ship", "snowflake"], rain: ["star", "star"], lively: ["wave", "sway", "bounce"], gentle: ["sway", "wave"] },
  "wassailing": { colors: HOLLY, instr: ["accordion", "violin", "drum", "flute"], flyers: ["ornament", "candle", "star"], rain: ["ornament", "star", "holly"], lively: ["sway", "bounce", "spin"] },
  "angels-we-have-heard": { colors: GOLD, instr: ["horn", "trumpet", "violin", "harp"], flyers: ["angel", "star", "star"], rain: ["star", "star"], lively: ["glow", "wave", "spin"], gentle: ["glow", "sway"] },
  "we-wish-you": { instr: ["trumpet", "horn", "drum", "violin"], flyers: ["gift", "ornament", "ornament"], rain: ["gift", "candy", "candy"], lively: ["bounce", "spin", "shake"] },
  "god-rest-ye": { colors: GOLD, instr: ["violin", "accordion", "flute", "bell"], flyers: ["candle", "candle", "star"], rain: ["candle", "snowflake"], lively: ["sway", "wave", "bounce"] },
  "ding-dong": { colors: GOLD, instr: ["bell", "bell", "trumpet", "horn"], flyers: ["bell", "angel", "bell"], rain: ["bell", "star"], lively: ["bounce", "shake", "wave"] },
  "jolly-old-st-nick": { instr: ["horn", "trumpet", "drum", "keys"], flyers: ["gift", "gift", "stocking"], rain: ["gift", "candy", "stocking"], lively: ["shake", "bounce", "spin"] },
  "good-christian-men": { colors: GOLD, instr: ["trumpet", "horn", "violin", "drum"], flyers: ["star", "bell", "ornament"], rain: ["star", "candy"], lively: ["wave", "spin", "bounce"] },
  "holly-and-ivy": { colors: HOLLY, instr: ["flute", "violin", "accordion", "bell"], flyers: ["holly", "deer", "holly"], rain: ["holly", "holly", "holly"], lively: ["sway", "wave", "spin"] },
  "joy-to-the-world": { instr: ["trumpet", "violin", "drum", "horn"], flyers: ["ornament", "star", "ornament"], rain: ["candy", "star", "star"], lively: ["spin", "bounce", "wave"] },
};

export type ShowParts = { snow: boolean; santa: boolean; instruments: boolean; lights: boolean; fireworks: boolean; extras: boolean; dance: boolean; shatter: boolean; game: boolean };
export const ALL_PARTS: ShowParts = { snow: true, santa: true, instruments: true, lights: true, fireworks: true, extras: true, dance: true, shatter: true, game: true };
/** The calm version, for people whose device asks for less motion: snow, lights and the tree; nothing flies, dances or breaks apart. */
export const CALM_PARTS: ShowParts = { snow: true, santa: false, instruments: false, lights: true, fireworks: false, extras: false, dance: false, shatter: false, game: false };
export const wantsCalm = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
export type Caught = { href: string; src: string; alt: string };
export type ShowResult = { completed: boolean; seconds: number; bells: number; total: number; taps: number; caught: Caught[]; hits: number[] /* seconds into the show when each bell was rung */ };
/** Only the quick, upbeat carols are offered for the show. */
// Only the carols with recorded music are offered (see music-credits.md); the synthesised mixes are retired from the show.
export const UPBEAT = ["jingle-bells", "deck-the-halls", "we-wish-you", "joy-to-the-world", "carol-of-the-bells"];
/** Auto: what suits this carol (the shopper asked for the show, so it is the full show; the menu can switch parts off). */
export function autoParts(i: number): ShowParts {
  const th = THEMES[PLAYLIST[i].id];
  // One idea, few things: the tree conducts, the shop dances, the sleigh passes, you ring the bells, and it all breaks apart and rebuilds at the end.
  // Flying instruments and falling trinkets are gone: they dressed the screen without adding to the idea.
  return { ...ALL_PARTS, instruments: false, extras: false, santa: th?.santa !== false, shatter: true };
}
let stopShow: ((natural?: boolean) => void) | null = null;
export const showRunning = () => !!stopShow;
export function endShow() { stopShow?.(false); }

function mark(scope: Element, small: boolean) {
  const near = (el: Element) => { const b = el.getBoundingClientRect(); return b.bottom > -300 && b.top < window.innerHeight + 300 && b.height < 2200; };
  const els: HTMLElement[] = [];
  const pick = (sel: string, cls: string, max: number) => [...scope.querySelectorAll(sel)].filter((el) => near(el) && !el.closest(".xs-layer,.xs-bar")).slice(0, small ? Math.ceil(max / 2) : max).forEach((el, k) => { const e = el as HTMLElement; if (e.classList.contains("xd-sec") || e.classList.contains("xd-card") || e.classList.contains("xd-head")) return; e.classList.add(cls); e.style.setProperty("--i", String(k)); if (cls === "xd-card" && getComputedStyle(e).display === "inline") e.style.display = "inline-block"; els.push(e); });
  pick(":scope > *, :scope > * > section", "xd-sec", 24);
  pick(".advent-door, .pcard, .hero-card, .promo-tile", "xd-card", 60);
  pick("a[class*=rounded], button[class*=rounded], img", "xd-card", 40);
  pick("h1, h2, h3", "xd-head", 20);
  return els;
}
function unmark(els: HTMLElement[]) { for (const e of els) { e.classList.remove("xd-sec", "xd-card", "xd-head"); e.style.removeProperty("--i"); } }

/** Run the show on playlist track i. Resolves when it ends or is stopped. */
export function show(i: number, mode: ShowMode, parts: ShowParts = ALL_PARTS, words: { title?: string; merry?: string; conducts?: string; tap?: string; say?: (s: string) => string; ornaments?: Caught[] } = {}, calm = false): Promise<ShowResult> {
  endShow();
  const html = document.documentElement;
  let main = document.querySelector("main") ?? document.body;
  const idx = (i + PLAYLIST.length) % PLAYLIST.length;
  const tr = PLAYLIST[idx];
  const th: Theme = { ...BASE, ...THEMES[tr.id] };
  const [startT, endT0] = showSpan(idx, mode);
  window.dispatchEvent(new CustomEvent("xmas-player", { detail: false })); // the playlist panel steps aside for the show
  const W = () => window.innerWidth, H = () => window.innerHeight;
  const small = W() < 768;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const one = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
  // what the carol's story can change as it goes: wind in the snow, how many bells fly and how often
  const fx = { wind: 0, bellCap: small ? 2 : 3, bellEvery: 2 };
  const layer = document.createElement("div");
  layer.className = "xs-layer";
  layer.setAttribute("aria-hidden", "true");
  let h = `<div class="xs-night"></div>`;
  for (let k = 0; k < (small ? 10 : 22); k++) h += `<i class="xs-star" style="left:${rnd(0, 100)}vw;top:${rnd(0, 22)}vh;--s:${rnd(1.5, 3.6).toFixed(1)}px;animation-delay:${-rnd(0, 4)}s;animation-duration:${rnd(2, 5)}s"></i>`;
  h += `<div class="xs-moon"></div><div class="xs-tint"></div>`;
  if (parts.lights) {
    th.colors.concat(th.colors).slice(0, small ? 2 : 4).forEach((c, k, a) => { h += `<div class="xs-beam" style="--c:${c};left:${(k + 0.5) * (100 / a.length) - 19}vw;animation-delay:${-k * 1.3}s"></div>`; });
    for (const cls of ["xs-bulbs", "xs-bulbs b"]) { h += `<div class="${cls}">`; for (let k = 0; k < (small ? 14 : 30); k++) h += `<span class="xs-bulb" style="--c:${th.colors[k % th.colors.length]}"></span>`; h += "</div>"; }
  }
  if (parts.snow) h += `<div class="xs-bank"></div>`;
  if (parts.snow) h += `<canvas class="xs-canvas"></canvas>`;
  h += `<div class="xs-tree${calm ? " calm" : ""}">${conductorTree(th.colors)}</div>`;
  layer.innerHTML = h;
  document.body.appendChild(layer);
  const bulbs = [...layer.querySelectorAll<HTMLElement>(".xs-bulb")];
  const tint = layer.querySelector<HTMLElement>(".xs-tint")!;
  const bank = layer.querySelector<HTMLElement>(".xs-bank");
  const orns = [...layer.querySelectorAll<SVGElement>(".xt-orn")];
  const treeEl = layer.querySelector<HTMLElement>(".xs-tree")!;
  const starEl = layer.querySelector<SVGElement>(".xt-star")!;
  // snow on one canvas: smooth on slow phones, and it keeps falling until the layer is gone
  const cv = layer.querySelector<HTMLCanvasElement>(".xs-canvas");
  if (cv) {
    const ctx = cv.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = () => { cv.width = W() * dpr; cv.height = H() * dpr; };
    size();
    window.addEventListener("resize", size);
    const flakes = Array.from({ length: small ? 55 : 120 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(1.2, 4.2), v: rnd(0.035, 0.11), ph: rnd(0, 6.28), sw: rnd(6, 26) }));
    let last = performance.now();
    const snow = (now: number) => {
      if (!layer.isConnected || !ctx) { window.removeEventListener("resize", size); return; }
      const dt = Math.min(0.05, (now - last) / 1000) * (calm ? 0.5 : 1); last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W(), H());
      ctx.fillStyle = "rgba(255,255,255,.95)"; ctx.strokeStyle = "rgba(70,110,150,.38)"; ctx.lineWidth = 1;
      for (const f of flakes) {
        f.y += f.v * dt; f.ph += dt * 1.3;
        if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); }
        if (fx.wind) { f.x += fx.wind * dt * 0.22; if (f.x > 1.05) f.x = -0.05; }
        const x = f.x * W() + Math.sin(f.ph) * f.sw, y = f.y * H();
        ctx.globalAlpha = 0.55 + 0.45 * (f.r / 4.2);
        ctx.beginPath(); ctx.arc(x, y, f.r, 0, 6.2832); ctx.fill(); ctx.stroke();
      }
      requestAnimationFrame(snow);
    };
    requestAnimationFrame(snow);
  }
  html.style.setProperty("--beat", `${tr.beat * 1.4}s`);
  html.classList.add("xs");
  layer.dataset.mood = "intro";
  requestAnimationFrame(() => layer.classList.add("xs-on"));
  let els: HTMLElement[] = parts.dance || parts.shatter ? mark(main, small) : [];
  if (parts.dance) for (const sel of ["header", "footer"]) { const e = document.querySelector(sel); if (e) els = els.concat(mark(e, small)); }
  intro("sparkle");
  if (words.title) {
    const tc = document.createElement("div");
    tc.className = "xs-title"; tc.textContent = `♫ ${words.title}`;
    if (words.conducts) { const sub = document.createElement("small"); sub.textContent = words.conducts; tc.appendChild(sub); }
    layer.appendChild(tc);
    tc.animate([{ opacity: 0, transform: "translate(-50%,10px) scale(.92)" }, { opacity: 1, transform: "translate(-50%,0) scale(1)", offset: 0.15 }, { opacity: 1, transform: "translate(-50%,0) scale(1)", offset: 0.8 }, { opacity: 0, transform: "translate(-50%,-12px) scale(1.04)" }], { duration: 4200, easing: "ease-out" }).onfinish = () => tc.remove();
  }

  const crowded = (sel: string, max: number) => layer.querySelectorAll(sel).length > (small ? max / 2 : max);
  const fly = (html0: string, size: number, secs: number, y0: number, y1: number, rtl: boolean, cls = "xs-fly") => {
    const el = document.createElement("div");
    el.className = cls; el.innerHTML = html0; el.style.fontSize = `${size}px`;
    layer.appendChild(el);
    const w = el.offsetWidth + 40;
    const from = rtl ? W() + 20 : -w, to = rtl ? -w : W() + 20;
    const mid = (y0 + y1) / 2 - H() * 0.08;
    const N = 24, amp = H() * 0.035, ph = rnd(0, 6);
    const frames = Array.from({ length: N + 1 }, (_, q) => { const u = q / N; const y = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * mid + u * u * y1 + Math.sin(ph + u * Math.PI * 5) * amp; return { transform: `translate3d(${(from + (to - from) * u).toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${(Math.cos(ph + u * Math.PI * 5) * 3).toFixed(2)}deg)` }; });
    el.animate(frames, { duration: secs * 1000, easing: "linear" }).onfinish = () => el.remove();
    return el;
  };
  const santa = () => {
    if (!parts.santa || crowded(".xs-fly", 2)) return;
    const el = fly(art("sleigh"), small ? 40 : 72, small ? 7 : 10, H() * rnd(0.1, 0.3), H() * rnd(0.06, 0.26), true);
    el.style.direction = "ltr";
  };
  const instrument = () => {
    if (!parts.instruments || crowded(".xs-inst", 4)) return;
    const y = H() * rnd(0.18, 0.8);
    const el = fly(`<span>${art(one(th.instr))}</span>`, small ? 46 : 72, rnd(6, 11), y, y + rnd(-80, 80), Math.random() < 0.5, "xs-inst");
    let n = 0;
    const id = setInterval(() => { // it "plays": notes float up from it
      if (!el.isConnected || ++n > 14) { clearInterval(id); return; }
      const b = el.getBoundingClientRect();
      const nt = document.createElement("span");
      nt.className = "xs-note"; nt.textContent = ["♪", "♫", "♬", "♩"][n % 4];
      nt.style.cssText = `left:${b.left + b.width / 2}px;top:${b.top}px;font-size:${rnd(14, 28)}px`;
      layer.appendChild(nt);
      nt.animate([{ transform: "translate(0,0) scale(.6)", opacity: 1 }, { transform: `translate(${rnd(-40, 40)}px,-${rnd(70, 140)}px) scale(1.2) rotate(${rnd(-30, 30)}deg)`, opacity: 0 }], { duration: 1500, easing: "ease-out" }).onfinish = () => nt.remove();
    }, 420);
  };
  const flyer = () => { if (!parts.extras || crowded(".xs-inst", 4)) return; const y = H() * rnd(0.12, 0.7); fly(`<span>${art(one(th.flyers))}</span>`, small ? 40 : 60, rnd(7, 12), y, y + rnd(-60, 60), Math.random() < 0.5, "xs-inst xs-plain"); };
  const drop = () => {
    if (!parts.extras || crowded(".xs-drop", 6)) return;
    const el = document.createElement("span");
    el.className = "xs-drop"; el.innerHTML = art(one(th.rain));
    el.style.cssText = `left:${rnd(4, 96)}vw;font-size:${small ? rnd(22, 30) : rnd(28, 44)}px`;
    layer.appendChild(el);
    const sway = rnd(-60, 60);
    el.animate([{ transform: "translate3d(0,-60px,0) rotate(0)" }, { transform: `translate3d(${sway}px,${H() * 0.5}px,0) rotate(${rnd(-160, 160)}deg)` }, { transform: `translate3d(${-sway}px,${H() + 80}px,0) rotate(${rnd(-320, 320)}deg)` }], { duration: rnd(4200, 6500), easing: "cubic-bezier(.3,0,.7,1)" }).onfinish = () => el.remove();
  };
  const firework = (x = W() * rnd(0.12, 0.88), y = H() * rnd(0.1, 0.42), n = small ? 18 : 30) => {
    if (!parts.fireworks || crowded(".xs-fw", 40)) return;
    const c = one(th.colors), c2 = one(th.colors), R0 = (small ? 70 : 130) * rnd(0.8, 1.3);
    for (let k = 0; k < n; k++) {
      const p = document.createElement("i");
      p.className = "xs-fw"; p.style.cssText = `left:${x}px;top:${y}px;--c:${k % 3 ? c : c2}`;
      layer.appendChild(p);
      const a = (k / n) * Math.PI * 2 + rnd(-0.1, 0.1), r = R0 * rnd(0.7, 1.1);
      p.animate([{ transform: "translate(-50%,-50%) scale(.4)", opacity: 1 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * r).toFixed(0)}px),calc(-50% + ${(Math.sin(a) * r).toFixed(0)}px)) scale(1)`, opacity: 1, offset: 0.55, easing: "ease-in" }, { transform: `translate(calc(-50% + ${(Math.cos(a) * r * 1.12).toFixed(0)}px),calc(-50% + ${(Math.sin(a) * r * 1.12 + R0 * 0.45).toFixed(0)}px)) scale(.3)`, opacity: 0 }], { duration: rnd(1200, 1700), easing: "cubic-bezier(.1,.8,.3,1)" }).onfinish = () => p.remove();
    }
  };

  // the shop joins in: the products on this page become the tree's ornaments, one for every bell you ring
  const goods: Caught[] = [...(words.ornaments ?? [])];
  const fixed = goods.length > 0; // chosen in Admin: keep their order
  if (!fixed) for (const c of document.querySelectorAll<HTMLElement>(".pcard")) {
    const a = c.matches("a") ? (c as HTMLAnchorElement) : c.querySelector<HTMLAnchorElement>('a[href*="/products/"]');
    const img = c.querySelector("img");
    const href = a?.getAttribute("href") ?? "";
    if (img && /\/products\//.test(href) && !goods.some((g) => g.href === href)) goods.push({ href, src: img.currentSrc || img.src, alt: img.alt });
  }
  if (!fixed) goods.sort(() => Math.random() - 0.5);
  const caught: Caught[] = [];
  const hang = (x: number, y: number) => {
    const g = goods[caught.length], spot = TREE_SPOTS[caught.length];
    if (!g || !spot) return;
    caught.push(g);
    const im = document.createElement("img");
    im.className = "xs-pic"; im.src = g.src; im.alt = "";
    layer.appendChild(im);
    const tr0 = treeEl.getBoundingClientRect();
    const tx = tr0.left + (spot[0] / 120) * tr0.width, ty = tr0.top + (spot[1] / 200) * tr0.height;
    im.animate([{ transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(.3)`, opacity: 0 }, { transform: `translate(${x}px,${y - 30}px) translate(-50%,-50%) scale(1.25)`, opacity: 1, offset: 0.3 }, { transform: `translate(${x}px,${y - 30}px) translate(-50%,-50%) scale(1.25)`, opacity: 1, offset: 0.55 }, { transform: `translate(${tx}px,${ty}px) translate(-50%,-50%) scale(.42)`, opacity: 1 }], { duration: 1700, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }).onfinish = () => {
      im.getAnimations().forEach((a) => a.cancel());
      im.className = "xt-pic"; im.style.left = `${(spot[0] / 120) * 100}%`; im.style.top = `${(spot[1] / 200) * 100}%`;
      treeEl.appendChild(im);
    };
  };
  const bag = document.querySelector<HTMLElement>('header [aria-label*="Bag"], header [aria-label*="bag"], header [aria-label*="Cart"], header a[href="/cart/"]');
  const ringBag = () => bag?.animate([{ transform: "rotate(0)" }, { transform: "rotate(-18deg) scale(1.15)" }, { transform: "rotate(14deg) scale(1.15)" }, { transform: "rotate(-8deg)" }, { transform: "rotate(0)" }], { duration: 520, easing: "ease-out" });
  // the advent doors swing open one after another, in time
  const swing = (n: number) => {
    const doors = [...document.querySelectorAll<HTMLElement>(".advent-door")].filter((d) => { const r = d.getBoundingClientRect(); return r.bottom > 0 && r.top < H(); });
    const d = doors[n % (doors.length || 1)];
    d?.animate([{ transform: "perspective(260px) rotateY(0)", transformOrigin: "0 50%" }, { transform: "perspective(260px) rotateY(-72deg)", transformOrigin: "0 50%", offset: 0.45 }, { transform: "perspective(260px) rotateY(0)", transformOrigin: "0 50%" }], { duration: 760, easing: "ease-in-out" });
  };
  // the game: the tree throws golden bells; tap one to ring it
  let bells = 0, total = 0, taps = 0;
  const hits: number[] = [], t00 = performance.now();
  const score = () => window.dispatchEvent(new CustomEvent("xmas-bells", { detail: { bells, total } }));
  const throwBell = () => {
    if (!parts.game || layer.querySelectorAll(".xs-bell").length >= fx.bellCap) return;
    const sr = starEl.getBoundingClientRect();
    const x0 = sr.left + sr.width / 2, y0 = sr.top + sr.height / 2;
    const x1 = W() * rnd(0.14, 0.86), y1 = H() * rnd(0.2, 0.62);
    const el = document.createElement("button");
    el.className = "xs-bell"; el.type = "button"; el.tabIndex = -1; el.innerHTML = art("bell") + (total < 2 && bells === 0 && words.tap ? `<small>${words.tap}</small>` : "");
    layer.appendChild(el);
    total++; score();
    const tr0 = `translate(${x0}px,${y0}px) translate(-50%,-50%)`, tr1 = `translate(${x1}px,${y1}px) translate(-50%,-50%)`;
    el.animate([{ transform: `${tr0} scale(.2)`, opacity: 0 }, { transform: `${tr1} scale(1)`, opacity: 1, offset: 0.18, easing: "ease-out" }, { transform: `${tr1} scale(1) rotate(8deg)`, opacity: 1, offset: 0.82 }, { transform: `translate(${x1}px,${y1 + 70}px) translate(-50%,-50%) scale(.7)`, opacity: 0 }], { duration: 4600, easing: "linear", fill: "forwards" }).onfinish = () => el.remove();
  };
  // taps and the pointer join in. Anything heavy runs after the next paint, so the tap itself answers at once.
  const later = (fn: () => void) => requestAnimationFrame(() => setTimeout(fn, 0));
  const flash = (o: Element) => o.animate([{ opacity: 1, transform: "scale(1.9)" }, { opacity: 0.6, transform: "scale(1)" }], { duration: 700, easing: "ease-out" });
  const tap = (e: PointerEvent) => {
    const px = e.clientX, py = e.clientY;
    const tg = e.target as Element | null;
    if (tg?.closest?.(".xs-bar")) return;
    // the story's own props (the tree, the candle, the ribbons): a tap does the next step now
    if (tg?.closest?.(".xs-tap") && canAdvance()) { taps++; jingle(); later(() => { advance(); burst(px, py, 14); }); return; }
    const bell = tg?.closest?.(".xs-bell") as HTMLElement | null;
    if (bell && !bell.dataset.rung) {
      bell.dataset.rung = "1"; bells++; hits.push(Math.round((performance.now() - t00) / 10) / 100); score();
      const r = bell.getBoundingClientRect();
      bell.getAnimations().forEach((a) => a.cancel());
      bell.style.transform = `translate(${r.left + r.width / 2}px,${r.top + r.height / 2}px) translate(-50%,-50%)`;
      bell.animate([{ rotate: "0deg", scale: "1" }, { rotate: "-28deg", scale: "1.3" }, { rotate: "24deg", scale: "1.25" }, { rotate: "-14deg", scale: "1.1", opacity: 1 }, { rotate: "0deg", scale: ".4", opacity: 0 }], { duration: 650, easing: "ease-out" }).onfinish = () => bell.remove();
      jingle(); later(() => { burst(px, py, 14); hang(px, py); ringBag(); });
      return;
    }
    jingle(); later(() => burst(px, py, 10));
  };
  let lastMove = 0;
  const move = (e: PointerEvent) => {
    const now = performance.now();
    if (now - lastMove < 70) return;
    lastMove = now;
    tint.style.setProperty("--tx", `${e.clientX}px`); tint.style.setProperty("--ty", `${e.clientY}px`);
    const sp = document.createElement("span");
    sp.className = "xs-note"; sp.textContent = "✦"; sp.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;font-size:${rnd(8, 18)}px`;
    layer.appendChild(sp);
    sp.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: `translate(-50%,${rnd(20, 50)}px) scale(.2)`, opacity: 0 }], { duration: 700 }).onfinish = () => sp.remove();
  };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") endShow(); };
  let scrollT: ReturnType<typeof setTimeout> | null = null;
  const scroll = () => { if (scrollT) clearTimeout(scrollT); scrollT = setTimeout(() => { if (parts.dance || parts.shatter) els = els.concat(mark(main, small)); }, 250); };
  // another page: the show carries on, and the new page joins the dance
  const route = () => setTimeout(() => { if (!layer.isConnected) return; main = document.querySelector("main") ?? document.body; els = els.filter((e) => e.isConnected); if (parts.dance || parts.shatter) els = els.concat(mark(main, small)); }, 450);
  // While the bells game runs, a tap that misses a bell must not open a link or button on the page underneath
  // (that would leave the contest by mistake): only the bells, the show's props and its control bar answer taps.
  const guard = (e: Event) => { const tg = e.target as Element | null; if (tg?.closest?.(".xs-bar,.xs-layer")) return; e.preventDefault(); e.stopPropagation(); };
  if (parts.game) { window.addEventListener("click", guard, true); window.addEventListener("auxclick", guard, true); window.addEventListener("submit", guard, true); }
  window.addEventListener("xmas-route", route);
  window.addEventListener("pointerdown", tap, true);
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("keydown", key);
  window.addEventListener("scroll", scroll, { passive: true });


  // ── each carol tells its own story, in a few steps placed along the show ──
  type Stage = { at: number; cap?: string; run: () => void };
  const say = (text: string) => {
    layer.querySelectorAll(".xs-cap").forEach((c) => c.remove());
    const c = document.createElement("div");
    c.className = "xs-cap"; c.textContent = words.say ? words.say(text) : text;
    layer.appendChild(c);
    c.animate([{ opacity: 0, transform: "translate(-50%,12px)" }, { opacity: 1, transform: "translate(-50%,0)", offset: 0.12 }, { opacity: 1, transform: "translate(-50%,0)", offset: 0.85 }, { opacity: 0, transform: "translate(-50%,-8px)" }], { duration: 3600, easing: "ease-out", fill: "forwards" }).onfinish = () => c.remove();
  };
  const ROWS = [0, 1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4];
  const treeRows = (n: number) => orns.forEach((o, k) => { const was = o.style.visibility === "hidden"; o.style.visibility = ROWS[k] < n ? "" : "hidden"; if (was && ROWS[k] < n) flash(o); });
  const star = (on: boolean) => { starEl.style.visibility = on ? "" : "hidden"; if (on) { const r = starEl.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 30); } };
  const garland = (on: boolean) => layer.querySelectorAll<HTMLElement>(".xs-bulbs").forEach((g) => { g.style.transition = "opacity 1.2s"; g.style.opacity = on ? "1" : "0"; });
  const add = (cls: string, html0 = "") => { const e = document.createElement("div"); e.className = cls; e.innerHTML = html0; layer.insertBefore(e, layer.querySelector(".xs-tree")); return e; };
  const dark = document.createElement("div"); dark.className = "xs-dark"; layer.insertBefore(dark, layer.children[1] ?? null); // under the snow, the lights and the tree
  const darkness = (v: number) => { dark.style.opacity = String(v); };
  const swag = () => {
    const hb = document.querySelector("header")?.getBoundingClientRect();
    const e = add("xs-swag", Array.from({ length: Math.ceil(W() / 46) + 1 }, () => art("holly")).join(""));
    e.style.top = `${Math.max(0, Math.min(H() * 0.3, (hb?.bottom ?? 60) - 14))}px`;
    e.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 2400, easing: "ease-out", fill: "forwards" });
  };
  const bowed: HTMLElement[] = [];
  const bows = () => {
    const cards = els.filter((e) => e.isConnected && e.classList.contains("xd-card") && e.tagName !== "IMG" && !e.querySelector(".xs-bow")).filter((e) => { const r = e.getBoundingClientRect(); return r.top < H() && r.bottom > 0 && r.width > 34 && r.height > 34; }).slice(0, small ? 8 : 16);
    cards.forEach((e, k) => setTimeout(() => {
      if (!e.isConnected || over0()) return;
      if (getComputedStyle(e).position === "static") { e.style.position = "relative"; e.dataset.xsPos = "1"; }
      const b = document.createElement("span");
      b.className = "xs-bow"; b.setAttribute("aria-hidden", "true"); b.innerHTML = art("bow");
      { const r = e.getBoundingClientRect(); const sz = Math.max(15, Math.min(30, Math.min(r.width, r.height) * 0.45)); b.style.fontSize = `${sz}px`; if (sz < 22) { b.style.top = "-4px"; b.style.insetInlineEnd = "-4px"; } }
      e.appendChild(b); bowed.push(e);
    }, k * 260));
  };
  let ended = false;
  const over0 = () => ended;
  const wrap = { paper: null as HTMLElement | null, h: null as HTMLElement | null, v: null as HTMLElement | null, knot: null as HTMLElement | null };
  const slide = (e: HTMLElement | null, to: string) => e?.animate([{ transform: "none", opacity: 1 }, { transform: to, opacity: 0 }], { duration: 1400, easing: "cubic-bezier(.5,0,.8,.4)", fill: "forwards" });
  const STORY: Record<string, Stage[]> = {
    // The shop decorates itself: bare, then holly, bows, the tree, the lights, the star.
    "deck-the-halls": [
      { at: 0, cap: "The shop is bare. Tap the tree to decorate", run: () => { treeRows(0); star(false); garland(false); treeEl.classList.add("xs-tap"); } },
      { at: 0.14, cap: "Up goes the holly", run: swag },
      { at: 0.32, cap: "A bow on every gift", run: bows },
      { at: 0.5, cap: "The tree is trimmed", run: () => { [1, 2, 3, 4, 5].forEach((n, k) => setTimeout(() => !ended && treeRows(n), k * 700)); } },
      { at: 0.7, cap: "The lights are on", run: () => garland(true) },
      { at: 0.86, cap: "And the star on top", run: () => { star(true); firework(); } },
    ],
    // The sleigh ride: the whole shop rocks along, the snow blows past, the bells come faster.
    "jingle-bells": [
      { at: 0, cap: "All aboard the sleigh", run: () => { html.classList.add("xs-ride"); santa(); } },
      { at: 0.3, cap: "Faster!", run: () => { fx.wind = 1; santa(); } },
      { at: 0.58, cap: "Hold on tight", run: () => { fx.wind = 2.2; fx.bellEvery = 1; html.classList.add("xs-ride2"); santa(); } },
      { at: 0.88, cap: "Home again", run: () => { fx.wind = 0; html.classList.remove("xs-ride", "xs-ride2"); } },
    ],
    // The gift: the shop is wrapped; pull the ribbons, then open it on the wish.
    "we-wish-you": [
      { at: 0, cap: "A gift for you. Pull the ribbons", run: () => { wrap.paper = add("xs-paper"); wrap.h = add("xs-rib h xs-tap"); wrap.v = add("xs-rib v xs-tap"); wrap.knot = add("xs-knot xs-tap", art("bow")); } },
      { at: 0.3, cap: "One ribbon off", run: () => slide(wrap.h, "translateX(110vw)") },
      { at: 0.55, cap: "Both ribbons off. Tap the bow", run: () => slide(wrap.v, "translateY(-110vh)") },
      { at: 0.8, cap: "It's open!", run: () => { wrap.paper?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1200, fill: "forwards" }); slide(wrap.knot, "translate(-50%,-50%) scale(2.4) rotate(40deg)"); [wrap.h, wrap.v].forEach((r) => { if (r && !r.getAnimations().length) slide(r, "scale(1.2)"); }); burst(W() / 2, H() / 2, 60); firework(W() / 2, H() * 0.4); } },
    ],
    // Lights on: one candle in the dark, then the tree, the garlands, the whole shop.
    "joy-to-the-world": [
      { at: 0, cap: "One candle in the dark. Tap it to share the light", run: () => { darkness(0.62); treeRows(0); star(false); garland(false); add("xs-candle xs-tap", art("candle")); } },
      { at: 0.22, cap: "The tree is lit", run: () => { darkness(0.46); [1, 2, 3, 4, 5].forEach((n, k) => setTimeout(() => !ended && treeRows(n), k * 600)); } },
      { at: 0.45, cap: "The garlands are lit", run: () => { darkness(0.3); garland(true); } },
      { at: 0.66, cap: "The whole shop is glowing", run: () => { darkness(0.12); star(true); layer.querySelector(".xs-candle")?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1500, fill: "forwards" }); } },
      { at: 0.86, cap: "Joy to the world", run: () => { darkness(0); firework(); firework(); } },
    ],
    // Midnight bells: a cold night, one bell, then two, then four, then all of them.
    "carol-of-the-bells": [
      { at: 0, cap: "Midnight. One bell", run: () => { darkness(0.38); fx.bellCap = 1; fx.bellEvery = 3; } },
      { at: 0.25, cap: "Two bells", run: () => { fx.bellCap = 2; fx.bellEvery = 2; } },
      { at: 0.5, cap: "Four bells", run: () => { fx.bellCap = 4; fx.bellEvery = 1; darkness(0.26); } },
      { at: 0.78, cap: "Every bell in town", run: () => { fx.bellCap = small ? 5 : 7; darkness(0.12); firework(); } },
    ],
  };
  const stages = calm ? [] : STORY[tr.id] ?? [];
  let si = 0;
  const canAdvance = () => !ended && si < stages.length;
  const advance = () => { if (ended || si >= stages.length) return false; const st = stages[si++]; st.run(); if (st.cap) say(st.cap); return true; };
  const storyOff = () => {
    ended = true;
    html.classList.remove("xs-ride", "xs-ride2");
    for (const e of bowed) { e.querySelector(".xs-bow")?.remove(); if (e.dataset.xsPos) { e.style.position = ""; delete e.dataset.xsPos; } }
  };

  return new Promise<ShowResult>((done) => {
    let map: BeatMap | null = null, raf = 0, over = false, broke = false, lastBeat = -1, reseek = false;
    const wall0 = performance.now();
    const finish = (natural = true) => {
      if (over) return;
      over = true; stopShow = null;
      cancelAnimationFrame(raf);
      const result: ShowResult = { completed: natural, seconds: Math.round((performance.now() - wall0) / 1000), bells, total, taps, caught, hits };
      layer.querySelectorAll(".xs-bell").forEach((b) => b.remove());
      window.removeEventListener("xmas-route", route);
      window.removeEventListener("pointerdown", tap, true);
      window.removeEventListener("click", guard, true); window.removeEventListener("auxclick", guard, true); window.removeEventListener("submit", guard, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scroll);
      html.classList.add("xd-settle");
      html.classList.remove("xd", "xs", "xs-ride", "xs-ride2", ...DANCES.map((d) => `xd-${d}`));
      endShowMix(); // ends on the last note; the playlist then stays paused until the shopper opens it again
      if (natural) {
        // the last note: fireworks, and a wish
        for (let k = 0; k < 3; k++) setTimeout(() => firework(), k * 200);
        burst(W() / 2, H() * 0.45, 50);
        { const td = document.querySelector<HTMLElement>(".advent-door[data-today]"); const r = td?.getBoundingClientRect(); if (td && r && r.bottom > 0 && r.top < H()) { td.animate([{ transform: "scale(1)" }, { transform: "scale(1.6) rotate(-6deg)" }, { transform: "scale(1.45) rotate(5deg)" }, { transform: "scale(1)" }], { duration: 1600, easing: "ease-out" }); burst(r.left + r.width / 2, r.top + r.height / 2, 30); } }
        if (words.merry) {
          const m = document.createElement("div");
          m.className = "xs-merry"; m.innerHTML = `${art("tree")} ${words.merry} ${art("tree")}`;
          layer.appendChild(m);
          m.animate([{ opacity: 0, transform: "translate(-50%,-50%) scale(.7)" }, { opacity: 1, transform: "translate(-50%,-50%) scale(1)", offset: 0.25 }, { opacity: 1, transform: "translate(-50%,-50%) scale(1.03)", offset: 0.8 }, { opacity: 0, transform: "translate(-50%,-50%) scale(1.1)" }], { duration: 2800, easing: "ease-out", fill: "forwards" });
        }
      }
      const hold = natural ? 2600 : 0;
      setTimeout(() => { layer.classList.remove("xs-on"); layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: "forwards" }).onfinish = () => layer.remove(); }, hold);
      setTimeout(() => { html.classList.remove("xd-settle"); storyOff(); unmark(els); done(result); }, hold + 700);
    };
    stopShow = finish;

    // ── following the music ──
    let sec = -2, started = false, bi = 0, ni = 0, di = 0, bars = 0, step = 0, lastT = -1, verse = 0;
    const setMove = (name: string | null) => {
      html.classList.remove("xd", ...DANCES.map((d) => `xd-${d}`));
      if (!name || !parts.dance) return;
      void html.offsetWidth; // restart every dance animation exactly on this bar
      html.classList.add("xd", `xd-${name}`);
    };
    const moveFor = (style: string) => (style === "lift" ? th.lively[0] : style === "bells" ? th.lively[1 + (verse % (th.lively.length - 1))] : style === "box" ? th.gentle[verse % th.gentle.length] : "glow");
    const follow = (m: BeatMap, t: number) => {
      if (t < lastT - 0.5) { bi = ni = di = 0; sec = -2; } // the carol jumped back
      lastT = t;
      const k = m.s.findIndex((x) => t >= x[0] && t < x[1]);
      if (k !== sec) {
        sec = k; started = false;
        if (k < 0) { layer.dataset.mood = "rest"; html.classList.add("xd-settle"); setMove(null); bulbs.forEach((x) => x.classList.remove("on", "hit")); tint.style.opacity = "0"; }
        else {
          const [, , style, bt] = m.s[k];
          verse++;
          layer.dataset.mood = style;
          treeEl.dataset.verse = String(Math.min(3, verse));
          html.style.setProperty("--beat", `${bt * 2}s`); // the page dances in half-time: the mixes are very quick
          if (style === "lift" || style === "bells") santa();
          if (style === "lift") firework();
          if (verse > 1) burst(W() / 2, H() * 0.35, style === "lift" ? 40 : 20);
        }
      }
      // the dance starts on the verse's first bar, at that verse's tempo, with this carol's own moves
      if (k >= 0 && !started && !broke && t >= m.s[k][4]) { started = true; html.classList.remove("xd-settle"); setMove(moveFor(m.s[k][2])); }
      // melody notes: the garland steps along and the newest bulbs flare
      let note = false;
      while (ni < m.n.length && m.n[ni] <= t) { ni++; note = true; }
      if (note && k >= 0 && orns.length) flash(orns[ni % orns.length]);
      // the garland steps on every second beat (about twice a second: quick, but never a flicker)
      const hit = bi < m.b.length && m.b[bi] <= t && bi % 2 === 0;
      if (hit && k >= 0) {
        step++;
        bulbs.forEach((x, j) => { const on = (j + step) % 3 === 0; x.classList.toggle("on", on); x.classList.toggle("hit", on && (j + step) % 6 === 0); });
      }
      // beats and bars
      let beatNow = false, bar = false;
      while (bi < m.b.length && m.b[bi] <= t) { beatNow = true; while (di < m.d.length && m.d[di] < bi) di++; if (m.d[di] === bi) bar = true; bi++; }
      if (beatNow && bar && k >= 0) {
        const style = m.s[k][2];
        bars++;
        // a soft wash of colour on every bar, fading until the next (never faster than about once a second)
        tint.style.transition = "none"; tint.style.setProperty("--c", th.colors[bars % th.colors.length]);
        tint.style.opacity = style === "lift" ? "0.3" : style === "bells" ? "0.22" : "0.12";
        requestAnimationFrame(() => { tint.style.transition = ""; tint.style.opacity = "0.04"; });
        starEl.animate([{ transform: "scale(1)" }, { transform: "scale(1.28)" }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" });
        if (style === "intro") return;
        if (!broke && !calm) swing(bars);
        if (bars % fx.bellEvery === 0 && !broke) throwBell();
        const big = style === "lift", mid = style === "bells";
        // a few things at a time: the dancing page is the show, these only dress it
        if (bars % (big ? 2 : mid ? 4 : 8) === 0) instrument();
        if (bars % (big ? 2 : 4) === 1) drop();
        if (big && bars % 4 === 0) firework();
        if (bars % 8 === 5) flyer();
        if (big && bars % 8 === 0) burst(W() * rnd(0.15, 0.85), H() * rnd(0.15, 0.5), 12);
      }
    };
    const shatter = () => {
      broke = true;
      html.classList.add("xd-settle"); setMove(null);
      const cx = W() / 2, cy = H() / 2;
      const pieces = els.filter((e) => { if (!e.isConnected || e.classList.contains("xd-sec")) return false; const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < H() && r.width > 0; }).slice(0, small ? 70 : 140);
      for (const e of pieces) {
        const r = e.getBoundingClientRect();
        const ax = r.left + r.width / 2 - cx, ay = r.top + r.height / 2 - cy, d = Math.hypot(ax, ay) || 1;
        const far = rnd(0.55, 1.15);
        const out = `translate3d(${((ax / d) * W() * far).toFixed(0)}px,${((ay / d) * H() * far).toFixed(0)}px,0) rotate(${rnd(-270, 270).toFixed(0)}deg) scale(${rnd(0.35, 0.75).toFixed(2)})`;
        e.animate([{ transform: "none", opacity: 1, offset: 0 }, { transform: out, opacity: 0.85, offset: 0.3, easing: "ease-in-out" }, { transform: `${out} rotate(40deg)`, opacity: 0.85, offset: 0.55, easing: "cubic-bezier(.3,0,.2,1)" }, { transform: "none", opacity: 1, offset: 1 }], { duration: 5600, easing: "cubic-bezier(.2,.7,.2,1)", delay: rnd(0, 250) });
      }
      burst(cx, cy, 60); firework(cx, cy * 0.7);
    };
    const tick = () => {
      if (over) return;
      const t = musicTime();
      const endT = endT0 > 0 ? endT0 : Math.max(20, musicLength() - 2.5);
      const limit = (endT - startT) / RATE;
      const el = Math.max(0, t - startT) / RATE;
      const wall = (performance.now() - wall0) / 1000;
      // ends on the music's own clock; the wall clock is only a safety net (sound blocked, tab asleep)
      if (t >= endT || wall > limit + 12 || (wall > 6 && t < startT + 0.2 && !musicPlaying())) { finish(t >= endT - 0.5); return; }
      window.dispatchEvent(new CustomEvent("xmas-show", { detail: { el, limit } }));
      if (startT > 1 && t > 0.4 && t < startT - 1 && !reseek) { reseek = true; seekMusic(startT); } // the jump to the big verse didn't take: do it now
      if (t >= startT - 0.3 && t > 0.01) {
        { const pr = limit > 0 ? el / limit : 0; while (si < stages.length && pr >= stages[si].at) advance(); }
        if (bank && !bank.style.height) { bank.style.transitionDuration = `${Math.max(5, limit)}s`; bank.style.height = "5vh"; }
        // the finale: the whole page flies apart, hangs in the air, then puts itself back together on the last note
        if (parts.shatter && !broke && limit >= 14 && limit - el <= 6.0) shatter();
        if (map) follow(map, t + 0.05 * RATE); // a touch ahead, so the light lands with the note
        else if (wall > 2.5) {
          // no timing map (offline?): steady beat from the carol's tempo
          if (parts.dance && !broke && !html.classList.contains("xd")) html.classList.add("xd", `xd-${th.lively[0]}`);
          const b = Math.floor(Math.max(0, t - 0.3) / (tr.beat * 1.4));
          if (b !== lastBeat && !broke) {
            lastBeat = b;
            bulbs.forEach((x, k) => x.classList.toggle("on", (k + b) % 3 === 0));
            if (b % 8 === 4) { instrument(); drop(); }
            if (b % 16 === 8) firework();
            if (b % 48 === 6) santa();
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    // The music starts right away, inside the tap (Safari and iPhones refuse sound that starts later);
    // the small timing map loads alongside it.
    playShowMix(`/audio/dance/${tr.id}.m4a`, startT);
    fetch(`/audio/dance/${tr.id}.json`).then((r) => (r.ok ? r.json() : null)).then((m) => { if (m?.b?.length) map = m as BeatMap; }).catch(() => null);
    setTimeout(santa, 1200);
    raf = requestAnimationFrame(tick);
  });
}

export function DanceStyles() { return <style dangerouslySetInnerHTML={{ __html: CSS }} />; }

const NEVER = "xd-popup";
const MSGS = ["Merry Christmas and a happy new year!", "Wishing you a joyful Christmas full of love.", "Season's greetings and warm wishes for the year ahead."];

/** Builds the card link and the WhatsApp / email / copy buttons. */
function CardComposer({ routine, carol, onClose }: { routine: number; carol?: string; onClose: () => void }) {
  const t = useT();
  const [to, setTo] = useState("");
  const [from, setFrom] = useState("");
  const [m, setM] = useState(0);
  const [copied, setCopied] = useState(false);
  const q = new URLSearchParams({ ...(to.trim() ? { to: to.trim().slice(0, 30) } : {}), ...(from.trim() ? { from: from.trim().slice(0, 30) } : {}), m: String(m), d: String(routine), ...(carol ? { c: carol } : {}) });
  const link = typeof window !== "undefined" ? `${location.origin}/card/?${q}` : "";
  const text = `🎄 ${to.trim() ? `${to.trim()}, ` : ""}${t("I made you a dancing Christmas card! Open it here")}: ${link}`;
  const share = async () => { try { await navigator.share?.({ title: t("A Christmas card for you"), text, url: link }); } catch { /* closed */ } };
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={t("Send a Christmas card")}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="xd-modal relative w-full max-w-md overflow-hidden rounded-3xl text-[#fbf2df] shadow-2xl" style={{ background: "radial-gradient(120% 90% at 85% 0%,#2a5a45 0%,#163a2d 50%,#0d241b 100%)" }}>
        <div className="p-6">
          <p className="text-xs uppercase tracking-[0.3em] text-[#e8c06a]">{t("Christmas card")}</p>
          <h2 className="mt-1 font-heading text-2xl font-semibold">{t("Send this dance as a Christmas card")} 💌</h2>
          <p className="mt-1 text-sm text-white/70">{t("They open the link, tap, and their card plays the Christmas show.")}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <input value={to} onChange={(e) => setTo(e.target.value)} maxLength={30} placeholder={t("To (their name)")} className="rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder:text-white/60 outline-none focus:border-[#e8c06a]" />
            <input value={from} onChange={(e) => setFrom(e.target.value)} maxLength={30} placeholder={t("From (your name)")} className="rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder:text-white/60 outline-none focus:border-[#e8c06a]" />
          </div>
          <div className="mt-3 grid gap-1.5">
            {MSGS.map((msg, k) => (
              <button key={k} onClick={() => setM(k)} className={`rounded-xl border px-3 py-2 text-start text-sm ${m === k ? "border-[#e8c06a] bg-[#e8c06a]/15" : "border-white/10 bg-white/5"}`}>{t(msg)}</button>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" onClick={() => trackEvent("xmas_card_sent", { channel: "whatsapp" })} className="rounded-full bg-[#25D366] py-2.5 text-center text-sm font-bold text-white">WhatsApp</a>
            <a href={`mailto:?subject=${encodeURIComponent(t("A Christmas card for you") + " 🎄")}&body=${encodeURIComponent(text)}`} onClick={() => trackEvent("xmas_card_sent", { channel: "email" })} className="rounded-full bg-[#e8c06a] py-2.5 text-center text-sm font-bold text-[#1b2a22]">{t("Email")}</a>
            <button onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); trackEvent("xmas_card_sent", { channel: "copy" }); }} className="rounded-full border border-white/30 py-2.5 text-sm font-semibold">{copied ? `✓ ${t("Link copied")}` : t("Copy link")}</button>
            {typeof navigator !== "undefined" && "share" in navigator ? <button onClick={share} className="rounded-full border border-white/30 py-2.5 text-sm font-semibold">{t("More…")}</button> : <a href={link} target="_blank" rel="noreferrer" className="rounded-full border border-white/30 py-2.5 text-center text-sm font-semibold">{t("Preview")}</a>}
          </div>
          <button onClick={onClose} className="mt-4 block w-full text-center text-sm text-white/60 underline">{t("Close")}</button>
        </div>
      </div>
    </div>
  );
}

/** Homepage & Christmas page: the "Make it dance" button, the first-visit pop-up, and the card at the end. */
export function DanceLauncher({ x, app: appProp = false }: { x: XmasPublic; app?: boolean }) {
  const app = appProp || (typeof navigator !== "undefined" && /SuperYouApp/.test(navigator.userAgent));
  const t = useT();
  const path = usePathname();
  const sp = useSearchParams();
  const here = path === "/" || path.startsWith("/christmas");
  const [popup, setPopup] = useState(false);
  const [never, setNever] = useState(false);
  const [busy, setBusy] = useState(false);
  const [after, setAfter] = useState<{ routine: number; carol: string; res: ShowResult } | null>(null);
  const [card, setCard] = useState<{ routine: number; carol?: string } | null>(null);
  const calm = false; // the full show is the standard for everyone; the calm version stays in the code, unused
  const [score, setScore] = useState({ bells: 0, total: 0 });
  const [choose, setChoose] = useState(false);
  const [mini, setMini] = useState(false);
  const [contest, setContest] = useState(false);
  // A speech bubble over the Christmas button says what it is; "×" hides it for this visit, "Don't show again" for good.
  const [bubble, setBubble] = useState(false);
  useEffect(() => {
    if (!here || app) return;
    // Shown once per device, for a few seconds, so it never sits over the products.
    try { if (localStorage.getItem("xd-bubble")) return; } catch { /* private mode: still show */ }
    const id = setTimeout(() => { setBubble(true); try { localStorage.setItem("xd-bubble", "shown"); } catch { /* private mode */ } }, 1800);
    const off = setTimeout(() => setBubble(false), 1800 + 6000);
    return () => { clearTimeout(id); clearTimeout(off); };
  }, [here]);
  // "Tuck away": the whole Christmas button shrinks to a small tree tab at the edge until tapped again (remembered for the visit).
  const [tucked, setTucked] = useState(false);
  useEffect(() => { try { if (sessionStorage.getItem("xd-tucked")) setTucked(true); } catch { /* private mode */ } }, []);
  const tuck = (v: boolean) => { setTucked(v); setMini(false); try { if (v) sessionStorage.setItem("xd-tucked", "1"); else sessionStorage.removeItem("xd-tucked"); } catch { /* private mode */ } };
  // Escape or a tap outside closes the menu.
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mini) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMini(false); };
    const tap = (e: PointerEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMini(false); };
    addEventListener("keydown", key); addEventListener("pointerdown", tap);
    return () => { removeEventListener("keydown", key); removeEventListener("pointerdown", tap); };
  }, [mini]);
  const hideBubble = (forGood: boolean) => { setBubble(false); try { if (forGood) localStorage.setItem("xd-bubble", "never"); } catch { /* private mode */ } };
  const playlist = () => { startMusic(true); openCarolPlayer(); };
  const [pickT, setPickT] = useState(-1); // -1 = surprise me
  const [mode, setMode] = useState<ShowMode>("medium");
  const [prog, setProg] = useState(0);
  const upbeat = UPBEAT.map((id) => PLAYLIST.findIndex((c) => c.id === id)).filter((k) => k >= 0);
  const last = useRef(-1);
  useEffect(() => {
    const f = (e: Event) => { const d = (e as CustomEvent<{ el: number; limit: number }>).detail; setProg(Math.min(1, d.el / d.limit)); };
    const g = (e: Event) => setScore((e as CustomEvent<{ bells: number; total: number }>).detail);
    window.addEventListener("xmas-show", f);
    window.addEventListener("xmas-bells", g);
    return () => { window.removeEventListener("xmas-show", f); window.removeEventListener("xmas-bells", g); endShow(); };
  }, []);
  useEffect(() => {
    if (!here || !x.dance) return;
    if (sp.get("contest") === "1" && x.contest) { setContest(true); return; }
    if (sp.get("dance") === "1") { setPopup(true); return; }
    // No pop-up on arrival: the menu opens only from the glowing Christmas button (or a ?dance=1 link).
  }, [here, x.dance, sp]);
  useEffect(() => { if (showRunning()) window.dispatchEvent(new Event("xmas-route")); }, [path]);
  if (!x.dance) return null;
  const closePopup = () => {
    setPopup(false);
    try { sessionStorage.setItem(NEVER, "1"); if (never) localStorage.setItem(NEVER, "never"); } catch { /* private mode */ }
  };
  // "Make it dance" opens the chooser: which carol and for how long. Then the show runs.
  const go = () => { if (busy) return; closePopup(); setAfter(null); setChoose(true); };
  const start = async () => {
    if (busy) return;
    setChoose(false);
    let tr = pickT;
    if (tr < 0) { tr = upbeat[Math.floor(Math.random() * upbeat.length)]; if (tr === last.current) tr = upbeat[(upbeat.indexOf(tr) + 1) % upbeat.length]; }
    last.current = tr;
    setProg(0); setScore({ bells: 0, total: 0 }); setBusy(true);
    const carol = PLAYLIST[tr].id;
    trackEvent("xmas_show_start", { carol, length: mode, calm });
    const res = await show(tr, mode, calm ? CALM_PARTS : autoParts(tr), { title: t(PLAYLIST[tr].title), merry: t("Merry Christmas"), conducts: t("Tap the golden bells as they fly out of the tree"), tap: t("Tap the bell!"), say: t, ornaments: x.ornaments }, calm);
    trackEvent(res.completed ? "xmas_show_complete" : "xmas_show_stopped", { carol, length: mode, seconds: res.seconds, bells: res.bells, bells_total: res.total, story_taps: res.taps });
    try { sessionStorage.setItem("xs-seen", "1"); } catch { /* private mode */ }
    setBusy(false);
    setAfter({ routine: Math.floor(Math.random() * ROUTINES.length), carol, res });
  };
  // The contest's tries: today's carol, Short, everything on (bells included). Returns what the server checks.
  const playContest = async (carolId: string, forPrize: boolean) => {
    if (busy) return null;
    const tr = PLAYLIST.findIndex((c) => c.id === carolId);
    if (tr < 0) return null;
    last.current = tr;
    setProg(0); setScore({ bells: 0, total: 0 }); setBusy(true);
    const res = await show(tr, "short", { ...autoParts(tr), game: true }, { title: t(PLAYLIST[tr].title), merry: t("Merry Christmas"), conducts: forPrize ? t("Ring as many golden bells as you can!") : t("Practice round: ring the golden bells"), tap: t("Tap the bell!"), say: t, ornaments: x.ornaments }, false);
    setBusy(false);
    return { completed: res.completed, bells: res.bells, total: res.total, hits: res.hits };
  };
  const titles = Object.fromEntries(PLAYLIST.map((c) => [c.id, c.title]));
  return (
    <>
      <DanceStyles />
      {contest && <ContestCard x={x} titles={titles} onClose={() => setContest(false)} play={playContest} watch={() => { setContest(false); go(); }} />}
      {busy && (
        <div className="xs-bar">
          <div className="flex items-center gap-3 rounded-full border border-[#e8c06a]/60 py-2 pe-2 ps-4 text-sm text-[#fbf2df] shadow-2xl" style={{ background: "linear-gradient(135deg,#1d4a37,#123528)" }}>
            <span className="xmas-note" aria-hidden>♫</span>
            <span className="max-w-[40vw] truncate font-semibold">{t(PLAYLIST[last.current]?.title ?? "")}</span>
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/20" aria-hidden><span className="block h-full bg-[#e8c06a]" style={{ width: `${prog * 100}%` }} /></span>
            {score.total > 0 && <span className="flex items-center gap-1 font-bold text-[#f7dc95]" aria-label={t("Bells you rang")}><span className="text-base" dangerouslySetInnerHTML={{ __html: art("bell") }} />{score.bells}</span>}
            <button onClick={endShow} className="rounded-full bg-[#a32d2d] px-4 py-2 text-sm font-bold text-white">■ {t("Stop the show")}</button>
          </div>
        </div>
      )}
      {choose && here && (
        <div className="fixed inset-0 z-[70] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={t("Choose your Christmas show")}>
          <div className="absolute inset-0 bg-black/55" onClick={() => setChoose(false)} />
          <div className="xd-modal relative max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-3xl text-[#fbf2df] shadow-2xl" style={{ background: "radial-gradient(120% 90% at 50% 0%,#2c5d47 0%,#173d2f 50%,#0c2219 100%)" }}>
            <div className="p-6">
              <p className="text-center text-4xl" aria-hidden dangerouslySetInnerHTML={{ __html: art("sleigh") }} />
              <h2 className="mt-2 text-center font-heading text-2xl font-semibold">{t("Choose your Christmas show")}</h2>
              <p className="mt-1 text-center text-sm text-white/70">{t("The SuperYou tree conducts: the shop dances to your carol, and you ring the golden bells it throws.")}</p>
              <label className="mt-4 block text-xs uppercase tracking-[0.2em] text-[#e8c06a]">{t("Carol")}
                <select value={pickT} onChange={(e) => setPickT(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-white/20 bg-[#123528] px-3 py-2.5 text-sm normal-case tracking-normal text-white outline-none focus:border-[#e8c06a]">
                  <option value={-1}>✨ {t("Surprise me")}</option>
                  {upbeat.map((k) => <option key={k} value={k}>{t(PLAYLIST[k].title)}</option>)}
                </select>
              </label>
              <p className="mt-4 text-xs uppercase tracking-[0.2em] text-[#e8c06a]">{t("How long")}</p>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {(["short", "medium", "full"] as const).map((v) => (
                  <button key={v} onClick={() => setMode(v)} className={`rounded-xl border px-1 py-2 text-xs font-semibold ${mode === v ? "border-[#e8c06a] bg-[#e8c06a]/20 text-[#f7dc95]" : "border-white/15 bg-white/5 text-white/80"}`}>
                    {t(v === "short" ? "Short" : v === "medium" ? "Medium" : "Full carol")}
                    {pickT >= 0 && <span className="block text-xs font-normal opacity-70">{(() => { const n = showSeconds(pickT, v); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; })()}</span>}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-white/70">{t("Short and medium play the carol's biggest part once and end on its last note.")}</p>
              <button onClick={start} className="mt-5 w-full rounded-full bg-[#e8c06a] py-3 font-bold text-[#1b2a22]">{t("Start the show")} ✨</button>
              <button onClick={() => setChoose(false)} className="mt-2 w-full rounded-full py-2 text-sm text-white/70">{t("Not now")}</button>
            </div>
          </div>
        </div>
      )}
      {/* The Christmas button: show, playlist or card, with the sound switch beside it */}
      {!app && !busy && here && tucked && (
        <button onClick={() => tuck(false)} aria-label={t("Show the Christmas button")} title={t("Show the Christmas button")} className="xd-gold fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] start-0 z-[38] flex items-center gap-1 overflow-hidden rounded-e-full py-2 pe-3 ps-2 text-lg shadow-xl md:bottom-20">
          <span aria-hidden>🎄</span><span aria-hidden className="text-xs text-[#1b2a22]">›</span>
        </button>
      )}
      {!app && !busy && here && !tucked && (
        <div ref={menuRef} className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] start-3 z-[38] md:bottom-20 md:start-6">
          {mini && (
            <div className="xd-modal mb-2 w-60 overflow-hidden rounded-2xl border border-[#e8c06a]/40 p-1.5 text-sm text-[#fbf2df] shadow-2xl" style={{ background: "linear-gradient(160deg,#1b4434,#0f2a20)" }} role="menu">
              <div className="flex items-center justify-between ps-3 pe-1 pt-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#e8c06a]/80">{t("Christmas")}</span>
                <span className="flex">
                  <button onClick={() => setMini(false)} aria-label={t("Minimise")} title={t("Minimise")} className="grid h-8 w-8 place-items-center rounded-full text-lg leading-none text-white/70 hover:bg-white/10">–</button>
                  <button onClick={() => tuck(true)} aria-label={t("Hide the Christmas button")} title={t("Hide the Christmas button")} className="grid h-8 w-8 place-items-center rounded-full text-lg leading-none text-white/70 hover:bg-white/10">×</button>
                </span>
              </div>
              {x.contest
                ? <button role="menuitem" onClick={() => { setMini(false); setContest(true); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-start font-semibold text-[#f7dc95] hover:bg-white/10">✨ {t("Show & daily contest")}<span className="ms-auto rounded-full bg-[#a3202c] px-1.5 py-0.5 text-xs font-extrabold uppercase text-white">{t("Win")}</span></button>
                : <button role="menuitem" onClick={() => { setMini(false); go(); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-start font-semibold hover:bg-white/10">✨ {t("Start the show")}</button>}
              {x.music !== "off" && <button role="menuitem" onClick={() => { setMini(false); playlist(); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-start font-semibold hover:bg-white/10">🎶 {t("Play the playlist")}</button>}
              <button role="menuitem" onClick={() => { setMini(false); setCard({ routine: Math.floor(Math.random() * ROUTINES.length) }); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-start font-semibold hover:bg-white/10">💌 {t("Send a Christmas card")}</button>
            </div>
          )}
          {bubble && !mini && (
            <div className="xd-bubble relative mb-3 w-64 rounded-2xl border border-[#e8c06a] p-3 pe-8 text-sm text-[#fbf2df] shadow-2xl" style={{ background: "linear-gradient(160deg,#1f5640,#0f2a20)" }} role="status">
              <button onClick={() => hideBubble(false)} aria-label={t("Close")} className="absolute end-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full text-white/70 hover:bg-white/10">×</button>
              <p className="font-heading text-base font-semibold text-[#f7dc95]">{x.newYear ? `✨ ${t("Happy New Year!")}` : `🎄 ${t("Christmas is here!")}`}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-white/85">{x.contest ? t("Watch the shop dance, ring the golden bells and win a prize every day.") : x.newYear ? t("Thank you for a wonderful season. Watch the shop dance once more, or send a New Year card.") : t("Watch the shop dance to a carol, play our playlist or send a card.")}</p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <button onClick={() => { hideBubble(false); setMini(true); }} className="rounded-full bg-[#e8c06a] px-3 py-1.5 text-xs font-bold text-[#1b2a22]">{t("Open")} ↓</button>
                <button onClick={() => hideBubble(true)} className="text-xs text-white/60 underline">{t("Don't show this again")}</button>
              </div>
              <span aria-hidden className="absolute -bottom-2 start-8 h-4 w-4 rotate-45 border-b border-e border-[#e8c06a]" style={{ background: "#0f2a20" }} />
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className="relative"><button onMouseEnter={() => { if (!mini) setBubble(true); }} onClick={() => { setMini((v) => !v); if (bubble) hideBubble(false); }} aria-expanded={mini} className={`${mini ? "xd-launch" : "xd-glow"} xd-gold relative flex h-12 w-12 items-center justify-center gap-2 overflow-hidden rounded-full text-[15px] font-bold text-[#1b2a22] shadow-xl md:h-auto md:w-auto md:px-5 md:py-3`} aria-label={t("Christmas: show, playlist or card")}>
              <span aria-hidden className="text-xl md:text-lg">{x.newYear ? "✨" : "🎄"}</span><span className="hidden md:inline">{x.newYear ? t("New Year") : t("Christmas")}</span>{x.contest && <span className="hidden rounded-full bg-[#a3202c] px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide text-white md:inline">{t("Win")}</span>}<span aria-hidden className="hidden text-xs opacity-70 md:inline">{mini ? "▾" : "▴"}</span>
            </button>{x.contest && <span aria-hidden className="pointer-events-none absolute -end-2 -top-2 rounded-full border-2 border-white bg-[#a3202c] px-1.5 py-0.5 text-xs font-extrabold uppercase text-white md:hidden">{t("Win")}</span>}</span>
            <MuteButton className="grid h-9 w-9 place-items-center md:h-10 md:w-10 rounded-full border border-[#e8c06a]/60 text-base shadow-xl [background:linear-gradient(135deg,#1d4a37,#123528)]" />
          </div>
        </div>
      )}
      {popup && here && (
        <div className="fixed inset-0 z-[70] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={t("Christmas at SuperYou")}>
          <div className="absolute inset-0 bg-black/55" onClick={closePopup} />
          <div className="xd-modal relative w-full max-w-sm overflow-hidden rounded-3xl text-center text-[#fbf2df] shadow-2xl" style={{ background: "radial-gradient(120% 90% at 50% 0%,#2c5d47 0%,#173d2f 50%,#0c2219 100%)" }}>
            <button onClick={closePopup} aria-label={t("Close")} className="absolute end-3 top-3 grid h-9 w-9 place-items-center rounded-full text-xl text-white/70 hover:bg-white/10">×</button>
            <div className="p-7">
              <div className="text-5xl" aria-hidden>🎄</div>
              <h2 className="mt-3 font-heading text-3xl font-semibold">{t("Christmas at SuperYou")}</h2>
              <p className="mt-2 text-sm text-white/75">{t("Pick one. You can find these again in the Christmas button at the bottom of the page.")}</p>
              <div className="mt-5 grid gap-2">
                <button onClick={go} className="rounded-2xl bg-[#e8c06a] px-4 py-3 text-start font-bold text-[#1b2a22]">✨ {t("Start the show")}<span className="block text-xs font-normal opacity-80">{t("The page dances to a carol, with snow, lights and Santa")}</span></button>
                {x.contest && <button onClick={() => { closePopup(); setContest(true); }} className="rounded-2xl border border-[#e8c06a]/60 px-4 py-3 text-start font-bold text-[#f7dc95] hover:bg-white/5">🏆 {t("Daily bell contest")}<span className="block text-xs font-normal text-white/65">{t("Ring the most bells today and pick a prize from our tree")}</span></button>}
                {x.music !== "off" && <button onClick={() => { closePopup(); playlist(); }} className="rounded-2xl border border-[#e8c06a]/60 px-4 py-3 text-start font-bold text-[#f7dc95] hover:bg-white/5">🎶 {t("Play the playlist")}<span className="block text-xs font-normal text-white/65">{t("30 calm instrumental carols while you shop")}</span></button>}
                <button onClick={() => { closePopup(); setCard({ routine: Math.floor(Math.random() * ROUTINES.length) }); }} className="rounded-2xl border border-[#e8c06a]/60 px-4 py-3 text-start font-bold text-[#f7dc95] hover:bg-white/5">💌 {t("Send a Christmas card")}<span className="block text-xs font-normal text-white/65">{t("A dancing card with your message, by WhatsApp or email")}</span></button>
              </div>
              <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 text-xs text-white/60">
                <input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} className="accent-[#e8c06a]" />{t("Don't show this again")}
              </label>
            </div>
          </div>
        </div>
      )}
      {after !== null && card === null && (
        <div className="xd-modal fixed inset-x-3 bottom-[calc(9rem+env(safe-area-inset-bottom))] z-[61] mx-auto max-w-sm rounded-2xl border border-[#e8c06a]/40 p-4 text-center text-[#fbf2df] shadow-2xl md:bottom-24" style={{ background: "linear-gradient(160deg,#1b4434,#0f2a20)" }}>
          <button onClick={() => setAfter(null)} aria-label={t("Close")} className="absolute end-2 top-2 grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/10">✕</button>
          <p className="text-xs uppercase tracking-[0.25em] text-[#e8c06a]">{t("That was the show")}</p>
          {after.res.total > 0 ? <p className="mt-1 font-heading text-xl font-semibold">{t("You rang")} {after.res.bells} {t("of")} {after.res.total} {t("bells")}{after.res.bells >= after.res.total ? " ★" : ""}</p> : <p className="mt-1 font-heading text-xl font-semibold">{t("Merry Christmas")}</p>}
          {after.res.caught.length > 0 && (
            <div className="mt-3">
              <p className="text-xs text-white/70">{t("On your tree. Tap one to see it")}</p>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                {after.res.caught.slice(0, 6).map((g) => (
                  <Link key={g.href} href={g.href} onClick={() => { trackEvent("xmas_show_cta", { to: "product" }); setAfter(null); }} className="block h-12 w-12 overflow-hidden rounded-full border-2 border-[#e8c06a] bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g.src} alt={g.alt} className="h-full w-full object-cover" />
                  </Link>
                ))}
              </div>
            </div>
          )}
          <div className="mt-3 grid gap-2">
            <Link href="/advent/" onClick={() => { trackEvent("xmas_show_cta", { to: "advent" }); setAfter(null); }} className="rounded-full bg-[#e8c06a] px-4 py-2.5 text-sm font-bold text-[#1b2a22]">{t("Open today's advent door")} →</Link>
            <Link href={x.hunt ? "/christmas/#hunt" : "/christmas/"} onClick={() => { trackEvent("xmas_show_cta", { to: x.hunt ? "hunt" : "christmas" }); setAfter(null); }} className="rounded-full border border-[#e8c06a]/60 px-4 py-2.5 text-sm font-bold text-[#f7dc95]">{x.hunt ? t("Play the gift hunt") : t("Shop Christmas gifts")} →</Link>
            <div className="flex justify-center gap-2">
              <button onClick={() => { trackEvent("xmas_show_cta", { to: "card" }); setCard({ routine: after.routine, carol: after.carol }); }} className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold">💌 {t("Send it as a card")}</button>
              <button onClick={go} className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold">{t("Another show")}</button>
            </div>
          </div>
        </div>
      )}
      {card !== null && <CardComposer routine={card.routine} carol={card.carol} onClose={() => { setCard(null); setAfter(null); }} />}
    </>
  );
}

/** The card someone was sent: tap to open, it dances, then the promo code and a link to shop. */
export function CardView({ to, from, msg, d, c, promo }: { to: string; from: string; msg: number; d: number; c?: string; promo: XmasPublic["card"] }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"closed" | "dancing" | "done">("closed");
  const open = async () => {
    setState("dancing");
    const tr = c && UPBEAT.includes(c) ? PLAYLIST.findIndex((p0) => p0.id === c) : -1;
    trackEvent("xmas_card_opened", { carol: c ?? "classic" });
    // cards made after a show play that show, to the sender's carol; older links keep the short dance
    if (tr >= 0) { const calm = false; await show(tr, "short", calm ? CALM_PARTS : { ...autoParts(tr), shatter: false }, { title: t(PLAYLIST[tr].title), merry: to ? `${t("Merry Christmas")}, ${to}` : t("Merry Christmas"), tap: t("Tap the bell!"), say: t }, calm); }
    else { await new Promise((r) => setTimeout(r, 50)); await dance(d, ref.current); }
    setState("done");
  };
  return (
    <div className="container-x py-8 md:py-12">
      <DanceStyles />
      <div ref={ref} className="relative mx-auto max-w-lg overflow-hidden rounded-[2rem] border border-[#e8c06a]/40 text-center text-[#fbf2df] shadow-2xl" style={{ background: "radial-gradient(120% 80% at 50% 0%,#2c5d47 0%,#173d2f 50%,#0c2219 100%)" }}>
        <div data-dance="sec" className="px-6 pb-8 pt-10">
          <p data-dance="head" className="text-xs uppercase tracking-[0.4em] text-[#e8c06a]">{t("A Christmas card")}</p>
          <h1 data-dance="head" className="mt-3 font-heading text-4xl font-semibold md:text-5xl">{t("Merry Christmas")}{to ? `, ${to}` : ""}!</h1>
          <div className="mt-6 flex items-end justify-center gap-3" aria-hidden>
            <span data-dance="card" className="inline-block text-5xl" dangerouslySetInnerHTML={{ __html: art("gift") }} />
            <span data-dance="card" className="inline-block text-7xl" dangerouslySetInnerHTML={{ __html: art("tree") }} />
            <span data-dance="card" className="inline-block text-5xl" dangerouslySetInnerHTML={{ __html: art("gift") }} />
          </div>
          <p data-dance="card" className="mx-auto mt-6 max-w-sm font-heading text-xl italic text-[#f7dc95]">{t(MSGS[msg] ?? MSGS[0])}</p>
          {from && <p data-dance="card" className="mt-3 text-white/80">— {from}</p>}
          <div className="mt-6 flex justify-center gap-2" aria-hidden>
            {["bell", "star", "snowflake", "candle", "bell"].map((e, k) => <span key={k} data-dance="card" className="inline-block text-2xl" dangerouslySetInnerHTML={{ __html: art(e) }} />)}
          </div>
        </div>
        {state === "closed" && (
          <button onClick={open} className="absolute inset-0 grid place-items-center bg-[#0c2219]/70 backdrop-blur-[2px]">
            <span className="xd-launch rounded-full bg-[#e8c06a] px-7 py-4 text-lg font-bold text-[#1b2a22] shadow-xl">▶ {t("Tap to open your card")}</span>
          </button>
        )}
      </div>
      {state !== "closed" && (
        <div className="xd-modal mx-auto mt-6 max-w-lg text-center">
          {promo ? (
            <div className="rounded-2xl border border-[#a3202c]/20 bg-[#fbf3ee] p-5">
              <p className="text-xs uppercase tracking-[0.3em] text-[#a3202c]">{t("A gift from SuperYou")}</p>
              {promo.reward === "samples"
                ? <p className="mt-1 font-heading text-2xl font-semibold text-ink">{t("A free Christmas sample with every product you buy, with code")} <span className="font-mono tracking-widest">{promo.code}</span></p>
                : <p className="mt-1 font-heading text-2xl font-semibold text-ink">{t("Up to")} {promo.percent}% {t("extra off with code")} <span className="font-mono tracking-widest">{promo.code}</span></p>}
              <p className="mt-1 text-xs text-muted">{promo.minSubtotal ? `${t("On orders over")} $${promo.minSubtotal}. ` : ""}{promo.endsAt ? `${t("Until")} ${new Date(`${promo.endsAt}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}. ` : ""}{promo.reward === "samples" ? t("Buy 3 products, get 3 samples. One code per order.") : t("Discounts stop at our minimum prices, so some items get less. One code per order.")} <Link href="/christmas/terms/" className="underline underline-offset-2">{t("Terms and conditions apply")}</Link></p>
              <Link href={`/christmas/?code=${promo.code}&utm_source=xmas-card&utm_medium=card`} className="mt-4 inline-block rounded-full bg-[#a3202c] px-6 py-3 text-sm font-bold text-white">{t("Shop Christmas gifts")} →</Link>
            </div>
          ) : (
            <Link href="/shop/?utm_source=xmas-card" className="inline-block rounded-full bg-ink px-6 py-3 text-sm font-bold text-white">{t("Visit SuperYou")} →</Link>
          )}
          <div className="mt-4 flex flex-wrap justify-center gap-3 text-sm">
            {state === "done" && <button onClick={open} className="rounded-full border border-ink/20 px-4 py-2 font-semibold">{t("Play it again")} 🎶</button>}
            <Link href="/?dance=1" className="rounded-full border border-ink/20 px-4 py-2 font-semibold">💌 {t("Make your own card")}</Link>
          </div>
        </div>
      )}
    </div>
  );
}
