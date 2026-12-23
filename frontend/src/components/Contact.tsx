import { motion } from "framer-motion";
import { CheckCircle2, ExternalLink, LoaderCircle, Mail, Send } from "lucide-react";
import { FormEvent, useState } from "react";
import { reveal } from "../animations";
import { api, ApiError } from "../services/api";
import { Profile, SocialLink } from "../types";
import { Section } from "./Sections";
import { Field, GitHubIcon, Glass, LinkedInIcon } from "./ui";

const blank = { name: "", email: "", subject: "", message: "", website: "" };

export default function Contact({ profile, links }: { profile: Profile; links: SocialLink[] }) {
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  const bind = (key: keyof typeof blank) => ({
    name: key, value: form[key], className: "input", "aria-invalid": !!errors[key],
    onChange: (e: { target: { value: string } }) => { setForm({ ...form, [key]: e.target.value }); setErrors({ ...errors, [key]: "" }); },
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problems: Record<string, string> = {};
    if (form.name.trim().length < 2) problems.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) problems.email = "Enter a valid email address.";
    if (form.message.trim().length < 10) problems.message = "Write at least 10 characters.";
    setErrors(problems);
    setStatus(null);
    if (Object.keys(problems).length) return;
    setSending(true);
    try {
      const result = await api.post<{ detail: string }>("/api/contact", { ...form, email: form.email.trim() });
      setStatus({ ok: true, text: result.detail });
      setForm(blank);
    } catch (error) {
      setErrors((error as ApiError).errors ?? {});
      setStatus({ ok: false, text: (error as Error).message });
    } finally { setSending(false); }
  };

  const contacts = [
    profile.email && { label: profile.email, url: `mailto:${profile.email}`, icon: <Mail size={18} /> },
    profile.github_url && { label: "GitHub", url: profile.github_url, icon: <GitHubIcon /> },
    profile.linkedin_url && { label: "LinkedIn", url: profile.linkedin_url, icon: <LinkedInIcon /> },
    ...links.map((l) => ({ label: l.label, url: l.url, icon: <ExternalLink size={18} /> })),
  ].filter(Boolean) as { label: string; url: string; icon: React.ReactNode }[];

  return (
    <Section id="contact" title="Contact">
      <div className={`grid gap-5 ${contacts.length ? "lg:grid-cols-[1fr_1.6fr]" : "mx-auto max-w-2xl"}`}>
        {contacts.length > 0 && (
          <motion.ul {...reveal} className="space-y-3">
            {contacts.map((c) => (
              <li key={c.url + c.label}>
                <Glass interactive className="!rounded-2xl">
                  <a href={c.url} target={c.url.startsWith("mailto:") ? undefined : "_blank"} rel="noreferrer" className="flex items-center gap-4 p-4 break-all">{c.icon}{c.label}</a>
                </Glass>
              </li>
            ))}
          </motion.ul>
        )}
        <motion.div {...reveal}>
          <Glass className="p-6 sm:p-8">
            <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
              <Field label="Your name" error={errors.name}><input {...bind("name")} maxLength={120} autoComplete="name" /></Field>
              <Field label="Email" error={errors.email}><input {...bind("email")} type="email" maxLength={254} autoComplete="email" /></Field>
              <div className="sm:col-span-2"><Field label="Subject (optional)" error={errors.subject}><input {...bind("subject")} maxLength={160} /></Field></div>
              <div className="sm:col-span-2"><Field label="Message" error={errors.message}><textarea {...bind("message")} rows={5} maxLength={5000} /></Field></div>
              {/* Honeypot: hidden from people, filled in by bots. */}
              <div className="absolute -left-[9999px]" aria-hidden><label>Website<input {...bind("website")} tabIndex={-1} autoComplete="off" /></label></div>
              <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                <button className="btn btn-primary" disabled={sending}>{sending ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={15} />}{sending ? "Sending" : "Send message"}</button>
                {status && <p role={status.ok ? "status" : "alert"} className={`flex items-center gap-2 text-sm ${status.ok ? "text-platinum" : "text-red-300"}`}>{status.ok && <CheckCircle2 size={16} />}{status.text}</p>}
              </div>
            </form>
          </Glass>
        </motion.div>
      </div>
    </Section>
  );
}
