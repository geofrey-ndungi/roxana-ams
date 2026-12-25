import { useState, useEffect } from "react";
import { Plus } from "lucide-react";
import {
  DAYS,
  PX_PER_MINUTE,
  LESSON_DURATION_MINUTES,
  SUBJECT_TINTS,
  toMinutes,
  timeLabel,
} from "../utils/timetable";
import "./TimetableCalendar.css";

const EVENT_VERTICAL_INSET = 5;

// The week view. It is used twice:
//  - the admin editor passes onSlotClick, so boxes can be clicked
//  - the teacher and student pages leave it out, so it is read-only
// metaFor(lesson) gives the small line under the time (teacher, class, room...)
function TimetableCalendar({ periods, lessons, metaFor, onSlotClick }) {
  // The current time, refreshed every minute, for the red "now" line
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer); // stop the timer when leaving the page
  }, []);

  if (periods.length === 0) return null;

  const clickable = typeof onSlotClick === "function";
  const lessonPeriods = periods
    .filter((p) => p.is_lesson)
    .sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time));
  const lessonAt = (day, periodId) =>
    lessons.find((l) => l.day === day && l.period === periodId);

  // Keep the calendar bounds on the school's actual first and last times.
  const firstMinute = Math.min(...periods.map((p) => toMinutes(p.start_time)));
  const lastMinute = Math.max(...periods.map((p) => toMinutes(p.end_time)));

  const gridHeight = (lastMinute - firstMinute) * PX_PER_MINUTE;

  const timeTicks = [
    ...new Set(
      periods.flatMap((period) => [
        toMinutes(period.start_time),
        toMinutes(period.end_time),
      ])
    ),
  ].sort((a, b) => a - b);
  const skippedLessonTicks = new Set(
    lessonPeriods
      .filter((_, index) => index % 2 === 1)
      .map((period) => toMinutes(period.start_time))
  );
  const labeledTimeTicks = timeTicks.filter(
    (minute) => !skippedLessonTicks.has(minute)
  );

  // How far down the grid a time sits, in pixels
  const topOf = (minute) => (minute - firstMinute) * PX_PER_MINUTE;
  const formatAxisTime = (minute) => {
    const hour = Math.floor(minute / 60);
    const period = hour < 12 ? "AM" : "PM";
    return `${hour % 12 || 12}:${String(minute % 60).padStart(2, "0")} ${period}`;
  };

  // Today's column, and where the red line goes.
  // getDay() gives 1 for Monday up to 5 for Friday, like our own day numbers.
  const todayDay = now.getDay();
  const nowMinute = now.getHours() * 60 + now.getMinutes();

  // The date of each weekday in the week on screen. On a Sunday we show
  // the week that just ended, so the dates never jump ahead.
  const weekBase = todayDay === 0 ? 7 : todayDay;
  const dateOf = (dayValue) => {
    const date = new Date(now);
    date.setDate(now.getDate() + (dayValue - weekBase));
    return date;
  };
  const showNowLine = nowMinute >= firstMinute && nowMinute <= lastMinute;

  return (
    <div className="cal-wrap">
      <div className="cal">
        {/* Day names */}
        <div className="cal-head">
          <div></div>
          {DAYS.map((day) => (
            <div
              className={`cal-dayhead ${day.value === todayDay ? "cal-today" : ""}`}
              key={day.value}
              aria-current={day.value === todayDay ? "date" : undefined}
            >
              <span className="cal-dayname">{day.label.slice(0, 3)}</span>
              <span className="cal-daynum">{dateOf(day.value).getDate()}</span>
            </div>
          ))}
        </div>

        {/* The hours, and the five day columns */}
        <div
          className="cal-body"
          style={{
            height: gridHeight,
          }}
        >
          <div className="cal-axis">
            {labeledTimeTicks.map((minute) => (
              <span
                className={`cal-hour ${
                  showNowLine && Math.abs(minute - nowMinute) < 12
                    ? "cal-hour-hidden"
                    : ""
                } ${minute === firstMinute ? "cal-hour-start" : ""} ${
                  minute === lastMinute ? "cal-hour-end" : ""
                }`}
                key={minute}
                style={{ top: topOf(minute) }}
              >
                {formatAxisTime(minute)}
              </span>
            ))}

            {/* The current time, next to the red line */}

          </div>

          {DAYS.map((day) => (
            <div className="cal-col" key={day.value}>
              {timeTicks.map((minute) => (
                <span
                  className="cal-period-rule"
                  key={minute}
                  style={{ top: topOf(minute) }}
                />
              ))}

              {/* Break and lunch, as shaded bands */}
              {periods
                .filter((p) => !p.is_lesson)
                .map((period) => {
                  const start = toMinutes(period.start_time);
                  const end = toMinutes(period.end_time);

                  return (
                    <div
                      className="cal-band"
                      key={period.id}
                      style={{
                        top: topOf(start),
                        height: (end - start) * PX_PER_MINUTE,
                      }}
                    >
                      <span>{period.name}</span>
                    </div>
                  );
                })}

              {/* Lessons, and empty periods */}
              {lessonPeriods.map((period) => {
                const lesson = lessonAt(day.value, period.id);
                const start = toMinutes(period.start_time);
                const nextPeriod =
                  lesson &&
                  periods.find(
                    (candidate) =>
                      candidate.is_lesson &&
                      candidate.start_time === period.end_time
                  );
                const coversNextPeriod = Boolean(
                  lesson?.is_double && nextPeriod
                );
                const previousDoublePeriod = lessonPeriods.find(
                  (candidate) =>
                    candidate.end_time === period.start_time &&
                    lessonAt(day.value, candidate.id)?.is_double
                );

                if (!lesson && previousDoublePeriod) return null;

                const lessonHeight =
                  ((coversNextPeriod
                    ? toMinutes(nextPeriod.end_time)
                    : start + LESSON_DURATION_MINUTES) -
                    start) *
                  PX_PER_MINUTE;

                // Give every lesson card breathing room inside its period.
                const position = {
                  top: topOf(start) + 1,
                  height: lessonHeight - 2,
                };
                const eventPosition = {
                  top: topOf(start) + EVENT_VERTICAL_INSET,
                  height: lessonHeight - EVENT_VERTICAL_INSET * 2,
                };

                // Buttons in the editor, plain boxes when read-only
                const Tag = clickable ? "button" : "div";
                const buttonProps = clickable
                  ? {
                      type: "button",
                      onClick: () => onSlotClick(day.value, period, lesson),
                    }
                  : {};

                if (!lesson) {
                  return (
                    <Tag
                      key={period.id}
                      className="cal-slot"
                      style={position}
                      {...buttonProps}
                      {...(clickable
                        ? { "aria-label": `${day.label} ${period.name}: empty. Add a lesson` }
                        : {})}
                    >
                      <span className="cal-slot-name">{period.name}</span>
                      {clickable && (
                        <Plus className="cal-slot-plus" size={16} strokeWidth={1.75} />
                      )}
                    </Tag>
                  );
                }

                return (
                  <Tag
                    key={period.id}
                    className={`cal-event ${coversNextPeriod ? "cal-event-double" : ""}`}
                    style={{
                      ...eventPosition,
                      // Soft fill with dark text. A subject always gets the
                      // same pair, because we pick by its id.
                      background:
                        SUBJECT_TINTS[lesson.subject % SUBJECT_TINTS.length].bg,
                      color:
                        SUBJECT_TINTS[lesson.subject % SUBJECT_TINTS.length].fg,
                      zIndex: coversNextPeriod ? 2 : undefined,
                    }}
                    {...buttonProps}
                    {...(clickable
                      ? { "aria-label": `${day.label} ${period.name}: ${lesson.subject_name}. Edit` }
                      : {})}
                  >
                    <span className="cal-event-subject">{lesson.subject_name}</span>
                    <span className="cal-event-time">
                      {timeLabel(period.start_time)} –{" "}
                      {timeLabel(
                        coversNextPeriod
                          ? nextPeriod.end_time
                          : period.end_time
                      )}
                    </span>
                    <span className="cal-event-meta">{metaFor(lesson)}</span>
                  </Tag>
                );
              })}

              {/* The red "now" line, on today's column only */}
              {day.value === todayDay && showNowLine && (
                <div className="cal-now" style={{ top: topOf(nowMinute) }}></div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default TimetableCalendar;