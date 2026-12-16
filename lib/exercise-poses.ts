// Stick-figure exercise animations (our own drawings): each exercise is two poses, A and B, and the figure moves
// between them. Angles are in degrees measured from straight down: 0 = down, 90 = forward (right), 180 = up,
// 270 = back (left). Side view unless `front` is set (then left and right limbs mirror each other).

export type Pose = {
  torso: number; ua: number; fa: number; th: number; sh: number;
  /** Far-side limbs (drawn lighter); default to the near side. */
  ua2?: number; fa2?: number; th2?: number; sh2?: number;
  /** Foot angle (90 = toes forward). */
  ft?: number; ft2?: number;
  /** Where the figure is fixed: the near ankle, the hip, or the hands. */
  anchor?: "feet" | "hip" | "hands";
  ax?: number; ay?: number;
};
export type Prop = "barbell" | "dumbbell" | "bench" | "pullbar" | "cableLow" | "cableHigh" | "bike" | "mat" | "floorSpeed";
export type Move = { a: Pose; b: Pose; period?: number; props?: Prop[]; front?: boolean; hold?: boolean; label?: string };

export const GROUND = 92;
const L = { torso: 26, ua: 13, fa: 12, th: 16.5, sh: 16.5, foot: 5, neck: 3.5, head: 5.5 };

const stand: Pose = { torso: 180, ua: 8, fa: 4, th: 0, sh: 0, anchor: "feet", ax: 50, ay: GROUND };

