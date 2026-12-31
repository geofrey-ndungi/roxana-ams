import { useState, useEffect, useLayoutEffect } from "react";
import { flushSync } from "react-dom";
import { Outlet } from "react-router-dom";
import api from "../api/axios";
import Toast from "../components/Toast";
import PasswordSheet from "../features/settings/PasswordSheet";
import AppFooter from "./AppFooter";
import Header from "./Header";
import Sidebar from "./Sidebar";
import WorkspaceBar from "./WorkspaceBar";
import { hasSession } from "../utils/session";
import { studentNav, teacherNav, adminNav } from "./navConfig";

// Which sidebar links each role gets
const navByRole = {
  STUDENT: studentNav,
  TEACHER: teacherNav,
  ADMIN: adminNav,
};

function AppLayout({ onLogout }) {
  const [user, setUser] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [theme, setTheme] = useState(() =>
    localStorage.getItem("roxana-appearance") === "dark" ? "dark" : "light",
  );
  const [changingPassword, setChangingPassword] = useState(false);
  const [toast, setToast] = useState("");

  // tokens.css reads the theme from <html>. The login page is always light.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("roxana-appearance", theme);
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  // Fades the whole page from one theme to the other, where the browser can.
  const changeTheme = (value) => {
    if (!document.startViewTransition) {
      setTheme(value);
      return;
    }
    const fade = document.startViewTransition(() =>
      flushSync(() => setTheme(value)),
    );
    // A second press cuts the first fade short, which is fine.
    fade.ready.catch(() => {});
  };

  useEffect(() => {
    const loadUser = async () => {
      try {
        const response = await api.get("/profile/me/");
        setUser(response.data);
      } catch (err) {
        console.error(err);
      } finally {
        // Signed out: the login page is about to open, so no page opens first
        if (hasSession()) setLoaded(true);
      }
    };

    loadUser();
  }, []);

  if (!loaded) return null;

  const openPassword = () => setChangingPassword(true);
  const context = {
    user,
    theme,
    onThemeChange: changeTheme,
    onChangePassword: openPassword,
    onLogout,
  };

  // Opens from the settings page and from the popup over your name
  const passwordSheet = (
    <>
      {changingPassword && (
        <PasswordSheet
          username={user?.username}
          onClose={() => setChangingPassword(false)}
          onChanged={() => {
            setChangingPassword(false);
            setToast("Password changed. Other devices are signed out");
          }}
        />
      )}
      <div role="status">
        {toast && <Toast onDone={() => setToast("")}>{toast}</Toast>}
      </div>
    </>
  );

  const role = user?.role;
  const nav = navByRole[role];

  // Students, teachers and admins get a sidebar, each with their own links.
  if (nav) {
    let subtitle = user.school_class || "No class yet";
    if (role === "TEACHER") subtitle = "Class Teacher";
    if (role === "ADMIN") subtitle = "Administrator";

    return (
      <div className="app-shell" data-theme={theme}>
        <Sidebar
          user={user}
          subtitle={subtitle}
          mainItems={nav.main}
          schoolItems={nav.school}
          sectionTitle={nav.sectionTitle}
          onChangePassword={openPassword}
          onLogout={onLogout}
        />
        <main className="app-main">
          <WorkspaceBar user={user} />
          <Outlet context={context} />
          <AppFooter />
        </main>
        {passwordSheet}
      </div>
    );
  }

  // Any other role keeps the top Header for now.
  return (
    <>
      <Header isLoggedIn={true} onLogout={onLogout} />
      <WorkspaceBar user={user} showAccount />
      <Outlet context={context} />
      <AppFooter />
      {passwordSheet}
    </>
  );
}

export default AppLayout;