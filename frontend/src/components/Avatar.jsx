import { useEffect, useRef, useState } from "react";
import { loadPhoto, readyPhoto } from "../api/photos";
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

function Initials({ name, size }) {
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

// A photo from the server. It loads when it is almost on the screen, and only once.
function SavedPhoto({ name, photo, size }) {
  const [copy, setCopy] = useState(() => readyPhoto(photo));
  const [wasReady] = useState(Boolean(copy));
  const [hasFailed, setHasFailed] = useState(false);
  const placeRef = useRef(null);

  useEffect(() => {
    if (!placeRef.current) return undefined;
    let isGone = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        loadPhoto(photo).then(
          (loaded) => !isGone && setCopy(loaded),
          () => !isGone && setHasFailed(true),
        );
      },
      // scrollMargin is for lists that scroll inside the page
      { rootMargin: "300px", scrollMargin: "300px" },
    );
    observer.observe(placeRef.current);
    return () => {
      isGone = true;
      observer.disconnect();
    };
  }, [photo]);

  if (hasFailed) return <Initials name={name} size={size} />;
  if (!copy) return <span className={`avatar is-${size}`} ref={placeRef} />;
  return (
    <img
      className={`avatar is-${size}${wasReady ? "" : " is-new"}`}
      src={copy}
      alt=""
      onError={() => setHasFailed(true)}
    />
  );
}

// A round photo, or the person's initials when there is no photo.
// photo: from the server, or a file that was chosen just now ("blob:…")
// size: "small" (38px), "medium" (56px), "large" (80px) or "huge" (112px)
function Avatar({ name, photo, size = "small" }) {
  if (!photo) return <Initials name={name} size={size} />;
  if (photo.startsWith("blob:")) {
    return <img className={`avatar is-${size}`} src={photo} alt="" />;
  }
  return <SavedPhoto key={photo} name={name} photo={photo} size={size} />;
}

export default Avatar;
