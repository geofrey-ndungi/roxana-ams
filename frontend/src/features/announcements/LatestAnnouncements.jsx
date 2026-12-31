import { Pin } from "lucide-react";
import { Link } from "react-router-dom";
import { lineOf } from "./announcement";
import "./LatestAnnouncements.css";

// The top two, on the dashboard
function LatestAnnouncements({ items }) {
  if (!items.length) return null;

  return (
    <section className="ui-card an-latest">
      <div className="ui-card-head">
        <h2 className="ui-heading">Announcements</h2>
        <Link className="ui-link" to="/announcements">
          See all
        </Link>
      </div>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <Link to={`/announcements/${item.id}`} className={item.is_new ? "is-new" : undefined}>
              <span className="an-latest-title">
                <strong>{item.title}</strong>
                {item.is_pinned && (
                  <Pin size={16} strokeWidth={1.8} role="img" aria-label="Pinned" />
                )}
              </span>
              <span>{item.text}</span>
              <small>{lineOf(item)}</small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default LatestAnnouncements;
