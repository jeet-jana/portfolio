import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, FolderKanban, Inbox, KeyRound, Layers, LayoutDashboard, Lightbulb, Link2, LogOut, Menu, PanelLeftClose, PanelLeftOpen, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { pageFade } from "../animations";
import { ErrorState, Glass, Spinner } from "../components/ui";
import { useUI } from "../context/ui";
import { useAuth } from "./auth";

const NAV = [
  ["/admin", "Overview", LayoutDashboard], ["/admin/projects", "Manage Projects", FolderKanban],
  ["/admin/skills", "Manage Skills", Layers], ["/admin/ideas", "Upcoming Project Ideas", Lightbulb],
  ["/admin/profile", "Profile Settings", UserRound], ["/admin/social", "Social Links", Link2],
  ["/admin/messages", "Contact Messages", Inbox], ["/admin/account", "Account Settings", KeyRound],
] as const;

const readCollapsed = () => { try { return localStorage.getItem("sidebar") === "collapsed"; } catch { return false; } };

export default function Layout() {
  const { user, checking, error, logout, refresh } = useAuth();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const ui = useUI();

  useEffect(() => { try { localStorage.setItem("sidebar", collapsed ? "collapsed" : "open"); } catch { /* optional */ } }, [collapsed]);
  useEffect(() => { setDrawer(false); document.title = "Admin | Portfolio"; }, [location.pathname]);

  if (checking) return <Spinner label="Checking session" />;
  if (error) return <main className="px-5 pt-32"><ErrorState message={error} retry={refresh} /></main>;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;

  const signOut = async () => {
    try { await logout(); navigate("/admin/login", { replace: true, state: null }); ui.success("Signed out."); }
    catch (e) { ui.fail(e); }
  };

  const menu = (mini: boolean) => (
    <nav aria-label="Admin" className="flex flex-col gap-1">
      {NAV.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} end title={label} aria-label={label}
          className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition ${isActive ? "bg-white/12 text-snow" : "text-silver hover:bg-white/5 hover:text-snow"} ${mini ? "justify-center" : ""}`}>
          <Icon size={18} className="shrink-0" />{!mini && label}
        </NavLink>
      ))}
      <button onClick={signOut} title="Logout" aria-label="Logout" className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-silver hover:bg-white/5 hover:text-snow ${mini ? "justify-center" : ""}`}>
        <LogOut size={18} />{!mini && "Logout"}
      </button>
    </nav>
  );

  return (
    <div className="flex min-h-screen gap-4 p-3 lg:p-4">
      <motion.aside initial={false} animate={{ width: collapsed ? 76 : 264 }} className="sticky top-4 h-[calc(100vh-2rem)] shrink-0 max-lg:hidden">
        <Glass className="flex h-full flex-col overflow-y-auto p-3">
          <button className="btn btn-icon mb-4 self-end" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          {menu(collapsed)}
          <Link to="/" className="mt-auto flex min-h-11 items-center justify-center gap-2 text-sm text-silver hover:text-snow" title="View site" aria-label="View site">
            <ExternalLink size={16} />{!collapsed && "View site"}
          </Link>
        </Glass>
      </motion.aside>

      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-40 bg-black/70 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)}>
            <motion.div className="glass h-full w-72 overflow-y-auto !rounded-l-none !bg-graphite/95 p-3" initial={{ x: -288 }} animate={{ x: 0 }} exit={{ x: -288 }} onClick={(e) => e.stopPropagation()}>
              <button className="btn btn-icon mb-3" aria-label="Close menu" onClick={() => setDrawer(false)}><X size={18} /></button>
              {menu(false)}
              <Link to="/" className="mt-3 flex min-h-11 items-center gap-3 px-3 text-sm text-silver"><ExternalLink size={18} />View site</Link>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="min-w-0 flex-1">
        <div className="mb-4 flex items-center gap-3 lg:hidden">
          <button className="btn btn-icon" aria-label="Open menu" onClick={() => setDrawer(true)}><Menu size={18} /></button>
          <span className="font-display font-semibold">Admin</span>
        </div>
        {user.must_change_password && location.pathname !== "/admin/account" && (
          <Glass className="mb-4 flex flex-wrap items-center justify-between gap-3 !rounded-2xl p-4 text-sm">
            You are still using the initial password.
            <Link to="/admin/account" className="btn !min-h-9">Change it now</Link>
          </Glass>
        )}
        <motion.main key={location.pathname} {...pageFade} className="mx-auto max-w-5xl pb-24 lg:pt-4">
          <Outlet />
        </motion.main>
      </div>
    </div>
  );
}
