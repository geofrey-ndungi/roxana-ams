import "./Toast.css";

// A short message at the bottom that leaves by itself.
// onDone: remove it, once it has faded out
function Toast({ children, onDone }) {
  return (
    <p className="toast" onAnimationEnd={onDone}>
      {children}
    </p>
  );
}

export default Toast;
