import { ArrowDown, ArrowUp, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Empty, ErrorState, Field, Glass, ImagePicker, Modal, Spinner } from "../components/ui";
import { useUI } from "../context/ui";
import { useLoad } from "../hooks/useLoad";
import { api, assetUrl } from "../services/api";
import { Category, Skill, Skills as Data } from "../types";
import { PageTitle, Save, useSubmit } from "./shared";

function SkillForm({ skill, categories, onSaved, onClose }: { skill: Skill | null; categories: Category[]; onSaved: () => Promise<void>; onClose: () => void }) {
  const [current, setCurrent] = useState(skill);
  const [name, setName] = useState(skill?.name ?? "");
  const [category, setCategory] = useState(String(skill?.category_id ?? ""));
  const [level, setLevel] = useState(String(skill?.proficiency ?? ""));
  const [files, setFiles] = useState<File[]>([]);
  const { busy, errors, submit } = useSubmit();
  const ui = useUI();

  const save = submit(async () => {
    const body = { name, category_id: category ? Number(category) : null, proficiency: level === "" ? null : Number(level) };
    const saved = current ? await api.put<Skill>(`/api/skills/${current.id}`, body) : await api.post<Skill>("/api/skills", body);
    setCurrent(saved);
    onSaved();
    if (files.length) await api.upload(`/api/skills/${saved.id}/icon`, "file", files);
    await onSaved(); // the list is fresh before the form closes
    ui.success(skill ? "Skill updated." : "Skill added.");
    onClose();
  });

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <Field label="Skill name" error={errors.name}><input className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Category" error={errors.category_id}>
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">No category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <Field label="Proficiency, 0 to 100 (leave empty to hide)" error={errors.proficiency}><input className="input" type="number" min={0} max={100} value={level} onChange={(e) => setLevel(e.target.value)} /></Field>
      <div className="space-y-3">
        <p className="text-sm text-silver">Logo or icon (optional, PNG, JPEG, WebP or GIF)</p>
        {current?.icon_url && (
          <div className="flex items-center gap-3">
            <img src={assetUrl(current.icon_url)} alt="Current icon" className="h-12 w-12 rounded-lg object-contain" />
            <button type="button" className="btn btn-danger" onClick={async () => {
              try { setCurrent(await api.delete<Skill>(`/api/skills/${current.id}/icon`)); onSaved(); ui.success("Icon removed."); } catch (e) { ui.fail(e); }
            }}>Remove icon</button>
          </div>
        )}
        <ImagePicker files={files} onChange={setFiles} label="Choose icon" />
      </div>
      <div className="flex justify-end gap-3"><button type="button" className="btn" onClick={onClose}>Cancel</button><Save busy={busy} label={current ? "Save changes" : "Add skill"} /></div>
    </form>
  );
}

function CategoryRow({ category, index, count, onMove, onChanged }: { category: Category; index: number; count: number; onMove: (by: number) => void; onChanged: () => void }) {
  const [name, setName] = useState(category.name);
  const { busy, submit } = useSubmit();
  const ui = useUI();
  const rename = submit(async () => { await api.put(`/api/skill-categories/${category.id}`, { name }); ui.success("Category renamed."); onChanged(); });
  const remove = async () => {
    if (!(await ui.confirm("Delete category?", `Skills in "${category.name}" are kept and become uncategorised.`))) return;
    try { await api.delete(`/api/skill-categories/${category.id}`); ui.success("Category deleted."); onChanged(); } catch (e) { ui.fail(e); }
  };
  return (
    <li>
      <form onSubmit={rename} className="flex flex-wrap gap-2">
        <input className="input min-w-0 basis-full sm:!w-auto sm:flex-1 sm:basis-0" aria-label={`Name of category ${category.name}`} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <button className="btn" disabled={busy || name.trim() === category.name || !name.trim()}>Rename</button>
        <button type="button" className="btn btn-icon" aria-label={`Move category ${category.name} up`} disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp size={15} /></button>
        <button type="button" className="btn btn-icon" aria-label={`Move category ${category.name} down`} disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown size={15} /></button>
        <button type="button" className="btn btn-icon btn-danger" aria-label={`Delete category ${category.name}`} onClick={remove}><Trash2 size={15} /></button>
      </form>
    </li>
  );
}

