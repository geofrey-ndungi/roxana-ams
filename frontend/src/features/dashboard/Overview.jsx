import { Pin } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import RateBar from "../../components/RateBar";
import { formatWeekdayShort } from "../../utils/format";
import { formatSent, lineOf, toWhom } from "../announcements/announcement";
import { STATUSES, percent } from "./attendance";
import "./Overview.css";

// The parts that the admin's and the class teacher's dashboards share

const DAYS_SHOWN = 5;

// rate: null before anyone is marked. note: the words beside it.
export function AttendanceToday({ counts, rate, note }) {
  const { t } = useTranslation();
  const statuses = Object.entries(STATUSES);
  const parts = statuses.filter(([key]) => counts[key] > 0);

  return (
    <section>
      <h2>{t("attendance.attendanceToday")}</h2>
      <p className="ov-rate">
        <b className={rate === null ? "ui-soft" : undefined}>
          {rate === null ? "–" : percent(rate)}
        </b>
        <span className="ui-soft">{note}</span>
      </p>
      <div className="ov-parts" aria-hidden="true">
        {parts.length ? (
          parts.map(([key]) => (
            <span key={key} className={`is-${key.toLowerCase()}`} style={{ flexGrow: counts[key] }} />
          ))
        ) : (
          <span />
        )}
      </div>
      <dl className="ov-counts">
        {statuses.map(([key, { label }]) => (
          <div key={key} className={`is-${key.toLowerCase()}`}>
            <dt>{t(label)}</dt>
            <dd>{counts[key]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// days: [{ date, rate }], the oldest first.
// isTodayDone: until then today's bar is lighter, because it can still change
export function LastDays({ days, today, isTodayDone }) {
  const { t } = useTranslation();
  const shown = days.slice(-DAYS_SHOWN);

  return (
    <section>
      <h2>
        {shown.length > 1
          ? t("attendance.lastDays", { count: shown.length })
          : t("attendance.lastDaysNone")}
      </h2>
      {shown.length ? (
        <ul className="ov-days">
          {shown.map(({ date, rate }, index) => (
            <li key={date}>
              <RateBar
                rate={rate}
                index={index}
                tone={date === today && !isTodayDone ? "medium" : "strong"}
              />
              {date === today
                ? t("dates.today")
                : `${formatWeekdayShort(date)} ${Number(date.slice(-2))}`}
            </li>
          ))}
        </ul>
      ) : (
        <p className="ui-empty">{t("attendance.none")}</p>
      )}
    </section>
  );
}

// The top two. The office sees who each one is for and how many have read it.
export function News({ items, isOffice = false }) {
  const { t } = useTranslation();
  return (
    <section className="ov-news">
      <header>
        <h2>{t("announcements.title")}</h2>
        <Link className="ui-link" to="/announcements">
          {t(items.length ? "common.seeAll" : "common.open")}
        </Link>
      </header>
      {items.length ? (
        items.map((item) => (
          <Link key={item.id} className="ov-item" to={`/announcements/${item.id}`}>
            <span className="ov-item-title">
              <b>{item.title}</b>
              {item.is_pinned && (
                <Pin size={16} strokeWidth={1.8} role="img" aria-label={t("announcements.pinned")} />
              )}
            </span>
            <span className={isOffice ? undefined : "ui-soft"}>
              {isOffice
                ? `${t("announcements.to", { who: toWhom(item) })} · ${formatSent(item.sent_at)}`
                : item.text}
            </span>
            <small className={item.is_new ? "is-new" : undefined}>
              {isOffice
                ? t("announcements.readBy", { read: item.read, of: item.of })
                : lineOf(item)}
            </small>
          </Link>
        ))
      ) : (
        <p className="ui-soft">{t("announcements.none")}</p>
      )}
    </section>
  );
}

export function OverviewSkeleton() {
  const { t } = useTranslation();
  const bone = (width, height, margin = 0) => (
    <span className="ui-bone" style={{ width, height, margin }} />
  );
  return (
    <div className="ui-panes ov-page" role="status" aria-label={t("home.loading")}>
      <div className="ov-main">
        <div className="ov-head">
          <div>
            {bone(200, 24, "3px 0 8px")}
            {bone(130, 12)}
          </div>
        </div>
        <div className="ov-attendance">
          <section>
            {bone(125, 16)}
            {bone(84, 34, "16px 0 20px")}
            {bone("100%", 10)}
            {bone("80%", 36, "16px 0 0")}
          </section>
          <section>
            {bone(140, 16)}
            {bone("100%", 140, "16px 0 0")}
          </section>
        </div>
        <div className="ov-bones">
          {bone(70, 16, "0 0 24px")}
          {[70, 84, 62, 78].map((width) => (
            <span key={width}>{bone(`${width}%`, 12, "0 0 34px")}</span>
          ))}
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
