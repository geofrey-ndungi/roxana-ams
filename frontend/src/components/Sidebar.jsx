import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Bell,
  ChevronRight,
  LogOut,
  Menu,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import "@fontsource/playfair-display/latin-700.css";
import logo from "../assets/logo.png";
import AppearanceDialog from "./AppearanceDialog";
import "./Sidebar.css";

const settingsOptions = [
  { label: "Notifications", Icon: Bell },
  { label: "Roles & Permissions", Icon: ShieldCheck },
  { label: "Grading Configuration", Icon: SlidersHorizontal },
  { label: "Appearance", Icon: Palette },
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [activeSetting, setActiveSetting] = useState(null);
  const settingsRef = useRef(null);
  const settingsButtonRef = useRef(null);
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
      indicator.classList.toggle(
        "is-child",
        target.classList.contains("nav-child"),
      );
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
    if (!settingsOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!settingsRef.current?.contains(event.target)) {
        setSettingsOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setSettingsOpen(false);
        settingsButtonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (!appearanceOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setAppearanceOpen(false);
        settingsButtonRef.current?.focus();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [appearanceOpen]);

  const closeAppearance = () => {
    setAppearanceOpen(false);
    settingsButtonRef.current?.focus();
  };

  const getInitials = (name) => {
    if (!name) return "?";
    const parts = name.trim().split(" ");
    const first = parts[0]?.[0] || "";
    const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
    return (first + last).toUpperCase();
  };

  const renderIcon = ({ icon: Icon }) => (
    <Icon className="nav-icon" size={18} strokeWidth={1.75} aria-hidden="true" />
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
              size={15}
              strokeWidth={2}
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
      <span className="sidebar-wordmark sidebar-label">
        <strong>Roxana</strong>
        <span>School</span>
      </span>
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
              <PanelLeftOpen size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={18} strokeWidth={1.75} aria-hidden="true" />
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
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <Settings2
                className="nav-icon"
                size={18}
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
              {settingsOptions.map(({ label, Icon }) => (
                <button
                  key={label}
                  type="button"
                  className={`settings-option ${
                    activeSetting === label ? "selected" : ""
                  }`}
                  aria-pressed={activeSetting === label}
                  onClick={() => {
                    if (label === "Appearance") {
                      settingsButtonRef.current?.focus();
                    }
                    setActiveSetting(label);
                    setSettingsOpen(false);
                    if (label === "Appearance") setAppearanceOpen(true);
                  }}
                >
                  <span className="settings-option-label">
                    <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                    <span>{label}</span>
                  </span>
                </button>
              ))}
              {/* The collapsed footer has no room for the log out button */}
              {collapsed && (
                <button
                  type="button"
                  className="settings-option settings-logout"
                  onClick={onLogout}
                >
                  <span className="settings-option-label">
                    <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
                    <span>Log out</span>
                  </span>
                </button>
              )}
            </div>
          </div>
          <div className="sidebar-user" data-tooltip={user?.full_name}>
            <div className="sidebar-user-info">
              {user?.photo ? (
                <img
                  src={user.photo}
                  alt=""
                  className="sidebar-avatar sidebar-avatar-photo"
                />
              ) : (
                <span className="sidebar-avatar">
                  {getInitials(user?.full_name)}
                </span>
              )}
              <span className="sidebar-user-text sidebar-label">
                <span className="sidebar-user-name">{user?.full_name}</span>
                <span className="sidebar-user-class">{subtitle}</span>
              </span>
            </div>
            <button
              type="button"
              className="sidebar-logout"
              onClick={onLogout}
              title="Log out"
              aria-label="Log out"
            >
              <LogOut size={17} strokeWidth={1.75} aria-hidden="true" />
            </button>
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
      {appearanceOpen && (
        <AppearanceDialog
          theme={theme}
          onThemeChange={onThemeChange}
          onClose={closeAppearance}
        />
      )}
    </>
  );
}

export default Sidebar;
