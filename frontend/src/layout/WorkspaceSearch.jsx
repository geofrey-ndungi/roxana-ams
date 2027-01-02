import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import api from "../api/axios";
import i18next from "../i18n";
import Avatar from "../components/Avatar";
import "./WorkspaceSearch.css";

const LIST_ID = "spot-results";
const WAIT = 180; // ms after the last letter
const FLIGHT = 200; // ms back to the bar, as in the CSS
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const MOST = 3; // in a group, when there are more groups

// Ctrl K opens and closes the search from anywhere, also while typing. On a Mac it is
// Command K, because Control K deletes text there. "/" only opens it.
const isToggle = ({ key, ctrlKey, metaKey, altKey, shiftKey }) =>
  key.toLowerCase() === "k" &&
  (IS_MAC ? metaKey && !ctrlKey : ctrlKey && !metaKey) &&
  !altKey &&
  !shiftKey;

const isSlash = ({ key, ctrlKey, metaKey, altKey, target }) =>
  key === "/" &&
  !(ctrlKey || metaKey || altKey) &&
  !target.closest?.("input, textarea, select, [contenteditable]");

// The page of a student. Only the admin has one for each, so a teacher gets their
// last results, or the class on the Attendance page when there are none yet.
function studentPage(student, isAdmin) {
  if (isAdmin) return `/students/${student.id}`;
  if (student.examination) {
    return `/examinations/analytics?exam=${student.examination}&student=${student.enrollment}`;
  }
  return student.in_own_class ? "/attendance" : null;
}

// Every word that was typed starts a word of the name, which can also be the English one
function findPages(pages, query) {
  const typed = query.toLowerCase().split(/\s+/);
  return pages
    .filter(({ label, page }) => {
      const words = ["en", i18next.language]
        .flatMap((lng) => i18next.t(page ?? label, { lng }).toLowerCase().split(" "));
      return typed.every((start) => words.some((word) => word.startsWith(start)));
    })
    .map(({ label, page, icon, to }) => ({
      key: to,
      name: i18next.t(page ?? label),
      Icon: icon,
      to,
    }));
}

function toGroups({ students = [], teachers = [], classes = [] }, pages, isAdmin) {
  const groups = [
    {
      name: "nav.students",
      items: students.map((student) => {
        const to = studentPage(student, isAdmin);
        return {
          key: `student-${student.id}`,
          name: student.name,
          photo: student.photo,
          note: to ? (student.class_name ?? i18next.t("search.noClass")) : i18next.t("search.noResultsYet"),
          to,
        };
      }),
    },
    {
      name: "nav.teachers",
      items: teachers.map(({ id, name, photo }) => ({
        key: `teacher-${id}`,
        name,
        photo,
        to: `/teachers/${id}`,
      })),
    },
    {
      name: "nav.classes",
      items: classes.map(({ id, name }) => ({
        key: `class-${id}`,
        name,
        isClass: true,
        to: `/classes/${id}`,
      })),
    },
    { name: "search.pages", items: pages },
  ].filter(({ items }) => items.length);

  if (groups.length < 2) return groups;
  return groups.map((group) => ({ ...group, items: group.items.slice(0, MOST) }));
}

function Picture({ item }) {
  if (item.Icon) {
    return (
      <span className="spot-icon" aria-hidden="true">
        <item.Icon size={20} strokeWidth={1.8} />
      </span>
    );
  }
  if (item.isClass) {
    return (
      <span className="avatar" aria-hidden="true">
        {item.name.match(/\d+/)?.[0] ?? item.name[0]}
      </span>
    );
  }
  return <Avatar name={item.name} photo={item.photo} />;
}

function Result({ item, id, isActive, onPoint, onOpen }) {
  const inside = (
    <>
      <Picture item={item} />
      <span className="spot-name">{item.name}</span>
      {item.note && <small>{item.note}</small>}
    </>
  );
  const shared = { id, role: "option", "aria-selected": isActive };
  if (!item.to) {
    return (
      <div {...shared} className="spot-item is-off" aria-disabled="true">
        {inside}
      </div>
    );
  }
  return (
    <Link
      {...shared}
      className={`spot-item ${isActive ? "is-active" : ""}`}
      to={item.to}
      tabIndex={-1} // the arrow keys go through them
      onPointerMove={onPoint}
      onClick={(event) => {
        // In a new tab, the search stays open for the next one
        if (!(event.metaKey || event.ctrlKey || event.shiftKey)) onOpen();
      }}
    >
      {inside}
    </Link>
  );
}

