import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowDownRight, Send, UserRound } from "lucide-react";
import { assetUrl } from "../services/api";
import { Profile } from "../types";
import { scrollToSection } from "./Navbar";
import { GitHubIcon, LinkedInIcon } from "./ui";

const rise = (delay: number) => ({ initial: { opacity: 0, y: 22 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] as const } });

export default function Hero({ profile }: { profile: Profile }) {
  const reduced = useReducedMotion();
  const { scrollY } = useScroll();
  const lift = useTransform(scrollY, [0, 700], [0, reduced ? 0 : 70]);

  return (
    <section id="home" className="mx-auto grid min-h-[calc(100svh-6rem)] max-w-6xl items-center gap-10 px-5 py-14 md:grid-cols-[1.25fr_1fr]">
      <div className="min-w-0 max-md:order-2 max-md:text-center">
        {profile.title && <motion.p {...rise(0)} className="mb-4 text-lg text-silver">{profile.title}</motion.p>}
        <motion.h1 {...rise(0.08)} className="break-words text-5xl leading-[1.02] font-semibold sm:text-6xl lg:text-7xl">
          {profile.name || "This portfolio is being set up"}
        </motion.h1>
        {profile.intro && <motion.p {...rise(0.16)} className="mt-6 max-w-xl text-lg leading-relaxed whitespace-pre-line text-silver max-md:mx-auto">{profile.intro}</motion.p>}
        <motion.div {...rise(0.24)} className="mt-9 flex flex-wrap items-center gap-3 max-md:justify-center">
          <button className="btn btn-primary" onClick={() => scrollToSection("projects")}>View Projects <ArrowDownRight size={16} /></button>
          <button className="btn" onClick={() => scrollToSection("contact")}>Contact Me <Send size={15} /></button>
          {profile.github_url && <a className="btn btn-icon" href={profile.github_url} target="_blank" rel="noreferrer" aria-label="GitHub"><GitHubIcon /></a>}
          {profile.linkedin_url && <a className="btn btn-icon" href={profile.linkedin_url} target="_blank" rel="noreferrer" aria-label="LinkedIn"><LinkedInIcon /></a>}
        </motion.div>
      </div>
      <motion.div style={{ y: lift }} className="max-md:order-1">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} className="lens mx-auto w-full max-w-[17rem] sm:max-w-sm">
          <div className="glass !absolute inset-3.5 overflow-hidden !rounded-full">
            {profile.image_url ? (
              <img src={assetUrl(profile.image_url)} alt={profile.name ? `Portrait of ${profile.name}` : "Profile portrait"} className="absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] rounded-full object-cover" />
            ) : (
              <div className="absolute inset-2 grid place-items-center rounded-full bg-graphite/60 text-edge"><UserRound size={96} strokeWidth={1} aria-label="No profile picture yet" /></div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}
