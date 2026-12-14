import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
const ToastContext = createContext(null);
const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(/* @__PURE__ */ new Map());
  const dismiss = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer !== void 0) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);
  const notify = useCallback(
    (message, tone = "info", durationMs = 3600) => {
      const clean = message.trim();
      if (!clean) return;
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => {
        const next = [...prev, { id, message: clean, tone }];
        return next.slice(-4);
      });
      const timer = window.setTimeout(() => {
        dismiss(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );
  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);
  return <ToastContext.Provider value={value}>
      {children}
      <div
    aria-live="polite"
    aria-atomic="false"
    className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
  >
        {toasts.map((item) => {
    const styles = item.tone === "error" ? "bg-rose-950/95 border-rose-700/80 text-rose-100" : item.tone === "success" ? "bg-emerald-950/95 border-emerald-700/80 text-emerald-100" : "bg-slate-900/95 border-slate-700/80 text-slate-100";
    const Icon = item.tone === "error" ? AlertCircle : item.tone === "success" ? CheckCircle2 : Info;
    const iconColor = item.tone === "error" ? "text-rose-400" : item.tone === "success" ? "text-emerald-400" : "text-blue-400";
    return <div
      key={item.id}
      role={item.tone === "error" ? "alert" : "status"}
      className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-3 rounded-xl border shadow-xl backdrop-blur-md text-xs leading-relaxed ${styles}`}
    >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
              <span className="flex-1 break-words">{item.message}</span>
              <button
      type="button"
      onClick={() => dismiss(item.id)}
      aria-label="Dismiss notification"
      className="p-0.5 rounded hover:bg-white/10 text-current opacity-75 hover:opacity-100 shrink-0"
    >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>;
  })}
      </div>
    </ToastContext.Provider>;
};
function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      notify: () => {
      },
      dismiss: () => {
      }
    };
  }
  return ctx;
}
export {
  ToastProvider,
  useToast
};
