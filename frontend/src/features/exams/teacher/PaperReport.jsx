import { useState } from "react";
import { useTranslation } from "react-i18next";
import Avatar from "../../../components/Avatar";
import Segments from "../../../components/Segments";
import { isMissing, levelName, mark } from "../examAnalytics";
import ExamLineChart from "../ExamLineChart";
import Trend from "../Trend";
import useMovingRows from "../useMovingRows";
import { isLow, LEVELS, LOW, marksInTens, topThree } from "./teacherAnalytics";
import { isOneYear, timeline } from "./timeline";

const FIRST_ROWS = 12;
const LONGEST_FULL_LIST = 15;
const TALLEST_BAR = 164;

function Facts({ paper }) {
  const { t } = useTranslation();
  const { marks, change } = paper;
  const facts = [
    [t("analytics.mean"), Math.round(paper.mean)],
    !isMissing(change) && [t("analytics.change"), <Trend key="change" change={change} size={22} />],
    [t("analytics.highest"), mark(Math.max(...marks))],
    [t("analytics.lowest"), mark(Math.min(...marks))],
    [t("analytics.below", { mark: LOW }), marks.filter(isLow).length],
  ].filter(Boolean);
  return (
    <dl className="ta-facts">
      {facts.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// How many students have marks in the thirties, forties and so on
function Marks({ students }) {
  const { t } = useTranslation();
  const bins = marksInTens(students);
  const most = Math.max(1, ...bins.map(({ count }) => count));
  const hasLevels = students.some(({ level }) => level);
  return (
    <section aria-labelledby="ta-marks-title">
      <div className="ex-head">
        <h2 id="ta-marks-title">{t("exams.marks")}</h2>
        {hasLevels && (
          <ul className="ta-key">
            {LEVELS.map((level) => (
              <li key={level} className={`is-${level}`} title={levelName(level)}>
                {students.filter((student) => student.level === level).length} {level}
              </li>
            ))}
          </ul>
        )}
      </div>
      <ol className="ta-bars">
        {bins.map(({ name, count, levels }) => (
          <li key={name}>
            <b>{count}</b>
            <div className="ta-bar" aria-hidden="true">
              {(hasLevels ? levels : [{ level: "none", count }]).map((part) => (
                <i
                  key={part.level}
                  className={`is-${part.level}`}
                  style={{ height: (part.count / most) * TALLEST_BAR }}
                />
              ))}
            </div>
            <span>{name}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function TopStudents({ students, onOpen }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="ta-top-title">
      <div className="ex-head">
        <h2 id="ta-top-title">{t("analytics.topStudentsPlain")}</h2>
      </div>
      <ol className="ta-top">
        {topThree(students).map((student) => (
          <li key={student.id}>
            <button type="button" onClick={() => onOpen(student.id)}>
              <span className="ta-place">{student.place}</span>
              <Avatar name={student.name} photo={student.photo} />
              <span className="ta-name">
                <b>{student.name}</b>
                <span>
                  <span className={`is-${student.level}`}>{student.grade}</span>
                  {!isMissing(student.change) && <Trend change={student.change} />}
                </span>
              </span>
              <strong>{mark(student.mark)}</strong>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

// A small line of this student's marks, with a dot on the chosen exam
// sat: the exams that the class had
function SmallLine({ values, sat, current }) {
  const points = sat
    .map((exam, place) => ({ exam, value: values[exam], x: 5 + (place * 86) / (sat.length - 1) }))
    .filter(({ value }) => !isMissing(value));
  if (points.length < 2) return null;
  const all = points.map(({ value }) => value);
  const middle = (Math.min(...all) + Math.max(...all)) / 2;
  const half = Math.max(12, (Math.max(...all) - Math.min(...all)) / 2);
  const y = (value) => 13 - ((value - middle) / half) * 9;
  const now = points.find(({ exam }) => exam === current);
  return (
    <svg className="ta-line" width="96" height="26" aria-hidden="true">
      <polyline points={points.map(({ value, x }) => `${x},${y(value)}`).join(" ")} />
      {now && <circle cx={now.x} cy={y(now.value)} r="3.5" />}
    </svg>
  );
}

const FILTERS = {
  all: () => true,
  low: (student) => isLow(student.mark),
  both: (student) => isLow(student.mark) && student.others.every(isLow),
  down: (student) => student.change < 0,
};

function Students({ paper, others, current, onOpen }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState({ key: "mark", descending: true });
  const [showAll, setShowAll] = useState(false);
  const { rowRef, rememberRows } = useMovingRows(sort);

  const students = paper.students.map((student) => ({
    ...student,
    others: others.map(
      (other) => other.students.find(({ id }) => id === student.id)?.mark ?? null
    ),
  }));
  const options = [
    { value: "all", label: t("common.all") },
    { value: "low", label: t("analytics.below", { mark: LOW }) },
    others.length && {
      value: "both",
      label: t(others.length > 1 ? "analytics.belowInAll" : "analytics.belowInBoth", { mark: LOW }),
    },
    paper.hasPrevious && { value: "down", label: t("analytics.goingDown") },
  ].filter(Boolean);

  const { key: sortKey, descending } = sort;
  const rows = students.filter(FILTERS[filter]).sort((a, b) => {
    const byName = a.name.localeCompare(b.name);
    if (sortKey === "name") return descending ? -byName : byName;
    // Students without a mark stay at the bottom either way
    if (isMissing(a[sortKey]) || isMissing(b[sortKey])) {
      return isMissing(a[sortKey]) - isMissing(b[sortKey]) || byName;
    }
    return (a[sortKey] - b[sortKey]) * (descending ? -1 : 1) || byName;
  });
  const isLong = rows.length > LONGEST_FULL_LIST;

  const head = (key, label, className, startsDescending = false) => {
    const isSorted = key === sortKey;
    return (
      <th
        scope="col"
        className={className}
        aria-sort={isSorted ? (descending ? "descending" : "ascending") : undefined}
      >
        <button
          type="button"
          onClick={() => {
            rememberRows();
            setSort({ key, descending: isSorted ? !descending : startsDescending });
          }}
        >
          {label}
          {isSorted && <span aria-hidden="true"> {descending ? "↓" : "↑"}</span>}
        </button>
      </th>
    );
  };

  return (
    <section aria-labelledby="ta-students-title">
      <div className="ex-head">
        <h2 id="ta-students-title">{t("nav.students")}</h2>
        <div className="ta-filter xa-noprint">
          <Segments
            label={t("analytics.whichStudents")}
            options={options}
            value={filter}
            onChange={(value) => {
              setFilter(value);
              setShowAll(false);
            }}
          />
        </div>
      </div>
      <div className="ui-table-wrap">
        <table className="ui-table ta-students">
          <thead>
            <tr>
              {head("name", t("common.student"))}
              {head("mark", t("exams.mark"), "is-end", true)}
              <th scope="col">{t("exams.level")}</th>
              {/* The biggest drop first */}
              {paper.hasPrevious && head("change", t("analytics.change"))}
              {others.map((other) => (
                <th key={other.key} scope="col" className="is-end is-extra-column">
                  {other.subject_name}
                </th>
              ))}
              {paper.sat.length > 1 && (
                <th scope="col" className="is-end is-extra-column">
                  {t("analytics.overTime")}
                </th>
              )}
            </tr>
          </thead>
          {/* The ones that don't show yet are still printed */}
          <tbody key={filter} className={`ui-enter ${isLong && !showAll ? "is-short" : ""}`}>
            {rows.map((student, index) => (
              <tr
                key={student.id}
                ref={rowRef(student.id)}
                className={isLong && index >= FIRST_ROWS ? "is-extra" : undefined}
                onClick={() => onOpen(student.id)}
              >
                <th scope="row">
                  <div className="ui-person">
                    <Avatar name={student.name} photo={student.photo} />
                    <button
                      type="button"
                      className="ui-open"
                      onClick={(event) => {
                        event.stopPropagation(); // the whole row opens it too
                        onOpen(student.id);
                      }}
                    >
                      {student.name}
                    </button>
                  </div>
                </th>
                <td className="is-end">
                  {isMissing(student.mark) ? (
                    <span className="xa-soft">{t("exams.absent")}</span>
                  ) : (
                    <b>{mark(student.mark)}</b>
                  )}
                </td>
                <td className={`ta-level is-${student.level}`}>{student.grade}</td>
                {paper.hasPrevious && (
                  <td>{!isMissing(student.change) && <Trend change={student.change} />}</td>
                )}
                {student.others.map((value, index) => (
                  <td
                    key={others[index].key}
                    className={`is-end is-extra-column ${isLow(value) ? "is-BE" : ""}`}
                  >
                    {isMissing(value) ? "–" : mark(value)}
                  </td>
                ))}
                {paper.sat.length > 1 && (
                  <td className="is-end is-extra-column">
                    <SmallLine values={student.trend} sat={paper.sat} current={current} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && (
        <p className="ui-soft ex-empty" role="status">
          {t("reportCards.noStudents")}
        </p>
      )}
      {isLong && (
        <button
          type="button"
          className="ui-link ex-more xa-noprint"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? t("analytics.showFirst", { count: FIRST_ROWS })
            : t("common.showAll", { count: rows.length })}
        </button>
      )}
    </section>
  );
}

// One learning area in one class
function PaperReport({ paper, others, data, onOpen }) {
  const { t } = useTranslation();
  const { sittings, current } = data;
  const items = timeline(sittings, paper.trend, paper.class_trend);
  return (
    <>
      <Facts paper={paper} />
      <div className="ex-row ta-row">
        <Marks students={paper.students} />
        {items.length > 1 && (
          <ExamLineChart
            title={
              isOneYear(paper.sat.map((index) => sittings[index]))
                ? t("analytics.meanThisYear")
                : t("analytics.meanOverTime")
            }
            names={[paper.subject_name, t("analytics.allSubjects")]}
            items={items}
            selected={current}
            columnWidth={72}
          />
        )}
      </div>
      <TopStudents students={paper.students} onOpen={onOpen} />
      {/* The key starts another class with everyone, the best first */}
      <Students
        key={`${paper.class_name} ${paper.subject}`}
        paper={paper}
        others={others}
        current={current}
        onOpen={onOpen}
      />
    </>
  );
}

export default PaperReport;
