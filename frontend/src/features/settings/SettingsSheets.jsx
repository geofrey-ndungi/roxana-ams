import Dialog from "../../components/Dialog";
import Switch from "../../components/Switch";

// What opens from the settings page, next to PasswordSheet.jsx. Only the layout is here: nothing in these
// sheets is sent to the server or saved yet.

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
