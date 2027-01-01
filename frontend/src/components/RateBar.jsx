import "./RateBar.css";

// One bar of a chart, with its percentage on top. It grows when it first shows and
// moves to its new height when the rate changes. Inside .is-still it is there at once.
// rate: 0 to 100, or null when nobody is marked. index: its place, so they grow in turn.
// tone: "strong", "medium" or "light"
function RateBar({ rate, index, tone = "strong" }) {
  return (
    <span className="rate-bar">
      <span style={{ "--rate": rate ?? 0, "--index": index }}>
        <b>{rate === null ? "–" : `${Math.round(rate)}%`}</b>
        <span className={`is-${tone}`} />
      </span>
    </span>
  );
}

export default RateBar;
