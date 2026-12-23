import { AnimatePresence, HTMLMotionProps, motion, useIsPresent } from "framer-motion";
import { ChevronLeft, ChevronRight, ImagePlus, LoaderCircle, X } from "lucide-react";
import { HTMLAttributes, PointerEvent, ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function Glass({ interactive, className = "", ...props }: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  const track = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - box.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - box.top}px`);
  };
  return <div {...props} onPointerMove={interactive ? track : undefined} className={`glass ${interactive ? "glass-live" : ""} ${className}`} />;
}

export const Backdrop = () => (
  <div className="backdrop" aria-hidden>
    <div className="backdrop-grid" />
    <div className="orb -left-40 -top-40 h-[34rem] w-[34rem] bg-[#8b919c]/15" />
    <div className="orb -right-52 top-1/2 h-[30rem] w-[30rem] bg-[#c9ccd2]/10" style={{ animationDelay: "-11s" }} />
  </div>
);

export const Spinner = ({ label = "Loading" }: { label?: string }) => (
  <div role="status" className="flex items-center justify-center gap-3 py-16 text-silver">
    <LoaderCircle className="animate-spin" size={20} /> {label}
  </div>
);

export const ErrorState = ({ message, retry }: { message: string; retry: () => void }) => (
  <Glass className="mx-auto max-w-lg p-8 text-center" role="alert">
    <p className="text-silver">{message}</p>
    <button className="btn mt-4" onClick={retry}>Try again</button>
  </Glass>
);

export const Empty = ({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) => (
  <Glass className="px-6 py-14 text-center">
    <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-edge/70 bg-white/5 text-platinum">{icon}</div>
    <h3 className="text-lg">{title}</h3>
    {children && <div className="mx-auto mt-2 max-w-md text-sm text-silver">{children}</div>}
  </Glass>
);

/** A dialog that is fading out is inert: not clickable, focusable or announced. */
function Layer(props: HTMLMotionProps<"div">) {
  const present = useIsPresent();
  return <motion.div {...props} inert={!present} aria-hidden={present ? undefined : true} />;
}

export function Modal({ open, title, onClose, children, narrow }: { open: boolean; title: string; onClose: () => void; children: ReactNode; narrow?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  // Each opening gets its own key, so reopening mid-exit never revives the previous form.
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession(session + 1);
  }

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== panel.current) return; // only the top dialog reacts
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab") return;
      const items = panel.current!.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input, textarea, select");
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; previous?.focus(); };
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <Layer key={session} className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/70 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, pointerEvents: "none" }}>
          <motion.div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}
            className={`glass max-h-[90vh] w-full overflow-y-auto !bg-graphite/95 p-6 outline-none ${narrow ? "max-w-md" : "max-w-2xl"}`}
            initial={{ scale: 0.95, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97 }}>
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 id={titleId} className="text-xl">{title}</h2>
              <button type="button" className="btn btn-icon" aria-label="Close" onClick={onClose}><X size={18} /></button>
            </div>
            {children}
          </motion.div>
        </Layer>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="field">
        <span>{label}</span>
        {children}
      </label>
      {error && <p className="error-text" role="alert">{error}</p>}
    </div>
  );
}

/** Comma-separated tags, kept as text while typing. */
export const toTags = (text: string) => text.split(",").map((t) => t.trim()).filter(Boolean);
export const Tags = ({ items }: { items: string[] }) =>
  items.length ? <ul className="flex flex-wrap gap-2">{items.map((t) => <li key={t} className="chip">{t}</li>)}</ul> : null;

/** File picker with previews of the chosen (not yet uploaded) files. */
export function ImagePicker({ files, onChange, multiple, label }: { files: File[]; onChange: (f: File[]) => void; multiple?: boolean; label: string }) {
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach(URL.revokeObjectURL);
  }, [files]);
  return (
    <div>
      <label className="btn w-fit focus-within:ring-2 focus-within:ring-platinum">
        <ImagePlus size={16} /> {label}
        <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif" multiple={multiple}
          onChange={(e) => {
            const chosen = Array.from(e.target.files ?? []);
            if (chosen.length) onChange(multiple ? [...files, ...chosen] : chosen);
            e.target.value = "";
          }} />
      </label>
      {previews.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-3">
          {previews.map((url, i) => (
            <li key={url} className="relative">
              <img src={url} alt={`Preview of ${files[i]?.name}`} className="h-24 w-32 rounded-xl border border-edge object-cover" />
              <button type="button" aria-label={`Remove ${files[i]?.name}`} className="btn btn-icon absolute -right-2 -top-2 !min-h-7 !w-7 !bg-ink"
                onClick={() => onChange(files.filter((_, n) => n !== i))}><X size={13} /></button>
              <span className="mt-1 block text-center text-xs text-silver">Not saved yet</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1 && page === 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-4 text-sm text-silver">
      <button className="btn btn-icon" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={18} /></button>
      Page {page} of {pages}
      <button className="btn btn-icon" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight size={18} /></button>
    </nav>
  );
}

const BrandIcon = ({ path, size = 18 }: { path: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d={path} /></svg>
);
export const GitHubIcon = ({ size }: { size?: number }) => (
  <BrandIcon size={size} path="M12 .5C5.650.5.500 5.650.500 12c0 5.080 3.290 9.390 7.860 10.910.580.100.790-.250.790-.560v-2c-3.200.700-3.870-1.360-3.870-1.360-.520-1.330-1.280-1.690-1.280-1.690-1.040-.710.080-.700.080-.700 1.150.080 1.760 1.190 1.760 1.190 1.030 1.760 2.690 1.250 3.350.960.100-.750.400-1.250.730-1.540-2.550-.290-5.240-1.280-5.240-5.690 0-1.260.450-2.280 1.180-3.090-.120-.290-.510-1.460.110-3.040 0 0 .970-.310 3.160 1.180a11 11 0 0 1 5.760 0c2.190-1.490 3.150-1.180 3.150-1.180.630 1.580.230 2.750.120 3.040.730.810 1.180 1.830 1.180 3.090 0 4.420-2.690 5.390-5.260 5.680.410.360.780 1.060.780 2.140v3.170c0 .310.210.670.800.560A11.5 11.5 0 0 0 23.500 12C23.500 5.650 18.350.500 12 .500z" />
);
export const LinkedInIcon = ({ size }: { size?: number }) => (
  <BrandIcon size={size} path="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.75h4V21H3zM9.5 9.75h3.8v1.6h.05c.55-1 1.85-1.95 3.75-1.95 4 0 4.9 2.5 4.9 5.900V21h-4v-5.100c0-1.300 0-2.900-1.850-2.900s-2.150 1.350-2.150 2.800V21h-4z" />
);