export const MOVES: Record<string, Move> = {
  squat: { a: { ...stand, ua: 90, fa: 90 }, b: { ...stand, torso: 148, th: 98, sh: -32, ua: 88, fa: 88 }, props: [] },
  deadlift: { a: { ...stand, ax: 48 }, b: { ...stand, ax: 48, torso: 100, th: 12, sh: -12 }, props: ["barbell"] },
  press: {
    a: { torso: 90, ua: 180, fa: 180, th: 250, sh: 0, ft: 270, anchor: "hip", ax: 32, ay: 68 },
    b: { torso: 90, ua: 330, fa: 175, th: 250, sh: 0, ft: 270, anchor: "hip", ax: 32, ay: 68 },
    props: ["bench", "barbell"],
  },
  ohp: { a: { ...stand, ua: 25, fa: 170 }, b: { ...stand, ua: 178, fa: 180 }, props: ["barbell"] },
  pulldown: {
    a: { torso: 180, ua: 180, fa: 180, th: 8, sh: 352, ft: 20, anchor: "hands", ax: 52, ay: 9 },
    b: { torso: 178, ua: 18, fa: 172, th: 10, sh: 350, ft: 20, anchor: "hands", ax: 52, ay: 9 },
    props: ["pullbar"],
  },
  row: { a: { ...stand, torso: 112, th: 18, sh: -18, ua: 0, fa: 0 }, b: { ...stand, torso: 112, th: 18, sh: -18, ua: 285, fa: 0 }, props: ["dumbbell"] },
  cablerow: {
    a: { torso: 175, ua: 88, fa: 90, th: 88, sh: 92, anchor: "hip", ax: 28, ay: 84 },
    b: { torso: 185, ua: 305, fa: 78, th: 88, sh: 92, anchor: "hip", ax: 28, ay: 84 },
    props: ["cableLow", "mat"],
  },
  bridge: {
    a: { torso: 278, ua: 272, fa: 270, th: 118, sh: 12, anchor: "feet", ax: 66, ay: GROUND },
    b: { torso: 296, ua: 280, fa: 272, th: 90, sh: 22, anchor: "feet", ax: 66, ay: GROUND },
    props: ["mat"],
  },
  lunge: {
    a: { ...stand, ax: 58, th2: 352, sh2: 352 },
    b: { ...stand, ax: 58, th: 90, sh: 0, th2: 335, sh2: 285, ft2: 0 },
    props: ["dumbbell"],
  },
  legcurl: {
    a: { torso: 270, ua: 270, fa: 270, th: 92, sh: 92, ft: 180, anchor: "hip", ax: 46, ay: 66 },
    b: { torso: 270, ua: 270, fa: 270, th: 92, sh: 205, ft: 180, anchor: "hip", ax: 46, ay: 66 },
    props: ["bench"],
  },
  calf: { a: { ...stand }, b: { ...stand, ay: GROUND - 5, ft: 140 }, props: ["dumbbell"] },
  kneeraise: {
    a: { torso: 180, ua: 180, fa: 180, th: 4, sh: 0, ft: 20, anchor: "hands", ax: 50, ay: 9 },
    b: { torso: 180, ua: 180, fa: 180, th: 100, sh: 5, ft: 60, anchor: "hands", ax: 50, ay: 9 },
    props: ["pullbar"],
  },
  lateral: { a: { ...stand, ua: 12, fa: 12, th: 4, sh: 4 }, b: { ...stand, ua: 88, fa: 90, th: 4, sh: 4 }, front: true, props: ["dumbbell"] },
  curl: { a: { ...stand, ua: 10, fa: 6 }, b: { ...stand, ua: 10, fa: 150 }, props: ["dumbbell"] },
  pushdown: { a: { ...stand, torso: 172, ua: 8, fa: 150 }, b: { ...stand, torso: 172, ua: 8, fa: 2 }, props: ["cableHigh"] },
  jack: { a: { ...stand, ua: 10, fa: 10, th: 3, sh: 3 }, b: { ...stand, ua: 155, fa: 165, th: 18, sh: 18 }, front: true, period: 1.1 },
  stretch: { a: { ...stand, ua: 160, fa: 165 }, b: { ...stand, torso: 95, ua: 355, fa: 0, th: 2, sh: 358 }, period: 3.6 },
  run: {
    a: { torso: 172, ua: 320, fa: 60, ua2: 40, fa2: 110, th: 30, sh: 345, th2: 335, sh2: 280, ft: 90, ft2: 20, anchor: "hip", ax: 50, ay: 52 } ,
    b: { torso: 172, ua: 40, fa: 110, ua2: 320, fa2: 60, th: 335, sh: 280, th2: 30, sh2: 345, ft: 20, ft2: 90, anchor: "hip", ax: 50, ay: 50 } ,
    period: 0.75, props: ["floorSpeed"],
  },
  bike: {
    a: { torso: 135, ua: 110, fa: 95, th: 70, sh: 345, th2: 125, sh2: 40, anchor: "hip", ax: 40, ay: 56 },
    b: { torso: 135, ua: 110, fa: 95, th: 125, sh: 40, th2: 70, sh2: 345, anchor: "hip", ax: 40, ay: 56 },
    period: 0.9, props: ["bike"],
  },
  plank: {
    a: { torso: 253, ua: 0, fa: 270, th: 73, sh: 73, ft: 160, anchor: "feet", ax: 84, ay: GROUND },
    b: { torso: 255, ua: 0, fa: 270, th: 74, sh: 74, ft: 160, anchor: "feet", ax: 84, ay: GROUND },
    hold: true, period: 3, props: ["mat"],
  },
};

type V = [number, number];
const dir = (a: number): V => [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)];
const add = (p: V, a: number, len: number): V => { const d = dir(a); return [p[0] + d[0] * len, p[1] + d[1] * len]; };
const sub = (p: V, a: number, len: number): V => add(p, a, -len);
const lerp = (x: number, y: number, t: number) => x + (y - x) * t;
// Shortest way round for angles.
const lerpA = (x: number, y: number, t: number) => { let d = ((y - x + 540) % 360) - 180; return x + d * t; };

export type Frame = {
  head: V; neck: V; shoulder: V; hip: V;
  near: { elbow: V; hand: V; knee: V; ankle: V; toe: V };
  far: { elbow: V; hand: V; knee: V; ankle: V; toe: V; shoulder: V; hip: V };
};

type P2 = Pose;

