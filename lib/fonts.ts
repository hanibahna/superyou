import { Fraunces, Inter, Instrument_Serif, Space_Grotesk, Tajawal } from "next/font/google";

// Web fonts served from our own domain (downloaded at build time), not from Google: faster first paint and no
// third-party request. Each font only downloads in the browser when a page actually uses it.
export const fInter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--f-inter" });
export const fGrotesk = Space_Grotesk({ subsets: ["latin"], weight: ["500", "600", "700"], display: "swap", variable: "--f-grotesk" });
export const fInstrument = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], display: "swap", variable: "--f-instrument", preload: false });
export const fFraunces = Fraunces({ subsets: ["latin"], weight: ["400", "600"], display: "swap", variable: "--f-fraunces", preload: false });
export const fTajawal = Tajawal({ subsets: ["arabic"], weight: ["400", "500", "700", "800"], display: "swap", variable: "--f-tajawal", preload: false });
export const fontVars = [fInter, fGrotesk, fInstrument, fFraunces, fTajawal].map((f) => f.variable).join(" ");
