import { useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import api from "../api/axios";
import Busy from "./Busy";
import AlertDialog from "./AlertDialog";
import Dialog from "./Dialog";
import "./ResetPassword.css";

// How long the button says "Copied"
const COPIED_FOR = 2000;

function NewPassword({ name, login, onClose }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(login.password);
    } catch {
      return; // refused by the browser. It can still be selected.
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_FOR);
  };

  return (
    // Not by a press outside it: the password can't be shown again
    <Dialog
      bare
      title={t("password.newFor", { name })}
      className="reset-password"
      closeOnBackdrop={false}
      onClose={onClose}
    >
      <h2>{t("password.newFor", { name })}</h2>
      <dl className="ui-facts">
        <div>
          <dt>{t("signIn.username")}</dt>
          <dd>{login.username}</dd>
        </div>
        <div>
          <dt>{t("signIn.password")}</dt>
          <dd>{login.password}</dd>
        </div>
      </dl>
      <p>{t("password.shownOnce")}</p>
      <div className="reset-password-buttons">
        {/* Browsers only allow copying on https and on this computer */}
        {navigator.clipboard && (
          <button type="button" className="ui-button is-small" onClick={copy}>
            {copied ? (
              <Check key="copied" size={16} aria-hidden="true" />
            ) : (
              <Copy key="copy" size={16} aria-hidden="true" />
            )}
            <span aria-live="polite">
              {copied ? t("password.copied") : t("password.copy")}
            </span>
          </button>
        )}
        <button type="button" className="ui-button is-primary is-small" onClick={onClose}>
          {t("settings.done")}
        </button>
      </div>
    </Dialog>
  );
}

// For an administrator, on the profile of a teacher or a student who forgot theirs.
function ResetPassword({ userId, name }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(""); // "", "ask", "busy" or "failed"
  const [login, setLogin] = useState(null);
  const close = () => setStep("");

  const reset = async () => {
    setStep("busy");
    try {
      const { data } = await api.post(`/users/${userId}/password/`);
      setLogin(data);
      setStep("");
    } catch {
      setStep("failed");
    }
  };

  return (
    <>
      <button
        type="button"
        className="ui-button is-white is-small"
        onClick={() => setStep("ask")}
      >
        <KeyRound size={17} strokeWidth={1.8} aria-hidden="true" />
        {t("password.reset")}
      </button>

      {step && (
        <AlertDialog
          title={
            step === "failed"
              ? t("password.resetFailed")
              : t("password.resetAsk", { name })
          }
          text={
            step === "failed" ? t("password.checkConnection") : t("password.resetNote")
          }
          left={{ label: t("common.cancel"), onClick: close }}
          right={{
            label: (
              <Busy on={step === "busy"} text={t("password.resetting")}>
                {t(step === "failed" ? "common.tryAgain" : "password.resetShort")}
              </Busy>
            ),
            onClick: reset,
          }}
          busy={step === "busy"}
          onClose={close}
        />
      )}
      {login && <NewPassword name={name} login={login} onClose={() => setLogin(null)} />}
    </>
  );
}

export default ResetPassword;
