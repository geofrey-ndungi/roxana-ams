import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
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
  UserRound,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import Avatar from "../components/Avatar";
import { readPreference, savePreference } from "../utils/preferences";
import logo from "../assets/logo.png";
import "./Sidebar.css";

// What the popup over your own name offers, with a line between the groups.
// "to" is a page, or a page for each role. Without one it shows as "Soon".
const accountGroups = [
  [
    // Only students have a page of their own for now.
    { label: "account.profile", Icon: UserRound, to: { STUDENT: "/profile" } },
    { label: "account.changePassword", Icon: KeyRound, isPassword: true },
    { label: "account.settings", Icon: Settings2, to: "/settings" },
    { label: "account.permissions", Icon: ShieldCheck, adminOnly: true },
  ],
  [
    { label: "account.terms", Icon: FileText, to: "/terms" },
    { label: "account.privacy", Icon: Lock, to: "/privacy" },
  ],
  [{ label: "account.logOut", Icon: LogOut, isLogout: true }],
];

const TOOLTIP_DELAY = 250;
// Pixels the mouse has to travel to count as moved, and not just shaken
const MOVED = 12;

function Sidebar({
  user,
  subtitle,
  mainItems,
  schoolItems = [],
  sectionTitle,
  unread = 0,
  onChangePassword,
  onLogout,
}) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(
    () => readPreference("sidebar") === "true",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);
  const accountButtonRef = useRef(null);
  const location = useLocation();
  const [examinationsOpen, setExaminationsOpen] = useState(null);
  const inExaminations = location.pathname.startsWith("/examinations/");
  const isExaminationsOpen = examinationsOpen ?? inExaminations;
  const [tooltip, setTooltip] = useState({ label: "", top: 0, open: false });
  const tooltipTimer = useRef(null);
  const navRef = useRef(null);
  const pressedAt = useRef(null);
  const indicatorRef = useRef(null);
  const menuButtonRef = useRef(null);

  useEffect(() => {
    savePreference("sidebar", String(collapsed));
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

  // After a link is pressed, the mouse is still over the sidebar, but scrolling
  // is meant for the page that opened. So the links hold still until it moves.
  const holdStill = (event) => {
    if (!event.target.closest("a")) return;
    pressedAt.current = { x: event.clientX, y: event.clientY };
    navRef.current.style.overflowY = "hidden";
  };

  const letScroll = ({ clientX, clientY }) => {
    const pressed = pressedAt.current;
    if (!pressed) return;
    if (Math.hypot(clientX - pressed.x, clientY - pressed.y) < MOVED) return;
    pressedAt.current = null;
    navRef.current.style.overflowY = "";
  };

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
    if (!accountOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!accountRef.current?.contains(event.target)) {
        setAccountOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setAccountOpen(false);
        accountButtonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountOpen]);

  const renderAccountOption = ({ label, Icon, to, isPassword, isLogout }) => {
    const icon = <Icon size={18} strokeWidth={1.75} aria-hidden="true" />;
    const path = typeof to === "string" ? to : to?.[user?.role];

    if (path) {
      return (
        <Link
          to={path}
          className="account-option"
          onClick={() => {
            setAccountOpen(false);
            setMobileOpen(false);
          }}
        >
          {icon}
          {t(label)}
        </Link>
      );
    }
    if (isPassword || isLogout) {
      const openPassword = () => {
        setAccountOpen(false);
        setMobileOpen(false);
        onChangePassword();
      };
      return (
        <button
          type="button"
          className="account-option"
          onClick={isLogout ? onLogout : openPassword}
        >
          {icon}
          {t(label)}
        </button>
      );
    }
    return (
      <span className="account-option is-soon">
        {icon}
        {t(label)}
        <span className="account-soon">{t("nav.soon")}</span>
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
            data-tooltip={t(item.label)}
            data-current={inExaminations && !isExaminationsOpen}
            aria-expanded={isExaminationsOpen}
            aria-controls="sidebar-examinations"
            onClick={() => setExaminationsOpen(!isExaminationsOpen)}
          >
            {renderIcon(item)}
            <span className="sidebar-label">{t(item.label)}</span>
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
                  data-tooltip={t(child.label)}
                  className={({ isActive }) =>
                    `nav-item nav-child ${isActive ? "active" : ""}`
                  }
                  onClick={() => setMobileOpen(false)}
                >
                  {renderIcon(child)}
                  <span className="sidebar-label">{t(child.label)}</span>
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
          data-tooltip={t("nav.comingSoon", { name: t(item.label) })}
          aria-disabled="true"
        >
          {renderIcon(item)}
          <span className="sidebar-label">{t(item.label)}</span>
          <span className="soon-tag">{t("nav.soon")}</span>
        </span>
      );
    }

    return (
      <NavLink
        key={item.label}
        to={item.to}
        data-tooltip={t(item.label)}
        className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
        onClick={() => setMobileOpen(false)}
      >
        {renderIcon(item)}
        <span className="sidebar-label">{t(item.label)}</span>
        {item.to === "/announcements" && unread > 0 && (
          <span className="nav-count" role="img" aria-label={t("nav.newCount", { count: unread })}>
            {unread > 99 ? "99+" : unread}
          </span>
        )}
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
              <span>{t(item.section)}</span>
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
          aria-label={
            unread ? t("nav.openMenuWithNews", { count: unread }) : t("nav.openMenu")
          }
        >
          <Menu size={20} strokeWidth={1.75} />
          {unread > 0 && <span className="menu-dot" aria-hidden="true" />}
        </button>
      </div>

      <button
        type="button"
        className={`sidebar-backdrop ${mobileOpen ? "visible" : ""}`}
        onClick={() => setMobileOpen(false)}
        aria-label={t("nav.closeMenu")}
        tabIndex={mobileOpen ? 0 : -1}
      />

      <aside
        className={`sidebar ${collapsed ? "sidebar-collapsed" : ""} ${
          mobileOpen ? "mobile-open" : ""
        }`}
        aria-label={t("nav.label")}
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
            aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
            aria-expanded={!collapsed}
            data-tooltip={t("nav.expand")}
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
            aria-label={t("nav.closeMenu")}
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>

        <nav
          className="sidebar-nav"
          ref={navRef}
          onScroll={hideTooltip}
          onClick={holdStill}
          onPointerMove={letScroll}
          onPointerLeave={letScroll}
        >
          <span
            className="nav-indicator"
            ref={indicatorRef}
            aria-hidden="true"
          />
          {renderGroupedItems(mainItems)}
          {schoolItems.length > 0 && (
            <>
              <div className="sidebar-section">
                <span>{t(sectionTitle)}</span>
              </div>
              {schoolItems.map((item) => renderItem(item))}
            </>
          )}
        </nav>

        <div className="sidebar-utilities">
          <div className="sidebar-account" ref={accountRef}>
            <div className="sidebar-user">
              <button
                ref={accountButtonRef}
                type="button"
                className={`sidebar-user-info ${accountOpen ? "open" : ""}`}
                data-tooltip={user?.full_name}
                aria-expanded={accountOpen}
                aria-controls="sidebar-account-popover"
                onClick={() => setAccountOpen(!accountOpen)}
              >
                <Avatar name={user?.full_name} photo={user?.photo} />
                <span className="sidebar-user-text sidebar-label">
                  <span className="sidebar-user-name">{user?.full_name}</span>
                  <span className="sidebar-user-class">{subtitle}</span>
                </span>
              </button>
            </div>
            <div
              id="sidebar-account-popover"
              className={`account-popover ${accountOpen ? "open" : ""}`}
              role="group"
              aria-label={t("account.label")}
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
