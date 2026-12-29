import { useEffect, useRef, useState } from "react";
import api from "../api/axios";
import languageDropdownIcon from "../assets/examinations/language-dropdown.svg";
import searchIcon from "../assets/examinations/search.svg";
import "./WorkspaceBar.css";

const emptyResults = { students: [], teachers: [], classes: [] };
const maxResults = 6;

function WorkspaceBar({ user, showAccount = false }) {
  const canSearch = user?.role === "ADMIN" || user?.role === "TEACHER";
  const searchLabel =
    user?.role === "ADMIN"
      ? "Search students, teachers, and classes"
      : "Search all students";
  const accountName =
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.username ||
    "Account";
  const accountInitial = accountName.trim().charAt(0).toUpperCase() || "?";
  const searchRef = useRef(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(emptyResults);
  const [searchError, setSearchError] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const normalizedQuery = query.trim();
  const showResults = searchOpen && normalizedQuery.length >= 2;

  useEffect(() => {
    if (!canSearch || normalizedQuery.length < 2) return undefined;

    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      setIsSearching(true);
      setSearchError("");
      api
        .get("/workspace-search/", {
          params: { q: normalizedQuery },
          signal: controller.signal,
        })
        .then((response) => {
          if (active) setResults(response.data);
        })
        .catch((error) => {
          if (!active || error.code === "ERR_CANCELED") return;
          setResults(emptyResults);
          setSearchError(
            error.response?.data?.detail || "Search failed. Please try again.",
          );
        })
        .finally(() => {
          if (active) setIsSearching(false);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [canSearch, normalizedQuery]);

  useEffect(() => {
    if (!searchOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSearchOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [searchOpen]);

  const hasResults = Object.values(results).some((items) => items.length > 0);

  return (
    <header className="workspace-bar">
      {canSearch && (
        <div className="workspace-search" ref={searchRef}>
          <label className="workspace-search-field">
            <img src={searchIcon} alt="" />
            <span className="workspace-sr-only">{searchLabel}</span>
            <input
              type="search"
              placeholder={searchLabel}
              value={query}
              aria-label={searchLabel}
              aria-expanded={showResults}
              aria-controls="workspace-search-results"
              onFocus={() => setSearchOpen(true)}
              onBlur={(event) => {
                if (!searchRef.current?.contains(event.relatedTarget)) {
                  setSearchOpen(false);
                }
              }}
              onChange={(event) => {
                const nextQuery = event.target.value;
                setQuery(nextQuery);
                setResults(emptyResults);
                setSearchError("");
                setIsSearching(nextQuery.trim().length >= 2);
                setSearchOpen(true);
              }}
            />
          </label>
          {showResults && (
            <div
              className="workspace-search-results"
              id="workspace-search-results"
              role="status"
              aria-live="polite"
              aria-busy={isSearching}
            >
              {isSearching ? (
                <div className="workspace-search-skeleton" aria-label="Searching workspace">
                  <span className="workspace-sr-only">Searching workspace…</span>
                  {Array.from({ length: 3 }, (_, index) => (
                    <div className="workspace-search-skeleton-row" key={index} aria-hidden="true">
                      <span className="workspace-search-skeleton-main" />
                      <span className="workspace-search-skeleton-detail" />
                    </div>
                  ))}
                </div>
              ) : searchError ? (
                <p className="workspace-search-error">{searchError}</p>
              ) : !hasResults ? (
                <p>No matching people or classes.</p>
              ) : (
                <>
                  {results.students.length > 0 && (
                    <section>
                      <h2>Students</h2>
                      <ul>
                        {results.students.slice(0, maxResults).map((student) => (
                          <li key={student.id}>
                            <span>{student.name}</span>
                            <small>{student.class_name || "Student"}</small>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {results.teachers.length > 0 && (
                    <section>
                      <h2>Teachers</h2>
                      <ul>
                        {results.teachers.slice(0, maxResults).map((teacher) => (
                          <li key={teacher.id}>
                            <span>{teacher.name}</span>
                            <small>Teacher</small>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {results.classes.length > 0 && (
                    <section>
                      <h2>Classes</h2>
                      <ul>
                        {results.classes.slice(0, maxResults).map((schoolClass) => (
                          <li key={schoolClass.id}>
                            <span>{schoolClass.name}</span>
                            <small>
                              {schoolClass.class_teacher_name
                                ? `Class teacher: ${schoolClass.class_teacher_name}`
                                : "Class"}
                            </small>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
      <span className="workspace-academic-year">
        Academic year {new Date().getFullYear()}
      </span>
      <div className="workspace-controls">
        <div className="workspace-language" aria-label="Current language: English">
          <span>English</span>
          <img src={languageDropdownIcon} alt="" />
        </div>
        {showAccount && (
          <div
            className="workspace-account"
            aria-label={`Signed in as ${accountName}`}
          >
            <span>{accountName}</span>
            <span className="workspace-account-avatar" aria-hidden="true">
              {accountInitial}
            </span>
          </div>
        )}
      </div>
    </header>
  );
}

export default WorkspaceBar;
