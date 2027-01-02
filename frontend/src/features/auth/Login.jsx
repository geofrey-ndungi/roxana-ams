import { useState } from "react";
import { useTranslation } from "react-i18next";
import Busy from "../../components/Busy";
import { Link, useNavigate, useLocation } from "react-router-dom";
import api from "../../api/axios";
import { startSession } from "../../utils/session";
import logo from "../../assets/logo.png";
import "./Login.css";
import AppFooter from "../../layout/AppFooter";
import Header from "../../layout/Header";

// Why the server ended the session. Anything else was a timeout.
const SIGNED_OUT = {
  password_changed: "signIn.passwordChanged",
  session_ended: "signIn.sessionEnded",
};

function Login() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(
    Boolean(location.state?.sessionExpired),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSessionExpired(false);
    setIsSubmitting(true);

    try {
      const response = await api.post("/token/", { username, password });
      startSession(response.data);
      navigate("/");
    } catch (err) {
      const status = err.response?.status;
      if (status === 429) setError(`${err.response.data.detail}.`);
      else if (status === 400 || status === 401)
        setError(t("signIn.wrong"));
      else setError(t("signIn.offline"));
      setPassword("");
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login">
      <Header isLoggedIn={false} />

      <main className="login-main">
        <div className="login-card">
          <img className="login-crest" src={logo} alt="" />
          <h1>{t("signIn.title")}</h1>
          <p className="login-subtitle">{t("signIn.subtitle")}</p>

          {sessionExpired && (
            <p className="login-notice" role="status">
              {t(SIGNED_OUT[location.state?.reason] ?? "signIn.timedOut")}
            </p>
          )}

          <form onSubmit={handleSubmit}>
            <div className={`login-fields ${error ? "has-error" : ""}`}>
              <div className="login-row">
                <div className="login-field">
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder=" "
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "login-error" : undefined}
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError("");
                    }}
                  />
                  <label htmlFor="login-username">{t("signIn.username")}</label>
                </div>
              </div>
              <div className="login-row">
                <div className="login-field">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    spellCheck={false}
                    // The label rests here until there is text, so this stays blank
                    placeholder=" "
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "login-error" : undefined}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError("");
                    }}
                  />
                  <label htmlFor="login-password">{t("signIn.password")}</label>
                </div>
                <button
                  type="button"
                  className="login-show"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={t(showPassword ? "signIn.hidePassword" : "signIn.showPassword")}
                >
                  {t(showPassword ? "signIn.hide" : "signIn.show")}
                </button>
              </div>
            </div>

            {error && (
              <p className="ui-error" id="login-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="ui-button is-primary"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              <Busy on={isSubmitting} text={t("signIn.busy")}>
                {t("signIn.button")}
              </Busy>
            </button>
          </form>

          <Link className="login-forgot" to="/help#forgot-password">
            {t("signIn.forgot")}
          </Link>
        </div>
      </main>
      <AppFooter />
    </div>
  );
}

export default Login;
