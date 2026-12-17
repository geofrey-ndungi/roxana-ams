import { X } from "lucide-react";
import "./AppearanceDialog.css";

function ThemePreview({ theme }) {
  return (
    <div className={`appearance-preview ${theme}`} aria-hidden="true">
      <div className="appearance-preview-sidebar">
        <span className="appearance-preview-active" />
        <span />
        <span />
        <span />
      </div>
      <div className="appearance-preview-content">
        <span className="appearance-preview-heading" />
        <div className="appearance-preview-stats">
          <span />
          <span />
          <span />
        </div>
        <div className="appearance-preview-chart">
          <svg viewBox="0 0 132 20" preserveAspectRatio="none">
            <path d="M1 15 27 8 44 12 62 5 84 11 109 6 131 1" />
          </svg>
        </div>
      </div>
    </div>
  );
}

function AppearanceDialog({ theme, onThemeChange, onClose }) {
  return (
    <div className="appearance-layer">
      <button
        type="button"
        className="appearance-backdrop"
        aria-label="Close appearance dialog"
        onClick={onClose}
      />
      <section
        className="appearance-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="appearance-title"
        aria-describedby="appearance-description"
      >
        <header className="appearance-dialog-header">
          <div>
            <h2 id="appearance-title">Appearance</h2>
            <p id="appearance-description">Choose how your workspace looks.</p>
          </div>
          <button
            type="button"
            className="appearance-close"
            aria-label="Close appearance dialog"
            onClick={onClose}
            autoFocus
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>

        <div className="appearance-options" role="group" aria-label="Theme">
          {["light", "dark"].map((option) => (
            <button
              key={option}
              type="button"
              className={`appearance-choice ${
                theme === option ? "selected" : ""
              }`}
              aria-pressed={theme === option}
              onClick={() => onThemeChange(option)}
            >
              <ThemePreview theme={option} />
              <span className="appearance-choice-label">
                {option === "light" ? "Light mode" : "Dark mode"}
                <span className="appearance-radio" aria-hidden="true">
                  {theme === option && <span />}
                </span>
              </span>
            </button>
          ))}
        </div>

        <footer className="appearance-dialog-footer">
          <p>Changes apply immediately.</p>
          <button type="button" className="appearance-cancel" onClick={onClose}>
            Cancel
          </button>
        </footer>
      </section>
    </div>
  );
}

export default AppearanceDialog;
