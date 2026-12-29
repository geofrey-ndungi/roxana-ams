import { useState } from "react";
import "./Avatar.css";

const TINTS = 8;

const getInitials = (name = "") => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const last = words.length > 1 ? words.at(-1)[0] : "";
  return ((words[0]?.[0] || "") + last).toUpperCase() || "?";
};

// The same name always gets the same colour, on every page.
const getTint = (name = "") =>
  [...name].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) % 9973, 7) % TINTS;

// A round photo, or the person's initials when there is no photo.
// size: "small" (38px), "medium" (56px), "large" (80px) or "huge" (112px)
function Avatar({ name, photo, size = "small" }) {
  const [failedPhoto, setFailedPhoto] = useState(null);

  if (photo && photo !== failedPhoto) {
    return (
      <img
        className={`avatar is-${size}`}
        src={photo}
        alt=""
        loading="lazy"
        onError={() => setFailedPhoto(photo)}
      />
    );
  }

  return (
    <span
      className={`avatar is-${size}`}
      data-tint={getTint(name || "")}
      aria-hidden="true"
    >
      {getInitials(name || "")}
    </span>
  );
}

export default Avatar;
