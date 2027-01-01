import { useLayoutEffect } from "react";
import { useNavigate } from "react-router-dom";
import logo from "../assets/logo.png";
import { hasSession } from "../utils/session";
import { savedTheme, showTheme } from "../utils/theme";
import "./NotFound.css";

// For every address that isn't a page
function NotFound() {
  const navigate = useNavigate();

  useLayoutEffect(() => (hasSession() ? showTheme(savedTheme()) : undefined), []);

  const goBack = () => {
    // The router counts the pages opened in this app. At 0 there is none before
    // this one, so going back would leave the app or do nothing.
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/", { replace: true });
  };

  return (
    <main className="not-found">
      <img src={logo} alt="Roxana School" />
      <h1>Page not found</h1>
      <button type="button" className="ui-button is-primary" onClick={goBack}>
        Go back
      </button>
    </main>
  );
}

export default NotFound;
