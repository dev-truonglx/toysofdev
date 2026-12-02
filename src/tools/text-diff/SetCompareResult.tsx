import React, { useMemo, useState } from "react";
import { Copy, Check, ChevronDown, ChevronRight } from "lucide-react";
import { useTranslation } from "../../i18n";
import { computeSetCompare, SetCompareOptions, SetEntry } from "./setCompare";

interface Props {
  textA: string;
  textB: string;
}

const MAX_RENDER = 2000; // cap DOM rows per list; copy still takes everything

type Tone = "rose" | "teal" | "slate" | "amber";

const TONES: Record<Tone, { head: string; badge: string; row: string }> = {
  rose: {
    head: "bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-900/50",
    badge: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    row: "bg-rose-50/40 dark:bg-rose-950/15",
  },
  teal: {
    head: "bg-teal-50 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200 border-teal-200 dark:border-teal-900/50",
    badge: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
    row: "bg-teal-50/40 dark:bg-teal-950/15",
  },
  slate: {
    head: "bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800",
    badge: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
    row: "",
  },
  amber: {
    head: "bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-900/50",
    badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    row: "bg-amber-50/40 dark:bg-amber-950/15",
  },
};

const ListPanel: React.FC<{
  title: string;
  entries: SetEntry[];
  tone: Tone;
  showCount?: boolean;
  collapsible?: boolean;
}> = ({ title, entries, tone, showCount, collapsible }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(!collapsible);
  const [copied, setCopied] = useState(false);
  const c = TONES[tone];

  const copyAll = () => {
    navigator.clipboard.writeText(entries.map((e) => e.text).join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const shown = entries.length > MAX_RENDER ? entries.slice(0, MAX_RENDER) : entries;

  return (
    <div className="flex flex-col min-h-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className={`flex items-center justify-between px-3 py-2 border-b text-xs ${c.head}`}>
        <button
          type="button"
          onClick={() => collapsible && setOpen((o) => !o)}
          className={`flex items-center gap-1.5 font-semibold ${collapsible ? "cursor-pointer" : "cursor-default"}`}
        >
          {collapsible && (open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
          <span>{title}</span>
          <span className={`px-1.5 py-0.5 rounded-md font-mono text-[11px] ${c.badge}`}>{entries.length}</span>
        </button>
        <button
          type="button"
          onClick={copyAll}
          disabled={entries.length === 0}
          className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 transition-colors disabled:opacity-30"
          title={t.common.copy}
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      </div>
      {open && (
        <div className="flex-1 overflow-auto font-mono text-xs max-h-[320px] min-h-[60px]">
          {entries.length === 0 ? (
            <div className="px-3 py-3 text-slate-400">{t.diff.nothingHere}</div>
          ) : (
            shown.map((e, i) => (
              <div
                key={i}
                className={`flex items-center justify-between gap-3 px-3 h-6 whitespace-pre text-slate-800 dark:text-slate-100 ${c.row}`}
              >
                <span className="truncate">{e.text === "" ? "∅" : e.text}</span>
                {showCount && (
                  <span className="shrink-0 text-[11px] text-amber-600 dark:text-amber-400">
                    ×{e.count} {t.diff.times}
                  </span>
                )}
              </div>
            ))
          )}
          {entries.length > MAX_RENDER && (
            <div className="px-3 py-2 text-[11px] text-slate-400">
              … +{entries.length - MAX_RENDER}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const SetCompareResult: React.FC<Props> = ({ textA, textB }) => {
  const { t } = useTranslation();
  const [opts, setOpts] = useState<SetCompareOptions>({ trim: true, ignoreEmpty: true, ignoreCase: false });

  const result = useMemo(() => computeSetCompare(textA, textB, opts), [textA, textB, opts]);

  const Opt: React.FC<{ k: keyof SetCompareOptions; label: string }> = ({ k, label }) => (
    <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={!!opts[k]}
        onChange={(e) => setOpts((o) => ({ ...o, [k]: e.target.checked }))}
        className="accent-indigo-600"
      />
      {label}
    </label>
  );

  const identical = result.onlyA.length === 0 && result.onlyB.length === 0;
  const empty = result.totalA === 0 && result.totalB === 0;

  return (
    <div className="flex flex-col flex-1 gap-3 overflow-auto min-h-[380px]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 shrink-0">
        <div className="flex flex-wrap items-center gap-4">
          <Opt k="trim" label={t.diff.optTrim} />
          <Opt k="ignoreEmpty" label={t.diff.optIgnoreEmpty} />
          <Opt k="ignoreCase" label={t.diff.optIgnoreCase} />
        </div>
        {!empty && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            <span className="px-2 py-1 rounded-lg bg-slate-500/10 text-slate-600 dark:text-slate-300">
              A: {result.totalA} ({result.uniqueA} {t.diff.setStats})
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-500/10 text-slate-600 dark:text-slate-300">
              B: {result.totalB} ({result.uniqueB} {t.diff.setStats})
            </span>
            <span className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              = {result.common.length}
            </span>
            <span className="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300">
              − {result.onlyA.length} {t.diff.missingInB}
            </span>
            <span className="px-2 py-1 rounded-lg bg-teal-500/10 text-teal-700 dark:text-teal-300">
              + {result.onlyB.length} {t.diff.extraInB}
            </span>
          </div>
        )}
      </div>

      {empty ? (
        <div className="flex flex-col items-center justify-center flex-1 p-8 text-center text-slate-400">
          <p className="text-sm font-medium">{t.diff.noData}</p>
        </div>
      ) : (
        <>
          {identical && (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs shrink-0">
              {t.diff.allMatching}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 shrink-0">
            <ListPanel title={t.diff.onlyInA} entries={result.onlyA} tone="rose" />
            <ListPanel title={t.diff.onlyInB} entries={result.onlyB} tone="teal" />
          </div>
          {(result.dupA.length > 0 || result.dupB.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 shrink-0">
              {result.dupA.length > 0 && (
                <ListPanel title={`${t.diff.duplicatesIn} A`} entries={result.dupA} tone="amber" showCount />
              )}
              {result.dupB.length > 0 && (
                <ListPanel title={`${t.diff.duplicatesIn} B`} entries={result.dupB} tone="amber" showCount />
              )}
            </div>
          )}
          <div className="shrink-0">
            <ListPanel title={t.diff.inBoth} entries={result.common} tone="slate" collapsible />
          </div>
        </>
      )}
    </div>
  );
};
