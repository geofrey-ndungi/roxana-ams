import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

function NavigationProgress() {
  const { t } = useTranslation();
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const pendingRef = useRef(false);
  const previousLocationRef = useRef(location);
  const intervalRef = useRef(null);
  const finishTimeoutRef = useRef(null);

  const clearTimers = useCallback(() => {
    clearInterval(intervalRef.current);
    clearTimeout(finishTimeoutRef.current);
  }, []);

  const start = useCallback(() => {
    clearTimers();
    pendingRef.current = true;
    setVisible(true);
    setProgress(8);
    intervalRef.current = setInterval(() => {
      setProgress((current) => Math.min(current + (90 - current) * 0.12, 90));
    }, 180);
  }, [clearTimers]);

  const finish = useCallback(() => {
    clearInterval(intervalRef.current);
    setProgress(100);
    finishTimeoutRef.current = setTimeout(() => {
      pendingRef.current = false;
      setVisible(false);
      setProgress(0);
    }, 180);
  }, []);

  useEffect(() => {
    const handleClick = (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]");
      if (
        !link ||
        link.target === "_blank" ||
        link.hasAttribute("download")
      ) {
        return;
      }

      const nextUrl = new URL(link.href, window.location.href);
      if (
        nextUrl.origin !== window.location.origin ||
        (nextUrl.pathname === window.location.pathname &&
          nextUrl.search === window.location.search &&
          nextUrl.hash === window.location.hash)
      ) {
        return;
      }

      start();
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [start]);

  // Someone is asked first whether they want to leave
  useEffect(() => {
    window.addEventListener("navigation-stopped", finish);
    return () => window.removeEventListener("navigation-stopped", finish);
  }, [finish]);

  useEffect(() => {
    const previous = previousLocationRef.current;
    previousLocationRef.current = location;
    if (previous.key === location.key) return;
    // Still the same page, which only keeps its filter or day in the address
    if (previous.pathname === location.pathname && !pendingRef.current) return;

    const timeout = setTimeout(() => {
      const alreadyStarted = pendingRef.current;
      if (!alreadyStarted) start();
      finishTimeoutRef.current = setTimeout(
        finish,
        alreadyStarted ? 220 : 320,
      );
    }, 0);

    return () => clearTimeout(timeout);
  }, [location, finish, start]);

  useEffect(
    () => () => {
      clearTimers();
    },
    [clearTimers],
  );

  return (
    <div
      className={`navigation-progress${visible ? " is-visible" : ""}`}
      role="progressbar"
      aria-label={t("common.loadingPage")}
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow={Math.round(progress)}
      aria-hidden={!visible}
    >
      <span style={{ transform: `scaleX(${progress / 100})` }} />
    </div>
  );
}

export default NavigationProgress;
