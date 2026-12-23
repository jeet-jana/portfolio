import { motion } from "framer-motion";
import { ArrowLeft, Eye, EyeOff, LoaderCircle, Lock } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { pageFade } from "../animations";
import { Field, Glass, Spinner } from "../components/ui";
import { useAuth } from "./auth";

export default function Login() {
  const { user, checking, login, error: serverError } = useAuth();
  const { state } = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (checking) return <Spinner label="Checking session" />;
  if (user) return <Navigate to={state?.from ?? "/admin"} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return setError("Enter your username and password.");
    setBusy(true);
    setError("");
    try { await login(username.trim(), password); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  };

  return (
    <motion.main {...pageFade} className="grid min-h-screen place-items-center px-5">
      <div className="w-full max-w-sm">
        <Glass className="p-8">
          <Lock className="mb-4 text-platinum" />
          <h1 className="mb-6 text-2xl font-semibold">Admin sign in</h1>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field label="Username"><input className="input" value={username} autoComplete="username" autoCapitalize="none" onChange={(e) => setUsername(e.target.value)} /></Field>
            <div className="relative">
              <Field label="Password"><input className="input !pr-12" type={show ? "text" : "password"} value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} /></Field>
              <button type="button" className="absolute right-3 bottom-3 text-silver" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
            {(error || serverError) && <p role="alert" className="error-text">{error || serverError}</p>}
            <button className="btn btn-primary w-full" disabled={busy}>{busy && <LoaderCircle size={16} className="animate-spin" />}Sign in</button>
          </form>
        </Glass>
        <Link to="/" className="mt-5 flex items-center justify-center gap-2 text-sm text-silver hover:text-snow"><ArrowLeft size={14} /> Back to portfolio</Link>
      </div>
    </motion.main>
  );
}
