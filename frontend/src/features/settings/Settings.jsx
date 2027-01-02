import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  ArrowDownToLine,
  FileText,
  Lock,
  MonitorSmartphone,
  Settings2,
  Shield,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import Busy from "../../components/Busy";
import api from "../../api/axios";
import { version } from "../../../package.json";
import {
  keepsPreferences as savedChoice,
  savePreference,
  setKeepsPreferences as saveChoice,
} from "../../utils/preferences";
import { retryPause } from "../../utils/retry";
import { downloadTranscript } from "../exams/downloadTranscript";
import { CookiesSheet, SessionsSheet } from "./SettingsSheets";
import { Group, Row } from "./SettingsRows";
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

// For a student. The office allows it when they move to another school.
function TranscriptRow() {
  const { t } = useTranslation();
  const [student, setStudent] = useState(null);
  const [state, setState] = useState(""); // "", "busy" or "failed"

  useEffect(() => {
    let isCurrent = true;
    api
      .get("/profile/me/")
      .then(({ data }) => isCurrent && setStudent(data))
      .catch(() => {}); // it stays closed
    return () => {
      isCurrent = false;
    };
  }, []);

  const download = async () => {
    if (state === "busy") return;
    setState("busy");
    try {
      await downloadTranscript(student.id);
      setState("");
    } catch (error) {
      // It was stopped after this page opened
      if (error.response?.status === 403) setStudent({ ...student, transcript: null });
      setState("failed");
    }
  };

  let value = t("settings.askOffice");
  if (!student) value = "";
  else if (student.transcript)
    value = (
      <Busy on={state === "busy"} text={t("settings.preparing")}>
        {state === "failed" ? t("common.tryAgain") : "PDF"}
      </Busy>
    );

  return (
    <Row
      label={t(student?.transcript ? "settings.downloadTranscript" : "settings.transcript")}
      Icon={ArrowDownToLine}
      tone="is-green"
      value={value && <span role="status">{value}</span>}
      isPlain
      onOpen={student?.transcript ? download : undefined}
    />
  );
}

function Settings() {
  const { t } = useTranslation();
  const { user, theme, onThemeChange, onChangePassword, onLogout } = useOutletContext();
  // Which sheet is open: "sessions", "cookies" or null
  const [sheet, setSheet] = useState(null);
  const [devices, setDevices] = useState(null);
  const [problem, setProblem] = useState(false);
  // Goes up to ask the server for the devices again
  const [asked, setAsked] = useState(0);
  const [keepsPreferences, setKeepsPreferences] = useState(savedChoice);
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
      <h1 className="ui-title">{t("account.settings")}</h1>

      <div className="set-groups">
        <Group title={t("settings.appearance")}>
          <ThemePicker theme={theme} onChange={onThemeChange} />
        </Group>

        <Group title={t("settings.account")}>
          <Row
            label={t("settings.sessions")}
            Icon={MonitorSmartphone}
            tone="is-blue"
            value={devices && t("settings.device", { count: devices.length })}
            onOpen={() => {
              setSheet("sessions");
              loadDevices(); // another device may have signed in since
            }}
          />
          <Row
            label={t("account.changePassword")}
            Icon={Lock}
            tone="is-grey"
            onOpen={onChangePassword}
          />
        </Group>

        <Group title={t("settings.privacyAndData")}>
          {user?.role === "STUDENT" && <TranscriptRow />}
          <Row
            label={t("settings.cookiePreferences")}
            Icon={Settings2}
            tone="is-orange"
            onOpen={() => setSheet("cookies")}
          />
        </Group>

        <Group title={t("settings.support")}>
          <Row label={t("settings.helpCenter")} Icon={Question} tone="is-blue" to="/help" />
          <Row label={t("account.privacy")} Icon={Shield} tone="is-indigo" to="/privacy" />
          <Row label={t("account.terms")} Icon={FileText} tone="is-grey" to="/terms" />
          <Row
            label={t("settings.version")}
            Icon={Letter}
            tone="is-grey"
            value={version.replace("-", " ")}
            isPlain
          />
        </Group>

        <button type="button" className="set-card set-danger" onClick={onLogout}>
          {t("settings.signOut")}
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
          onChange={(keeps) => {
            saveChoice(keeps);
            savePreference("theme", theme);
            setKeepsPreferences(keeps);
          }}
          onClose={closeSheet}
        />
      )}
    </div>
  );
}

export default Settings;
