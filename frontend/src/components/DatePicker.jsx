import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { localeFor } from "../utils/format";
import "./DatePicker.css";

// Dates are strings like "2026-10-16". The UTC methods keep the day the same
// whatever time zone this computer is set to.
const toIso = (year, month, day) =>
  new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);

const split = (iso) => {
  const [year, month, day] = iso.split("-").map(Number);
  return [year, month - 1, day];
};

const addDays = (iso, days) => {
  const [year, month, day] = split(iso);
  return toIso(year, month, day + days);
};

const daysInMonth = (year, month) =>
  new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

// 31 March minus a month is 28 February, not 3 March
const addMonths = (iso, months) => {
  const [year, month, day] = split(iso);
  const first = split(toIso(year, month + months, 1));
  return toIso(first[0], first[1], Math.min(day, daysInMonth(first[0], first[1])));
};

// 0 for Monday up to 6 for Sunday
const weekdayOf = (iso) => (new Date(iso).getUTCDay() + 6) % 7;

const format = (iso, options) =>
  new Date(iso).toLocaleDateString(localeFor("en-GB"), { ...options, timeZone: "UTC" });

const GAP = 8;

// Under the button, or above it when there is more room there
const place = (trigger, popup, align) => {
  const button = trigger.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = popup;
  const below = window.innerHeight - button.bottom - GAP;
  const isAbove = below < height + GAP && button.top - GAP > below;
  const top = isAbove ? button.top - GAP - height : button.bottom + GAP;
  const left = align === "start" ? button.left : button.right - width;
  const inside = (wanted, room) => Math.max(GAP, Math.min(wanted, room - GAP));
  popup.style.top = `${inside(top, window.innerHeight - height)}px`;
  popup.style.left = `${inside(left, window.innerWidth - width)}px`;
  popup.style.transformOrigin = `${align === "start" ? "60px" : "calc(100% - 100px)"} ${
    isAbove ? "100%" : "0"
  }`;
};

// A button that opens a calendar. "children" is what the button says, and
// days before "min" or after "max" can't be chosen. align: "start" or "end", the side of the
// button that the calendar lines up with. value can be "" when there is none yet.
// weekdaysOnly: Saturdays and Sundays can't be chosen, and the arrow keys skip them
function DatePicker({
  value,
  min,
  max,
  today,
  onChange,
  label,
  align = "end",
  weekdaysOnly = false,
  className = "",
  children,
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // The day the arrow keys are on. The calendar shows its month.
  const [active, setActive] = useState(value || today);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const activeRef = useRef(null);
  const popupRef = useRef(null);
  const moveFocus = useRef(false);
  const popupId = useId();

  const [year, month] = split(active);
  const firstDay = toIso(year, month, 1);
  const isFirstMonth = Boolean(min) && min.slice(0, 7) >= active.slice(0, 7);
  const isLastMonth = Boolean(max) && max.slice(0, 7) <= active.slice(0, 7);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  // The calendar opens in the browser's top layer, so a sheet can't cut it off.
  // That means placing it ourselves.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const popup = popupRef.current;
    const follow = () => place(triggerRef.current, popup, align);
    popup.showPopover();
    follow();
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
      if (popup.isConnected) popup.hidePopover();
    };
  }, [open, align]);

  useEffect(() => {
    if (open && moveFocus.current) activeRef.current?.focus();
    moveFocus.current = false;
  }, [open, active]);

  const show = (wanted) => {
    let iso = wanted;
    while (weekdaysOnly && weekdayOf(iso) > 4) iso = addDays(iso, iso < active ? -1 : 1);
    if (min && iso < min) setActive(min);
    else setActive(max && iso > max ? max : iso);
  };

  const toggle = () => {
    if (!open) {
      show(value || today);
      moveFocus.current = true;
    }
    setOpen(!open);
  };

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const choose = (iso) => {
    onChange(iso);
    close();
  };

  const handleDayKeys = (event) => {
    const next = {
      ArrowLeft: () => addDays(active, -1),
      ArrowRight: () => addDays(active, 1),
      ArrowUp: () => addDays(active, -7),
      ArrowDown: () => addDays(active, 7),
      Home: () => addDays(active, -weekdayOf(active)),
      End: () => addDays(active, (weekdaysOnly ? 4 : 6) - weekdayOf(active)),
      PageUp: () => addMonths(active, -1),
      PageDown: () => addMonths(active, 1),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    moveFocus.current = true;
    show(next());
  };

  return (
    <div
      className={`date-picker ${className}`.trim()}
      ref={rootRef}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          close();
        }
      }}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next && !rootRef.current.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="date-picker-trigger"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popupId}
        onClick={toggle}
      >
        {children}
      </button>

      <div
        ref={popupRef}
        id={popupId}
        popover="manual"
        className={`date-picker-popup ${open ? "is-open" : ""}`}
        role="dialog"
        aria-label={t("dates.chooseDay")}
      >
        <div className="date-picker-head">
          <span aria-live="polite">
            {format(firstDay, { month: "long", year: "numeric" })}
          </span>
          <button
            type="button"
            className="ui-icon-button"
            aria-label={t("dates.previousMonth")}
            disabled={isFirstMonth}
            onClick={() => show(addMonths(active, -1))}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="ui-icon-button"
            aria-label={t("dates.nextMonth")}
            disabled={isLastMonth}
            onClick={() => show(addMonths(active, 1))}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="date-picker-week" aria-hidden="true">
          {t("dates.weekLetters")
            .split(" ")
            .map((day, index) => (
              <span key={index}>{day}</span>
            ))}
        </div>

        <div className="date-picker-days" onKeyDown={handleDayKeys}>
          {Array.from({ length: daysInMonth(year, month) }, (_, index) => {
            const iso = toIso(year, month, index + 1);
            return (
              <button
                key={iso}
                ref={iso === active ? activeRef : undefined}
                type="button"
                className={iso === value ? "is-selected" : ""}
                // The first of the month starts under its own weekday
                style={
                  index === 0 ? { gridColumnStart: weekdayOf(iso) + 1 } : undefined
                }
                tabIndex={iso === active ? 0 : -1}
                disabled={
                  (Boolean(min) && iso < min) ||
                  (Boolean(max) && iso > max) ||
                  (weekdaysOnly && weekdayOf(iso) > 4)
                }
                aria-label={format(iso, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
                aria-current={iso === today ? "date" : undefined}
                aria-pressed={iso === value}
                onClick={() => choose(iso)}
              >
                {index + 1}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default DatePicker;
