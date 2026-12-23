import { motion } from "framer-motion";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { pageFade } from "../animations";
import Contact from "../components/Contact";
import Hero from "../components/Hero";
import Navbar, { scrollToSection } from "../components/Navbar";
import { About, IdeasSection, ProjectsSection, SkillsSection } from "../components/Sections";
import { ErrorState, Spinner } from "../components/ui";
import { useLoad } from "../hooks/useLoad";
import { api } from "../services/api";
import { Idea, Page, Profile, ProjectPage, Skills, SocialLink } from "../types";

export default function Home() {
  const { data, error, reload } = useLoad(() => Promise.all([
    api.get<Profile>("/api/profile"), api.get<Skills>("/api/skills"), api.get<ProjectPage>("/api/projects"),
    api.get<Page<Idea>>("/api/ideas"), api.get<SocialLink[]>("/api/social-links"),
  ]));
  const { hash } = useLocation();
  const ready = !!data;

  // Scroll once the content exists, so deep links land in the right place.
  useEffect(() => { if (ready && hash) scrollToSection(hash.slice(1)); }, [ready]);
  useEffect(() => { document.title = data?.[0].name ? `${data[0].name} | Portfolio` : "Portfolio"; }, [data]);

  if (error && !data) return <main className="px-5 pt-32"><ErrorState message={error} retry={reload} /></main>;
  if (!data) return <main className="pt-32"><Spinner label="Loading portfolio" /></main>;
  const [profile, skills, projects, ideas, links] = data;

  return (
    <motion.div {...pageFade}>
      <Navbar name={profile.name} />
      <main>
        <Hero profile={profile} />
        <About profile={profile} />
        <SkillsSection data={skills} />
        <ProjectsSection initial={projects} />
        <IdeasSection initial={ideas} />
        <Contact profile={profile} links={links} />
      </main>
      <footer className="border-t border-edge/40 px-5 py-8 text-center text-sm text-silver">
        © {new Date().getFullYear()} {profile.name}
      </footer>
    </motion.div>
  );
}
