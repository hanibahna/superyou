"use client";

import { useEffect, useRef } from "react";
import { MOVES, frameSvg } from "@/lib/exercise-poses";

// One shared clock for every figure on the page; each figure only draws while it is on screen.
const subs = new Set<(now: number) => void>();
let raf = 0;
function loop(now: number) { subs.forEach((f) => f(now)); raf = subs.size ? requestAnimationFrame(loop) : 0; }
function subscribe(f: (now: number) => void) { subs.add(f); if (!raf) raf = requestAnimationFrame(loop); return () => { subs.delete(f); }; }

/** Animated stick figure showing how an exercise moves. `move` is a key such as "squat" (or "ex:squat"). */
export function ExerciseAnim({ move, size = 64, className = "", label }: { move?: string; size?: number; className?: string; label?: string }) {
  const key = move?.replace(/^ex:/, "");
  const m = key ? MOVES[key] : undefined;
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !m) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.innerHTML = frameSvg(m, still ? 0.5 : 0);
    if (still) return;
    let on = false, off: (() => void) | null = null, last = 0;
    const period = (m.period ?? 2.4) * 1000;
    const draw = (now: number) => { if (now - last < 33) return; last = now; el.innerHTML = frameSvg(m, (now % period) / period); };
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !on) { on = true; off = subscribe(draw); }
      else if (!e.isIntersecting && on) { on = false; off?.(); }
    });
    io.observe(el);
    return () => { io.disconnect(); off?.(); };
  }, [m]);
  if (!m) return null;
  return <svg ref={ref} viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={label ? `${label}: how it moves` : "How it moves"} className={`shrink-0 rounded-xl bg-[#faf6f7] ${className}`} />;
}
