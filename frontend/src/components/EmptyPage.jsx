import "./EmptyPage.css";

// The same thin lines as in the sidebar's icons, only bigger
const ICONS = {
  attendance: "M6 5h12v16H6zM9 3h6v4H9zM9 14l2 2 4-4",
  paper: "M6 3h8l4 4v14H6zM9 12h6M9 16h6",
  calendar: "M4 6h16v15H4zM4 11h16M8 3v5M16 3v5",
};

// A whole page that has nothing to show yet.
// icon: "attendance", "paper" or "calendar". text: what isn't there
function EmptyPage({ title, subtitle, icon, text }) {
  return (
    <div className="ui-panes empty-page is-loaded">
      <header>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </header>
      <div>
        <svg
          width="72"
          height="72"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={ICONS[icon]} />
        </svg>
        <h2>{text}</h2>
      </div>
    </div>
  );
}

export default EmptyPage;
