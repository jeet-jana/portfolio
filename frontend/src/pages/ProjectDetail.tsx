import { motion } from "framer-motion";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { pageFade } from "../animations";
import Navbar from "../components/Navbar";
import { ErrorState, GitHubIcon, Glass, Modal, Spinner, Tags } from "../components/ui";
import { useLoad } from "../hooks/useLoad";
import { api, assetUrl } from "../services/api";
import { Project, PROJECT_STATUS } from "../types";

export default function ProjectDetail() {
  const { id = "" } = useParams();
  const { data: project, error, loading, reload } = useLoad(() => api.get<Project>(`/api/projects/${encodeURIComponent(id)}`), id);
  const [selected, setSelected] = useState(0);
  const [zoom, setZoom] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); setSelected(0); }, [id]);
  useEffect(() => { if (project) document.title = project.name; }, [project]);
  const image = project?.images[selected] ?? project?.images[0];

  return (
    <motion.div {...pageFade}>
      <Navbar />
      <main className="mx-auto max-w-5xl px-5 py-12">
        <Link to="/#projects" className="btn mb-8"><ArrowLeft size={16} /> All projects</Link>
        {loading ? <Spinner /> : error || !project ? <ErrorState message={error} retry={reload} /> : (
          <article>
            <div className="mb-4 flex flex-wrap gap-2">
              {project.category && <span className="chip">{project.category}</span>}
              <span className="chip">{PROJECT_STATUS[project.status]}</span>
            </div>
            <h1 className="text-4xl font-semibold break-words sm:text-5xl">{project.name}</h1>
            <div className="mt-6 flex flex-wrap gap-3">
              {project.live_url && <a className="btn btn-primary" href={project.live_url} target="_blank" rel="noreferrer">Live demo <ExternalLink size={15} /></a>}
              {project.github_url && <a className="btn" href={project.github_url} target="_blank" rel="noreferrer"><GitHubIcon size={16} /> Source code</a>}
            </div>
            {image && (
              <Glass className="mt-10 p-2">
                <button className="block w-full cursor-zoom-in" onClick={() => setZoom(true)} aria-label="Enlarge image">
                  <img src={assetUrl(image.url)} alt={`${project.name}, image ${selected + 1}`} width={image.width} height={image.height} className="max-h-[70vh] w-full rounded-2xl object-contain" />
                </button>
              </Glass>
            )}
            {project.images.length > 1 && (
              <div className="mt-3 flex gap-3 overflow-x-auto p-1">
                {project.images.map((img, i) => (
                  <button key={img.id} onClick={() => setSelected(i)} aria-label={`Show image ${i + 1}`} aria-pressed={i === selected} className="shrink-0 rounded-xl border border-edge aria-pressed:border-platinum">
                    <img src={assetUrl(img.url)} alt="" className="h-16 w-24 rounded-xl object-cover" />
                  </button>
                ))}
              </div>
            )}
            <Glass className="mt-8 p-6 sm:p-8">
              <p className="leading-relaxed break-words whitespace-pre-line text-silver">{project.description}</p>
              {project.technologies.length > 0 && <><h2 className="mt-8 mb-3 text-lg">Technology stack</h2><Tags items={project.technologies} /></>}
            </Glass>
            <Modal open={zoom} title={project.name} onClose={() => setZoom(false)}>
              {image && <img src={assetUrl(image.url)} alt="" className="w-full rounded-2xl" />}
            </Modal>
          </article>
        )}
      </main>
    </motion.div>
  );
}
