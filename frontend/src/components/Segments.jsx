// A segmented control. options: [{ value, label, Icon, tone }]
// "tone" puts a coloured dot on that option while it is chosen.
function Segments({ label, options, value, onChange, className = "" }) {
  const index = options.findIndex((option) => option.value === value);

  return (
    <div
      className={`ui-segments ${className}`.trim()}
      role="group"
      aria-label={label}
      data-empty={index < 0 || undefined}
      style={{ "--count": options.length, "--index": Math.max(index, 0) }}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          aria-label={option.Icon ? option.label : undefined}
          title={option.Icon ? option.label : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.tone && option.value === value && (
            <span className={`ui-dot ${option.tone}`} />
          )}
          {option.Icon ? <option.Icon size={17} aria-hidden="true" /> : option.label}
        </button>
      ))}
    </div>
  );
}

export default Segments;
