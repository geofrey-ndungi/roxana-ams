import { useEffect, useState } from "react";
import { Globe } from "lucide-react";
import { useLocation } from "react-router-dom";
import Avatar from "../components/Avatar";
import WorkspaceSearch from "./WorkspaceSearch";
import "./WorkspaceBar.css";

const CAN_SEARCH = ["ADMIN", "TEACHER"];

// Whether the page is scrolled, so that something is under the bar. That is either
// the window or a page that scrolls by itself.
function useScrolled() {
  const { pathname } = useLocation();
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const check = (event) => {
      const box = event?.target;
      if (!box || box === document) setIsScrolled(window.scrollY > 2);
      else if (box.matches?.(".app-main > .ui-panes, .app-main > .ov-page > *")) {
        setIsScrolled(box.scrollTop > 2);
      }
    };
    check(); // another page starts at its top
    document.addEventListener("scroll", check, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", check, { capture: true });
  }, [pathname]);

  return isScrolled;
}

// Glass, like the bar of a Mac app: the page scrolls under it
function WorkspaceBar({ user, pages = [], showAccount = false }) {
  const isScrolled = useScrolled();
  const accountName =
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.username ||
    "Account";

  return (
    <header className={`workspace-bar ${isScrolled ? "is-scrolled" : ""}`}>
      {CAN_SEARCH.includes(user?.role) && <WorkspaceSearch user={user} pages={pages} />}
      <div className="workspace-controls">
        {user?.school_year && (
          <span className="workspace-academic-year">Academic year {user.school_year}</span>
        )}
        {/* Becomes a button when the app has a second language */}
        <span className="workspace-language" aria-label="Language: English">
          <Globe size={18} strokeWidth={1.7} aria-hidden="true" />
          English
        </span>
        {showAccount && (
          <div className="workspace-account" aria-label={`Signed in as ${accountName}`}>
            <span>{accountName}</span>
            <Avatar name={accountName} photo={user?.photo} />
          </div>
        )}
      </div>
    </header>
  );
}

export default WorkspaceBar;
