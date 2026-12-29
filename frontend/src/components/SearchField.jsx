import { Search } from "lucide-react";

function SearchField({ label, value, onChange, placeholder = "Search", className = "" }) {
  return (
    <label className={`ui-search ${className}`.trim()}>
      <Search size={16} strokeWidth={2} aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export default SearchField;
