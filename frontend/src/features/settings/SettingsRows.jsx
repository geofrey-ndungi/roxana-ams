import { ChevronRight } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import "./Settings.css";

// to: a page. href: a phone number or an email address. onOpen: anything else.
// Without one of them the row only tells something.
export function Row({ label, Icon, tone, value, isPlain = false, to, href, onOpen }) {
  const { pathname } = useLocation();
  let Tag = "div";
  if (to) Tag = Link;
  else if (href) Tag = "a";
  else if (onOpen) Tag = "button";
  return (
    <Tag
      className="set-row"
      to={to}
      // For the link back
      state={to && { from: pathname }}
      href={href}
      type={onOpen && "button"}
      onClick={onOpen}
    >
      <span className={`set-icon ${tone}`}>
        <Icon size={19} strokeWidth={2} aria-hidden="true" />
      </span>
      <span className="set-cell">
        <span className="set-label">{label}</span>
        {value && <span className="ui-soft">{value}</span>}
        {!isPlain && (
          <ChevronRight
            className="set-chevron"
            size={16}
            strokeWidth={2.4}
            aria-hidden="true"
          />
        )}
      </span>
    </Tag>
  );
}

export function Group({ title, children }) {
  return (
    <section>
      <h2>{title}</h2>
      <div className="set-card">{children}</div>
    </section>
  );
}
