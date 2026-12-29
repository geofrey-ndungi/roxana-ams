// Grey shapes shown while a page loads. cards: the height of each card, and a
// list inside the list means those cards sit side by side: [110, [320, 320]].
function PageSkeleton({ label, cards = [420], hasTitle = true }) {
  return (
    <div role="status" aria-label={label}>
      {hasTitle && (
        <div className="ui-header">
          <span className="ui-bone is-title" />
        </div>
      )}
      <div className="ui-stack">
        {cards.map((card, index) => (
          <div className="ui-row" key={index}>
            {[card].flat().map((height, position) => (
              <span
                key={position}
                className="ui-bone is-card"
                style={{ "--height": `${height}px`, flex: "1 1 260px" }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default PageSkeleton;