const swapped = (ids: number[], a: number, b: number) => ids.map((id) => (id === a ? b : id === b ? a : id));

export default function Skills() {
  const { data, error, loading, reload } = useLoad(() => api.get<Data>("/api/skills"));
  const [editing, setEditing] = useState<Skill | "new" | null>(null);
  const [newCategory, setNewCategory] = useState("");
  const { busy, errors, submit } = useSubmit();
  const ui = useUI();

  const addCategory = submit(async () => {
    await api.post("/api/skill-categories", { name: newCategory });
    setNewCategory("");
    ui.success("Category added.");
    await reload();
  });
  const reorder = async (path: string, ids: number[]) => {
    try { await api.put(path, { ids }); await reload(); ui.success("Order saved."); } catch (e) { ui.fail(e); }
  };
  const remove = async (skill: Skill) => {
    if (!(await ui.confirm("Delete skill?", `"${skill.name}" will be removed from the website.`))) return;
    try { await api.delete(`/api/skills/${skill.id}`); ui.success("Skill deleted."); await reload(); } catch (e) { ui.fail(e); }
  };

  if (!data) return loading ? <Spinner /> : <ErrorState message={error} retry={reload} />;
  const groups = [...data.categories, { id: null, name: "No category" }]
    .map((c) => ({ ...c, skills: data.skills.filter((s) => s.category_id === c.id) }))
    .filter((g) => g.skills.length);

  return (
    <>
      <PageTitle title="Manage skills"><button className="btn btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add skill</button></PageTitle>
      <Glass className="mb-6 p-5">
        <h2 className="mb-3 text-lg">Categories</h2>
        <ul className="space-y-2">
          {data.categories.map((c, i) => (
            <CategoryRow key={c.id} category={c} index={i} count={data.categories.length} onChanged={reload}
              onMove={(by) => reorder("/api/skill-categories/reorder", swapped(data.categories.map((x) => x.id), c.id, data.categories[i + by].id))} />
          ))}
        </ul>
        <form onSubmit={addCategory} className="mt-3 flex gap-2">
          <input className="input min-w-0" placeholder="New category" aria-label="New category name" maxLength={80} value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
          <button className="btn shrink-0" disabled={busy || !newCategory.trim()}>Add category</button>
        </form>
        {errors.name && <p className="error-text" role="alert">{errors.name}</p>}
      </Glass>
      {!data.skills.length ? <Empty icon={<Layers />} title="No skills yet">Add your first skill.</Empty> : groups.map((group) => (
        <section key={group.id ?? "none"} className="mb-6">
          <h2 className="mb-2 text-silver">{group.name}</h2>
          <ul className="space-y-2">
            {group.skills.map((s, i) => {
              const move = (by: number) => reorder("/api/skills/reorder", swapped(data.skills.map((x) => x.id), s.id, group.skills[i + by].id));
              return (
                <li key={s.id}>
                  <Glass className="flex flex-wrap items-center gap-3 !rounded-2xl p-3">
                    {s.icon_url && <img src={assetUrl(s.icon_url)} alt="" className="h-9 w-9 rounded-lg object-contain" />}
                    <p className="min-w-0 flex-1 basis-32 break-words">{s.name}{s.proficiency !== null && <span className="text-sm text-silver"> · {s.proficiency}%</span>}</p>
                    <div className="flex gap-2">
                      <button className="btn btn-icon" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => move(-1)}><ArrowUp size={15} /></button>
                      <button className="btn btn-icon" aria-label={`Move ${s.name} down`} disabled={i === group.skills.length - 1} onClick={() => move(1)}><ArrowDown size={15} /></button>
                      <button className="btn btn-icon" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}><Pencil size={15} /></button>
                      <button className="btn btn-icon btn-danger" aria-label={`Delete ${s.name}`} onClick={() => remove(s)}><Trash2 size={15} /></button>
                    </div>
                  </Glass>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <Modal open={!!editing} title={editing === "new" ? "New skill" : "Edit skill"} onClose={() => setEditing(null)} narrow>
        {editing && <SkillForm skill={editing === "new" ? null : editing} categories={data.categories} onSaved={reload} onClose={() => setEditing(null)} />}
      </Modal>
    </>
  );
}
