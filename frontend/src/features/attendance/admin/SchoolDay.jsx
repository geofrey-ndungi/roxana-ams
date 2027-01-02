import { useState } from "react";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import SearchField from "../../../components/SearchField";
import Segments from "../../../components/Segments";
import { downloadCsv } from "../../../utils/format";
import { STATUSES, percent, rateOf, reasonText } from "../../dashboard/attendance";
import AwayList from "./AwayList";
import ClassList from "./ClassList";
import DayPicker from "./DayPicker";
import Problem from "./Problem";
import Trend from "./Trend";
import { addCounts, byStatus, byWaiting, isDone, markedOf } from "./counts";
import { withWords } from "../../../i18n/words";

const VIEWS = [
  { value: "classes", label: "nav.classes" },
  { value: "away", label: "attendance.studentsAway" },
];
const KEYS = Object.keys(STATUSES);

const exportDay = ({ date, classes, away }, view) =>
  view === "away"
    ? downloadCsv(`students-away-${date}.csv`, [
        [
          i18next.t("common.student"),
          i18next.t("common.class"),
          i18next.t("attendance.status"),
          i18next.t("attendance.reason"),
          i18next.t("profile.relationships.parent"),
          i18next.t("profile.phone"),
        ],
        ...away.map((student) => [
          student.name,
          student.class_name,
          i18next.t(STATUSES[student.status].label),
          reasonText(student.reason),
          student.parent?.name || "",
          student.parent?.phone || "",
        ]),
      ])
    : downloadCsv(`attendance-${date}.csv`, [
        [
          i18next.t("common.class"),
          i18next.t("account.classTeacherPlain"),
          i18next.t("nav.students"),
          ...KEYS.map((key) => i18next.t(STATUSES[key].label)),
          i18next.t("attendance.NONE"),
        ],
        ...classes.map(({ name, teacher, students, counts }) => [
          name,
          teacher || "",
          students,
          ...KEYS.map((key) => counts[key]),
          Math.max(0, students - markedOf(counts)),
        ]),
      ]);

function Loading() {
  const { t } = useTranslation();
  const bone = (width, height, margin = 0) => (
    <span className="ui-bone" style={{ width, height, margin }} />
  );
  return (
    <div className="aa-scroll" role="status" aria-label={t("attendance.loadingAll")}>
      <div className="aa-top">
        <section>
          {bone(84, 34, "4px 0 12px")}
          {bone(150, 12)}
        </section>
        <section className="aa-trend">
          {bone(130, 16, "4px 0 20px")}
          {bone("100%", 130)}
        </section>
      </div>
      <div className="aa-bones">
        {[70, 84, 62, 78].map((width) => (
          <span key={width}>{bone(`${width}%`, 12, "0 0 34px")}</span>
        ))}
      </div>
    </div>
  );
}

// loaded: what useDay gives. slide: which side the new day comes from.
function SchoolDay({
  loaded,
  day,
  last,
  view,
  slide,
  returnedFrom,
  linkTo,
  onDay,
  onView,
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const { data, problem, isLoading, change, loadAgain } = loaded;

  const found = (text) => text.toLowerCase().includes(query.trim().toLowerCase());
  const isAway = view === "away";

  let body;
  if (problem) body = <Problem onRetry={loadAgain} />;
  else if (!data) body = <Loading />;
  else {
    const counts = addCounts(data.classes);
    const rate = rateOf(counts);
    const withStudents = data.classes.filter(({ students }) => students > 0);
    const classes = data.classes
      .filter(({ name, teacher }) => found(`${name} ${teacher || ""}`))
      .sort(byWaiting);
    const away = data.away
      .filter((student) => found(`${student.name} ${student.class_name}`))
      .sort(byStatus);

    let empty = null;
    if ((isAway ? away : classes).length === 0) {
      if (query.trim()) empty = t("search.none");
      else if (!isAway) empty = t("printing.noClasses");
      else
        empty = rate === null ? t("attendance.nobodyMarked") : t("attendance.nobodyAway");
    }

    body = (
      <div className={`aa-scroll ${isLoading ? "is-loading" : ""}`} aria-busy={isLoading}>
        <div className="aa-top">
          <section
            key={data.date}
            className={`aa-swap ${slide}`}
            aria-label={t("attendance.thisDay")}
          >
            <p className={`aa-rate ${rate === null ? "ui-soft" : ""}`}>
              {rate === null ? "–" : percent(rate)}
            </p>
            <p className="ui-soft">
              {t("attendance.classesMarked", {
                done: withStudents.filter(isDone).length,
                of: withStudents.length,
              })}
            </p>
            <dl>
              {KEYS.map((key) => (
                <div key={key} className={`is-${key.toLowerCase()}`}>
                  <dt>{t(STATUSES[key].label)}</dt>
                  <dd>{counts[key]}</dd>
                </div>
              ))}
            </dl>
          </section>
          <Trend
            days={data.days}
            weeks={data.weeks}
            day={day}
            isStill={Boolean(returnedFrom)}
            onPick={onDay}
          />
        </div>
        <div className="aa-tools">
          <Segments
            label={t("attendance.whatToShow")}
            options={withWords(VIEWS)}
            value={view}
            onChange={(next) => {
              setQuery("");
              onView(next);
            }}
          />
          <SearchField
            label={isAway ? t("common.searchStudents") : t("common.searchClasses")}
            placeholder={isAway ? t("common.searchStudents") : t("common.searchClasses")}
            value={query}
            onChange={setQuery}
          />
        </div>
        <div key={`${view} ${data.date}`} className={`aa-swap ${slide}`}>
          {empty && <p className="ui-soft aa-empty">{empty}</p>}
          {!empty && isAway && (
            <AwayList
              students={away}
              onReason={(id, reason) =>
                change((current) => ({
                  ...current,
                  away: current.away.map((student) =>
                    student.id === id ? { ...student, reason } : student,
                  ),
                }))
              }
            />
          )}
          {!empty && !isAway && (
            <ClassList classes={classes} linkTo={linkTo} returnedFrom={returnedFrom} />
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <header className="aa-head">
        <h1>{t("nav.attendance")}</h1>
        <div>
          <DayPicker day={day} last={last} onChange={onDay} />
          <button
            type="button"
            className="ui-button is-small"
            disabled={!data || isLoading || Boolean(problem)}
            onClick={() => exportDay(data, view)}
          >
            {t("common.export")}
          </button>
        </div>
      </header>
      {body}
    </>
  );
}

export default SchoolDay;
