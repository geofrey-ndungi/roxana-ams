import "./Busy.css";

const SPOKES = [0, 45, 90, 135, 180, 225, 270, 315];

// The word on a button, with the Apple spinner in its place while the button works.
// The word keeps its room, so the button doesn't change size.
// text: what a screen reader says meanwhile, such as "Saving"
function Busy({ on, text, children }) {
  return (
    <span className="busy" data-on={on || undefined}>
      <span className="busy-word" aria-hidden={on || undefined}>
        {children}
      </span>
      {on && (
        <>
          <span className="ui-hidden">{text}</span>
          <svg className="busy-spinner" viewBox="0 0 20 20" aria-hidden="true">
            {SPOKES.map((angle, index) => (
              <line
                key={angle}
                x1="10"
                y1="1.9"
                x2="10"
                y2="6.1"
                transform={`rotate(${angle} 10 10)`}
                opacity={0.3 + index * 0.1}
              />
            ))}
          </svg>
        </>
      )}
    </span>
  );
}

export default Busy;
