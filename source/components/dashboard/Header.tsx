"use client";
import { BookOpen, Check, Download, Ellipsis, Eye, EyeOff, FileText, Flag, Globe, Moon, OctagonAlert, RefreshCw, ShieldCheck, SlidersHorizontal, Sun, SunMoon } from "lucide-react";
import { DropdownMenu as M } from "radix-ui";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { LANGS, setPrefs, THEMES, usePrefs, type Lang } from "@/lib/prefs";
import { cn } from "@/lib/utils";
import { Mark } from "./icons";

export type DialogName = "settings" | "words";
interface Props {
  /** The home page opens on a night stage, so its header matches. */
  night?: boolean;
  status: { text: string; ok: boolean } | null; busy: boolean; onRefresh(): void; onDialog(d: DialogName): void;
  onReport: (() => void) | null; onInstall: (() => void) | null; children?: ReactNode;
}

const item = "flex cursor-pointer select-none items-center gap-2.5 rounded-md px-3 py-2 outline-none data-[highlighted]:bg-muted [&_svg]:size-4 [&_svg]:shrink-0";
const panel = "settle z-50 max-h-[80dvh] min-w-56 overflow-y-auto rounded-xl border bg-card p-1.5 text-sm shadow-lift";
const THEME = { auto: ["Match device", SunMoon], light: ["Day", Sun], dark: ["Night", Moon] } as const;

export function Header({ night, status, busy, onRefresh, onDialog, onReport, onInstall, children }: Props) {
  const prefs = usePrefs();
  const hidden = prefs.private;
  return (
    <header data-theme={night ? "dark" : undefined} className={cn(night ? "bg-stage text-foreground" : "border-b bg-card")}>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <a href="#welcome" className="flex items-center gap-2.5 rounded-lg" aria-label="ArthaGuard, opening page"><Mark /><span className="text-xl font-bold leading-none sm:text-2xl">ArthaGuard</span></a>
        <div className="flex items-center gap-1 sm:gap-2">
          {status && (
            <>
              <span aria-live="polite" className="hidden items-center gap-2 text-sm md:flex"><Dot ok={status.ok} />{status.text}</span>
              <Button variant="ghost" size="icon" aria-label="Refresh prices" disabled={busy} onClick={onRefresh}><RefreshCw className={cn(busy && "animate-spin")} /></Button>
              <Button variant="ghost" size="icon" aria-pressed={hidden} aria-label={t(hidden ? "Show amounts" : "Hide amounts")} title={t(hidden ? "Show amounts" : "Hide amounts")} onClick={() => setPrefs({ private: !hidden })}>{hidden ? <EyeOff /> : <Eye />}</Button>
            </>
          )}
          <M.Root>
            <M.Trigger asChild><Button variant="outline" className="px-3"><Globe /><span className="hidden sm:inline">{LANGS[prefs.lang]}</span><span className="sr-only">{t("Language")}</span></Button></M.Trigger>
            <M.Portal><M.Content align="end" sideOffset={6} className={panel}>
              <M.RadioGroup value={prefs.lang} onValueChange={(v) => setPrefs({ lang: v as Lang })}>
                {(Object.keys(LANGS) as Lang[]).map((l) => <M.RadioItem key={l} value={l} lang={l} className={cn(item, "justify-between")}>{LANGS[l]}<M.ItemIndicator><Check /></M.ItemIndicator></M.RadioItem>)}
              </M.RadioGroup>
              <p className="max-w-56 px-3 pb-2 pt-1.5 text-xs text-muted-foreground">Main labels are translated and still being checked by native speakers. Details stay in English.</p>
            </M.Content></M.Portal>
          </M.Root>
          <M.Root>
            <M.Trigger asChild><Button variant="outline" size="icon" aria-label="Menu"><Ellipsis /></Button></M.Trigger>
            <M.Portal><M.Content align="end" sideOffset={6} className={panel}>
              {onReport && <M.Item className={item} onSelect={onReport}><FileText />{t("Save report")}</M.Item>}
              <M.Item className={item} onSelect={() => onDialog("settings")}><SlidersHorizontal />{t("Assumptions")}</M.Item>
              <M.Item className={item} onSelect={() => onDialog("words")}><BookOpen />Money words</M.Item>
              <M.Item className={item} onSelect={() => { window.location.hash = "flags"; }}><Flag />Red flags</M.Item>
              <M.Item className={item} onSelect={() => { window.location.hash = "explore/scam"; }}><OctagonAlert />Scam check</M.Item>
              <M.Item className={item} onSelect={() => { window.location.hash = "privacy"; }}><ShieldCheck />{t("Privacy")}</M.Item>
              {onInstall && <M.Item className={item} onSelect={onInstall}><Download />Install app</M.Item>}
              <M.Separator className="my-1.5 h-px bg-border" />
              <M.RadioGroup value={prefs.theme} onValueChange={(v) => setPrefs({ theme: v as (typeof THEMES)[number] })}>
                {THEMES.map((k) => { const [label, Icon] = THEME[k]; return <M.RadioItem key={k} value={k} className={cn(item, "justify-between")}><span className="flex items-center gap-2.5"><Icon />{label}</span><M.ItemIndicator><Check /></M.ItemIndicator></M.RadioItem>; })}
              </M.RadioGroup>
            </M.Content></M.Portal>
          </M.Root>
        </div>
      </div>
      {status && <p className="flex items-center justify-center gap-2 border-t px-4 py-1.5 text-xs md:hidden"><Dot ok={status.ok} />{status.text}</p>}
      {children}
    </header>
  );
}
const Dot = ({ ok }: { ok: boolean }) => <span aria-hidden className={cn("size-2 rounded-full", ok ? "bg-emerald-600" : "bg-amber-500")} />;
