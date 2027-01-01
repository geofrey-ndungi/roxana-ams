import { useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import api from "../api/axios";
import AlertDialog from "./AlertDialog";
import Dialog from "./Dialog";
import "./ResetPassword.css";

// How long the button says "Copied"
const COPIED_FOR = 2000;

function NewPassword({ name, login, onClose }) {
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
      title={`New password for ${name}`}
      className="reset-password"
      closeOnBackdrop={false}
      onClose={onClose}
    >
      <h2>New password for {name}</h2>
      <dl className="ui-facts">
        <div>
          <dt>Username</dt>
          <dd>{login.username}</dd>
        </div>
        <div>
          <dt>Password</dt>
          <dd>{login.password}</dd>
        </div>
      </dl>
      <p>It won’t be shown again.</p>
      <div className="reset-password-buttons">
        {/* Browsers only allow copying on https and on this computer */}
        {navigator.clipboard && (
          <button type="button" className="ui-button is-small" onClick={copy}>
            {copied ? (
              <Check key="copied" size={16} aria-hidden="true" />
            ) : (
              <Copy key="copy" size={16} aria-hidden="true" />
            )}
            <span aria-live="polite">{copied ? "Copied" : "Copy password"}</span>
          </button>
        )}
        <button type="button" className="ui-button is-primary is-small" onClick={onClose}>
          Done
        </button>
      </div>
    </Dialog>
  );
}

// For an administrator, on the profile of a teacher or a student who forgot theirs.
function ResetPassword({ userId, name }) {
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
        Reset password
      </button>

      {step && (
        <AlertDialog
          title={
            step === "failed"
              ? "Couldn’t reset the password"
              : `Reset the password of ${name}?`
          }
          text={
            step === "failed"
              ? "Check your connection and try again."
              : "The old one stops working, and they are signed out everywhere."
          }
          left={{ label: "Cancel", onClick: close }}
          right={{
            label:
              step === "failed" ? "Try again" : step === "busy" ? "Resetting" : "Reset",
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
