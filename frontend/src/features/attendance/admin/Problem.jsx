function Problem({ onRetry }) {
  return (
    <div className="ui-message aa-message" role="alert">
      <h2>The attendance didn’t load</h2>
      <button type="button" className="ui-button is-small" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

export default Problem;
