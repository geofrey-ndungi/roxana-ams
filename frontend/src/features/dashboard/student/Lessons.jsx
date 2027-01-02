import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatDayFull } from "../../../utils/format";
import { toMinutes } from "../../timetable/timetable";

const DAY = 24 * 60 * 60 * 1000;

const titleFor = (date, today, t) => {
  if (date === today) return t("home.lessonsToday");
  const name = formatDayFull(date);
  return new Date(date) - new Date(today) < 7 * DAY
    ? t("home.lessonsOfDay", { day: name.split(" ")[0] })
    : t("home.lessonsOn", { date: name });
};

// Today until its last lesson ends, then the next day with lessons
const dayToShow = (days, { date, minutes }) =>
  days.find(
    (day) =>
      day.date > date ||
      (day.date === date && minutes < toMinutes(day.lessons.at(-1).end))
  );

// days: [{ date, lessons }], today first. clock: see useSchoolClock
function Lessons({ days, clock }) {
  const { t } = useTranslation();
  const day = dayToShow(days, clock);
  const isToday = day?.date === clock.date;
  const lessons = day?.lessons ?? [];

  const now = isToday
    ? lessons.findIndex(
        ({ start, end }) =>
          clock.minutes >= toMinutes(start) && clock.minutes < toMinutes(end)
      )
    : -1;
  const next = isToday
    ? lessons.findIndex(({ start }) => toMinutes(start) > clock.minutes)
    : -1;
  // The big row: the lesson going on, or the one after the break
  const main = now > -1 ? now : next;

  const wordFor = (index) => {
    if (index === now) return t("home.now");
    return index === next ? t("home.next") : "";
  };

  return (
    <section className="sd-section">
      <header>
        <h2>{day ? titleFor(day.date, clock.date, t) : t("home.lessons")}</h2>
        <Link className="ui-link" to="/timetable">
          {t("nav.timetable")}
        </Link>
      </header>
      {day ? (
        <div className="sd-lessons" key={day.date}>
          {main > -1 && (
            <span className="sd-highlight" style={{ "--at": main }} aria-hidden="true" />
          )}
          <ul>
            {lessons.map((lesson, index) => {
              const isPast = isToday && clock.minutes >= toMinutes(lesson.end);
              return (
                <li
                  key={lesson.id}
                  className={index === main ? "is-main" : isPast ? "is-past" : undefined}
                  aria-current={index === now ? "time" : undefined}
                >
                  <span className="sd-time">
                    {t("home.time", { start: lesson.start, end: lesson.end })}
                  </span>
                  <p>
                    <b>{lesson.subject}</b>
                    <small>{lesson.teacher}</small>
                  </p>
                  <span className="sd-word">{wordFor(index)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="sd-empty">{t("home.noTimetable")}</p>
      )}
    </section>
  );
}

export default Lessons;
