import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../../api/axios";
import Avatar from "../../../components/Avatar";
import { formatDayFull } from "../../../utils/format";
import { News } from "../Overview";
import { percent } from "../attendance";
import { useSchoolClock } from "../useSchoolClock";
import LatestResults from "./LatestResults";
import Lessons from "./Lessons";
import "./StudentDashboard.css";

// Loaded together, so nothing moves when the announcements come
const getDashboard = async () => {
  const [dashboard, news] = await Promise.all([
    api.get("/student/dashboard/"),
    api.get("/announcements/", { params: { take: 2 } }).catch(() => null),
  ]);
  return { ...dashboard.data, news: news?.data.items };
};

function MyAttendance({ attendance }) {
  const { t } = useTranslation();
  const days = attendance && [
    [t("home.daysAbsent"), attendance.absent, "is-absent"],
    [t("home.daysLate"), attendance.late, "is-late"],
    // Said only when there are some, as they bring the percentage down too
    ...(attendance.excused ? [[t("home.daysExcused"), attendance.excused, "is-excused"]] : []),
  ];

  return (
    <section className="sd-attendance">
      <header>
        <h2>{t("attendance.title")}</h2>
        <Link className="ui-link" to="/my-attendance">
          {t("common.seeAll")}
        </Link>
      </header>
      {attendance ? (
        <>
          <p className="ov-rate">
            <b>{percent(attendance.rate)}</b>
            <span className="ui-soft">
              {attendance.is_over
                ? t("home.inTerm", { term: attendance.term })
                : t("home.thisTerm")}
            </span>
          </p>
          <dl className="sd-pairs">
            {days.map(([label, count, tone]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className={count ? tone : undefined}>{count}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="ui-soft">{t("home.noAttendance")}</p>
      )}
    </section>
  );
}

function DashboardSkeleton() {
  const { t } = useTranslation();
  const bone = (width, height, margin = 0) => (
    <span className="ui-bone" style={{ width, height, margin }} />
  );
  return (
    <div className="ui-panes ov-page" role="status" aria-label={t("home.loading")}>
      <div className="ov-main">
        <div className="ov-head sd-head">
          <span className="ui-bone avatar is-medium" />
          <div>
            {bone(180, 24, "3px 0 8px")}
            {bone(70, 12)}
          </div>
        </div>
        <div className="sd-section">
          <div className="ov-bones">
            {bone(115, 16, "0 0 30px")}
            {[46, 58, 40, 52, 44].map((width) => (
              <span key={width}>{bone(`${width}%`, 14, "0 0 32px")}</span>
            ))}
          </div>
        </div>
        <div className="sd-section">
          <div className="ov-bones">
            {bone(115, 16, "0 0 24px")}
            {bone("100%", 120)}
          </div>
        </div>
      </div>
      <div className="ov-side">
        <div className="ov-bones">
          {bone(120, 16, "0 0 24px")}
          {[88, 60, 76, 50].map((width) => (
            <span key={width}>{bone(`${width}%`, 12, "0 0 16px")}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function StudentDashboard() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const clock = useSchoolClock();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Again when a new day starts. What is there stays until the new one comes.
  useEffect(() => {
    let active = true;
    getDashboard()
      .then((dashboard) => active && setData(dashboard))
      .catch((error) => {
        console.error(error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [clock.date, attempt]);

  const retry = () => {
    setFailed(false);
    setAttempt(attempt + 1);
  };

  if (!data && failed) {
    return (
      <div className="ui-panes ov-page">
        <div className="ui-message ov-message" role="alert">
          <h2>{t("home.failed")}</h2>
          <button type="button" className="ui-button is-small" onClick={retry}>
            {t("common.tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  if (!data) return <DashboardSkeleton />;

  return (
    <div className="ui-panes ov-page is-loaded">
      <div className="ov-main">
        <header className="ov-head sd-head">
          <Avatar name={user.full_name} photo={user.photo} size="medium" />
          <div>
            <h1>{user.full_name}</h1>
            <p className="ui-soft">{user.school_class || t("account.noClass")}</p>
          </div>
          <p className="ui-soft">{formatDayFull(clock.date)}</p>
        </header>
        <Lessons days={data.days} clock={clock} />
        <LatestResults results={data.results} />
      </div>
      <aside className="ov-side" aria-label={t("home.side")}>
        {data.news && <News items={data.news} />}
        <MyAttendance attendance={data.attendance} />
      </aside>
    </div>
  );
}

export default StudentDashboard;
