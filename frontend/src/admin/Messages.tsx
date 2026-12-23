import { Inbox, Mail, MailOpen, Reply, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Empty, ErrorState, Glass, Pagination, Spinner } from "../components/ui";
import { useUI } from "../context/ui";
import { useLoad } from "../hooks/useLoad";
import { api } from "../services/api";
import { Message, MessagePage } from "../types";
import { PageTitle } from "./shared";

export default function Messages() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const ui = useUI();
  useEffect(() => { const t = setTimeout(() => { setSearch(query); setPage(1); }, 300); return () => clearTimeout(t); }, [query]);
  const url = `/api/admin/messages?page=${page}&search=${encodeURIComponent(search)}&unread_only=${unreadOnly}`;
  const { data, error, reload } = useLoad(() => api.get<MessagePage>(url), url);

  const mark = async (m: Message, is_read: boolean, announce = true) => {
    try {
      await api.put(`/api/admin/messages/${m.id}`, { is_read });
      if (announce) ui.success(is_read ? "Marked as read." : "Marked as unread.");
      await reload();
    } catch (e) { ui.fail(e); }
  };
  const view = (m: Message) => {
    setOpen(open === m.id ? null : m.id);
    if (open !== m.id && !m.is_read && !unreadOnly) void mark(m, true, false);
  };
  const remove = async (m: Message) => {
    if (!(await ui.confirm("Delete message?", `The message from ${m.name} will be permanently removed.`))) return;
    try {
      await api.delete(`/api/admin/messages/${m.id}`);
      ui.success("Message deleted.");
      if (data?.items.length === 1 && page > 1) setPage(page - 1); else await reload();
    } catch (e) { ui.fail(e); }
  };

  return (
    <>
      <PageTitle title="Contact messages">{data && <span className="chip">{data.unread} unread</span>}</PageTitle>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input type="search" className="input min-w-0 flex-1 basis-52" placeholder="Search name, email or text" aria-label="Search messages" maxLength={100} value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-[#d9dbe0]" checked={unreadOnly} onChange={(e) => { setUnreadOnly(e.target.checked); setPage(1); }} /> Unread only</label>
      </div>
      {!data ? (error ? <ErrorState message={error} retry={reload} /> : <Spinner />) : !data.items.length ? (
        <Empty icon={<Inbox />} title={search || unreadOnly ? "No matching messages" : "No messages yet"}>Messages from the contact form arrive here.</Empty>
      ) : (
        <ul className="space-y-3">
          {data.items.map((m) => (
            <li key={m.id}>
              <Glass className="!rounded-2xl p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <button className="min-w-0 flex-1 basis-52 text-left" onClick={() => view(m)} aria-expanded={open === m.id}>
                    <p className={`break-words ${m.is_read ? "" : "font-semibold"}`}>{!m.is_read && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-platinum" aria-label="Unread" />}{m.subject || "(no subject)"}</p>
                    <p className="text-sm break-all text-silver">{m.name} · {m.email}</p>
                    <p className="text-xs text-silver">{new Date(m.created_at).toLocaleString()}</p>
                  </button>
                  <div className="flex gap-2">
                    <a className="btn btn-icon" aria-label={`Reply to ${m.name} by email`} href={`mailto:${encodeURIComponent(m.email).replace("%40", "@")}?subject=${encodeURIComponent("Re: " + (m.subject || "your message"))}`}><Reply size={16} /></a>
                    <button className="btn btn-icon" aria-label={m.is_read ? "Mark as unread" : "Mark as read"} onClick={() => mark(m, !m.is_read)}>{m.is_read ? <Mail size={16} /> : <MailOpen size={16} />}</button>
                    <button className="btn btn-icon btn-danger" aria-label={`Delete message from ${m.name}`} onClick={() => remove(m)}><Trash2 size={16} /></button>
                  </div>
                </div>
                {open === m.id && <p className="mt-4 border-t border-edge/50 pt-4 text-sm leading-relaxed break-words whitespace-pre-wrap">{m.message}</p>}
              </Glass>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination page={page} pageSize={data.page_size} total={data.total} onPage={setPage} />}
    </>
  );
}
