import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  Bell,
  ChevronRight,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  X,
} from "lucide-react";
import Avatar from "../components/Avatar";
import logo from "../assets/logo.png";
import "./Sidebar.css";

// None of these have a page yet, so they show as coming soon.
const settingsOptions = [
  { label: "Notifications", Icon: Bell },
  { label: "Grading", Icon: SlidersHorizontal, adminOnly: true },
];

// What the popup over your own name offers, with a line between the groups.
// An option without a "to" or an "action" has no page yet: it shows as "Soon".
const accountGroups = [
  [
    // Only students have a page of their own for now.
    { label: "Profile", Icon: UserRound, to: { STUDENT: "/profile" } },
    { label: "Change password", Icon: KeyRound },
    { label: "Settings and privacy", Icon: Settings2, action: "settings" },
    { label: "Permissions", Icon: ShieldCheck, adminOnly: true },
  ],
  [
    { label: "Terms of service", Icon: FileText },
    { label: "Privacy policy", Icon: Lock },
  ],
  [{ label: "Log out", Icon: LogOut, action: "logout" }],
];

const themes = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const COLLAPSED_KEY = "roxana-sidebar-collapsed";
const TOOLTIP_DELAY = 250;

function Sidebar({
  user,
  subtitle,
  mainItems,
  schoolItems = [],
  sectionTitle,
  theme,
  onThemeChange,
  onLogout,
}) {
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem(COLLAPSED_KEY) === "true",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  // Which popup is open: "settings", "account" or null
  const [openPopup, setOpenPopup] = useState(null);
  const settingsOpen = openPopup === "settings";
  const accountOpen = openPopup === "account";
  const settingsRef = useRef(null);
  const settingsButtonRef = useRef(null);
  const accountRef = useRef(null);
  const accountButtonRef = useRef(null);
  const location = useLocation();
  const [examinationsOpen, setExaminationsOpen] = useState(null);
  const inExaminations = location.pathname.startsWith("/examinations/");
  const isExaminationsOpen = examinationsOpen ?? inExaminations;
  const [tooltip, setTooltip] = useState({ label: "", top: 0, open: false });
  const tooltipTimer = useRef(null);
  const navRef = useRef(null);
  const indicatorRef = useRef(null);
  const menuButtonRef = useRef(null);

  useEffect(() => {
    localStorage.setItem(COLLAPSED_KEY, String(collapsed));
  }, [collapsed]);

  useEffect(() => () => clearTimeout(tooltipTimer.current), []);

  // Slide one shared highlight to the current page's row.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const indicator = indicatorRef.current;

    const place = () => {
      const target =
        nav.querySelector('[data-current="true"]') ??
        nav.querySelector('[aria-current="page"]');
      if (!target) {
        delete indicator.dataset.placed;
        return;
      }
      indicator.style.height = `${target.offsetHeight}px`;
      indicator.style.transform = `translateY(${target.offsetTop}px)`;
      if (!indicator.dataset.placed) {
        // Commit the first position before transitions turn on, so the
        // highlight doesn't fly in from the top of the list.
        void indicator.offsetHeight;
        indicator.dataset.placed = "true";
      }
    };

    place();
    // Row heights differ between the desktop and mobile layouts.
    const observer = new ResizeObserver(place);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [location.pathname, isExaminationsOpen, mainItems, schoolItems]);

  useEffect(() => {
    if (!mobileOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  const hideTooltip = () => {
    clearTimeout(tooltipTimer.current);
    setTooltip((current) =>
      current.open ? { ...current, open: false } : current,
    );
  };

  // Collapsed rows show only an icon, so name them on hover and focus.
  const showTooltip = (event) => {
    if (!collapsed || event.pointerType === "touch") return;
    const row = event.target.closest("[data-tooltip]");
    if (!row) {
      hideTooltip();
      return;
    }
    const rect = row.getBoundingClientRect();
    const next = {
      label: row.dataset.tooltip,
      top: rect.top + rect.height / 2,
      open: true,
    };
    clearTimeout(tooltipTimer.current);
    // Once one is showing, its neighbours appear without the delay.
    if (tooltip.open || event.type === "focus") setTooltip(next);
    else tooltipTimer.current = setTimeout(() => setTooltip(next), TOOLTIP_DELAY);
  };

  useEffect(() => {
    if (!openPopup) return undefined;

    const [popupRef, buttonRef] =
      openPopup === "settings"
        ? [settingsRef, settingsButtonRef]
        : [accountRef, accountButtonRef];

    const handlePointerDown = (event) => {
      if (!popupRef.current?.contains(event.target)) {
        setOpenPopup(null);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpenPopup(null);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openPopup]);

  const togglePopup = (name) =>
    setOpenPopup((current) => (current === name ? null : name));

  const runAccountAction = (action) => {
    if (action === "logout") {
      onLogout();
      return;
    }
    setOpenPopup("settings");
    settingsButtonRef.current?.focus();
  };

  const renderAccountOption = ({ label, Icon, to, action }) => {
    const icon = <Icon size={18} strokeWidth={1.75} aria-hidden="true" />;
    const path = to?.[user?.role];

    if (path) {
      return (
        <Link
          to={path}
          className="account-option"
          onClick={() => {
            setOpenPopup(null);
            setMobileOpen(false);
          }}
        >
          {icon}
          {label}
        </Link>
      );
    }
    if (action) {
      return (
        <button
          type="button"
          className="account-option"
          onClick={() => runAccountAction(action)}
        >
          {icon}
          {label}
        </button>
      );
    }
    return (
      <span className="account-option is-soon">
        {icon}
        {label}
        <span className="settings-soon">Soon</span>
      </span>
    );
  };


  const renderIcon = ({ icon: Icon }) => (
    <Icon className="nav-icon" size={20} strokeWidth={1.75} aria-hidden="true" />
  );

  const renderItem = (item) => {
    if (item.children) {
      return (
        <div
          className={`nav-group ${isExaminationsOpen ? "open" : ""}`}
          key={item.label}
        >
          <button
            type="button"
            className={`nav-item ${inExaminations ? "within" : ""} ${
              inExaminations && !isExaminationsOpen ? "active" : ""
            }`}
            data-tooltip={item.label}
            data-current={inExaminations && !isExaminationsOpen}
            aria-expanded={isExaminationsOpen}
            aria-controls="sidebar-examinations"
            onClick={() => setExaminationsOpen(!isExaminationsOpen)}
          >
            {renderIcon(item)}
            <span className="sidebar-label">{item.label}</span>
            <ChevronRight
              className="nav-group-chevron"
              size={16}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
          <div id="sidebar-examinations" className="nav-group-panel">
            <div className="nav-group-children">
              {item.children.map((child) => (
                <NavLink
                  key={child.label}
                  to={child.to}
                  data-tooltip={child.label}
                  className={({ isActive }) =>
                    `nav-item nav-child ${isActive ? "active" : ""}`
                  }
                  onClick={() => setMobileOpen(false)}
                >
                  {renderIcon(child)}
                  <span className="sidebar-label">{child.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (item.soon) {
      return (
        <span
          key={item.label}
          className="nav-item nav-item-soon"
          data-tooltip={`${item.label} (coming soon)`}
          aria-disabled="true"
        >
          {renderIcon(item)}
          <span className="sidebar-label">{item.label}</span>
          <span className="soon-tag">Soon</span>
        </span>
      );
    }

    return (
      <NavLink
        key={item.label}
        to={item.to}
        data-tooltip={item.label}
        className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
        onClick={() => setMobileOpen(false)}
      >
        {renderIcon(item)}
        <span className="sidebar-label">{item.label}</span>
      </NavLink>
    );
  };

  const renderGroupedItems = (items) => {
    let previousSection = null;

    return items.map((item) => {
      const showSection = item.section && item.section !== previousSection;
      previousSection = item.section;

      return (
        <Fragment key={item.label}>
          {showSection && (
            <div className="sidebar-section">
              <span>{item.section}</span>
            </div>
          )}
          {renderItem(item)}
        </Fragment>
      );
    });
  };

  const renderBrand = () => (
    <div className="sidebar-brand">
      <span className="sidebar-crest">
        <img src={logo} alt="" />
      </span>
      <span className="sidebar-wordmark sidebar-label">Roxana School</span>
    </div>
  );

  return (
    <>
      <div className="mobile-topbar">
        {renderBrand()}
        <button
          ref={menuButtonRef}
          type="button"
          className="mobile-menu-btn"
          onClick={() => setMobileOpen(true)}
          aria-label="Open menu"
        >
          <Menu size={20} strokeWidth={1.75} />
        </button>
      </div>

      <button
        type="button"
        className={`sidebar-backdrop ${mobileOpen ? "visible" : ""}`}
        onClick={() => setMobileOpen(false)}
        aria-label="Close menu"
        tabIndex={mobileOpen ? 0 : -1}
      />

      <aside
        className={`sidebar ${collapsed ? "sidebar-collapsed" : ""} ${
          mobileOpen ? "mobile-open" : ""
        }`}
        aria-label="Main navigation"
        onPointerOver={showTooltip}
        onPointerLeave={hideTooltip}
        onFocus={(event) => {
          if (event.target.matches(":focus-visible")) showTooltip(event);
        }}
        onBlur={hideTooltip}
        onClick={hideTooltip}
      >
        <div className="sidebar-logo">
          {renderBrand()}
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            data-tooltip="Expand sidebar"
          >
            {collapsed ? (
              <PanelLeftOpen size={20} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={20} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="sidebar-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>

        <nav className="sidebar-nav" ref={navRef} onScroll={hideTooltip}>
          <span
            className="nav-indicator"
            ref={indicatorRef}
            aria-hidden="true"
          />
          {renderGroupedItems(mainItems)}
          {schoolItems.length > 0 && (
            <>
              <div className="sidebar-section">
                <span>{sectionTitle}</span>
              </div>
              {schoolItems.map((item) => renderItem(item))}
            </>
          )}
        </nav>

        <div className="sidebar-utilities">
          <div className="sidebar-settings-wrap" ref={settingsRef}>
            <button
              ref={settingsButtonRef}
              type="button"
              className={`nav-item sidebar-settings ${settingsOpen ? "open" : ""}`}
              data-tooltip="Settings"
              aria-expanded={settingsOpen}
              aria-controls="sidebar-settings-popover"
              onClick={() => togglePopup("settings")}
            >
              <Settings2
                className="nav-icon"
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="sidebar-label">Settings</span>
            </button>
            <div
              id="sidebar-settings-popover"
              className={`settings-popover ${settingsOpen ? "open" : ""}`}
              role="group"
              aria-label="Settings options"
            >
              <fieldset className="theme-picker">
                <legend>Theme</legend>
                {themes.map(({ value, label }) => (
                  <label key={value} className="theme-choice">
                    <input
                      type="radio"
                      name="theme"
                      value={value}
                      checked={theme === value}
                      onChange={() => onThemeChange(value)}
                    />
                    <span className={`theme-preview is-${value}`} aria-hidden="true">
                      <i />
                      <b />
                      <b />
                      <b />
                    </span>
                    {label}
                  </label>
                ))}
              </fieldset>
              <ul className="settings-list">
                {settingsOptions
                  .filter((option) => !option.adminOnly || user?.role === "ADMIN")
                  .map(({ label, Icon }) => (
                    <li key={label} className="settings-option">
                      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                      <span>{label}</span>
                      <span className="settings-soon">Soon</span>
                    </li>
                  ))}
              </ul>
              {/* The collapsed footer has no room for the log out button */}
              {collapsed && (
                <button
                  type="button"
                  className="settings-option settings-logout"
                  onClick={onLogout}
                >
                  <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>Log out</span>
                </button>
              )}
            </div>
          </div>
          <div className="sidebar-account" ref={accountRef}>
            <div className="sidebar-user">
              <button
                ref={accountButtonRef}
                type="button"
                className={`sidebar-user-info ${accountOpen ? "open" : ""}`}
                data-tooltip={user?.full_name}
                aria-expanded={accountOpen}
                aria-controls="sidebar-account-popover"
                onClick={() => togglePopup("account")}
              >
                <Avatar name={user?.full_name} photo={user?.photo} />
                <span className="sidebar-user-text sidebar-label">
                  <span className="sidebar-user-name">{user?.full_name}</span>
                  <span className="sidebar-user-class">{subtitle}</span>
                </span>
              </button>
              <button
                type="button"
                className="sidebar-logout"
                onClick={onLogout}
                title="Log out"
                aria-label="Log out"
              >
                <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div
              id="sidebar-account-popover"
              className={`settings-popover ${accountOpen ? "open" : ""}`}
              role="group"
              aria-label="Your account"
            >
              {accountGroups.map((group) => (
                <ul key={group[0].label} className="account-group">
                  {group
                    .filter((option) => !option.adminOnly || user?.role === "ADMIN")
                    .map((option) => (
                      <li key={option.label}>{renderAccountOption(option)}</li>
                    ))}
                </ul>
              ))}
            </div>
          </div>
        </div>

        <span
          className={`sidebar-tooltip ${collapsed && tooltip.open ? "open" : ""}`}
          style={{ top: tooltip.top }}
          aria-hidden="true"
        >
          {tooltip.label}
        </span>
      </aside>
    </>
  );
}

export default Sidebar;
