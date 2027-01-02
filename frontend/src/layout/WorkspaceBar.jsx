import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import Avatar from "../components/Avatar";
import LanguageMenu from "./LanguageMenu";
import WorkspaceSearch from "./WorkspaceSearch";
import "./WorkspaceBar.css";

const CAN_SEARCH = ["ADMIN", "TEACHER"];

// How wide the scrollbar of the window is, or 0 when the page is short
function useScrollbarWidth(barRef) {
  useLayoutEffect(() => {
    const page = document.documentElement;
    const measure = () => {
      const width = window.innerWidth - page.clientWidth;
      barRef.current.style.setProperty("--scrollbar", `${width}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    return () => observer.disconnect();
  }, [barRef]);
}

// Glass, like the bar of a Mac app: the page scrolls under it
function WorkspaceBar({ user, pages = [], showAccount = false, onLanguageChange }) {
  const { t } = useTranslation();
  const barRef = useRef(null);
  useScrollbarWidth(barRef);
  const accountName =
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.username ||
    "Account";

  return (
    <header ref={barRef} className="workspace-bar">
      {CAN_SEARCH.includes(user?.role) && <WorkspaceSearch user={user} pages={pages} />}
      <div className="workspace-controls">
        {user?.school_year && (
          <span className="workspace-academic-year">
            {t("bar.academicYear", { year: user.school_year })}
          </span>
        )}
        <LanguageMenu onChange={onLanguageChange} />
        {showAccount && (
          <div
            className="workspace-account"
            aria-label={t("bar.signedInAs", { name: accountName })}
          >
            <span>{accountName}</span>
            <Avatar name={accountName} photo={user?.photo} />
          </div>
        )}
      </div>
    </header>
  );
}

export default WorkspaceBar;
