import { useEffect, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Navigate, useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Toast from "../../components/Toast";
import TermStrip from "./TermStrip";
import YearSheet from "./YearSheet";
import { sayDate } from "./yearDates";
import "./AcademicYears.css";

const sayLong = (iso, options) => sayDate(iso, { month: "long", ...options });

// "now", "ended", "next" for the first one to come, and "later" for the rest
function whenIs(year, years, today) {
  if (year.end_date < today) return "ended";
  if (year.start_date <= today) return "now";
  const isNext = !years.some(
    (other) => other.start_date > today && other.start_date < year.start_date,
  );
  return isNext ? "next" : "later";
}

function Year({ year, when, today, onEdit }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const hasTerms = year.terms.length > 0;
  // A year that is over folds away, unless it still needs its terms
  const folds = when === "ended" && hasTerms;
  const titleId = `year-${year.id}`;
  const termsId = `terms-${year.id}`;

  return (
    <section className="ay-year" aria-labelledby={titleId}>
      <div className="ay-head">
        <h2 id={titleId}>
          {folds ? (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={termsId}
              onClick={() => setOpen(!open)}
            >
              {year.year}
              <ChevronRight size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          ) : (
            year.year
          )}
        </h2>
        <span className={`ay-when is-${when}`}>{t(`years.when.${when}`)}</span>
        <span className="ay-dates">
          {t("common.dateRange", {
            from: sayLong(year.start_date),
            to: sayLong(year.end_date, { year: "numeric" }),
          })}
        </span>
        <span className="ui-soft">
          {year.students
            ? t("common.studentCount", { count: year.students })
            : t("reportCards.noStudents")}
        </span>
        <button
          type="button"
          className="ui-link"
          aria-label={t("common.editThat", { name: year.year })}
          onClick={onEdit}
        >
          {t("common.edit")}
        </button>
      </div>

      {!hasTerms && (
        <div className="ay-bare">
          <strong>{t("years.noTerms")}</strong>
          <button type="button" className="ui-link" onClick={onEdit}>
            {t("years.addTerms")}
          </button>
        </div>
      )}
      {hasTerms && (
        <div id={termsId} className={folds ? `ay-fold ${open ? "is-open" : ""}` : undefined}>
          <TermStrip
            year={[year.start_date, year.end_date]}
            terms={year.terms.map((term) => [term.start_date, term.end_date])}
            today={today}
          />
        </div>
      )}
    </section>
  );
}

function AcademicYears() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";
  const [data, setData] = useState(null); // { today, years }
  const [failed, setFailed] = useState(false);
  // Goes up to load the years again
  const [asked, setAsked] = useState(0);
  // The year in the sheet, "new", or null when it is closed
  const [editing, setEditing] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!isAdmin) return undefined;
    let isCurrent = true;
    api
      .get("/academic-years/overview/")
      .then((response) => {
        if (isCurrent) setData(response.data);
      })
      .catch(() => {
        if (isCurrent) setFailed(true);
      });
    return () => {
      isCurrent = false;
    };
  }, [isAdmin, asked]);

  if (!isAdmin) return <Navigate to="/" replace />;

  const reload = () => {
    setFailed(false);
    setAsked(asked + 1);
  };

  if (failed) {
    return (
      <div className="ui-panes ay-page">
        <div className="ui-message" role="alert">
          <h2>{t("years.failed")}</h2>
          <button type="button" className="ui-button" onClick={reload}>
            {t("common.tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="ui-panes ay-page" role="status" aria-label={t("years.loading")}>
        <div className="ay-top">
          <span className="ui-bone" style={{ width: 190, height: 28 }} />
        </div>
        {[96, 0].map((height) => (
          <div className="ay-year" key={height}>
            <span className="ui-bone" style={{ display: "block", width: 320, height: 26 }} />
            {height > 0 && (
              <span className="ui-bone" style={{ display: "block", height, marginTop: 30 }} />
            )}
          </div>
        ))}
      </div>
    );
  }

  const { today, years } = data;

  return (
    <div className="ui-panes ay-page is-loaded">
      <header className="ay-top">
        <h1>{t("nav.academicYears")}</h1>
        <button
          type="button"
          className="ui-button is-primary is-new"
          onClick={() => setEditing("new")}
        >
          <Plus size={17} strokeWidth={2} aria-hidden="true" />
          {t("years.new")}
        </button>
      </header>

      {years.map((year) => (
        <Year
          key={year.id}
          year={year}
          when={whenIs(year, years, today)}
          today={today}
          onEdit={() => setEditing(year)}
        />
      ))}
      {!years.length && (
        <div className="ui-message">
          <h2>{t("years.none")}</h2>
        </div>
      )}

      {editing && (
        <YearSheet
          year={editing === "new" ? null : editing}
          years={years}
          today={today}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            setEditing(null);
            setToast(message);
            reload();
          }}
        />
      )}
      <div role="status">
        {toast && <Toast onDone={() => setToast("")}>{toast}</Toast>}
      </div>
    </div>
  );
}

export default AcademicYears;
