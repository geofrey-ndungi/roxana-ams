import { useState, useEffect, useLayoutEffect } from "react";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";
import api from "../api/axios";
import Toast from "../components/Toast";
import ArrivalNote from "../features/announcements/ArrivalNote";
import useUnread from "../features/announcements/useUnread";
import PasswordSheet from "../features/settings/PasswordSheet";
import AppFooter from "./AppFooter";
import Header from "./Header";
import Sidebar from "./Sidebar";
import WorkspaceBar from "./WorkspaceBar";
import i18next, { showLanguage } from "../i18n";
import { fade } from "../utils/fade";
import { hasSession } from "../utils/session";
import { savedTheme, showTheme } from "../utils/theme";
import { studentNav, classTeacherNav, teacherNav, adminNav, pagesOf } from "./navConfig";

// Which sidebar links each role gets
const navByRole = {
  STUDENT: studentNav,
  TEACHER: teacherNav,
  ADMIN: adminNav,
};

function AppLayout({ onLogout }) {
  const { t } = useTranslation();
  const [user, setUser] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [theme, setTheme] = useState(savedTheme);
  const [changingPassword, setChangingPassword] = useState(false);
  const [toast, setToast] = useState("");

  const { unread, arrival, refreshUnread, dismissArrival } = useUnread(user?.role);

  useLayoutEffect(() => showTheme(theme), [theme]);

  const changeTheme = (value) => fade(() => setTheme(value));

  // It stays changed here even when the account can't be reached
  const changeLanguage = (code) => {
    fade(() => showLanguage(code));
    api
      .patch("/me/", { language: code })
      .catch(() => setToast(i18next.t("bar.languageNotSaved")));
  };

  useEffect(() => {
    const loadUser = async () => {
      try {
        const response = await api.get("/profile/me/");
        showLanguage(response.data.language);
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
    onUserChange: setUser,
    theme,
    onThemeChange: changeTheme,
    onChangePassword: openPassword,
    onLogout,
    // The newest announcement that came in while the app was open, or null
    arrival,
    refreshUnread,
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
            setToast(t("account.passwordChanged"));
          }}
        />
      )}
      <div role="status">
        {toast && <Toast onDone={() => setToast("")}>{toast}</Toast>}
      </div>
    </>
  );

  const role = user?.role;
  const isClassTeacher = user?.class_teacher_of?.length > 0;
  const nav = isClassTeacher ? classTeacherNav : navByRole[role];

  // Students, teachers and admins get a sidebar, each with their own links.
  if (nav) {
    let subtitle = user.school_class || t("account.noClass");
    if (role === "TEACHER") subtitle = t(isClassTeacher ? "account.classTeacher" : "account.teacher");
    if (role === "ADMIN") subtitle = t("account.administrator");

    return (
      <div className="app-shell" data-theme={theme}>
        <Sidebar
          user={user}
          subtitle={subtitle}
          mainItems={nav.main}
          schoolItems={nav.school}
          sectionTitle={nav.sectionTitle}
          unread={unread}
          onChangePassword={openPassword}
          onLogout={onLogout}
        />
        <main className="app-main">
          <WorkspaceBar
            user={user}
            pages={pagesOf(nav)}
            onLanguageChange={changeLanguage}
          />
          <Outlet context={context} />
          <AppFooter />
        </main>
        {passwordSheet}
        {/* Always here, so a screen reader hears it when one arrives */}
        <div role="status">
          {arrival?.isShown && (
            <ArrivalNote key={arrival.id} announcement={arrival} onDone={dismissArrival} />
          )}
        </div>
      </div>
    );
  }

  // Any other role keeps the top Header for now.
  return (
    <>
      <Header isLoggedIn={true} onLogout={onLogout} />
      <WorkspaceBar user={user} showAccount onLanguageChange={changeLanguage} />
      <Outlet context={context} />
      <AppFooter />
      {passwordSheet}
    </>
  );
}

export default AppLayout;