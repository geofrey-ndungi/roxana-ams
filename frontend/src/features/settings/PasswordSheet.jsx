import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import Dialog from "../../components/Dialog";
import { hasSession, startSession } from "../../utils/session";
import "./Settings.css";

const MIN_PASSWORD = 8;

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

// onChanged: the password is new, and every other device is signed out
function PasswordSheet({ username, onChanged, onClose }) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState("");
  const [fresh, setFresh] = useState("");
  const [again, setAgain] = useState("");
  const [leftFresh, setLeftFresh] = useState(false);
  const [busy, setBusy] = useState(false);
  // What the server said: { field: "current", "new" or "", text }
  const [problem, setProblem] = useState(null);
  const currentRef = useRef(null);
  const freshRef = useRef(null);
  const noteId = useId();

  const isShort = fresh.length < MIN_PASSWORD;
  const isDifferent = again !== fresh;

  // Nothing is said about a password that is still being typed.
  let note = "";
  if (problem) note = problem.text;
  else if (fresh && isShort && leftFresh) note = t("password.tooShort");
  else if (isDifferent && again.length >= fresh.length && again)
    note = t("password.different");

  const update = (setValue) => (value) => {
    setValue(value);
    setProblem(null);
  };

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const { data } = await api.post("/me/password/", { current, new: fresh });
      // The old tokens stopped working. Signed out while waiting: stay out.
      if (hasSession()) startSession(data);
      onChanged();
    } catch (error) {
      const answer = error.response?.data;
      setBusy(false);
      if (answer?.current) {
        setProblem({ field: "current", text: answer.current[0] });
        currentRef.current.select();
      } else if (answer?.new) {
        setProblem({ field: "new", text: answer.new[0] });
        freshRef.current.select();
      } else {
        setProblem({
          field: "",
          text:
            error.response?.status === 429
              ? answer.detail
              : t("password.failed"),
        });
      }
    }
  };

  const describe = (field) => ({
    readOnly: busy,
    "aria-invalid": problem?.field === field,
    "aria-describedby": noteId,
  });

  return (
    <Dialog
      bare
      size="sheet"
      title={t("account.changePassword")}
      canClose={!busy}
      closeOnBackdrop={false}
      onClose={onClose}
    >
      <form noValidate aria-busy={busy} onSubmit={save}>
        <header className="sheet-head">
          <button type="button" className="ui-link" disabled={busy} onClick={onClose}>
            {t("common.cancel")}
          </button>
          <h2>{t("account.changePassword")}</h2>
          <button
            type="submit"
            className="ui-link"
            disabled={busy || !current || isShort || isDifferent}
          >
            <Busy on={busy} text={t("password.changing")}>
              {t("password.change")}
            </Busy>
          </button>
        </header>
        <div className="set-sheet">
          {/* Tells password managers whose password this is */}
          <input
            type="text"
            autoComplete="username"
            value={username ?? ""}
            readOnly
            hidden
          />
          <div className="set-card">
            <PasswordRow
              ref={currentRef}
              label={t("password.current")}
              // Not "current-password": the browser would fill in the saved one,
              // and then anyone at an open computer could change it.
              autoComplete="new-password"
              placeholder={t("password.required")}
              value={current}
              onChange={update(setCurrent)}
              {...describe("current")}
            />
            <PasswordRow
              ref={freshRef}
              label={t("password.new")}
              autoComplete="new-password"
              placeholder={t("password.atLeast")}
              value={fresh}
              onChange={update(setFresh)}
              onBlur={() => setLeftFresh(true)}
              {...describe("new")}
            />
            <PasswordRow
              label={t("password.again")}
              autoComplete="new-password"
              placeholder={t("password.required")}
              value={again}
              onChange={update(setAgain)}
              {...describe("again")}
            />
          </div>
          <p className="set-note" id={noteId} role="status">
            {note}
          </p>
        </div>
      </form>
    </Dialog>
  );
}

export default PasswordSheet;
