import { useEffect, useState } from "react";

// The school's own time, even on a phone or computer set to another country's
const inKenya = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const read = () => {
  const part = {};
  inKenya.formatToParts(new Date()).forEach(({ type, value }) => {
    part[type] = value;
  });
  return {
    date: `${part.year}-${part.month}-${part.day}`,
    minutes: Number(part.hour) * 60 + Number(part.minute),
  };
};

// Today's date and the minutes since midnight, kept up to date while the page is open.
export function useSchoolClock() {
  const [clock, setClock] = useState(read);

  useEffect(() => {
    const update = () =>
      setClock((current) => {
        const next = read();
        return next.minutes === current.minutes && next.date === current.date
          ? current
          : next;
      });
    const timer = setInterval(update, 15000);
    // Browsers slow the timer down while the page is hidden
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return clock;
}
