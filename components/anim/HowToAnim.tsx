"use client";

import type { CSSProperties, ReactNode } from "react";
import { ExerciseAnim } from "./ExerciseAnim";

// Small looping illustrations of how to use each product in a routine (our own drawings, CSS animations).
// Keys come from howToAnim() in lib/plan-types: cleanser, toner, serum, eye, moisturiser, spf, night, mask,
// shake, creatine, preworkout, electrolytes, casein, bar, aminos, capsule.

const INK = "#2e2229", BRAND = "#a94468", SKIN = "#f6e3d6", SOFT = "#f3dce4", WATER = "#cfe6f5", POWDER = "#efe2c4";

const CSS = `
@keyframes ht-pulse{0%,100%{transform:scale(.6);opacity:.35}50%{transform:scale(1.15);opacity:1}}
@keyframes ht-spin{to{transform:rotate(360deg)}}
@keyframes ht-swipe{0%,15%{transform:translate(0,0)}55%,70%{transform:translate(16px,-6px)}100%{transform:translate(0,0)}}
@keyframes ht-drop{0%{transform:translateY(0);opacity:0}10%{opacity:1}70%{transform:translateY(20px);opacity:1}85%,100%{transform:translateY(22px);opacity:0}}
@keyframes ht-tap{0%,100%{transform:scale(0);opacity:0}20%,45%{transform:scale(1);opacity:1}70%{transform:scale(.4);opacity:0}}
@keyframes ht-dot{0%,10%{transform:scale(0);opacity:0}30%{transform:scale(1);opacity:1}75%{transform:scale(2.6);opacity:.15}100%{transform:scale(2.6);opacity:0}}
@keyframes ht-grow{0%,10%{transform:scaleY(0)}55%,100%{transform:scaleY(1)}}
@keyframes ht-twinkle{0%,100%{opacity:.2}50%{opacity:1}}
@keyframes ht-fade{0%,10%{opacity:0}40%,75%{opacity:.55}100%{opacity:0}}
@keyframes ht-wiggle{0%,45%{transform:rotate(0)}52%{transform:rotate(-14deg)}60%{transform:rotate(14deg)}68%{transform:rotate(-14deg)}76%{transform:rotate(14deg)}84%,100%{transform:rotate(0)}}
@keyframes ht-tilt{0%,10%{transform:rotate(0)}30%,45%{transform:rotate(-55deg)}60%,100%{transform:rotate(0)}}
@keyframes ht-fall{0%,25%{transform:translateY(0);opacity:0}30%{opacity:1}55%{transform:translateY(24px);opacity:1}62%,100%{transform:translateY(26px);opacity:0}}
@keyframes ht-rise{0%{transform:translateY(0);opacity:0}20%{opacity:1}100%{transform:translateY(-26px);opacity:0}}
@keyframes ht-bite{0%,30%{transform:scale(0)}45%,85%{transform:scale(1)}100%{transform:scale(0)}}
@keyframes ht-sip{0%,20%{transform:rotate(0)}40%,65%{transform:rotate(-38deg)}85%,100%{transform:rotate(0)}}
@media (prefers-reduced-motion:reduce){.ht *{animation:none!important}}
`;

const box: CSSProperties = { transformBox: "fill-box", transformOrigin: "center" };
const a = (name: string, dur = 3, delay = 0, extra: CSSProperties = {}): CSSProperties => ({ ...box, animation: `${name} ${dur}s ease-in-out ${delay}s infinite`, ...extra });

