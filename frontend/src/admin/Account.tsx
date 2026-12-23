import { useState } from "react";
import { Field, Glass } from "../components/ui";
import { useUI } from "../context/ui";
import { api } from "../services/api";
import { useAuth } from "./auth";
import { PageTitle, Save, useSubmit } from "./shared";

const blank = { current_password: "", new_password: "", repeat: "" };

export default function Account() {
  const { user, refresh } = useAuth();
  const [form, setForm] = useState(blank);
  const [mismatch, setMismatch] = useState("");
  const { busy, errors, submit } = useSubmit();
  const ui = useUI();

  const save = submit(async () => {
    setMismatch("");
    if (form.new_password.length < 10) return setMismatch("Use at least 10 characters.");
    if (form.new_password !== form.repeat) return setMismatch("The two new passwords do not match.");
    const result = await api.put<{ detail: string }>("/api/auth/change-password", { current_password: form.current_password, new_password: form.new_password });
    setForm(blank);
    ui.success(result.detail);
    await refresh();
  });
  const input = (key: keyof typeof blank, label: string, autoComplete: string) => (
    <Field label={label} error={errors[key]}><input className="input" type="password" autoComplete={autoComplete} maxLength={128} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></Field>
  );

  return (
    <>
      <PageTitle title="Account settings" />
      <Glass className="max-w-md p-6">
        <p className="mb-5 text-sm text-silver">Signed in as {user?.username}</p>
        <form onSubmit={save} className="space-y-4" noValidate>
          <h2 className="text-lg">Change password</h2>
          {input("current_password", "Current password", "current-password")}
          {input("new_password", "New password (10+ characters)", "new-password")}
          {input("repeat", "Repeat new password", "new-password")}
          {mismatch && <p className="error-text" role="alert">{mismatch}</p>}
          <Save busy={busy} label="Change password" />
        </form>
      </Glass>
    </>
  );
}
