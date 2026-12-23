import { Eye, EyeOff, Lightbulb, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Empty, ErrorState, Field, Glass, ImagePicker, Modal, Pagination, Spinner, toTags } from "../components/ui";
import { useUI } from "../context/ui";
import { useLoad } from "../hooks/useLoad";
import { api, assetUrl } from "../services/api";
import { Idea, IDEA_STATUS, IdeaStatus, Page } from "../types";
import { PageTitle, Save, useSubmit } from "./shared";

const payload = (i: Idea) => ({ name: i.name, description: i.description, technologies: i.technologies, status: i.status, published: i.published });

function IdeaForm({ idea, onSaved, onClose }: { idea: Idea | null; onSaved: () => Promise<void>; onClose: () => void }) {
  const [current, setCurrent] = useState(idea);
  const [form, setForm] = useState({
    name: idea?.name ?? "", description: idea?.description ?? "", technologies: idea?.technologies.join(", ") ?? "",
    status: (idea?.status ?? "idea") as IdeaStatus, published: idea?.published ?? true,
  });
  const [files, setFiles] = useState<File[]>([]);
  const { busy, errors, submit } = useSubmit();
  const ui = useUI();

  const save = submit(async () => {
    const body = { ...form, technologies: toTags(form.technologies) };
    const saved = current ? await api.put<Idea>(`/api/ideas/${current.id}`, body) : await api.post<Idea>("/api/ideas", body);
    setCurrent(saved);
    onSaved();
    if (files.length) await api.upload(`/api/ideas/${saved.id}/image`, "file", files);
    await onSaved(); // the list is fresh before the form closes
    ui.success(idea ? "Idea updated." : "Idea added.");
    onClose();
  });

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <Field label="Idea name" error={errors.name}><input className="input" maxLength={140} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
      <Field label="Description" error={errors.description}><textarea className="input" rows={4} maxLength={5000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      <Field label="Technologies (comma separated)" error={errors.technologies}><input className="input" value={form.technologies} onChange={(e) => setForm({ ...form, technologies: e.target.value })} /></Field>
      <Field label="Development status" error={errors.status}>
        <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as IdeaStatus })}>
          {Object.entries(IDEA_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Field>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" className="h-5 w-5 accent-[#d9dbe0]" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> Published on the website
      </label>
      <div className="space-y-3">
        <p className="text-sm text-silver">Cover image (optional)</p>
        {current?.image_url && (
          <div className="flex flex-wrap items-center gap-3">
            <img src={assetUrl(current.image_url)} alt="Current cover" className="h-24 rounded-xl" />
            <button type="button" className="btn btn-danger" onClick={async () => {
              try { setCurrent(await api.delete<Idea>(`/api/ideas/${current.id}/image`)); onSaved(); ui.success("Cover removed."); } catch (e) { ui.fail(e); }
            }}>Remove cover</button>
          </div>
        )}
        <ImagePicker files={files} onChange={setFiles} label="Choose cover" />
      </div>
      <div className="flex justify-end gap-3"><button type="button" className="btn" onClick={onClose}>Cancel</button><Save busy={busy} label={current ? "Save changes" : "Add idea"} /></div>
    </form>
  );
}

export default function Ideas() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api.get<Page<Idea>>(`/api/admin/ideas?page=${page}`), String(page));
  const [editing, setEditing] = useState<Idea | "new" | null>(null);
  const ui = useUI();

  const toggle = async (idea: Idea) => {
    try {
      await api.put(`/api/ideas/${idea.id}`, { ...payload(idea), published: !idea.published });
      ui.success(idea.published ? "Idea hidden." : "Idea published.");
      await reload();
    } catch (e) { ui.fail(e); }
  };
  const remove = async (idea: Idea) => {
    if (!(await ui.confirm("Delete idea?", `"${idea.name}" will be permanently removed.`))) return;
    try {
      await api.delete(`/api/ideas/${idea.id}`);
      ui.success("Idea deleted.");
      if (data?.items.length === 1 && page > 1) setPage(page - 1); else await reload();
    } catch (e) { ui.fail(e); }
  };

  return (
    <>
      <PageTitle title="Upcoming project ideas"><button className="btn btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add idea</button></PageTitle>
      {!data && loading ? <Spinner /> : error || !data ? <ErrorState message={error} retry={reload} /> : !data.items.length ? (
        <Empty icon={<Lightbulb />} title="No ideas yet">Write down what you want to build next.</Empty>
      ) : (
        <ul className="space-y-3">
          {data.items.map((idea) => (
            <li key={idea.id}>
              <Glass className="flex flex-wrap items-center gap-4 !rounded-2xl p-3">
                <div className="min-w-0 flex-1 basis-40 pl-1">
                  <p className="font-medium break-words">{idea.name}</p>
                  <p className="text-sm text-silver">{IDEA_STATUS[idea.status]} · {idea.published ? "Public" : "Hidden"}</p>
                </div>
                <div className="flex gap-2">
                  <button className="btn btn-icon" aria-label={`${idea.published ? "Hide" : "Publish"} ${idea.name}`} onClick={() => toggle(idea)}>{idea.published ? <Eye size={16} /> : <EyeOff size={16} />}</button>
                  <button className="btn btn-icon" aria-label={`Edit ${idea.name}`} onClick={() => setEditing(idea)}><Pencil size={16} /></button>
                  <button className="btn btn-icon btn-danger" aria-label={`Delete ${idea.name}`} onClick={() => remove(idea)}><Trash2 size={16} /></button>
                </div>
              </Glass>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination page={page} pageSize={data.page_size} total={data.total} onPage={setPage} />}
      <Modal open={!!editing} title={editing === "new" ? "New idea" : "Edit idea"} onClose={() => setEditing(null)}>
        {editing && <IdeaForm idea={editing === "new" ? null : editing} onSaved={reload} onClose={() => setEditing(null)} />}
      </Modal>
    </>
  );
}