const Face = ({ children }: { children?: ReactNode }) => (
  <>
    <ellipse cx="50" cy="54" rx="25" ry="31" fill={SKIN} stroke={INK} strokeWidth="2" />
    <path d="M38 46 q4 -3 8 0 M54 46 q4 -3 8 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    <path d="M50 52 l-2 8 h4" fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M43 70 q7 5 14 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    {children}
  </>
);
const Shaker = ({ x = 42, y = 40 }: { x?: number; y?: number }) => (
  <g>
    <rect x={x} y={y} width="22" height="44" rx="4" fill="#fff" stroke={INK} strokeWidth="2" />
    <rect x={x + 2} y={y + 22} width="18" height="20" rx="2" fill={POWDER} />
    <rect x={x - 1} y={y - 8} width="24" height="9" rx="3" fill={BRAND} />
    <rect x={x + 8} y={y - 13} width="6" height="5" rx="1.5" fill={INK} />
  </g>
);
const Glass = ({ x = 40, y = 46, h = 38 }: { x?: number; y?: number; h?: number }) => (
  <g>
    <path d={`M${x} ${y} h26 l-3 ${h} h-20 z`} fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    <path d={`M${x + 1.5} ${y + 10} h23 l-2.3 ${h - 11} h-18.4 z`} fill={WATER} />
  </g>
);
const Scoop = () => (
  <g>
    <path d="M18 22 h16 v9 a8 8 0 0 1 -16 0 z" fill="#fff" stroke={INK} strokeWidth="2" />
    <line x1="34" y1="24" x2="44" y2="18" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    <ellipse cx="26" cy="22" rx="8" ry="2.5" fill={POWDER} />
  </g>
);
const Moon = ({ x = 78, y = 18 }: { x?: number; y?: number }) => (
  <path d={`M${x} ${y - 9} a10 10 0 1 0 8 16 a8 8 0 1 1 -8 -16 z`} fill="#f5c84c" />
);

