import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";

// controls and activeId: for one that searches the list of a dropdown
function SearchField({
  label,
  value,
  onChange,
  placeholder,
  className = "",
  controls,
  activeId,
}) {
  const { t } = useTranslation();
  return (
    <label className={`ui-search ${className}`.trim()}>
      <Search size={16} strokeWidth={2} aria-hidden="true" />
      <input
        type="search"
        role={controls && "combobox"}
        aria-expanded={controls && true}
        aria-controls={controls}
        aria-activedescendant={activeId}
        aria-label={label}
        placeholder={placeholder ?? t("common.search")}
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export default SearchField;
