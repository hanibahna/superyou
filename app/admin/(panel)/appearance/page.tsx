import { LayoutEditor } from "@/components/admin/LayoutEditor";
import { ThemeEditor } from "@/components/admin/ThemeEditor";
import { getLayout } from "@/lib/site-store";
import { getTheme } from "@/lib/theme-store";
import Link from "next/link";
import { getXmas } from "@/lib/xmas-store";
import { isLive } from "@/lib/xmas";

export default async function AppearancePage() {
  const [theme, layout, xmas] = await Promise.all([getTheme(), getLayout(), getXmas()]);
  const xOn = isLive(xmas);
  return (
    <div className="space-y-12">
      <Link href="/admin/christmas/" className="flex items-center justify-between gap-3 rounded-xl p-4 text-sm text-white shadow-sm" style={{ background: xOn ? "linear-gradient(120deg,#123528,#1d4a37 55%,#7d1522)" : "#3a3a3a" }}>
        <span><b>🎄 Christmas mode is {xOn ? "ON" : "OFF"}.</b> {xOn && xmas.colours ? "The shop shows Christmas colours for now; your colours below come back when it ends." : "Snow, decorations, countdown, gift hunt and sounds."}</span>
        <span className="font-semibold underline">Settings →</span>
      </Link>
      <LayoutEditor initial={layout} />
      <ThemeEditor initial={theme} />
    </div>
  );
}
