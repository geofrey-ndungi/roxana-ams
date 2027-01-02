import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import { downloadCsv, formatDayFull } from "../../utils/format";
import { retryPause } from "../../utils/retry";
import { isWeekend } from "../attendance/schoolDay";
import { AttendanceToday, LastDays, News, OverviewSkeleton } from "./Overview";
import { percent } from "./attendance";

// Django's own admin site, where classes are created for now.
const ADMIN_URL = `http://${window.location.hostname}:8000/admin/`;

const CLASS_STATUS = {
  RECORDED: "attendance.recorded",
  PARTLY_RECORDED: "attendance.partlyRecorded",
  NOT_MARKED: "attendance.NONE",
  NO_STUDENTS: "reportCards.noStudents",
};

function PresentToday({ schoolClass, index, hasSchool }) {
  const { t } = useTranslation();
  const { status, rate, recorded, student_count: students } = schoolClass;
  if (status === "NO_STUDENTS")
    return <span className="ui-soft">{t("reportCards.noStudents")}</span>;
  if (!hasSchool) return <span className="ui-soft">{t("attendance.noSchool")}</span>;
  if (status === "NOT_MARKED") return <span className="ov-waiting">{t("attendance.NONE")}</span>;
  return (
    <span className="ov-present">
      <span className="ov-track" aria-hidden="true">
        <span style={{ "--rate": rate, "--index": index }} />
      </span>
      <b>{percent(rate)}</b>
      {status === "PARTLY_RECORDED" && (
        <span className="ov-waiting">
          {t("attendance.markedOf", { marked: recorded, of: students })}
        </span>
      )}
    </span>
  );
}

function ClassTable({ classes, hasSchool }) {
  const { t } = useTranslation();
  return (
    <table className="ov-table">
      <thead>
        <tr>
          <th scope="col">{t("common.class")}</th>
          <th scope="col">{t("account.classTeacherPlain")}</th>
          <th scope="col">{t("nav.students")}</th>
          <th scope="col">{t("attendance.presentToday")}</th>
        </tr>
      </thead>
      <tbody>
        {classes.map((schoolClass, index) => (
          <tr key={schoolClass.id}>
            <th scope="row">
              <Link to={`/classes/${schoolClass.id}`}>{schoolClass.name}</Link>
            </th>
            <td>
              {schoolClass.teacher || (
                <Link
                  to={`/classes/${schoolClass.id}`}
                  state={{ edit: true }}
                  aria-label={t("attendance.addTeacherTo", { name: schoolClass.name })}
                >
                  {t("attendance.addTeacher")}
                </Link>
              )}
            </td>
            <td>{schoolClass.student_count}</td>
            <td>
              <PresentToday schoolClass={schoolClass} index={index} hasSchool={hasSchool} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SchoolTotals({ totals }) {
  const { t } = useTranslation();
  const rows = [
    [t("nav.students"), totals.students, "/students"],
    [t("nav.teachers"), totals.teachers, "/teachers"],
    [t("nav.classes"), totals.classes, "/classes"],
    [t("nav.subjects"), totals.subjects, "/subjects"],
  ];
  return (
    <section className="ov-totals">
      <header>
        <h2>{t("home.school")}</h2>
      </header>
      {rows.map(([label, count, to]) => (
        <Link key={to} to={to}>
          <span>{label}</span>
          <b>{count}</b>
        </Link>
      ))}
    </section>
  );
}

function AdminDashboard() {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0); // goes up to load it again

  useEffect(() => {
    let isCurrent = true;
    Promise.all([
      api.get("/admin/dashboard/"),
      // The page still opens without them
      api.get("/announcements/", { params: { take: 2 } }).catch(() => null),
      retryPause(asked),
    ])
      .then(
        ([dashboard, news]) =>
          isCurrent && setData({ ...dashboard.data, news: news?.data.items }),
      )
      .catch((error) => {
        console.error(error);
        if (isCurrent) setFailed(true);
      });
    return () => {
      isCurrent = false;
    };
  }, [asked]);

  const loadAgain = () => {
    setFailed(false);
    setData(null);
    setAsked(asked + 1);
  };

  if (failed) {
    return (
      <div className="ui-panes ov-page">
        <div className="ui-message ov-message" role="alert">
          <h2>{t("home.overviewFailed")}</h2>
          <button type="button" className="ui-button is-small" onClick={loadAgain}>
            {t("common.tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  if (!data) return <OverviewSkeleton />;

  const { today, totals, attendance, trend, classes, news } = data;

  if (classes.length === 0) {
    return (
      <div className="ui-panes ov-page">
        <div className="ui-message ov-message">
          <h2>{t("printing.noClasses")}</h2>
          <p>{t("home.createClassNote")}</p>
          <div className="ov-message-actions">
            <a
              className="ui-button is-small is-primary"
              href={`${ADMIN_URL}academics/schoolclass/add/`}
              target="_blank"
              rel="noreferrer"
            >
              {t("home.createClass")}
            </a>
            <button type="button" className="ui-button is-small" onClick={loadAgain}>
              {t("common.checkAgain")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const exportReport = () =>
    downloadCsv(`school-overview-${today}.csv`, [
      [
        t("common.class"),
        t("account.classTeacherPlain"),
        t("nav.students"),
        t("attendance.recordedToday"),
        t("attendance.status"),
        t("attendance.presentRate"),
      ],
      ...classes.map((c) => [
        c.name,
        c.teacher || t("attendance.unassigned"),
        c.student_count,
        c.recorded,
        t(CLASS_STATUS[c.status]),
        c.rate === null ? "" : `${c.rate}%`,
      ]),
    ]);

  const hasSchool = !isWeekend(today);
  // Only when every class is marked in full
  const isTodayDone = classes.every(({ status }) =>
    ["RECORDED", "NO_STUDENTS"].includes(status),
  );

  return (
    <div className="ui-panes ov-page is-loaded">
      <div className="ov-main">
        <header className="ov-head">
          <div>
            <h1>{t("home.overview")}</h1>
            <p className="ui-soft">{formatDayFull(today)}</p>
          </div>
          <button type="button" className="ui-button is-beside-new" onClick={exportReport}>
            {t("common.exportReport")}
          </button>
        </header>
        <div className="ov-attendance">
          <AttendanceToday
            counts={attendance.counts}
            rate={attendance.rate}
            note={
              hasSchool
                ? t("attendance.classesMarked", {
                    done: attendance.classes_recorded,
                    of: attendance.classes_total,
                  })
                : t("attendance.noSchoolToday")
            }
          />
          <LastDays days={trend} today={today} isTodayDone={isTodayDone} />
        </div>
        <section className="ov-classes">
          <h2>{t("nav.classes")}</h2>
          <ClassTable classes={classes} hasSchool={hasSchool} />
        </section>
      </div>
      <aside className="ov-side" aria-label={t("home.school")}>
        {news && <News items={news} isOffice />}
        <SchoolTotals totals={totals} />
      </aside>
    </div>
  );
}

export default AdminDashboard;
