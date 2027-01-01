import "./PageMessage.css";

const ICONS = {
  // Someone, or a door, with a question mark
  person:
    "M10 12.2a4 4 0 100-8 4 4 0 000 8zM3 20.5c0-3.6 2.9-5.8 7-5.8 1 0 1.9.1 2.7.4M16.2 15.6a2.3 2.3 0 114 1.7c-.9.7-1.7 1.1-1.7 2.1M18.5 21.5v.05",
  door: "M5 19.5V4.5h9v7M2.5 19.5h10.5M11 12v.05M16.2 15.6a2.3 2.3 0 114 1.7c-.9.7-1.7 1.1-1.7 2.1M18.5 21.5v.05",
  // No signal
  offline:
    "M4 4l16 16M2.5 9.5a14 14 0 014.2-2.8M10.5 5.6a14 14 0 0111 3.9M6 13a9 9 0 013.7-2.2M14.8 11.2A9 9 0 0118 13M9.5 16.5a4 4 0 014.5-.5M12 19.8v.05",
};

// Fills a page that has nothing else to show. The page needs the class "is-message".
// icon: "person", "door" or "offline". children: the button under the title.
function PageMessage({ icon, title, children }) {
  return (
    <div className="page-message ui-enter" role="status">
      <svg
        width="76"
        height="76"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={ICONS[icon]} />
      </svg>
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export default PageMessage;
