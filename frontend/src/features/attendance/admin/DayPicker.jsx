import { ChevronLeft, ChevronRight } from "lucide-react";
import DatePicker from "../../../components/DatePicker";
import { formatDay, stepDay } from "../schoolDay";

// last: the newest day there is, because nobody can be marked in advance
function DayPicker({ day, last, onChange }) {
  const text = formatDay(day, last);
  return (
    <div className="aa-day">
      <button
        type="button"
        className="ui-icon-button"
        aria-label="Previous school day"
        onClick={() => onChange(stepDay(day, -1))}
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <DatePicker
        weekdaysOnly
        value={day}
        max={last}
        today={last}
        onChange={onChange}
        label={`${text}. Choose another day`}
      >
        {text}
      </DatePicker>
      <button
        type="button"
        className="ui-icon-button"
        aria-label="Next school day"
        disabled={day >= last}
        onClick={() => onChange(stepDay(day, 1))}
      >
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export default DayPicker;