const SCENES: Record<string, () => ReactNode> = {
  cleanser: () => (
    <Face>
      {[[37, 62], [63, 62], [50, 36]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill="#fff" stroke={WATER} strokeWidth="1.5" style={a("ht-pulse", 1.6, i * 0.4)} />)}
      <g style={{ ...box, transformOrigin: "37px 62px", transformBox: "view-box", animation: "ht-spin 1.4s linear infinite" }}><circle cx="37" cy="56" r="3" fill={BRAND} /></g>
      <g style={{ ...box, transformOrigin: "63px 62px", transformBox: "view-box", animation: "ht-spin 1.4s linear infinite reverse" }}><circle cx="63" cy="56" r="3" fill={BRAND} /></g>
    </Face>
  ),
  toner: () => (
    <Face>
      <g style={a("ht-swipe", 2.6)}><rect x="28" y="56" width="16" height="12" rx="5" fill="#fff" stroke={INK} strokeWidth="1.6" /><circle cx="33" cy="61" r="1" fill={WATER} /><circle cx="38" cy="63" r="1" fill={WATER} /></g>
    </Face>
  ),
  serum: () => (
    <Face>
      <rect x="57" y="2" width="10" height="9" rx="4" fill={BRAND} /><rect x="60" y="10" width="4" height="16" rx="1.5" fill="#fff" stroke={INK} strokeWidth="1.4" />
      {[0, 1, 2].map((i) => <circle key={i} cx="62" cy="30" r="2.6" fill="#e9a94b" style={a("ht-drop", 3, i)} />)}
      {[[40, 60], [60, 60], [50, 38]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.5" fill="#e9a94b" style={a("ht-tap", 3, 1.2 + i * 0.5)} />)}
    </Face>
  ),
  eye: () => (
    <>
      <path d="M14 50 q36 -34 72 0 q-36 30 -72 0 z" fill="#fff" stroke={INK} strokeWidth="2.2" />
      <circle cx="50" cy="48" r="11" fill="#7a5545" /><circle cx="50" cy="48" r="5" fill={INK} />
      <path d="M22 64 q28 18 56 0" fill="none" stroke={SOFT} strokeWidth="6" strokeLinecap="round" />
      {[[28, 67], [50, 73], [72, 67]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill={BRAND} style={a("ht-tap", 2.4, i * 0.6)} />)}
    </>
  ),
  moisturiser: () => (
    <Face>
      {[[50, 33], [36, 60], [64, 60], [50, 58], [50, 78]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.6" fill="#fff" stroke={INK} strokeWidth=".8" style={a("ht-dot", 3.2, i * 0.25)} />)}
    </Face>
  ),
  spf: () => (
    <>
      <g style={a("ht-spin", 8, 0, { animationTimingFunction: "linear" })}><circle cx="76" cy="22" r="9" fill="#f5c84c" />{Array.from({ length: 8 }).map((_, i) => <line key={i} x1="76" y1="7" x2="76" y2="2" stroke="#f5c84c" strokeWidth="3" strokeLinecap="round" transform={`rotate(${i * 45} 76 22)`} />)}</g>
      <rect x="18" y="38" width="15" height="52" rx="7.5" fill={SKIN} stroke={INK} strokeWidth="2" /><rect x="36" y="34" width="15" height="56" rx="7.5" fill={SKIN} stroke={INK} strokeWidth="2" />
      <rect x="21.5" y="42" width="8" height="40" rx="4" fill="#fff" style={{ transformBox: "fill-box", transformOrigin: "bottom", animation: "ht-grow 3s ease-in-out infinite" }} />
      <rect x="39.5" y="38" width="8" height="44" rx="4" fill="#fff" style={{ transformBox: "fill-box", transformOrigin: "bottom", animation: "ht-grow 3s ease-in-out .3s infinite" }} />
      <text x="62" y="70" fontSize="11" fontWeight="700" fill={INK}>×2</text>
    </>
  ),
  night: () => (
    <Face>
      <Moon />
      {[[14, 14], [24, 30], [88, 40]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.8" fill="#f5c84c" style={a("ht-twinkle", 2, i * 0.5)} />)}
      {[[40, 58], [60, 58]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.4" fill="#fff" stroke={INK} strokeWidth=".8" style={a("ht-dot", 3, i * 0.4)} />)}
    </Face>
  ),
  mask: () => (
    <Face>
      <ellipse cx="50" cy="56" rx="22" ry="24" fill={BRAND} style={a("ht-fade", 4)} />
      <circle cx="82" cy="18" r="9" fill="#fff" stroke={INK} strokeWidth="2" /><line x1="82" y1="18" x2="82" y2="12" stroke={INK} strokeWidth="2" strokeLinecap="round" style={{ transformBox: "view-box", transformOrigin: "82px 18px", animation: "ht-spin 4s linear infinite" }} />
    </Face>
  ),
  shake: () => (
    <>
      <g style={{ transformBox: "view-box", transformOrigin: "34px 24px", animation: "ht-tilt 3s ease-in-out infinite" }}><Scoop /></g>
      {[0, 1, 2].map((i) => <circle key={i} cx={50 + i * 3} cy="30" r="1.8" fill={POWDER} stroke="#c9b27e" strokeWidth=".5" style={a("ht-fall", 3, i * 0.08)} />)}
      <g style={{ transformBox: "view-box", transformOrigin: "53px 84px", animation: "ht-wiggle 3s ease-in-out infinite" }}><Shaker x={42} y={44} /></g>
    </>
  ),
  creatine: () => (
    <>
      <g style={{ transformBox: "view-box", transformOrigin: "34px 24px", animation: "ht-tilt 3s ease-in-out infinite" }}><Scoop /></g>
      {[0, 1].map((i) => <circle key={i} cx={51 + i * 3} cy="30" r="1.6" fill="#fff" stroke="#bbb" strokeWidth=".5" style={a("ht-fall", 3, i * 0.1)} />)}
      <Glass x={40} y={46} />
      <g style={{ transformBox: "view-box", transformOrigin: "53px 70px", animation: "ht-spin 1.6s linear infinite" }}><line x1="53" y1="70" x2="60" y2="62" stroke={INK} strokeWidth="2" strokeLinecap="round" /></g>
      <text x="70" y="92" fontSize="9" fontWeight="700" fill={INK}>3–5 g</text>
    </>
  ),
  preworkout: () => (
    <>
      <Shaker x={18} y={44} />
      <circle cx="70" cy="44" r="18" fill="#fff" stroke={INK} strokeWidth="2.2" />
      <line x1="70" y1="44" x2="70" y2="31" stroke={BRAND} strokeWidth="2.6" strokeLinecap="round" style={{ transformBox: "view-box", transformOrigin: "70px 44px", animation: "ht-spin 3s linear infinite" }} />
      <text x="56" y="80" fontSize="9" fontWeight="700" fill={INK}>20–30 min</text>
    </>
  ),
  electrolytes: () => (
    <>
      <rect x="36" y="30" width="28" height="58" rx="8" fill="#fff" stroke={INK} strokeWidth="2" /><rect x="38" y="42" width="24" height="44" rx="6" fill={WATER} /><rect x="42" y="22" width="16" height="9" rx="2" fill={BRAND} />
      <circle cx="50" cy="12" r="5" fill="#fff" stroke={INK} strokeWidth="1.5" style={a("ht-fall", 3)} />
      {[0, 1, 2, 3].map((i) => <circle key={i} cx={44 + i * 4} cy="82" r="1.6" fill="#fff" style={a("ht-rise", 1.8, i * 0.4)} />)}
    </>
  ),
  casein: () => (
    <>
      <Moon x={74} y={20} />
      {[[16, 16], [30, 10]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.8" fill="#f5c84c" style={a("ht-twinkle", 2, i * 0.6)} />)}
      <g style={{ transformBox: "view-box", transformOrigin: "50px 88px", animation: "ht-wiggle 3s ease-in-out infinite" }}><Shaker x={39} y={44} /></g>
    </>
  ),
  bar: () => (
    <>
      <rect x="14" y="40" width="72" height="22" rx="5" fill="#8a5a3c" stroke={INK} strokeWidth="2" />
      <rect x="22" y="44" width="34" height="14" rx="3" fill={BRAND} /><text x="25" y="54" fontSize="8" fontWeight="700" fill="#fff">PROTEIN</text>
      <circle cx="86" cy="51" r="12" fill="#faf6f7" style={{ transformBox: "fill-box", transformOrigin: "center", animation: "ht-bite 3s ease-in-out infinite" }} />
    </>
  ),
  aminos: () => (
    <g style={{ transformBox: "view-box", transformOrigin: "50px 88px", animation: "ht-sip 3s ease-in-out infinite" }}>
      <rect x="36" y="30" width="28" height="58" rx="8" fill="#fff" stroke={INK} strokeWidth="2" /><rect x="38" y="46" width="24" height="40" rx="6" fill="#f4b5c8" /><rect x="42" y="22" width="16" height="9" rx="2" fill={BRAND} />
    </g>
  ),
  capsule: () => (
    <>
      <g style={a("ht-fall", 3)}><rect x="44" y="12" width="9" height="20" rx="4.5" fill={BRAND} /><rect x="44" y="22" width="9" height="10" rx="4.5" fill="#fff" stroke={BRAND} strokeWidth="1" /></g>
      <Glass x={36} y={50} h={36} />
    </>
  ),
};

/** Looping how-to-use illustration for a routine step or supplement. `use` is a key such as "serum" (or "use:serum"). */
export function HowToAnim({ use, size = 64, className = "", label }: { use?: string; size?: number; className?: string; label?: string }) {
  const key = use?.replace(/^use:/, "");
  const scene = key ? SCENES[key] : undefined;
  if (!scene) return null;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={label ? `How to use: ${label}` : "How to use"} className={`ht shrink-0 rounded-xl bg-[#faf6f7] ${className}`}>
      <style>{CSS}</style>
      {scene()}
    </svg>
  );
}

/** Either animation, from a plan item's anim key (ex:… or use:…). */
export function PlanAnim({ anim, size, className, label }: { anim?: string; size?: number; className?: string; label?: string }) {
  if (!anim) return null;
  if (anim.startsWith("ex:")) return <ExerciseAnim move={anim} size={size} className={className} label={label} />;
  return <HowToAnim use={anim} size={size} className={className} label={label} />;
}
