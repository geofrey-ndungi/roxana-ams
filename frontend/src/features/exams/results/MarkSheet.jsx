import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { levelGroup } from "../examAnalytics";
import { isBad, levelOf } from "./marks";

// One learning area of one class: a mark for each student, or only to read once
// the marks are submitted.
function MarkSheet({ sheet, onChange, onLeaveField }) {
  const { t } = useTranslation();
  const listRef = useRef(null);

  // Enter and the arrows go to the next student, like in a spreadsheet
  const handleKeyDown = (event) => {
    if (!["Enter", "ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const fields = [...listRef.current.querySelectorAll("input")];
    const step = event.key === "ArrowUp" ? -1 : 1;
    const next = fields[fields.indexOf(event.target) + step];
    next?.focus();
    next?.select();
  };

  return (
    <ul className="tr-marks" ref={listRef}>
      {sheet.students.map((student) => {
        const { enrollment, name, score, absent } = student;
        const bad = isBad(score, sheet.max);
        const level = levelOf(score, sheet);
        return (
          <li key={enrollment}>
            <span className="tr-name">{name}</span>
            {sheet.submitted ? (
              <span className={`tr-fixed ${absent ? "ui-soft" : ""}`}>
                {absent ? t("exams.absent") : score || "–"}
              </span>
            ) : (
              <>
                <button
                  type="button"
                  className="tr-absent"
                  aria-pressed={absent}
                  aria-label={t("results.wasAbsent", { name })}
                  onClick={() => onChange(student, { score: "", absent: !absent })}
                >
                  {t("exams.absent")}
                </button>
                <input
                  type="text"
                  inputMode="decimal"
                  maxLength={6}
                  autoComplete="off"
                  aria-label={t("results.markFor", { name, max: sheet.max })}
                  aria-invalid={bad || undefined}
                  value={score}
                  onChange={(event) =>
                    onChange(student, {
                      score: event.target.value.trim().replace(",", "."),
                      absent: false,
                    })
                  }
                  onBlur={onLeaveField}
                  onKeyDown={handleKeyDown}
                />
              </>
            )}
            {/* The key lets a new level fade in */}
            <span key={level} className={`tr-level ${level ? `is-${levelGroup(level)}` : ""}`}>
              {level}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default MarkSheet;
