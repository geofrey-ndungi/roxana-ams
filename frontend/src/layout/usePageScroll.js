import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

// Here the address changes when you choose something in the list, but it is still
// the same page
const LIST_PAGES = ["/announcements", "/subjects"];
const SAVED = "roxana-scroll";
// How long a page can take to load before we stop waiting for it
const LONGEST_WAIT = 8000;

const pageOf = (pathname) =>
  LIST_PAGES.find((page) => pathname.startsWith(`${page}/`)) ?? pathname;

// Where each page in the history of this tab was scrolled to
function readPlaces() {
  try {
    return JSON.parse(sessionStorage.getItem(SAVED)) ?? {};
  } catch {
    return {};
  }
}

/** Scrolls to a place, and again while the page is still too short because its
    content is loading. Stops as soon as the person scrolls or presses something. */
function goTo(top, onDone) {
  const actions = ["wheel", "touchstart", "pointerdown", "keydown"];
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    actions.forEach((name) => window.removeEventListener(name, stop, true));
    onDone();
  };
  const scroll = () => {
    window.scrollTo(0, top);
    if (Math.abs(window.scrollY - top) < 2) stop();
  };
  const observer = new ResizeObserver(scroll);
  const timer = setTimeout(stop, LONGEST_WAIT);
  actions.forEach((name) => window.addEventListener(name, stop, true));
  observer.observe(document.body);
  scroll();
  return stop;
}

/** Opens every new page at its top, and goes back to where you were with the back
    button. */
export default function usePageScroll() {
  const { key, pathname, state } = useLocation();
  const action = useNavigationType();
  const isBack = action === "POP";
  // On a phone, what you choose in a list opens as a page of its own
  const isFromList = action === "PUSH" && Boolean(state?.fromList);
  const page = pageOf(pathname);
  const places = useRef(null);
  const shown = useRef({ key: null, page: null });
  const stopGoing = useRef(null);

  useLayoutEffect(() => {
    places.current = readPlaces();
    window.history.scrollRestoration = "manual";

    const remember = () => {
      if (!stopGoing.current) places.current[shown.current.key] = window.scrollY;
    };
    const save = () => {
      try {
        sessionStorage.setItem(SAVED, JSON.stringify(places.current));
      } catch {
        // Then a reload starts at the top
      }
    };
    window.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("scroll", remember);
      window.removeEventListener("pagehide", save);
      window.history.scrollRestoration = "auto";
    };
  }, []);

  useLayoutEffect(() => {
    // The first page of a tab always has the same key
    const id = `${key} ${page}`;
    const last = shown.current;
    if (last.key === id) return;
    shown.current = { key: id, page };
    stopGoing.current?.();

    const place = places.current[id] ?? 0;
    if (isBack && place > 0) {
      let isDone = false;
      const stop = goTo(place, () => {
        isDone = true;
        stopGoing.current = null;
      });
      if (!isDone) stopGoing.current = stop;
    } else if (!last.page) {
      // Just opened. A link to one question on the Help page scrolls by itself.
    } else if (isBack || isFromList || last.page !== page) {
      window.scrollTo(0, 0);
    } else {
      places.current[id] = window.scrollY;
    }
  }, [key, page, isBack, isFromList]);
}
