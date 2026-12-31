import { useState } from "react";
import api from "../../api/axios";
import Dialog from "../../components/Dialog";
import Switch from "../../components/Switch";
import { formatLastSeen } from "../../utils/format";

// What opens from the settings page, next to PasswordSheet.jsx.

function DoneSheet({ title, onClose, children }) {
  return (
    <Dialog bare size="sheet" title={title} onClose={onClose}>
      <header className="sheet-head">
        <span />
        <h2>{title}</h2>
        <button type="button" className="ui-link" onClick={onClose}>
          Done
        </button>
      </header>
      <div className="set-sheet">{children}</div>
    </Dialog>
  );
}

// devices: null while they load
export function SessionsSheet({ devices, problem, onRetry, onChange, onClose }) {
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
      else setNote("Couldn’t sign it out. Check your connection and try again");
    } finally {
      setBusy(null);
    }
  };

  return (
    <DoneSheet title="Active sessions" onClose={onClose}>
      {problem && (
        <div className="set-card set-problem">
          <p>Couldn’t load your devices</p>
          <button type="button" className="ui-link" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
      {!devices && !problem && (
        <div className="set-card" role="status" aria-label="Loading your devices">
          <div className="set-row">
            <span className="set-cell">
              <span className="ui-bone set-bone" />
            </span>
          </div>
        </div>
      )}
      {devices && (
        <ul className="set-card" aria-busy={busy !== null}>
          {devices.map(({ id, device, browser, last_seen, is_this }) => {
            const detail = `${browser}, ${formatLastSeen(last_seen)}`;
            return (
              <li key={id} className="set-row">
                <span className="set-cell">
                  <span className="set-label">
                    {device}
                    <small>{detail}</small>
                  </span>
                  {is_this ? (
                    <span className="ui-soft">This device</span>
                  ) : (
                    <button
                      type="button"
                      className="ui-link"
                      aria-label={`Sign out ${device}, ${detail}`}
                      disabled={busy !== null}
                      onClick={() =>
                        signOut(id, `/me/sessions/${id}/`, (other) => other.id !== id)
                      }
                    >
                      {busy === id ? "Signing out" : "Sign out"}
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
          {busy === "all" ? "Signing out" : "Sign out of all other devices"}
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

// Only the layout for now: the choice isn't saved anywhere yet.
export function CookiesSheet({ keepsPreferences, onChange, onClose }) {
  return (
    <DoneSheet title="Cookies and storage" onClose={onClose}>
      <ul className="set-card">
        <li className="set-row">
          <span className="set-cell">
            <span className="set-label">
              Needed
              <small>Keeps you signed in</small>
            </span>
            <span className="ui-soft">Always on</span>
          </span>
        </li>
        <li className="set-row">
          <span className="set-cell">
            <span className="set-label">
              Preferences
              <small>Remembers your theme and language</small>
            </span>
            <Switch
              label="Preferences"
              checked={keepsPreferences}
              onChange={onChange}
            />
          </span>
        </li>
      </ul>
    </DoneSheet>
  );
}
