import { Eye, EyeOff, FolderOpen, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { Empty, ErrorState, Field, Glass, ImagePicker, Modal, Pagination, Spinner, toTags } from "../components/ui";
import { useUI } from "../context/ui";
import { useLoad } from "../hooks/useLoad";
import { api, assetUrl } from "../services/api";
import { Project, PROJECT_STATUS, ProjectPage, ProjectStatus } from "../types";
import { PageTitle, Save, useSubmit } from "./shared";

const blank = { name: "", description: "", category: "", status: "completed" as ProjectStatus, technologies: "", github_url: "", live_url: "", visible: true };
const payload = (p: Project) => ({
  name: p.name, description: p.description, category: p.category, status: p.status, technologies: p.technologies,
  github_url: p.github_url, live_url: p.live_url, visible: p.visible,
});

function ProjectForm({ project, categories, onSaved, onClose }: { project: Project | null; categories: string[]; onSaved: () => Promise<void>; onClose: () => void }) {
  const [current, setCurrent] = useState(project);
  const [form, setForm] = useState(project ? { ...payload(project), technologies: project.technologies.join(", ") } : blank);
  const [files, setFiles] = useState<File[]>([]);
  const { busy, errors, submit } = useSubmit();
  const ui = useUI();
  const set = (key: keyof typeof blank) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  const save = submit(async () => {
    const body = { ...form, technologies: toTags(form.technologies) };
    let saved = current
      ? await api.put<Project>(`/api/projects/${current.id}`, body)
      : await api.post<Project>("/api/projects", body);
    setCurrent(saved); // a failed upload can be retried without creating a duplicate
    onSaved();
    // One request per image keeps each request small for hosting proxies.
    for (let i = 0; i < files.length; i++) {
      saved = await api.upload<Project>(`/api/projects/${saved.id}/images`, "files", [files[i]]);
      setCurrent(saved);
      setFiles(files.slice(i + 1)); // what is left if a later one fails
    }
    await onSaved(); // the list is fresh before the form closes
    ui.success(project ? "Project updated." : "Project created.");
    onClose();
  });

  const imageAction = async (action: () => Promise<Project>, message: string) => {
    try { setCurrent(await action()); onSaved(); ui.success(message); } catch (e) { ui.fail(e); }
  };

  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2" noValidate>
      <div className="sm:col-span-2"><Field label="Project name" error={errors.name}><input className="input" maxLength={140} value={form.name} onChange={set("name")} /></Field></div>
      <div className="sm:col-span-2"><Field label="Description" error={errors.description}><textarea className="input" rows={5} maxLength={10000} value={form.description} onChange={set("description")} /></Field></div>
      <Field label="Category" error={errors.category}>
        <input className="input" list="project-categories" maxLength={80} value={form.category} onChange={set("category")} />
        <datalist id="project-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      </Field>
      <Field label="Status" error={errors.status}>
        <select className="input" value={form.status} onChange={set("status")}>{Object.entries(PROJECT_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </Field>
      <div className="sm:col-span-2"><Field label="Technologies (comma separated)" error={errors.technologies}><input className="input" value={form.technologies} onChange={set("technologies")} /></Field></div>
      <Field label="GitHub repository URL" error={errors.github_url}><input className="input" type="url" value={form.github_url} onChange={set("github_url")} /></Field>
      <Field label="Live deployment URL (optional)" error={errors.live_url}><input className="input" type="url" value={form.live_url} onChange={set("live_url")} /></Field>
      <label className="flex items-center gap-3 text-sm sm:col-span-2">
        <input type="checkbox" className="h-5 w-5 accent-[#d9dbe0]" checked={form.visible} onChange={(e) => setForm({ ...form, visible: e.target.checked })} />
        Visible on the public website
      </label>
      <div className="space-y-3 sm:col-span-2">
        <p className="text-sm text-silver">Images (up to 12, the first one is the cover)</p>
        {!!current?.images.length && (
          <ul className="flex flex-wrap gap-3">
            {current.images.map((img, i) => (
              <li key={img.id} className="w-32">
                <img src={assetUrl(img.url)} alt={`Saved image ${i + 1}`} className="h-24 w-32 rounded-xl border border-edge object-cover" />
                <div className="mt-1 flex justify-center gap-1">
                  <button type="button" className="btn btn-icon !min-h-8 !w-8" aria-label={`Use image ${i + 1} as cover`} disabled={i === 0}
                    onClick={() => imageAction(() => api.put(`/api/projects/${current.id}/images/order`, { ids: [img.id, ...current.images.filter((x) => x.id !== img.id).map((x) => x.id)] }), "Cover updated.")}><Star size={14} fill={i === 0 ? "currentColor" : "none"} /></button>
                  <button type="button" className="btn btn-icon btn-danger !min-h-8 !w-8" aria-label={`Delete image ${i + 1}`}
                    onClick={async () => { if (await ui.confirm("Delete this image?", "It is removed from storage immediately.")) await imageAction(() => api.delete(`/api/projects/${current.id}/images/${img.id}`), "Image deleted."); }}><Trash2 size={14} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <ImagePicker multiple files={files} onChange={setFiles} label="Choose images" />
      </div>
      <div className="flex justify-end gap-3 sm:col-span-2">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <Save busy={busy} label={current ? "Save changes" : "Create project"} />
      </div>
    </form>
  );
}

export default function Projects() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api.get<ProjectPage>(`/api/admin/projects?page=${page}`), String(page));
  const [editing, setEditing] = useState<Project | "new" | null>(null);
  const ui = useUI();

  const toggle = async (p: Project) => {
    try {
      await api.put(`/api/projects/${p.id}`, { ...payload(p), visible: !p.visible });
      ui.success(p.visible ? "Project hidden." : "Project is now public.");
      await reload();
    } catch (e) { ui.fail(e); }
  };
  const remove = async (p: Project) => {
    if (!(await ui.confirm("Delete project?", `"${p.name}" and its images will be permanently removed.`))) return;
    try {
      await api.delete(`/api/projects/${p.id}`);
      ui.success("Project deleted.");
      if (data?.items.length === 1 && page > 1) setPage(page - 1); else await reload();
    } catch (e) { ui.fail(e); }
  };

  return (
    <>
      <PageTitle title="Manage projects"><button className="btn btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add project</button></PageTitle>
      {!data && loading ? <Spinner /> : error || !data ? <ErrorState message={error} retry={reload} /> : !data.items.length ? (
        <Empty icon={<FolderOpen />} title="No projects yet">Add your first project to show it on the website.</Empty>
      ) : (
        <ul className="space-y-3">
          {data.items.map((p) => (
            <li key={p.id}>
              <Glass className="flex flex-wrap items-center gap-4 !rounded-2xl p-3">
                <div className="grid h-16 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-graphite text-edge">
                  {p.images[0] ? <img src={assetUrl(p.images[0].url)} alt="" className="h-full w-full object-cover" /> : <FolderOpen />}
                </div>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-medium break-words">{p.name}</p>
                  <p className="text-sm text-silver">{PROJECT_STATUS[p.status]}{p.category && ` · ${p.category}`} · {p.visible ? "Public" : "Hidden"}</p>
                </div>
                <div className="flex gap-2">
                  <button className="btn btn-icon" aria-label={`${p.visible ? "Hide" : "Publish"} ${p.name}`} onClick={() => toggle(p)}>{p.visible ? <Eye size={16} /> : <EyeOff size={16} />}</button>
                  <button className="btn btn-icon" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil size={16} /></button>
                  <button className="btn btn-icon btn-danger" aria-label={`Delete ${p.name}`} onClick={() => remove(p)}><Trash2 size={16} /></button>
                </div>
              </Glass>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination page={page} pageSize={data.page_size} total={data.total} onPage={setPage} />}
      <Modal open={!!editing} title={editing === "new" ? "New project" : "Edit project"} onClose={() => setEditing(null)}>
        {editing && <ProjectForm project={editing === "new" ? null : editing} categories={data?.categories ?? []} onSaved={reload} onClose={() => setEditing(null)} />}
      </Modal>
    </>
  );
}
