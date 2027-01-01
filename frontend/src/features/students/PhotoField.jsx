import { useEffect, useState } from "react";
import { PhotoButtons } from "./StudentRows";

// The photo and the name of someone new. placeholder: what it says before there is a name.
function PhotoField({ person, placeholder, error, onChange }) {
  const [preview, setPreview] = useState(null);
  const names = [person.first_name.trim(), person.last_name.trim()].filter(Boolean);

  // The browser keeps the picture in memory until its address is given back
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const choose = (file) => {
    onChange(file);
    setPreview(file ? URL.createObjectURL(file) : null);
  };

  let face = (
    <span className="ns-face" aria-hidden="true">
      <svg width="46" height="46" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="12" cy="8" r="4.2" />
        <path d="M3.8 21c0-4.7 3.4-7.5 8.2-7.5s8.2 2.8 8.2 7.5z" />
      </svg>
    </span>
  );
  if (preview) face = <img className="ns-face" src={preview} alt="" />;
  else if (names.length) {
    face = (
      <span className="ns-face has-name" aria-hidden="true">
        {names.map((name) => [...name][0].toUpperCase()).join("")}
      </span>
    );
  }

  return (
    <div className="ns-photo">
      {face}
      <div>
        <h2 className="ui-heading">{names.join(" ") || placeholder}</h2>
        <PhotoButtons hasPhoto={Boolean(preview)} onChange={choose} />
        {error && <p className="ui-error">{error}</p>}
      </div>
    </div>
  );
}

export default PhotoField;