// pages: the ones of the sidebar, as in navConfig.js
function WorkspaceSearch({ user, pages }) {
  const { t } = useTranslation();
  const isAdmin = user.role === "ADMIN";
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const buttonRef = useRef(null);
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const timerRef = useRef(null);
  const [stage, setStage] = useState(""); // "in", or "back" on the way to the bar
  const [query, setQuery] = useState("");
  const [found, setFound] = useState({ query: "", groups: [] });
  const [active, setActive] = useState(0);
  const [opensFirst, setOpensFirst] = useState(false); // Enter, before there are results

  // It gets the focus back when the search closes, but without the ring
  const [isQuiet, setIsQuiet] = useState(false);

  const words = query.trim();
  const isCurrent = found.query === words;
  const isLoading = Boolean(words) && !isCurrent;
  // The last results stay until the new ones are here
  const groups = words ? found.groups : [];
  const items = groups.flatMap((group) => group.items);
  const pressable = items.filter(({ to }) => to);
  const chosen = pressable[active];

  // On top of the button in the bar, where it starts and ends
  const place = () => {
    const { left, top, width } = buttonRef.current.getBoundingClientRect();
    Object.assign(dialogRef.current.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
    });
  };

  const open = () => {
    place();
    dialogRef.current.showModal();
    inputRef.current.focus(); // now, or a phone won't show its keyboard
    void dialogRef.current.offsetWidth; // it moves from here
    setStage("in");
  };

  const reset = () => {
    clearTimeout(timerRef.current);
    // The button has to be back before it can get the focus
    flushSync(() => {
      setStage("");
      setQuery("");
      setFound({ query: "", groups: [] });
      setActive(0);
      setOpensFirst(false);
      setIsQuiet(true);
    });
    dialogRef.current?.close();
    // It was opened with the keys, so the focus went back to somewhere else
    if (document.activeElement !== buttonRef.current) setIsQuiet(false);
  };

  const close = () => {
    if (stage !== "in") return;
    place();
    setStage("back");
    setOpensFirst(false);
    const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timerRef.current = setTimeout(reset, lessMotion ? 0 : FLIGHT);
  };

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const pressRef = useRef(null);
  useEffect(() => {
    pressRef.current = (event) => {
      const toggles = isToggle(event);
      if (event.defaultPrevented || !(toggles || isSlash(event))) return;
      event.preventDefault(); // the browser has its own use for these keys
      if (event.repeat) return;
      if (stage) {
        if (toggles) close();
      } else if (!document.querySelector("dialog[open]")) {
        open(); // not over another window that is open
      }
    };
  });
  useEffect(() => {
    const onPress = (event) => pressRef.current(event);
    document.addEventListener("keydown", onPress);
    return () => document.removeEventListener("keydown", onPress);
  }, []);

  // The button can be somewhere else on the page that opened
  useLayoutEffect(() => {
    if (dialogRef.current.open) place();
  }, [pathname]);

  useEffect(() => {
    if (!words) return undefined;
    const controller = new AbortController();
    const show = (data, failed = false) => {
      setFound({ query: words, groups: toGroups(data, findPages(pages, words), isAdmin), failed });
      setActive(0);
    };
    const timer = setTimeout(() => {
      api
        .get("/workspace-search/", { params: { q: words }, signal: controller.signal })
        .then(({ data }) => show(data))
        .catch(() => {
          if (!controller.signal.aborted) show({}, true); // the pages are still here
        });
    }, WAIT);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // The pages only change with the person
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, isAdmin]);

  const openRef = useRef(null);
  useEffect(() => {
    openRef.current = (item) => {
      close();
      navigate(item.to);
    };
  });

  // Enter was pressed before the results came
  const openNow = opensFirst && isCurrent ? pressable[0] : null;
  useEffect(() => {
    if (openNow) openRef.current(openNow);
  }, [openNow]);

  const change = (value) => {
    setQuery(value);
    setOpensFirst(false);
  };

  const moveTo = (index) => {
    setActive(index);
    document.getElementById(idOf(pressable[index]))?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault(); // it would only clear the field
      close();
      return;
    }
    if (event.target !== inputRef.current) return;
    const count = pressable.length;
    if (event.key === "Enter") {
      event.preventDefault();
      if (stage !== "in") return;
      if (isLoading) setOpensFirst(true);
      else if (chosen) openRef.current(chosen);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (count) moveTo((active + (event.key === "ArrowDown" ? 1 : count - 1)) % count);
    }
  };

  let message = "";
  if (words && isCurrent) {
    if (found.failed) message = t("search.failed");
    else if (!items.length) message = t("search.none");
  }

  const label = t(isAdmin ? "search.forAdmin" : "search.forTeacher");

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`workspace-search ${stage ? "is-away" : ""} ${isQuiet ? "is-quiet" : ""}`}
        aria-label={label}
        aria-haspopup="dialog"
        aria-keyshortcuts={IS_MAC ? "Meta+K /" : "Control+K /"}
        onClick={open}
        onBlur={() => setIsQuiet(false)}
      >
        <Search size={17} strokeWidth={2.2} aria-hidden="true" />
        {t("search.search")}
        <kbd aria-hidden="true">{IS_MAC ? "⌘ K" : "Ctrl K"}</kbd>
      </button>

      <dialog
        ref={dialogRef}
        className={`spot ${stage === "in" ? "is-in" : ""}`}
        aria-label={t("search.search")}
        onKeyDown={onKeyDown}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        // Pressing Escape twice makes the browser close it at once
        onClose={() => stage && reset()}
        onClick={(event) => {
          if (event.target === event.currentTarget) close(); // the page behind it
        }}
      >
        <label className="spot-field">
          <Search strokeWidth={2.2} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-label={label}
            aria-expanded={Boolean(words)}
            aria-controls={LIST_ID}
            aria-autocomplete="list"
            aria-activedescendant={chosen ? idOf(chosen) : undefined}
            autoComplete="off"
            placeholder={t("search.search")}
            value={query}
            onChange={(event) => change(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className="spot-clear"
              aria-label={t("search.clear")}
              onClick={() => {
                change("");
                inputRef.current.focus();
              }}
            >
              <X strokeWidth={4} aria-hidden="true" />
            </button>
          )}
        </label>

        <div className={`spot-more ${words && stage === "in" ? "is-open" : ""}`}>
          {/* The field keeps the focus, so the keys go on working */}
          <div onMouseDown={(event) => event.preventDefault()}>
            <div className="spot-list">
              {message && <p className="spot-message">{message}</p>}
              <div id={LIST_ID} role="listbox" aria-label={t("search.found")} aria-busy={isLoading}>
                {groups.map((group) => (
                  <div key={group.name} role="group" aria-label={t(group.name)}>
                    <h3>{t(group.name)}</h3>
                    {group.items.map((item) => (
                      <Result
                        key={item.key}
                        item={item}
                        id={idOf(item)}
                        isActive={item === chosen}
                        onPoint={() => setActive(pressable.indexOf(item))}
                        onOpen={close}
                      />
                    ))}
                  </div>
                ))}
              </div>
              {isLoading &&
                !items.length &&
                [46, 34, 52].map((width) => (
                  <div className="spot-item is-bone" key={width} aria-hidden="true">
                    <span className="ui-bone" />
                    <span className="ui-bone" style={{ width: `${width}%`, height: 12 }} />
                  </div>
                ))}
            </div>
          </div>
        </div>
        <span className="ui-hidden" role="status">
          {words && !isLoading && (message || t("search.count", { count: items.length }))}
        </span>
      </dialog>
    </>
  );
}

const idOf = ({ key }) => `spot-${key.replace(/\W+/g, "-")}`;

export default WorkspaceSearch;
