import React, { useState, useEffect, useRef, useMemo } from "react";
import { FileCode, ArrowDownUp, FolderOpen, Loader2, FileText, Edit3 } from "lucide-react";
import { ToolLayout } from "../../components/common/ToolLayout";
import { JsonFoldableViewer } from "../../components/common/JsonFoldableViewer";
import { useTranslation } from "../../i18n";

type IndentMode = "2" | "4" | "tab" | "minified";

const LARGE_INPUT_THRESHOLD = 500_000; // 500 KB: switch input box to fast preview mode by default
const WORKER_PARSE_THRESHOLD = 100_000; // 100 KB: offload parse/sort/stringify to background Web Worker

export function sortJsonKeys(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    const res = new Array(obj.length);
    for (let i = 0; i < obj.length; i++) {
      res[i] = sortJsonKeys(obj[i]);
    }
    return res;
  }
  if (obj !== null && typeof obj === "object") {
    const record = obj as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const acc: Record<string, unknown> = {};
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      acc[k] = sortJsonKeys(record[k]);
    }
    return acc;
  }
  return obj;
}

const JSON_WORKER_CODE = `
function sortJsonKeys(obj) {
  if (Array.isArray(obj)) {
    const res = new Array(obj.length);
    for (let i = 0; i < obj.length; i++) {
      res[i] = sortJsonKeys(obj[i]);
    }
    return res;
  }
  if (obj !== null && typeof obj === "object") {
    const keys = Object.keys(obj).sort();
    const acc = {};
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      acc[k] = sortJsonKeys(obj[k]);
    }
    return acc;
  }
  return obj;
}

self.onmessage = function(e) {
  const { id, input, indent, sortProperties } = e.data;
  try {
    let parsed = JSON.parse(input);
    if (sortProperties) {
      parsed = sortJsonKeys(parsed);
    }
    let formatted = "";
    if (indent === "minified") {
      formatted = JSON.stringify(parsed);
    } else if (indent === "tab") {
      formatted = JSON.stringify(parsed, null, "\\t");
    } else {
      formatted = JSON.stringify(parsed, null, parseInt(indent, 10));
    }
    self.postMessage({ id, ok: true, parsed, formatted });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : "Invalid JSON" });
  }
};
`;

