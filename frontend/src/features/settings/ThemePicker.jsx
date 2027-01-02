import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import "./ThemePicker.css";

const themes = [
  {
    value: "light",
    label: "settings.light",
    colors: { page: "#f5f5f7", side: "#dcdce3", card: "#ffffff", title: "#1d1d1f", line: "#c9c9d1" },
  },
  {
    value: "dark",
    label: "settings.dark",
    colors: { page: "#0b0b0c", side: "#212123", card: "#2f2f32", title: "#f5f5f7", line: "#5f5f66" },
  },
];

// A tiny version of the app
function Preview({ colors }) {
  return (
    <svg className="theme-preview" viewBox="0 0 150 98" aria-hidden="true">
      <rect width="150" height="98" fill={colors.page} />
      <rect width="36" height="98" fill={colors.side} />
      <circle cx="18" cy="22" r="10" fill={colors.line} />
      <rect x="44" y="12" width="46" height="8" rx="4" fill={colors.title} />
      <rect x="44" y="34" width="98" height="54" rx="7" fill={colors.card} />
      <rect x="52" y="44" width="60" height="5" rx="2.5" fill={colors.line} />
      <rect x="52" y="58" width="78" height="5" rx="2.5" fill={colors.line} />
      <rect x="52" y="72" width="48" height="5" rx="2.5" fill={colors.line} />
    </svg>
  );
}

function ThemePicker({ theme, onChange }) {
  const { t } = useTranslation();
  return (
    <div className="theme-picker" role="radiogroup" aria-label={t("settings.appearance")}>
      {themes.map(({ value, label, colors }) => (
        <label key={value} className="theme-choice">
          <input
            type="radio"
            name="theme"
            value={value}
            checked={theme === value}
            onChange={() => onChange(value)}
          />
          <Preview colors={colors} />
          {t(label)}
          <span className="theme-tick" aria-hidden="true">
            <Check size={14} strokeWidth={3.4} />
          </span>
        </label>
      ))}
    </div>
  );
}

export default ThemePicker;
