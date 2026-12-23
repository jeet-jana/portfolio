import { Plus, Trash2, UserRound } from "lucide-react";
import { useState } from "react";
import { ErrorState, Field, Glass, ImagePicker, Spinner, toTags } from "../components/ui";
import { useUI } from "../context/ui";
import { useLoad } from "../hooks/useLoad";
import { api, assetUrl } from "../services/api";
import { Education, Profile as Data } from "../types";
import { PageTitle, Save, useSubmit } from "./shared";

function Picture({ url, onChange }: { url: string; onChange: (url: string) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const { busy, submit } = useSubmit();
  const ui = useUI();
  const upload = submit(async () => {
    const saved = await api.upload<Data>("/api/profile/image", "file", files);
    onChange(saved.image_url);
    setFiles([]);
    ui.success("Profile picture saved.");
  });
  const remove = async () => {
    if (!(await ui.confirm("Delete profile picture?", "The website will show a placeholder instead."))) return;
    try { onChange((await api.delete<Data>("/api/profile/image")).image_url); ui.success("Profile picture deleted."); } catch (e) { ui.fail(e); }
  };
  return (
    <Glass className="mb-5 flex flex-wrap items-start gap-5 p-5">
      {url ? <img src={assetUrl(url)} alt="Current profile picture" className="h-28 w-28 rounded-full border border-edge object-cover" />
        : <div className="grid h-28 w-28 place-items-center rounded-full bg-graphite text-edge"><UserRound size={48} strokeWidth={1} /></div>}
      <form onSubmit={upload} className="min-w-0 flex-1 basis-52 space-y-3">
        <h2 className="text-lg">Profile picture</h2>
        <ImagePicker files={files} onChange={setFiles} label={url ? "Choose replacement" : "Choose picture"} />
        <div className="flex flex-wrap gap-3">
          {files.length > 0 && <Save busy={busy} label="Upload picture" />}
          {url && <button type="button" className="btn btn-danger" onClick={remove}><Trash2 size={15} /> Delete picture</button>}
        </div>
      </form>
    </Glass>
  );
}

function ProfileForm({ initial }: { initial: Data }) {
  const [form, setForm] = useState(initial);
  const [interests, setInterests] = useState(initial.interests.join(", "));
  const { busy, errors, submit } = useSubmit();
  const ui = useUI();

  const save = submit(async () => {
    const { image_url: _image, ...fields } = form;
    const { updated_at: _updated, ...body } = fields as typeof fields & { updated_at?: string };
    const saved = await api.put<Data>("/api/profile", { ...body, interests: toTags(interests) });
    setForm((f) => ({ ...saved, image_url: f.image_url }));
    setInterests(saved.interests.join(", "));
    ui.success("Profile saved.");
  });

  const text = (key: "name" | "title" | "email" | "github_url" | "linkedin_url" | "intro" | "about" | "career_objectives", label: string, rows = 0, type = "text", max = 500) => (
    <Field label={label} error={errors[key]}>
      {rows ? <textarea className="input" rows={rows} maxLength={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
        : <input className="input" type={type} maxLength={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}
    </Field>
  );
  const setEducation = (education: Education[]) => setForm({ ...form, education });

  return (
    <>
      <Picture url={form.image_url} onChange={(image_url) => setForm((f) => ({ ...f, image_url }))} />
      <form onSubmit={save} className="space-y-5" noValidate>
        <Glass className="grid gap-4 p-5 sm:grid-cols-2">
          {text("name", "Name", 0, "text", 120)}
          {text("title", "Professional title", 0, "text", 160)}
          <div className="sm:col-span-2">{text("intro", "Short introduction (hero section)", 3, "text", 600)}</div>
          <div className="sm:col-span-2">{text("about", "About me", 6, "text", 6000)}</div>
          <div className="sm:col-span-2">{text("career_objectives", "Career objectives", 4, "text", 3000)}</div>
          <div className="sm:col-span-2"><Field label="Current learning interests (comma separated)" error={errors.interests}><input className="input" value={interests} onChange={(e) => setInterests(e.target.value)} /></Field></div>
          {text("email", "Public email address", 0, "email", 254)}
          {text("github_url", "GitHub URL", 0, "url")}
          {text("linkedin_url", "LinkedIn URL", 0, "url")}
        </Glass>
        <Glass className="space-y-4 p-5">
          <h2 className="text-lg">Education</h2>
          {form.education.map((entry, i) => {
            const set = (key: keyof Education, value: string) => setEducation(form.education.map((e, n) => (n === i ? { ...e, [key]: value } : e)));
            return (
              <fieldset key={i} className="grid gap-3 rounded-2xl border border-edge/60 p-4 sm:grid-cols-3">
                <legend className="px-2 text-sm text-silver">Entry {i + 1}</legend>
                <Field label="Degree or course" error={errors[`education.${i}.degree`]}><input className="input" maxLength={160} value={entry.degree} onChange={(e) => set("degree", e.target.value)} /></Field>
                <Field label="Institution" error={errors[`education.${i}.institution`]}><input className="input" maxLength={160} value={entry.institution} onChange={(e) => set("institution", e.target.value)} /></Field>
                <Field label="Period"><input className="input" maxLength={60} value={entry.period} onChange={(e) => set("period", e.target.value)} /></Field>
                <div className="sm:col-span-3"><Field label="Details (optional)"><textarea className="input" rows={2} maxLength={600} value={entry.details} onChange={(e) => set("details", e.target.value)} /></Field></div>
                <button type="button" className="btn btn-danger w-fit" onClick={() => setEducation(form.education.filter((_, n) => n !== i))}><Trash2 size={15} /> Remove entry</button>
              </fieldset>
            );
          })}
          <button type="button" className="btn" disabled={form.education.length >= 20} onClick={() => setEducation([...form.education, { degree: "", institution: "", period: "", details: "" }])}><Plus size={15} /> Add education</button>
        </Glass>
        <div className="flex justify-end"><Save busy={busy} label="Save profile" /></div>
      </form>
    </>
  );
}

export default function Profile() {
  const { data, error, loading, reload } = useLoad(() => api.get<Data>("/api/profile"));
  return (
    <>
      <PageTitle title="Profile settings" />
      {loading ? <Spinner /> : error || !data ? <ErrorState message={error} retry={reload} /> : <ProfileForm initial={data} />}
    </>
  );
}
