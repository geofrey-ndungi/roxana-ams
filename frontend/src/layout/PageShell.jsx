import { Outlet, useLocation } from "react-router-dom";
import { hasSession, isIdle } from "../utils/session";
import AppFooter from "./AppFooter";
import AppLayout from "./AppLayout";
import Header from "./Header";
import IdleWarning from "./IdleWarning";
import ProtectedRoute from "./ProtectedRoute";

// These also open for someone who isn't signed in
const OPEN_PAGES = ["/help", "/privacy", "/terms"];
const SIGNED_OUT = { user: null };

// What is around every page: the sidebar, or only a bar on top for who is signed out
function PageShell({ onLogout }) {
  const { pathname } = useLocation();
  const isOpen = OPEN_PAGES.includes(pathname.replace(/\/$/, ""));

  if (isOpen && (!hasSession() || isIdle())) {
    return (
      <div className="public-page">
        <Header isLoggedIn={false} />
        <main>
          <Outlet context={SIGNED_OUT} />
        </main>
        <AppFooter />
      </div>
    );
  }
  return (
    <ProtectedRoute>
      <AppLayout onLogout={onLogout} />
      <IdleWarning onLogout={onLogout} />
    </ProtectedRoute>
  );
}

export default PageShell;
