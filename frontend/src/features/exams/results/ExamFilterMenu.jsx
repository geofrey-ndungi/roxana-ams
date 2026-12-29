import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronRight, Filter } from "lucide-react";

function ExamFilterMenu({ years, filters, onChange }) {
  const { year, status } = filters;
  const [open, setOpen] = useState(false);
  const [submenu, setSubmenu] = useState(null);
  const controlRef = useRef(null);
  const buttonRef = useRef(null);
  const menuId = useId();
  const yearMenuId = useId();
  const statusMenuId = useId();
  const activeCount = Number(year !== "all") + Number(status !== "all");
  const yearFilterLabel = year === "all" ? "All years" : year;
  const statusFilterLabel =
    status === "pending"
      ? "Pending"
      : status === "released"
        ? "Results released"
        : "All statuses";

  useEffect(() => {
    if (!open) return undefined;

    const closeFilterMenu = () => {
      setOpen(false);
      setSubmenu(null);
    };
    const handlePointerDown = (event) => {
      if (!controlRef.current?.contains(event.target)) {
        closeFilterMenu();
      }
    };
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeFilterMenu();
      buttonRef.current?.focus();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div
      className="ex-admin-filter-control"
      ref={controlRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setSubmenu(null);
        }
      }}
    >
      <button
        type="button"
        ref={buttonRef}
        className={`ex-admin-filter-button ${
          activeCount ? "is-active" : ""
        }`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((current) => !current);
          setSubmenu(null);
        }}
      >
        <Filter size={16} aria-hidden="true" />
        <span>Filter</span>
        {activeCount > 0 && (
          <span className="ex-admin-filter-count">
            {activeCount}
          </span>
        )}
      </button>
      <div
        id={menuId}
        className={`ex-admin-filter-popover ${
          open ? "is-open" : ""
        }`}
        aria-hidden={!open}
      >
        <div
          className="ex-admin-filter-menu"
          aria-label="Examination filters"
        >
          <button
            type="button"
            className={`ex-admin-filter-row ${
              submenu === "year" ? "is-open" : ""
            }`}
            aria-expanded={submenu === "year"}
            aria-controls={yearMenuId}
            onClick={() =>
              setSubmenu((active) =>
                active === "year" ? null : "year"
              )
            }
          >
            <span>Year</span>
            <span className="ex-admin-filter-value">
              {yearFilterLabel}
            </span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`ex-admin-filter-row ${
              submenu === "status" ? "is-open" : ""
            }`}
            aria-expanded={submenu === "status"}
            aria-controls={statusMenuId}
            onClick={() =>
              setSubmenu((active) =>
                active === "status" ? null : "status"
              )
            }
          >
            <span>Status</span>
            <span className="ex-admin-filter-value">
              {statusFilterLabel}
            </span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
          <div className="ex-admin-filter-divider" />
          <button
            type="button"
            className="ex-admin-filter-reset"
            onClick={() => {
              onChange({ year: "all", status: "all" });
              setSubmenu(null);
              setOpen(false);
            }}
          >
            None
          </button>
          <div
            id={yearMenuId}
            className={`ex-admin-filter-submenu ${
              submenu === "year" ? "is-visible" : ""
            }`}
            aria-label="Filter by year"
            aria-hidden={submenu !== "year"}
          >
            <p className="ex-admin-filter-submenu-title">Year</p>
            <button
              type="button"
              className={`ex-admin-filter-option ${
                year === "all" ? "is-selected" : ""
              }`}
              aria-pressed={year === "all"}
              onClick={() => onChange({ year: "all" })}
            >
              <span>All years</span>
              {year === "all" && (
                <Check size={15} aria-hidden="true" />
              )}
            </button>
            {years.map((option) => (
              <button
                type="button"
                key={option}
                className={`ex-admin-filter-option ${
                  year === option ? "is-selected" : ""
                }`}
                aria-pressed={year === option}
                onClick={() => onChange({ year: option })}
              >
                <span>{option}</span>
                {year === option && (
                  <Check size={15} aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
          <div
            id={statusMenuId}
            className={`ex-admin-filter-submenu ${
              submenu === "status" ? "is-visible" : ""
            }`}
            aria-label="Filter by status"
            aria-hidden={submenu !== "status"}
          >
            <p className="ex-admin-filter-submenu-title">Status</p>
            {[
              ["all", "All statuses"],
              ["pending", "Pending"],
              ["released", "Results released"],
            ].map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={`ex-admin-filter-option ${
                  status === value ? "is-selected" : ""
                }`}
                aria-pressed={status === value}
                onClick={() => onChange({ status: value })}
              >
                <span>{label}</span>
                {status === value && (
                  <Check size={15} aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ExamFilterMenu;
