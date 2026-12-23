import { LoaderCircle } from "lucide-react";
import { FormEvent, ReactNode, useState } from "react";
import { useUI } from "../context/ui";
import { ApiError } from "../services/api";

export const PageTitle = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
    {children}
  </div>
);

/** Shared submit handling: busy flag, field errors and a failure toast. */
export function useSubmit() {
  const ui = useUI();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = (action: () => Promise<void>) => async (event?: FormEvent) => {
    event?.preventDefault();
    setBusy(true);
    setErrors({});
    try { await action(); }
    catch (e) { setErrors((e as ApiError).errors ?? {}); ui.fail(e); }
    finally { setBusy(false); }
  };
  return { busy, errors, submit, reset: () => setErrors({}) };
}

export const Save = ({ busy, label = "Save" }: { busy: boolean; label?: string }) => (
  <button type="submit" className="btn btn-primary" disabled={busy}>
    {busy && <LoaderCircle size={16} className="animate-spin" />}{busy ? "Saving" : label}
  </button>
);
