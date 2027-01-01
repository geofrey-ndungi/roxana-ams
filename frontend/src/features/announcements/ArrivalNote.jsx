import { Link } from "react-router-dom";
import logo from "../../assets/logo.png";
import "./ArrivalNote.css";

// Falls in at the top when an announcement arrives, and leaves by itself
function ArrivalNote({ announcement, onDone }) {
  return (
    <Link
      className="arrival"
      to={`/announcements/${announcement.id}`}
      onClick={onDone}
      onAnimationEnd={(event) => {
        if (event.animationName.startsWith("arrival-leave")) onDone();
      }}
    >
      <img src={logo} alt="" />
      <span>
        <strong>{announcement.title}</strong>
        <span>{announcement.text}</span>
      </span>
    </Link>
  );
}

export default ArrivalNote;
