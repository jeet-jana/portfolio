import { Trash2 } from "lucide-react";
import { useState } from "react";
import { ErrorState, Field, Glass, Spinner } from "../components/ui";
import { useUI } from "../context/ui";
import { useLoad } from "../hooks/useLoad";
import { api } from "../services/api";
import { Profile, SocialLink } from "../types";
import { PageTitle, Save, useSubmit } from "./shared";

function Main({ profile }: { profile: Profile }) {
  const [form, setForm] = useState({ email: profile.email, github_url: profile.github_url, linkedin_url: profile.linkedin_url });
  const { busy, errors, submit } = useSubmit();
  const ui = useUI();
  const save = submit(async () => { await api.put("/api/profile", form); ui.success("Links saved."); });
  return (
    <Glass className="mb-5 p-5">
      <form onSubmit={save} className="space-y-4" noValidate>
        {([["email", "Email", "email"], ["github_url", "GitHub URL", "url"], ["linkedin_url", "LinkedIn URL", "url"]] as const).map(([key, label, type]) => (
          <Field key={key} label={label} error={errors[key]}><input className="input" type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></Field>
        ))}
        <Save busy={busy} label="Save links" />
      </form>
    </Glass>
  );
}

function LinkRow({ link, onChanged }: { link: SocialLink | null; onChanged: () => Promise<void> }) {
  const [label, setLabel] = useState(link?.label ?? "");
  const [url, setUrl] = useState(link?.url ?? "");
  const { busy, errors, submit } = useSubmit();
  const ui = useUI();
  const save = submit(async () => {
    if (link) await api.put(`/api/social-links/${link.id}`, { label, url });
    else { await api.post("/api/social-links", { label, url }); setLabel(""); setUrl(""); }
    await onChanged(); // show the saved row before confirming
    ui.success(link ? "Link updated." : "Link added.");
  });
  const remove = async () => {
    if (!(await ui.confirm("Delete link?", `"${link!.label}" will be removed from the website.`))) return;
    try { await api.delete(`/api/social-links/${link!.id}`); ui.success("Link deleted."); await onChanged(); } catch (e) { ui.fail(e); }
  };
  return (
    <form onSubmit={save} className="grid items-start gap-3 sm:grid-cols-[1fr_2fr_auto]" noValidate>
      <Field label="Label" error={errors.label}><input className="input" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
      <Field label="URL" error={errors.url}><input className="input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
      <div className="flex gap-2 sm:pt-6">
        <button className="btn" disabled={busy}>{link ? "Update" : "Add link"}</button>
        {link && <button type="button" className="btn btn-icon btn-danger" aria-label={`Delete ${link.label}`} onClick={remove}><Trash2 size={15} /></button>}
      </div>
    </form>
  );
}

export default function Social() {
  const { data, error, reload } = useLoad(() => Promise.all([api.get<Profile>("/api/profile"), api.get<SocialLink[]>("/api/social-links")]));
  return (
    <>
      <PageTitle title="Social links" />
      {!data ? (error ? <ErrorState message={error} retry={reload} /> : <Spinner />) : (
        <>
          <Main profile={data[0]} />
          <Glass className="space-y-5 p-5">
            <h2 className="text-lg">Other links</h2>
            {data[1].map((l) => <LinkRow key={l.id} link={l} onChanged={reload} />)}
            <div className={data[1].length ? "border-t border-edge/50 pt-5" : ""}><LinkRow link={null} onChanged={reload} /></div>
          </Glass>
        </>
      )}
    </>
  );
}
