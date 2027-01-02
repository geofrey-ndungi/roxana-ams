import { useEffect, useState } from "react";
import { Navigate, useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import CustomDropdown from "../../components/CustomDropdown";
import EmptyPage from "../../components/EmptyPage";
import RateBar from "../../components/RateBar";
import { formatDayFull, localeFor, shortWeekday } from "../../utils/format";
import { PaneProblem } from "../exams/ExamPanes";
import { oneDecimal } from "../exams/examAnalytics";
import "../exams/StudentExamAnalytics.css";
import { reasonText } from "../dashboard/attendance";
import "./MyAttendance.css";

const DAY = 24 * 60 * 60 * 1000;
const SCHOOL_DAYS = [1, 2, 3, 4, 5];
const isoOf = (time) => new Date(time).toISOString().slice(0, 10);

const monthName = (iso) =>
  new Date(iso).toLocaleDateString(localeFor("en-US"), { month: "long", timeZone: "UTC" });

// The months of a term, each with its days from Monday to Friday
const monthsOf = (term) => {
  const months = [];
  const first = new Date(term.start_date);
  const last = term.end_date.slice(0, 7);
  for (let number = first.getUTCMonth(); ; number += 1) {
    const start = Date.UTC(first.getUTCFullYear(), number, 1);
    const key = isoOf(start).slice(0, 7);
    if (key > last) return months;
    const days = [];
    for (let time = start; isoOf(time).startsWith(key); time += DAY) {
      const weekday = new Date(time).getUTCDay();
      if (SCHOOL_DAYS.includes(weekday)) days.push({ date: isoOf(time), weekday });
    }
    months.push({ key, days });
  }
};

function Day({ date, record, isBlank, isToday }) {
  const { t } = useTranslation();
  const number = Number(date.slice(-2));
  const today = isToday ? "is-today" : "";
  if (isBlank) return <span className={`sa-day ${today}`}>{number}</span>;

  const status = t(`attendance.${record?.status ?? "NONE"}`).toLocaleLowerCase();
  const label = `${formatDayFull(date)}, ${status}${record?.reason ? `: ${reasonText(record.reason)}` : ""}`;
  return (
    <span
      className={`sa-day is-${record?.status ?? "NONE"} ${today}`}
      role="img"
      aria-label={label}
      title={label}
    >
      {number}
    </span>
  );
}

function Calendar({ term, today }) {
  const { t } = useTranslation();
  const records = new Map(term.days.map((day) => [day.date, day]));
  // Nothing to colour outside the term, on days to come, or while today isn't marked
  const isBlank = (date) =>
    !records.has(date) && (date < term.start_date || date > term.end_date || date >= today);

  const months = monthsOf(term);
  const hasGaps = months.some(({ days }) =>
    days.some(({ date }) => !records.has(date) && !isBlank(date)),
  );
  const shown = [
    "PRESENT",
    "LATE",
    "ABSENT",
    term.counts.EXCUSED > 0 && "EXCUSED",
    hasGaps && "NONE",
  ].filter(Boolean);

  return (
    <section className="mr-section">
      <div className="sa-head">
        <h2>{t("attendance.everyDay")}</h2>
        <ul>
          {shown.map((status) => (
            <li key={status}>
              <span className={`is-${status}`} />
              {t(`attendance.${status}`)}
            </li>
          ))}
        </ul>
      </div>
      <div className="sa-months">
        {months.map(({ key, days }) => (
          <div key={key}>
            <h3>{monthName(`${key}-01`)}</h3>
            <div className="sa-grid">
              {SCHOOL_DAYS.map((weekday) => (
                <span key={weekday} className="sa-weekday">
                  {shortWeekday(weekday)}
                </span>
              ))}
              {SCHOOL_DAYS.slice(0, days[0].weekday - 1).map((weekday) => (
                <span key={`before-${weekday}`} />
              ))}
              {days.map(({ date }) => (
                <Day
                  key={date}
                  date={date}
                  record={records.get(date)}
                  isBlank={isBlank(date)}
                  isToday={date === today}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function DaysToNote({ days }) {
  const { t } = useTranslation();
  const noted = days.filter(({ status }) => status !== "PRESENT").reverse();
  return (
    <section className="mr-section">
      <h2>{t("attendance.absentAndLate")}</h2>
      {noted.length ? (
        <ul className="sa-noted">
          {noted.map(({ date, status, reason }) => (
            <li key={date}>
              <span>
                {formatDayFull(date)}
                {reason && <small>{reasonText(reason)}</small>}
              </span>
              <b className={`is-${status}`}>{t(`attendance.${status}`)}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="ui-soft">{t("attendance.noDays")}</p>
      )}
    </section>
  );
}

// The terms of one year side by side. A bar opens its term.
function Year({ terms, term, isThisYear, onChoose }) {
  const { t } = useTranslation();
  return (
    <section className="mr-section">
      <h2>
        {isThisYear ? t("attendance.thisYear") : t("attendance.inYear", { year: term.year })}
      </h2>
      <div className="sa-bars">
        {terms.map((one, index) => (
          <button
            key={one.id}
            type="button"
            aria-pressed={one === term}
            onClick={() => onChoose(one.id)}
          >
            <RateBar rate={one.rate} index={index} tone={one === term ? "strong" : "light"} />
            {one.name}
          </button>
        ))}
      </div>
    </section>
  );
}

function Skeleton() {
  const { t } = useTranslation();
  return (
    <div className="ui-panes mr-page" role="status" aria-label={t("attendance.loading")}>
      <div className="mr-head">
        <span className="ui-bone" style={{ width: 190, height: 28 }} />
      </div>
      <div className="mr-summary sa-facts">
        {[0, 1, 2, 3].map((index) => (
          <div key={index}>
            <span className="ui-bone" style={{ width: 84, height: 48 }} />
          </div>
        ))}
      </div>
      <div className="mr-section">
        <div className="sa-months">
          {[0, 1, 2].map((index) => (
            <span className="ui-bone" key={index} style={{ height: 250 }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function MyAttendance() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const isStudent = user?.role === "STUDENT";
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [termId, setTermId] = useState(null);

  useEffect(() => {
    if (!isStudent) return undefined;
    let active = true;
    api
      .get("/student/attendance/")
      .then((response) => active && setData(response.data))
      .catch((error) => {
        console.error(error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isStudent, tries]);

  // Teachers and admins have their own pages. This one is for students.
  if (!isStudent) return <Navigate to="/" replace />;

  if (failed) {
    return (
      <div className="ui-panes">
        <PaneProblem
          title={t("attendance.failed")}
          onRetry={() => {
            setFailed(false);
            setTries(tries + 1);
          }}
        />
      </div>
    );
  }
  if (!data) return <Skeleton />;

  const { terms, today } = data;
  if (!terms.length) {
    return (
      <EmptyPage
        title={t("attendance.title")}
        subtitle={user.school_class}
        icon="attendance"
        text={t("attendance.none")}
      />
    );
  }

  const term = terms.find(({ id }) => id === termId) ?? terms[0];
  const { PRESENT, LATE, ABSENT, EXCUSED } = term.counts;
  // The terms come with the newest first, and the bars go the other way
  const year = terms.filter((one) => one.year === term.year).reverse();
  const facts = [
    ["rate", term.rate === null ? "–" : `${oneDecimal(term.rate)}%`],
    // Someone who came late was still in school
    ["daysPresent", PRESENT + LATE],
    ["daysAbsent", ABSENT, ABSENT > 0 && "is-ABSENT"],
    ["daysLate", LATE, LATE > 0 && "is-LATE"],
    EXCUSED > 0 && ["daysExcused", EXCUSED],
  ].filter(Boolean);

  return (
    <div className="ui-panes mr-page sa-page is-loaded">
      <header className="mr-head">
        <div>
          <span>
            <h1>{t("attendance.title")}</h1>
            <p className="ui-soft">{term.school_class}</p>
          </span>
        </div>
        <div>
          <CustomDropdown
            isSmall
            className="sa-picker"
            label={t("attendance.term")}
            value={term.id}
            options={terms.map((one) => ({ value: one.id, label: `${one.name} ${one.year}` }))}
            onChange={(value) => setTermId(Number(value))}
          />
        </div>
      </header>

      <dl className="mr-summary sa-facts">
        {facts.map(([key, value, tone]) => (
          <div key={key}>
            <dt>{t(`attendance.${key}`)}</dt>
            <dd className={tone || undefined}>{value}</dd>
          </div>
        ))}
      </dl>

      {/* The keys make another term fade in. The bars stay, so they only change colour. */}
      <div className="sa-term" key={term.id}>
        <Calendar term={term} today={today} />
      </div>
      <div className="mr-columns">
        <div className="sa-term" key={`noted-${term.id}`}>
          <DaysToNote days={term.days} />
        </div>
        {year.length > 1 && (
          <div>
            <Year
              terms={year}
              term={term}
              isThisYear={String(term.year) === today.slice(0, 4)}
              onChoose={setTermId}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default MyAttendance;
