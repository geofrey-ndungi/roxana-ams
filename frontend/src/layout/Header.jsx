import { Link } from "react-router-dom";
import logo from "../assets/logo.png";
import "./Header.css";

function Header({ isLoggedIn, onLogout }) {
  return (
    <header className="site-header">
      <span className="site-logo">
        {/* The sign in page shows the crest itself */}
        {isLoggedIn && <img src={logo} alt="" />}
        Roxana School
      </span>

      <nav aria-label="Main">
        <Link to="/">Home</Link>
        <Link to="/subjects">Subjects</Link>
        {isLoggedIn && <Link to="/attendance">Attendance</Link>}
        {isLoggedIn && <Link to="/profile">My Profile</Link>}
        <Link to="/help">Help</Link>
        {isLoggedIn && (
          <button type="button" className="ui-button is-small" onClick={onLogout}>
            Log Out
          </button>
        )}
      </nav>
    </header>
  );
}

export default Header;