export function poseAt(m: Move, t: number): P2 {
  // t in [0, 1): out and back with an ease in and out.
  const k = m.hold ? 0.5 - 0.5 * Math.cos(t * 2 * Math.PI) : 0.5 - 0.5 * Math.cos(t * 2 * Math.PI);
  const a = m.a as P2, b = m.b as P2;
  const keys = ["torso", "ua", "fa", "th", "sh", "ua2", "fa2", "th2", "sh2", "ft", "ft2"] as const;
  const out: P2 = { ...a };
  for (const key of keys) {
    const x = a[key] ?? (key.endsWith("2") ? a[key.slice(0, -1) as "ua"] : key === "ft" ? 90 : undefined);
    const y = b[key] ?? (key.endsWith("2") ? b[key.slice(0, -1) as "ua"] : key === "ft" ? 90 : undefined);
    if (x !== undefined && y !== undefined) (out as unknown as Record<string, number>)[key] = lerpA(x, y, k);
  }
  out.ax = lerp(a.ax ?? 50, b.ax ?? 50, k);
  out.ay = lerp(a.ay ?? GROUND, b.ay ?? GROUND, k);
  return out;
}

export function solve(p: P2, front = false): Frame {
  const anchor = p.anchor ?? "feet";
  const at: V = [p.ax ?? 50, p.ay ?? GROUND];
  let hip: V, shoulder: V;
  if (anchor === "feet") {
    const knee = sub(at, p.sh, L.sh);
    hip = sub(knee, p.th, L.th);
    shoulder = add(hip, p.torso, L.torso);
  } else if (anchor === "hands") {
    const elbow = sub(at, p.fa, L.fa);
    shoulder = sub(elbow, p.ua, L.ua);
    hip = sub(shoulder, p.torso, L.torso);
  } else {
    hip = at;
    shoulder = add(hip, p.torso, L.torso);
  }
  const neck = add(shoulder, p.torso, L.neck);
  const head = add(neck, p.torso, L.head);
  const limb = (sh: V, hp: V, ua: number, fa: number, th: number, shin: number, ft: number) => {
    const elbow = add(sh, ua, L.ua), hand = add(elbow, fa, L.fa);
    const knee = add(hp, th, L.th), ankle = add(knee, shin, L.sh), toe = add(ankle, ft, L.foot);
    return { elbow, hand, knee, ankle, toe };
  };
  if (front) {
    // Front view: shoulders and hips spread left and right, limbs mirrored.
    const sL: V = [shoulder[0] - 7, shoulder[1]], sR: V = [shoulder[0] + 7, shoulder[1]];
    const hL: V = [hip[0] - 4, hip[1]], hR: V = [hip[0] + 4, hip[1]];
    const near = limb(sR, hR, p.ua, p.fa, p.th, p.sh, 90);
    const far = limb(sL, hL, -p.ua, -p.fa, -p.th, -p.sh, 270);
    return { head, neck, shoulder: sR, hip: hR, near, far: { ...far, shoulder: sL, hip: hL } };
  }
  const near = limb(shoulder, hip, p.ua, p.fa, p.th, p.sh, p.ft ?? 90);
  const far = limb(shoulder, hip, p.ua2 ?? p.ua, p.fa2 ?? p.fa, p.th2 ?? p.th, p.sh2 ?? p.sh, p.ft2 ?? p.ft ?? 90);
  return { head, neck, shoulder, hip, near, far: { ...far, shoulder, hip } };
}

const f = (v: V) => `${v[0].toFixed(1)} ${v[1].toFixed(1)}`;
/** SVG path data for the body (near side), the far limbs, and the head centre. */
export function paths(fr: Frame, front = false) {
  const n = fr.near, r = fr.far;
  const body = front
    ? `M${f(fr.neck)} L${f([(fr.hip[0] + r.hip[0]) / 2, fr.hip[1]])} M${f(r.shoulder)} L${f(fr.shoulder)} M${f(r.hip)} L${f(fr.hip)}`
    : `M${f(fr.neck)} L${f(fr.hip)}`;
  const nearL = `M${f(fr.shoulder)} L${f(n.elbow)} L${f(n.hand)} M${f(fr.hip)} L${f(n.knee)} L${f(n.ankle)} L${f(n.toe)}`;
  const farL = `M${f(r.shoulder)} L${f(r.elbow)} L${f(r.hand)} M${f(r.hip)} L${f(r.knee)} L${f(r.ankle)} L${f(r.toe)}`;
  return { body, near: nearL, far: farL, head: fr.head, hands: [n.hand, r.hand] as V[], hip: fr.hip, shoulder: fr.shoulder };
}

