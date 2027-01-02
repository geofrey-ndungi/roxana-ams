import { useEffect, useState } from "react";
import { FileText, Megaphone } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import { formatDateLong, formatLastSeen } from "../../utils/format";
import { retryPause } from "../../utils/retry";
import { formatSent, toWhom } from "../announcements/announcement";
import { SessionsSheet } from "../settings/SettingsSheets";
import "../settings/Settings.css";
import EditTeacherDialog from "../teachers/EditTeacherDialog";
import "./AdminProfile.css";

// What the server answers, null while it loads, and whether it failed
function useLoaded(path) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    let active = true;
    const pause = retryPause(asked);
    api
      .get(path)
      .then((response) => active && setData(response.data))
      .catch(async () => {
        await pause;
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [path, asked]);

  const retry = () => {
    setFailed(false);
    setAsked(asked + 1);
  };
  return { data, setData, failed, retry };
}

function Failed({ onRetry }) {
  const { t } = useTranslation();
  return (
    <p className="ap-none" role="alert">
      {t("profile.partFailed")}{" "}
      <button type="button" className="ui-link" onClick={onRetry}>
        {t("common.tryAgain")}
      </button>
    </p>
  );
}

const Bones = ({ count }) =>
  Array.from({ length: count }, (_, index) => (
    <span className="ui-bone ap-bone" key={index} />
  ));

function Details({ user, onAdd }) {
  const { t } = useTranslation();
  const rows = [
    ["profile.phone", user.phone_number],
    ["profile.email", user.email],
    ["signIn.username", user.username],
    ["profile.gender", user.gender && t(`profile.genders.${user.gender.toLowerCase()}`)],
    ["profile.dateOfBirth", user.date_of_birth && formatDateLong(user.date_of_birth)],
    ["profile.residence", user.residence],
  ];
  return (
    <section className="ap-section">
      <h2>{t("profile.details")}</h2>
      <dl className="ap-details">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{t(label)}</dt>
            <dd>
              {value || (
                <button
                  type="button"
                  className="ui-link"
                  aria-label={t("profile.addThat", { name: t(label) })}
                  onClick={onAdd}
                >
                  {t("profile.add")}
                </button>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Work({ activity }) {
  const { t } = useTranslation();
  const { data: items, failed, retry } = activity;

  const about = (item) => {
    if (item.kind === "announcement") return t("profile.sentTo", { name: toWhom(item) });
    const classes =
      item.classes.length > 2
        ? t("profile.classCount", { count: item.classes.length })
        : item.classes.join(", ");
    return `${item.term_label}, ${classes}`;
  };

  return (
    <section className="ap-work">
      <h2>{t("profile.recentWork")}</h2>
      {failed && !items && <Failed onRetry={retry} />}
      {!items && !failed && (
        <div className="ap-bones" role="status" aria-label={t("profile.loading")}>
          <Bones count={4} />
        </div>
      )}
      {items?.length === 0 && <p className="ap-none">{t("profile.noWork")}</p>}
      {items?.length > 0 && (
        <ul>
          {items.map((item) => {
            const isExam = item.kind === "exam";
            const Icon = isExam ? FileText : Megaphone;
            return (
              <li key={`${item.kind}-${item.id}`}>
                <Link to={isExam ? `/examinations/results/${item.id}` : `/announcements/${item.id}`}>
                  <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
                  <span>
                    <strong>{item.title}</strong>
                    <small>{about(item)}</small>
                  </span>
                  <time dateTime={item.at}>{formatSent(item.at)}</time>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Devices({ sessions, onManage }) {
  const { t } = useTranslation();
  const { data: devices, failed, retry } = sessions;
  return (
    <section>
      <header>
        <h2>{t("settings.sessions")}</h2>
        {devices?.length > 1 && (
          <button type="button" className="ui-link" onClick={onManage}>
            {t("profile.manage")}
          </button>
        )}
      </header>
      {failed && !devices && <Failed onRetry={retry} />}
      {!devices && !failed && <Bones count={1} />}
      <ul>
        {devices?.slice(0, 4).map(({ id, device, browser, last_seen: lastSeen, is_this: isThis }) => (
          <li key={id}>
            <strong>{device}</strong>
            <small>
              {browser}, {isThis ? t("profile.thisOne") : formatLastSeen(lastSeen)}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The administrator's own page: who they are, what they did lately, and their sign-ins
function AdminProfile() {
  const { t } = useTranslation();
  const { user, onUserChange, onChangePassword } = useOutletContext();
  const activity = useLoaded("/profile/activity/");
  const sessions = useLoaded("/me/sessions/");
  const [open, setOpen] = useState(""); // "edit", "devices" or nothing
  const close = () => setOpen("");

  return (
    <div className="ui-panes ap-page is-loaded">
      <div className="ap-main">
        <header className="ap-head">
          <Avatar name={user.full_name} photo={user.photo} size="large" />
          <div>
            <h1>{user.full_name}</h1>
            <p className="ui-soft">{t("account.administrator")}</p>
          </div>
          <button type="button" className="ui-button is-small" onClick={() => setOpen("edit")}>
            {t("profile.edit")}
          </button>
        </header>
        <Details user={user} onAdd={() => setOpen("edit")} />
        <Work activity={activity} />
      </div>

      <aside className="ap-side">
        <Devices sessions={sessions} onManage={() => setOpen("devices")} />
        <section>
          <header>
            <h2>{t("profile.password")}</h2>
            <button type="button" className="ui-link" onClick={onChangePassword}>
              {t("profile.change")}
            </button>
          </header>
        </section>
      </aside>

      {open === "edit" && (
        <EditTeacherDialog
          teacher={user}
          title={t("profile.edit")}
          path="/profile/me/"
          onSaved={(saved) => {
            onUserChange(saved); // also the name and photo in the sidebar
            close();
          }}
          onClose={close}
        />
      )}
      {open === "devices" && (
        <SessionsSheet devices={sessions.data} onChange={sessions.setData} onClose={close} />
      )}
    </div>
  );
}

export default AdminProfile;
