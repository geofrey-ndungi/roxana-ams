import { useId, useState } from "react";
import Dialog from "../../components/Dialog";

// What opens from the settings page. Only the layout is here: nothing in these
// sheets is sent to the server or saved yet.

const MIN_PASSWORD = 8;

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

export function SessionsSheet({ devices, onChange, onClose }) {
  return (
    <DoneSheet title="Active sessions" onClose={onClose}>
      <ul className="set-card">
        {devices.map((device) => (
          <li key={device.id} className="set-row">
            <span className="set-cell">
              <span className="set-label">
                {device.name}
                <small>{device.detail}</small>
              </span>
              {device.isThis ? (
                <span className="ui-soft">This device</span>
              ) : (
                <button
                  type="button"
                  className="ui-link"
                  aria-label={`Sign out ${device.name}, ${device.detail}`}
                  onClick={() => onChange(devices.filter((other) => other !== device))}
                >
                  Sign out
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {devices.length > 1 && (
        <button
          type="button"
          className="set-card set-danger"
          onClick={() => onChange(devices.filter((device) => device.isThis))}
        >
          Sign out of all other devices
        </button>
      )}
    </DoneSheet>
  );
}

function PasswordRow({ label, onChange, ...input }) {
  const id = useId();
  return (
    <div className="set-row">
      <label className="set-cell" htmlFor={id}>
        <span className="set-field-name">{label}</span>
        <input
          id={id}
          type="password"
          required
          onChange={(event) => onChange(event.target.value)}
          {...input}
        />
      </label>
    </div>
  );
}

export function PasswordSheet({ onClose }) {
  const [current, setCurrent] = useState("");
  const [fresh, setFresh] = useState("");
  const [again, setAgain] = useState("");
  const [leftFresh, setLeftFresh] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const isShort = fresh.length < MIN_PASSWORD;
  const isDifferent = again !== fresh;

  // Nothing is said about a password that is still being typed.
  let note = "";
  if (fresh && isShort && leftFresh) note = "Use at least 8 characters";
  else if (isDifferent && again.length >= fresh.length && again)
    note = "The new passwords don’t match";
  else if (submitted) note = "Changing your password isn’t ready yet";

  const update = (setValue) => (value) => {
    setValue(value);
    setSubmitted(false);
  };

  return (
    <Dialog
      bare
      size="sheet"
      title="Change password"
      closeOnBackdrop={false}
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
        }}
      >
        <header className="sheet-head">
          <button type="button" className="ui-link" onClick={onClose}>
            Cancel
          </button>
          <h2>Change password</h2>
          <button
            type="submit"
            className="ui-link"
            disabled={!current || isShort || isDifferent}
          >
            Change
          </button>
        </header>
        <div className="set-sheet">
          <div className="set-card">
            <PasswordRow
              label="Current"
              autoComplete="current-password"
              placeholder="Required"
              value={current}
              onChange={update(setCurrent)}
            />
            <PasswordRow
              label="New"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={fresh}
              onChange={update(setFresh)}
              onBlur={() => setLeftFresh(true)}
            />
            <PasswordRow
              label="New again"
              autoComplete="new-password"
              placeholder="Required"
              value={again}
              onChange={update(setAgain)}
            />
          </div>
          <p className="set-note" role="status">
            {note}
          </p>
        </div>
      </form>
    </Dialog>
  );
}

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
            <button
              type="button"
              role="switch"
              className="set-switch"
              aria-label="Preferences"
              aria-checked={keepsPreferences}
              onClick={() => onChange(!keepsPreferences)}
            />
          </span>
        </li>
      </ul>
    </DoneSheet>
  );
}
