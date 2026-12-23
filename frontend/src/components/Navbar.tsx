import { AnimatePresence, motion } from "framer-motion";
import { Lock, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

export const SECTIONS = [
  ["home", "Home"], ["about", "About"], ["skills", "Skills"], ["projects", "Projects"],
  ["ideas", "Upcoming Ideas"], ["contact", "Contact"],
] as const;

export const scrollToSection = (id: string) => document.getElementById(id)?.scrollIntoView();

export default function Navbar({ name }: { name?: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("home");
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (pathname !== "/") return;
    const onScroll = () => {
      let current = "home";
      for (const [id] of SECTIONS) if ((document.getElementById(id)?.getBoundingClientRect().top ?? 1e9) < window.innerHeight * 0.4) current = id;
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 2) current = "contact";
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);

  const go = (id: string) => {
    setOpen(false);
    navigate(`/#${id}`);
    scrollToSection(id);
  };

  const links = SECTIONS.map(([id, label]) => (
    <a key={id} href={`/#${id}`} onClick={(e) => { e.preventDefault(); go(id); }}
      aria-current={pathname === "/" && active === id ? "true" : undefined}
      className="rounded-full px-3 py-2 text-sm text-silver transition hover:bg-white/5 hover:text-snow aria-current:bg-white/10 aria-current:text-snow">
      {label}
    </a>
  ));

  return (
    <header className="sticky top-3 z-40 mx-auto max-w-6xl px-3 sm:px-5">
      <div className="glass !rounded-[1.75rem] !bg-ink/55 px-4 py-2">
        <div className="flex items-center justify-between gap-3">
          <a href="/#home" onClick={(e) => { e.preventDefault(); go("home"); }} className="truncate py-2 pl-2 font-display text-base font-semibold">
            {name || "Portfolio"}
          </a>
          <nav aria-label="Main" className="hidden items-center gap-0.5 lg:flex">{links}</nav>
          <div className="flex items-center gap-2">
            <Link to="/admin/login" className="btn !min-h-9 !px-4 max-sm:hidden"><Lock size={14} /> Admin Login</Link>
            <button className="btn btn-icon lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <motion.nav aria-label="Mobile" className="overflow-hidden lg:hidden" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              <div className="flex flex-col gap-1 py-3">
                {links}
                <Link to="/admin/login" className="rounded-full px-3 py-2 text-sm text-silver sm:hidden">Admin Login</Link>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