const INK = "#2e2229", BRAND = "#a94468", SOFT = "#e9dfe3";
/** The whole frame as SVG markup (viewBox 0 0 100 100). */
export function frameSvg(m: Move, t: number): string {
  const p = poseAt(m, t);
  const fr = solve(p, m.front);
  const d = paths(fr, m.front);
  const props = m.props ?? [];
  const out: string[] = [];
  // Floor, and moving lines under a runner.
  out.push(`<line x1="6" y1="${GROUND + 1.5}" x2="94" y2="${GROUND + 1.5}" stroke="${SOFT}" stroke-width="2" stroke-linecap="round"/>`);
  if (props.includes("floorSpeed")) {
    const off = (t * 40) % 20;
    for (let x = 100 - off; x > 0; x -= 20) out.push(`<line x1="${x.toFixed(1)}" y1="${GROUND + 1.5}" x2="${(x - 8).toFixed(1)}" y2="${GROUND + 1.5}" stroke="${INK}" stroke-opacity=".25" stroke-width="2" stroke-linecap="round"/>`);
  }
  if (props.includes("mat")) out.push(`<rect x="10" y="${GROUND - 1}" width="80" height="3" rx="1.5" fill="${BRAND}" fill-opacity=".25"/>`);
  if (props.includes("bench")) {
    const y = (m.a.ay ?? 68) + 4;
    out.push(`<rect x="22" y="${y}" width="56" height="5" rx="2" fill="${SOFT}"/><line x1="30" y1="${y + 5}" x2="30" y2="${GROUND}" stroke="${SOFT}" stroke-width="3"/><line x1="70" y1="${y + 5}" x2="70" y2="${GROUND}" stroke="${SOFT}" stroke-width="3"/>`);
  }
  if (props.includes("pullbar")) out.push(`<line x1="20" y1="8" x2="84" y2="8" stroke="${SOFT}" stroke-width="3" stroke-linecap="round"/>`);
  if (props.includes("bike")) {
    out.push(`<circle cx="28" cy="80" r="11" fill="none" stroke="${SOFT}" stroke-width="2.5"/><circle cx="78" cy="80" r="11" fill="none" stroke="${SOFT}" stroke-width="2.5"/><path d="M28 80 L44 80 L60 52 L40 57 L44 80 M60 52 L78 80 M60 52 L66 45" fill="none" stroke="${SOFT}" stroke-width="2.5" stroke-linejoin="round"/>`);
  }
  const [h1] = d.hands;
  if (props.includes("cableLow")) out.push(`<line x1="${h1[0].toFixed(1)}" y1="${h1[1].toFixed(1)}" x2="94" y2="80" stroke="${INK}" stroke-opacity=".35" stroke-width="1"/><rect x="92" y="60" width="4" height="32" fill="${SOFT}"/>`);
  if (props.includes("cableHigh")) out.push(`<line x1="${h1[0].toFixed(1)}" y1="${h1[1].toFixed(1)}" x2="${(h1[0] + 4).toFixed(1)}" y2="4" stroke="${INK}" stroke-opacity=".35" stroke-width="1"/>`);
  // Far limbs lighter, then body, near limbs and head.
  out.push(`<path d="${d.far}" fill="none" stroke="${INK}" stroke-opacity=".38" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>`);
  out.push(`<path d="${d.body} ${d.near}" fill="none" stroke="${INK}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>`);
  out.push(`<circle cx="${d.head[0].toFixed(1)}" cy="${d.head[1].toFixed(1)}" r="5.6" fill="${INK}"/>`);
  for (const [i, h] of d.hands.entries()) {
    if (m.front || i === 0 || props.includes("dumbbell")) {
      if (props.includes("barbell") && i === 0) out.push(`<circle cx="${h[0].toFixed(1)}" cy="${h[1].toFixed(1)}" r="6.5" fill="${BRAND}"/><circle cx="${h[0].toFixed(1)}" cy="${h[1].toFixed(1)}" r="1.6" fill="#fff"/>`);
      else if (props.includes("dumbbell")) out.push(`<rect x="${(h[0] - 4).toFixed(1)}" y="${(h[1] - 2.2).toFixed(1)}" width="8" height="4.4" rx="2" fill="${BRAND}" fill-opacity="${i === 0 || m.front ? 1 : 0.5}"/>`);
    }
  }
  return out.join("");
}
