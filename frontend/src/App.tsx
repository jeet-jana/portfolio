import { MotionConfig } from "framer-motion";
import { lazy, Suspense } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { Backdrop, Spinner } from "./components/ui";
import { UIProvider } from "./context/ui";
import Home from "./pages/Home";
import ProjectDetail from "./pages/ProjectDetail";

const AdminApp = lazy(() => import("./admin/AdminApp"));

const NotFound = () => (
  <main className="grid min-h-screen place-items-center text-center">
    <div><h1 className="mb-4 text-3xl">Page not found</h1><Link className="btn" to="/">Back to the portfolio</Link></div>
  </main>
);

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <UIProvider>
          <Backdrop />
          <Suspense fallback={<Spinner />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/projects/:id" element={<ProjectDetail />} />
              <Route path="/admin/*" element={<AdminApp />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </UIProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
