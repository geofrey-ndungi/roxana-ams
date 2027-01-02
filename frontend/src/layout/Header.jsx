import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import logo from "../assets/logo.png";
import "./Header.css";

function Header({ isLoggedIn, onLogout }) {
  const { t } = useTranslation();
  return (
    <header className="site-header">
      <span className="site-logo">
        {/* The sign in page shows the crest itself */}
        {isLoggedIn && <img src={logo} alt="" />}
        Roxana School
      </span>

      <nav aria-label={t("nav.label")}>
        <Link to="/">{t("nav.home")}</Link>
        {isLoggedIn && <Link to="/attendance">{t("nav.attendance")}</Link>}
        {isLoggedIn && <Link to="/profile">{t("nav.myProfile")}</Link>}
        <Link to="/help">{t("nav.help")}</Link>
        {isLoggedIn && (
          <button type="button" className="ui-button is-small" onClick={onLogout}>
            {t("account.logOut")}
          </button>
        )}
      </nav>
    </header>
  );
}

export default Header;