export const JsonFormatter: React.FC = () => {
  const { t, language } = useTranslation();
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [parsedData, setParsedData] = useState<unknown>(undefined);
  const [indent, setIndent] = useState<IndentMode>("2");
  const [sortProperties, setSortProperties] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [forceRawTextarea, setForceRawTextarea] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const jobIdRef = useRef(0);

  // Clean up worker on unmount
  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!input.trim()) {
      jobIdRef.current += 1;
      setOutput("");
      setParsedData(undefined);
      setError(null);
      setIsProcessing(false);
      setLoadedFileName(null);
      setForceRawTextarea(false);
      return;
    }

    const currentJobId = ++jobIdRef.current;

    // Small payload (< 100KB): synchronous parse on main thread for instant feedback
    if (input.length < WORKER_PARSE_THRESHOLD && typeof Worker !== "undefined") {
      setIsProcessing(false);
      try {
        let parsed = JSON.parse(input);
        if (sortProperties) {
          parsed = sortJsonKeys(parsed);
        }

        let formatted = "";
        if (indent === "minified") {
          formatted = JSON.stringify(parsed);
        } else if (indent === "tab") {
          formatted = JSON.stringify(parsed, null, "\t");
        } else {
          formatted = JSON.stringify(parsed, null, parseInt(indent, 10));
        }

        setOutput(formatted);
        setParsedData(parsed);
        setError(null);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : `${t.ui.invalid} JSON`);
        setOutput("");
        setParsedData(undefined);
      }
      return;
    }

    // Large payload (>= 100KB): offload to Web Worker with short debounce
    setIsProcessing(true);
    const timer = setTimeout(() => {
      if (typeof Worker !== "undefined" && typeof URL.createObjectURL === "function") {
        if (!workerRef.current) {
          const blob = new Blob([JSON_WORKER_CODE], { type: "application/javascript" });
          const url = URL.createObjectURL(blob);
          workerRef.current = new Worker(url);
          URL.revokeObjectURL(url);
        }

        workerRef.current.onmessage = (e: MessageEvent) => {
          const { id, ok, parsed, formatted, error: workerErr } = e.data;
          if (id !== jobIdRef.current) return;
          setIsProcessing(false);
          if (ok) {
            setOutput(formatted);
            setParsedData(parsed);
            setError(null);
          } else {
            setError(workerErr || `${t.ui.invalid} JSON`);
            setOutput("");
            setParsedData(undefined);
          }
        };

        workerRef.current.postMessage({
          id: currentJobId,
          input,
          indent,
          sortProperties,
        });
      } else {
        // Fallback when Worker is unavailable (e.g., SSR/Test environment)
        try {
          let parsed = JSON.parse(input);
          if (sortProperties) {
            parsed = sortJsonKeys(parsed);
          }
          const formatted =
            indent === "minified"
              ? JSON.stringify(parsed)
              : indent === "tab"
              ? JSON.stringify(parsed, null, "\t")
              : JSON.stringify(parsed, null, parseInt(indent, 10));

          if (currentJobId === jobIdRef.current) {
            setOutput(formatted);
            setParsedData(parsed);
            setError(null);
            setIsProcessing(false);
          }
        } catch (err: unknown) {
          if (currentJobId === jobIdRef.current) {
            setError(err instanceof Error ? err.message : `${t.ui.invalid} JSON`);
            setOutput("");
            setParsedData(undefined);
            setIsProcessing(false);
          }
        }
      }
    }, 80);

    return () => clearTimeout(timer);
  }, [input, indent, sortProperties, t]);

  const handleFormatInput = () => {
    if (!input.trim()) return false;
    if (output && !error) {
      setInput(output);
      return true;
    }
    try {
      let parsed = JSON.parse(input);
      if (sortProperties) {
        parsed = sortJsonKeys(parsed);
      }
      const formatted =
        indent === "minified"
          ? JSON.stringify(parsed)
          : indent === "tab"
          ? JSON.stringify(parsed, null, "\t")
          : JSON.stringify(parsed, null, parseInt(indent, 10));
      setInput(formatted);
      return true;
    } catch {
      return false;
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoadedFileName(file.name);
    setForceRawTextarea(false);
    setIsProcessing(true);
    try {
      const text = await file.text();
      setInput(text);
    } catch (err) {
      console.error("Failed to read JSON file:", err);
      setIsProcessing(false);
    } finally {
      e.target.value = "";
    }
  };

  const isLargeInput = input.length >= LARGE_INPUT_THRESHOLD;

  const largeInputPreviewText = useMemo(() => {
    if (!isLargeInput || forceRawTextarea) return "";
    return input.slice(0, 8000) + (input.length > 8000 ? "\n\n... [Preview truncated for UI responsiveness] ..." : "");
  }, [input, isLargeInput, forceRawTextarea]);

  const inputExtraActions = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.txt,.jsonl,.geojson,application/json"
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
        title={language === "vi" ? "Mở file JSON lớn từ ổ cứng" : "Open JSON file from disk"}
      >
        <FolderOpen className="w-3.5 h-3.5 text-indigo-500" />
        <span>{language === "vi" ? "Mở File" : "Open File"}</span>
      </button>
    </>
  );

  const largeInputNode =
    isLargeInput && !forceRawTextarea ? (
      <div className="flex flex-col h-full gap-3">
        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 font-sans text-xs shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                {loadedFileName || (language === "vi" ? "Dữ liệu JSON lớn" : "Large JSON Payload")} (
                {(input.length / (1024 * 1024)).toFixed(2)} MB)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {language === "vi"
                  ? "Đang bật chế độ xem trước rút gọn để tránh đơ trình duyệt khi render Textarea lớn."
                  : "Fast preview mode enabled to prevent browser layout freeze on multi-MB textarea."}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setForceRawTextarea(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-medium shrink-0 transition-colors cursor-pointer"
          >
            <Edit3 className="w-3 h-3" />
            <span>{language === "vi" ? "Sửa trực tiếp" : "Edit Raw"}</span>
          </button>
        </div>
        <pre className="flex-1 overflow-auto p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200/60 dark:border-slate-800/60 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-all select-text">
          {largeInputPreviewText}
        </pre>
      </div>
    ) : undefined;

  const config = (
    <>
      <div className="flex items-center gap-2">
        <label htmlFor="json-indent" className="text-xs text-slate-600 dark:text-slate-400 font-medium">
          {t.ui.indentation}:
        </label>
        <select
          id="json-indent"
          value={indent}
          onChange={(e) => setIndent(e.target.value as IndentMode)}
          className="text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="2">{t.ui.spaces2}</option>
          <option value="4">{t.ui.spaces4}</option>
          <option value="tab">{t.ui.tab1}</option>
          <option value="minified">{t.ui.minified0}</option>
        </select>
      </div>

      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 dark:text-slate-300 select-none">
        <input
          type="checkbox"
          checked={sortProperties}
          onChange={(e) => setSortProperties(e.target.checked)}
          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-700 dark:bg-slate-800"
        />
        <span className="flex items-center gap-1">
          <ArrowDownUp className="w-3.5 h-3.5" /> {t.ui.sortKeys}
        </span>
      </label>

      {isProcessing && (
        <span className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 font-medium animate-pulse">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>{language === "vi" ? "Đang xử lý JSON lớn..." : "Processing large JSON..."}</span>
        </span>
      )}
    </>
  );

  return (
    <ToolLayout
      id="json-formatter"
      title="JSON Formatter & Minifier"
      description="Indent, prettify or minify JSON data, with optional key sorting"
      icon={FileCode}
      categoryName="Formatters"
      configuration={config}
      inputValue={input}
      onInputChange={(val) => {
        setLoadedFileName(null);
        setInput(val);
      }}
      inputNode={largeInputNode}
      inputExtraActions={inputExtraActions}
      onFormatInput={handleFormatInput}
      inputPlaceholder="Paste raw JSON here..."
      outputValue={output}
      outputNode={<JsonFoldableViewer data={parsedData} rawText={output} />}
      outputNodeNoPadding={true}
      error={error}
    />
  );
};

