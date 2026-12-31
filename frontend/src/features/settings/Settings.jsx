import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  ArrowDownToLine,
  ChevronRight,
  FileText,
  Lock,
  MonitorSmartphone,
  Settings2,
  Shield,
} from "lucide-react";
import api from "../../api/axios";
import { version } from "../../../package.json";
import { plural } from "../../utils/format";
import { retryPause } from "../../utils/retry";
import { CookiesSheet, SessionsSheet } from "./SettingsSheets";
import ThemePicker from "./ThemePicker";
import "./Settings.css";

// A "?" and an "i" without the circle the icon set puts around them
const glyph = (path) =>
  function Glyph({ size }) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="4 4 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={path} />
      </svg>
    );
  };
const Question = glyph("M9 9.2a3 3 0 1 1 5 2.3c-1.2.9-2 1.4-2 2.7M12 17.8v.1");
const Letter = glyph("M12 11v6M12 7.2v.1");

// Without an "onOpen" the row has nothing to open yet, so it can't be pressed.
function Row({ label, Icon, tone, value, isPlain = false, onOpen }) {
  const Tag = onOpen ? "button" : "div";
  return (
    <Tag className="set-row" type={onOpen && "button"} onClick={onOpen}>
      <span className={`set-icon ${tone}`}>
        <Icon size={19} strokeWidth={2} aria-hidden="true" />
      </span>
      <span className="set-cell">
        <span className="set-label">{label}</span>
        {value && <span className="ui-soft">{value}</span>}
        {!isPlain && (
          <ChevronRight
            className="set-chevron"
            size={16}
            strokeWidth={2.4}
            aria-hidden="true"
          />
        )}
      </span>
    </Tag>
  );
}

function Group({ title, children }) {
  return (
    <section>
      <h2>{title}</h2>
      <div className="set-card">{children}</div>
    </section>
  );
}

function Settings() {
  const { theme, onThemeChange, onChangePassword, onLogout } = useOutletContext();
  // Which sheet is open: "sessions", "cookies" or null
  const [sheet, setSheet] = useState(null);
  const [devices, setDevices] = useState(null);
  const [problem, setProblem] = useState(false);
  // Goes up to ask the server for the devices again
  const [asked, setAsked] = useState(0);
  const [keepsPreferences, setKeepsPreferences] = useState(true);
  const closeSheet = () => setSheet(null);

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      try {
        const { data } = await api.get("/me/sessions/");
        if (isCurrent) setDevices(data);
      } catch {
        await retryPause(asked);
        if (isCurrent) setProblem(true);
      }
    };
    load();
    return () => {
      isCurrent = false;
    };
  }, [asked]);

  const loadDevices = () => {
    setProblem(false);
    setAsked(asked + 1);
  };

  return (
    <div className="ui-page set-page ui-enter">
      <h1 className="ui-title">Settings and privacy</h1>

      <div className="set-groups">
        <Group title="Appearance">
          <ThemePicker theme={theme} onChange={onThemeChange} />
        </Group>

        <Group title="Account">
          <Row
            label="Active sessions"
            Icon={MonitorSmartphone}
            tone="is-blue"
            value={devices && plural(devices.length, "device")}
            onOpen={() => {
              setSheet("sessions");
              loadDevices(); // another device may have signed in since
            }}
          />
          <Row
            label="Change password"
            Icon={Lock}
            tone="is-grey"
            onOpen={onChangePassword}
          />
        </Group>

        <Group title="Privacy and data">
          <Row
            label="Download academic transcript"
            Icon={ArrowDownToLine}
            tone="is-green"
            value="PDF"
            isPlain
          />
          <Row
            label="Cookie and storage preferences"
            Icon={Settings2}
            tone="is-orange"
            onOpen={() => setSheet("cookies")}
          />
        </Group>

        <Group title="Support and about">
          <Row label="Help center" Icon={Question} tone="is-blue" />
          <Row label="Privacy policy" Icon={Shield} tone="is-indigo" />
          <Row label="Terms of service" Icon={FileText} tone="is-grey" />
          <Row label="App version" Icon={Letter} tone="is-grey" value={version.replace("-", " ")} isPlain />
        </Group>

        <button type="button" className="set-card set-danger" onClick={onLogout}>
          Sign out
        </button>
      </div>

      {sheet === "sessions" && (
        <SessionsSheet
          devices={devices}
          problem={problem && !devices}
          onRetry={loadDevices}
          onChange={setDevices}
          onClose={closeSheet}
        />
      )}
      {sheet === "cookies" && (
        <CookiesSheet
          keepsPreferences={keepsPreferences}
          onChange={setKeepsPreferences}
          onClose={closeSheet}
        />
      )}
    </div>
  );
}

export default Settings;
