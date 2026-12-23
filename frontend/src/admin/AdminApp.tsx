import { Navigate, Route, Routes } from "react-router-dom";
import Account from "./Account";
import { AuthProvider } from "./auth";
import Ideas from "./Ideas";
import Layout from "./Layout";
import Login from "./Login";
import Messages from "./Messages";
import Overview from "./Overview";
import Profile from "./Profile";
import Projects from "./Projects";
import Skills from "./Skills";
import Social from "./Social";

export default function AdminApp() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route element={<Layout />}>
          <Route index element={<Overview />} />
          <Route path="projects" element={<Projects />} />
          <Route path="skills" element={<Skills />} />
          <Route path="ideas" element={<Ideas />} />
          <Route path="profile" element={<Profile />} />
          <Route path="social" element={<Social />} />
          <Route path="messages" element={<Messages />} />
          <Route path="account" element={<Account />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
