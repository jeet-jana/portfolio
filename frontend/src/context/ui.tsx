import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { createContext, ReactNode, useCallback, useContext, useMemo, useRef, useState } from "react";
import { Modal } from "../components/ui";

interface Toast { id: number; text: string; ok: boolean }
interface Ask { title: string; body: string; action: string; resolve: (ok: boolean) => void }
interface UI {
  success: (text: string) => void;
  fail: (error: unknown) => void;
  confirm: (title: string, body: string, action?: string) => Promise<boolean>;
}

const Context = createContext<UI | null>(null);
export const useUI = () => useContext(Context)!;

export function UIProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [ask, setAsk] = useState<Ask | null>(null);
  const nextId = useRef(0);
  const remove = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));
  const push = useCallback((text: string, ok: boolean) => {
    const id = ++nextId.current;
    setToasts((t) => [...t.slice(-2), { id, text, ok }]);
    setTimeout(() => remove(id), ok ? 4000 : 7000);
  }, []);
  const value = useMemo<UI>(() => ({
    success: (text) => push(text, true),
    fail: (error) => push(error instanceof Error ? error.message : String(error), false),
    confirm: (title, body, action = "Delete") => new Promise((resolve) => setAsk({ title, body, action, resolve })),
  }), [push]);
  const answer = (ok: boolean) => { ask?.resolve(ok); setAsk(null); };

  return (
    <Context.Provider value={value}>
      {children}
      <Modal open={!!ask} title={ask?.title ?? ""} onClose={() => answer(false)} narrow>
        <p className="text-silver">{ask?.body}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button className="btn" onClick={() => answer(false)}>Cancel</button>
          <button className="btn btn-danger" onClick={() => answer(true)}>{ask?.action}</button>
        </div>
      </Modal>
      <div className="fixed inset-x-4 bottom-4 z-[70] flex flex-col items-end gap-2 sm:left-auto" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} role={t.ok ? "status" : "alert"} className="glass flex max-w-sm items-center gap-3 !rounded-2xl !bg-graphite/95 px-4 py-3 text-sm"
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24 }}>
              {t.ok ? <CheckCircle2 size={18} className="shrink-0 text-platinum" /> : <CircleAlert size={18} className="shrink-0 text-red-300" />}
              <span>{t.text}</span>
              <button aria-label="Dismiss" onClick={() => remove(t.id)}><X size={16} className="text-silver" /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Context.Provider>
  );
}
