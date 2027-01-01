import { useState } from "react";
import SearchField from "../../../components/SearchField";
import Segments from "../../../components/Segments";
import { downloadCsv } from "../../../utils/format";
import { STATUSES, percent, rateOf } from "../../dashboard/attendance";
import AwayList from "./AwayList";
import ClassList from "./ClassList";
import DayPicker from "./DayPicker";
import Problem from "./Problem";
import Trend from "./Trend";
import { addCounts, byStatus, byWaiting, isDone, markedOf } from "./counts";

const VIEWS = [
  { value: "classes", label: "Classes" },
  { value: "away", label: "Students away" },
];
const KEYS = Object.keys(STATUSES);

const exportDay = ({ date, classes, away }, view) =>
  view === "away"
    ? downloadCsv(`students-away-${date}.csv`, [
        ["Student", "Class", "Status", "Reason", "Parent", "Phone"],
        ...away.map((student) => [
          student.name,
          student.class_name,
          STATUSES[student.status].label,
          student.reason,
          student.parent?.name || "",
          student.parent?.phone || "",
        ]),
      ])
    : downloadCsv(`attendance-${date}.csv`, [
        [
          "Class",
          "Class teacher",
          "Students",
          ...KEYS.map((key) => STATUSES[key].label),
          "Not marked",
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
  const bone = (width, height, margin = 0) => (
    <span className="ui-bone" style={{ width, height, margin }} />
  );
  return (
    <div className="aa-scroll" role="status" aria-label="Loading attendance">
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
      if (query.trim()) empty = "No results";
      else if (!isAway) empty = "No classes yet";
      else empty = rate === null ? "Nobody is marked yet" : "Nobody is away";
    }

    body = (
      <div className={`aa-scroll ${isLoading ? "is-loading" : ""}`} aria-busy={isLoading}>
        <div className="aa-top">
          <section key={data.date} className={`aa-swap ${slide}`} aria-label="This day">
            <p className={`aa-rate ${rate === null ? "ui-soft" : ""}`}>
              {rate === null ? "–" : percent(rate)}
            </p>
            <p className="ui-soft">
              {withStudents.filter(isDone).length} of {withStudents.length} classes marked
            </p>
            <dl>
              {KEYS.map((key) => (
                <div key={key} className={`is-${key.toLowerCase()}`}>
                  <dt>{STATUSES[key].label}</dt>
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
            label="What to show"
            options={VIEWS}
            value={view}
            onChange={(next) => {
              setQuery("");
              onView(next);
            }}
          />
          <SearchField
            label={isAway ? "Search students" : "Search classes"}
            placeholder={isAway ? "Search students" : "Search classes"}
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
        <h1>Attendance</h1>
        <div>
          <DayPicker day={day} last={last} onChange={onDay} />
          <button
            type="button"
            className="ui-button is-small"
            disabled={!data || isLoading || Boolean(problem)}
            onClick={() => exportDay(data, view)}
          >
            Export
          </button>
        </div>
      </header>
      {body}
    </>
  );
}

export default SchoolDay;
