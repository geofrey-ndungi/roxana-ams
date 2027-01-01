import "./Toast.css";

// A short message at the bottom that leaves by itself.
// onDone: remove it, once it has faded out
// isLong: stays longer, for something they didn't do themselves
function Toast({ children, isLong = false, onDone }) {
  return (
    <p className={`toast ${isLong ? "is-long" : ""}`} onAnimationEnd={onDone}>
      {children}
    </p>
  );
}

export default Toast;
