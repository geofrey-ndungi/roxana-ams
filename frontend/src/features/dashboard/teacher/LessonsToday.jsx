import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../../api/axios";
import { timeLabel, toMinutes } from "../../timetable/timetable";
import { useSchoolClock } from "../useSchoolClock";

// Today's lessons in order, each with the time it starts and ends.
const lessonsOn = ({ lessons, periods, today }) => {
  const day = new Date(`${today}T00:00:00Z`).getUTCDay();

  return periods.flatMap((period, index) => {
    const lesson = lessons.find(
      (item) => item.day === day && item.period === period.id
    );
    if (!lesson) return [];
    // A double lesson runs on through the next period.
    const next = periods[index + 1];
    const runsOn =
      lesson.is_double && next?.is_lesson && next.start_time === period.end_time;
    return [
      {
        ...lesson,
        start: period.start_time,
        end: runsOn ? next.end_time : period.end_time,
      },
    ];
  });
};

function LessonsToday() {
  const { t } = useTranslation();
  const [timetable, setTimetable] = useState(null);
  const [failed, setFailed] = useState(false);
  const { minutes: now } = useSchoolClock();

  useEffect(() => {
    let active = true;
    api
      .get("/timetable/me/")
      .then((response) => active && setTimetable(response.data))
      .catch((error) => {
        console.error(error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  let content;
  if (failed) {
    content = (
      <p className="ui-soft" role="alert">
        {t("home.lessonsFailed")}
      </p>
    );
  } else if (!timetable) {
    content = (
      <div className="cd-lessons-loading" role="status" aria-label={t("home.loadingLessons")}>
        <span className="ui-bone" />
        <span className="ui-bone" />
        <span className="ui-bone" />
      </div>
    );
  } else if (!timetable.term || timetable.lessons.length === 0) {
    content = <p className="ui-soft">{t("home.noTimetable")}</p>;
  } else {
    const lessons = lessonsOn(timetable);
    content = lessons.length ? (
      <ul>
        {lessons.map((lesson) => {
          const isNow = now >= toMinutes(lesson.start) && now < toMinutes(lesson.end);
          return (
            <li key={lesson.id} aria-current={isNow ? "time" : undefined}>
              <time>{timeLabel(lesson.start)}</time>
              <p>
                <b>{lesson.subject_name}</b>
                <small>{lesson.class_name}</small>
              </p>
              <span>
                {t(isNow ? "home.nowUntil" : "home.until", { time: timeLabel(lesson.end) })}
              </span>
            </li>
          );
        })}
      </ul>
    ) : (
      <p className="ui-soft">{t("home.noLessonsToday")}</p>
    );
  }

  return (
    <section className="cd-block">
      <header>
        <h2>{t("home.lessons")}</h2>
        <Link className="ui-link" to="/timetable">
          {t("nav.timetable")}
        </Link>
      </header>
      {content}
    </section>
  );
}

export default LessonsToday;
