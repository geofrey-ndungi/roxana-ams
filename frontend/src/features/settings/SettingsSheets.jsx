import { useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import Dialog from "../../components/Dialog";
import Switch from "../../components/Switch";
import { fromServer } from "../../i18n/server";
import { formatLastSeen } from "../../utils/format";

// What opens from the settings page, next to PasswordSheet.jsx.

function DoneSheet({ title, onClose, children }) {
  const { t } = useTranslation();
  return (
    <Dialog bare size="sheet" title={title} onClose={onClose}>
      <header className="sheet-head">
        <span />
        <h2>{title}</h2>
        <button type="button" className="ui-link" onClick={onClose}>
          {t("settings.done")}
        </button>
      </header>
      <div className="set-sheet">{children}</div>
    </Dialog>
  );
}

// devices: null while they load
export function SessionsSheet({ devices, problem, onRetry, onChange, onClose }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(null); // the id of a device, or "all"
  const [note, setNote] = useState("");

  const signOut = async (id, path, isLeft) => {
    setBusy(id);
    setNote("");
    try {
      await api.delete(path);
      onChange(devices.filter(isLeft));
    } catch (error) {
      // Not there any more: it signed out by itself just now
      if (error.response?.status === 404) onChange(devices.filter(isLeft));
      else setNote(t("settings.signOutFailed"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <DoneSheet title={t("settings.sessions")} onClose={onClose}>
      {problem && (
        <div className="set-card set-problem">
          <p>{t("settings.devicesFailed")}</p>
          <button type="button" className="ui-link" onClick={onRetry}>
            {t("common.tryAgain")}
          </button>
        </div>
      )}
      {!devices && !problem && (
        <div className="set-card" role="status" aria-label={t("settings.devicesLoading")}>
          <div className="set-row">
            <span className="set-cell">
              <span className="ui-bone set-bone" />
            </span>
          </div>
        </div>
      )}
      {devices && (
        <ul className="set-card" aria-busy={busy !== null}>
          {devices.map(({ id, last_seen, is_this, ...names }) => {
            const device = fromServer(names.device);
            const detail = `${fromServer(names.browser)}, ${formatLastSeen(last_seen)}`;
            return (
              <li key={id} className="set-row">
                <span className="set-cell">
                  <span className="set-label">
                    {device}
                    <small>{detail}</small>
                  </span>
                  {is_this ? (
                    <span className="ui-soft">{t("settings.thisDevice")}</span>
                  ) : (
                    <button
                      type="button"
                      className="ui-link"
                      aria-label={t("settings.signOutThat", { device, detail })}
                      disabled={busy !== null}
                      onClick={() =>
                        signOut(id, `/me/sessions/${id}/`, (other) => other.id !== id)
                      }
                    >
                      <Busy on={busy === id} text={t("settings.signingOut")}>
                        {t("settings.signOutDevice")}
                      </Busy>
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {devices?.length > 1 && (
        <button
          type="button"
          className="set-card set-danger"
          disabled={busy !== null}
          onClick={() => signOut("all", "/me/sessions/", (device) => device.is_this)}
        >
          <Busy on={busy === "all"} text={t("settings.signingOut")}>
            {t("settings.signOutOthers")}
          </Busy>
        </button>
      )}
      {note && (
        <p className="set-note" role="alert">
          {note}
        </p>
      )}
    </DoneSheet>
  );
}

export function CookiesSheet({ keepsPreferences, onChange, onClose }) {
  const { t } = useTranslation();
  return (
    <DoneSheet title={t("settings.cookies")} onClose={onClose}>
      <ul className="set-card">
        <li className="set-row">
          <span className="set-cell">
            <span className="set-label">
              {t("settings.needed")}
              <small>{t("settings.neededText")}</small>
            </span>
            <span className="ui-soft">{t("settings.alwaysOn")}</span>
          </span>
        </li>
        <li className="set-row">
          <span className="set-cell">
            <span className="set-label">
              {t("settings.preferences")}
              <small>{t("settings.preferencesText")}</small>
            </span>
            <Switch
              label={t("settings.preferences")}
              checked={keepsPreferences}
              onChange={onChange}
            />
          </span>
        </li>
      </ul>
    </DoneSheet>
  );
}
