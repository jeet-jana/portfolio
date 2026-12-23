import { motion } from "framer-motion";
import { FolderKanban, Inbox, Layers, Lightbulb } from "lucide-react";
import { Link } from "react-router-dom";
import { stagger } from "../animations";
import { ErrorState, Glass, Spinner } from "../components/ui";
import { useLoad } from "../hooks/useLoad";
import { api } from "../services/api";
import { Overview as Data, RecentItem } from "../types";
import { PageTitle } from "./shared";

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const PATHS: Record<string, string> = { project: "/admin/projects", skill: "/admin/skills", idea: "/admin/ideas", profile: "/admin/profile" };

function List({ title, items }: { title: string; items: RecentItem[] }) {
  return (
    <Glass className="p-5">
      <h2 className="mb-3 text-lg">{title}</h2>
      {!items.length ? <p className="text-sm text-silver">Nothing yet.</p> : (
        <ul className="divide-y divide-edge/40">
          {items.map((i) => (
            <li key={i.kind + i.id}>
              <Link to={PATHS[i.kind]} className="flex flex-wrap justify-between gap-x-4 py-3 text-sm hover:text-platinum">
                <span className="min-w-0 break-words">{i.name} <span className="text-silver capitalize">· {i.kind}</span></span>
                <time className="text-silver" dateTime={i.at}>{when(i.at)}</time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Glass>
  );
}

export default function Overview() {
  const { data, error, loading, reload } = useLoad(() => api.get<Data>("/api/admin/overview"));
  return (
    <>
      <PageTitle title="Overview" />
      {loading ? <Spinner /> : error || !data ? <ErrorState message={error} retry={reload} /> : (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {([
              ["Total projects", data.projects, "/admin/projects", FolderKanban, ""],
              ["Total skills", data.skills, "/admin/skills", Layers, ""],
              ["Upcoming ideas", data.ideas, "/admin/ideas", Lightbulb, ""],
              ["Contact messages", data.messages, "/admin/messages", Inbox, `${data.unread_messages} unread`],
            ] as const).map(([label, value, to, Icon, note], i) => (
              <motion.div key={label} {...stagger(i)}>
                <Glass interactive className="h-full">
                  <Link to={to} className="block p-5">
                    <Icon size={20} className="text-silver" />
                    <p className="mt-4 font-display text-4xl" data-testid={label}>{value}</p>
                    <p className="text-sm text-silver">{label}{note && ` · ${note}`}</p>
                  </Link>
                </Glass>
              </motion.div>
            ))}
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <List title="Recently added projects" items={data.recent_projects} />
            <List title="Recently updated" items={data.recently_updated} />
          </div>
        </>
      )}
    </>
  );
}
