import { motion } from "framer-motion";
import { FolderOpen, GraduationCap, Layers, Lightbulb, UserRound } from "lucide-react";
import { ReactNode, useState } from "react";
import { Link } from "react-router-dom";
import { reveal, stagger } from "../animations";
import { api, assetUrl } from "../services/api";
import { IDEA_STATUS, Idea, Page, Profile, PROJECT_STATUS, Project, ProjectPage, Skills } from "../types";
import { Empty, Glass, Pagination, Tags } from "./ui";
import { useUI } from "../context/ui";

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl px-5 py-20">
      <motion.h2 {...reveal} className="mb-10 text-3xl font-semibold sm:text-4xl">{title}</motion.h2>
      {children}
    </section>
  );
}

export function About({ profile }: { profile: Profile }) {
  const blocks = [
    ["Introduction", profile.about], ["Career objectives", profile.career_objectives],
  ].filter(([, text]) => text);
  const empty = !blocks.length && !profile.education.length && !profile.interests.length;
  return (
    <Section id="about" title="About me">
      {empty ? <Empty icon={<UserRound />} title="The story is not written yet">An introduction and education details will appear here.</Empty> : (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <motion.div {...reveal} className="space-y-5">
            {blocks.map(([heading, text]) => (
              <Glass key={heading} className="p-6 sm:p-8">
                <h3 className="mb-3 text-lg">{heading}</h3>
                <p className="leading-relaxed break-words whitespace-pre-line text-silver">{text}</p>
              </Glass>
            ))}
          </motion.div>
          <motion.div {...reveal} className="space-y-5">
            {profile.image_url && <img src={assetUrl(profile.image_url)} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-3xl border border-edge/70 object-cover" />}
            {profile.education.length > 0 && (
              <Glass className="p-6">
                <h3 className="mb-4 flex items-center gap-2 text-lg"><GraduationCap size={18} /> Education</h3>
                <ul className="space-y-4">
                  {profile.education.map((e, i) => (
                    <li key={i} className="border-l border-edge pl-4">
                      <p className="font-medium">{e.degree}</p>
                      <p className="text-sm text-silver">{e.institution}{e.period && ` · ${e.period}`}</p>
                      {e.details && <p className="mt-1 text-sm whitespace-pre-line text-silver">{e.details}</p>}
                    </li>
                  ))}
                </ul>
              </Glass>
            )}
            {profile.interests.length > 0 && <Glass className="p-6"><h3 className="mb-4 text-lg">Currently learning</h3><Tags items={profile.interests} /></Glass>}
          </motion.div>
        </div>
      )}
    </Section>
  );
}

export function SkillsSection({ data }: { data: Skills }) {
  const groups = [...data.categories, { id: null, name: data.categories.length ? "Other" : "" }]
    .map((c) => ({ ...c, skills: data.skills.filter((s) => s.category_id === c.id) }))
    .filter((g) => g.skills.length);
  return (
    <Section id="skills" title="Skills">
      {!groups.length ? <Empty icon={<Layers />} title="No skills listed yet">Skills will appear here as they are added.</Empty> : (
        <div className="space-y-10">
          {groups.map((group) => (
            <div key={group.id ?? "other"}>
              {group.name && <h3 className="mb-4 text-lg text-silver">{group.name}</h3>}
              <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                {group.skills.map((skill, i) => (
                  <motion.li key={skill.id} {...stagger(i)} whileHover={{ y: -4 }} className="min-w-0">
                    <Glass interactive className="h-full !rounded-2xl p-4">
                      <div className="flex items-center gap-3">
                        {skill.icon_url && <img src={assetUrl(skill.icon_url)} alt="" className="h-9 w-9 shrink-0 rounded-lg object-contain" />}
                        <p className="min-w-0 font-medium break-words">{skill.name}</p>
                      </div>
                      {skill.proficiency !== null && (
                        <div className="mt-4">
                          <div className="h-1 overflow-hidden rounded-full bg-white/10" role="meter" aria-label={`${skill.name} proficiency`} aria-valuenow={skill.proficiency} aria-valuemin={0} aria-valuemax={100}>
                            <motion.div className="h-full bg-platinum" initial={{ width: 0 }} whileInView={{ width: `${skill.proficiency}%` }} viewport={{ once: true }} transition={{ duration: 0.9 }} />
                          </div>
                          <p className="mt-1.5 text-right text-xs text-silver">{skill.proficiency}%</p>
                        </div>
                      )}
                    </Glass>
                  </motion.li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

export function ProjectCard({ project, index }: { project: Project; index: number }) {
  const cover = project.images[0];
  return (
    <motion.article {...stagger(index)} whileHover={{ y: -6 }} className="min-w-0">
      <Glass interactive className="flex h-full flex-col overflow-hidden">
        <Link to={`/projects/${project.id}`} tabIndex={-1} aria-hidden className="block aspect-video overflow-hidden border-b border-edge/50 bg-graphite">
          {cover ? <img src={assetUrl(cover.url)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-edge"><FolderOpen size={40} strokeWidth={1} /></span>}
        </Link>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <div className="flex flex-wrap gap-2">
            {project.category && <span className="chip">{project.category}</span>}
            <span className="chip">{PROJECT_STATUS[project.status]}</span>
          </div>
          <h3 className="text-xl break-words">{project.name}</h3>
          <p className="line-clamp-3 text-sm leading-relaxed break-words text-silver">{project.description}</p>
          <Tags items={project.technologies} />
          <div className="mt-auto pt-2"><Link className="btn" to={`/projects/${project.id}`} aria-label={`View details of ${project.name}`}>View details</Link></div>
        </div>
      </Glass>
    </motion.article>
  );
}

export function ProjectsSection({ initial }: { initial: ProjectPage }) {
  const [data, setData] = useState(initial);
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const ui = useUI();
  const load = async (page: number, next: string) => {
    setBusy(true);
    try {
      setData(await api.get<ProjectPage>(`/api/projects?page=${page}&category=${encodeURIComponent(next)}`));
      setCategory(next);
    } catch (e) { ui.fail(e); } finally { setBusy(false); }
  };
  return (
    <Section id="projects" title="Projects">
      {data.categories.length > 0 && (
        <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          {["", ...data.categories].map((c) => (
            <button key={c} disabled={busy} aria-pressed={category === c} onClick={() => load(1, c)} className="btn !min-h-9 aria-pressed:!border-platinum aria-pressed:!bg-white/15">{c || "All"}</button>
          ))}
        </div>
      )}
      {!data.items.length ? <Empty icon={<FolderOpen />} title="No projects published yet">Finished work will be showcased here.</Empty> : (
        <div className={`grid gap-5 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${busy ? "opacity-50" : ""}`}>
          {data.items.map((p, i) => <ProjectCard key={p.id} project={p} index={i} />)}
        </div>
      )}
      <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={(p) => load(p, category)} />
    </Section>
  );
}

export function IdeasSection({ initial }: { initial: Page<Idea> }) {
  const [data, setData] = useState(initial);
  const ui = useUI();
  const load = (page: number) => api.get<Page<Idea>>(`/api/ideas?page=${page}`).then(setData).catch(ui.fail);
  return (
    <Section id="ideas" title="Upcoming ideas">
      {!data.items.length ? <Empty icon={<Lightbulb />} title="No upcoming ideas yet">Plans for what to build next will show up here.</Empty> : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((idea, i) => (
            <motion.article key={idea.id} {...stagger(i)} whileHover={{ y: -5 }} className="min-w-0">
              <Glass interactive className="flex h-full flex-col overflow-hidden">
                {idea.image_url && <img src={assetUrl(idea.image_url)} alt="" loading="lazy" className="aspect-video w-full object-cover" />}
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <span className="chip w-fit">{IDEA_STATUS[idea.status]}</span>
                  <h3 className="text-xl break-words">{idea.name}</h3>
                  <p className="text-sm leading-relaxed break-words whitespace-pre-line text-silver">{idea.description}</p>
                  <div className="mt-auto"><Tags items={idea.technologies} /></div>
                </div>
              </Glass>
            </motion.article>
          ))}
        </div>
      )}
      <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={load} />
    </Section>
  );
}
