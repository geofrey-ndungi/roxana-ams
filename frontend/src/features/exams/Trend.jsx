import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import i18next from "i18next";

const words = (change, digits) =>
  change === 0
    ? i18next.t("analytics.same")
    : `${change < 0 ? i18next.t("analytics.down") : i18next.t("analytics.up")} ${Math.abs(change).toFixed(digits)}`;

// How much a mark changed since the exam before: an arrow and the number
// arrowOnly: the number is only read aloud
function Trend({ change, digits = 0, size = 16, arrowOnly = false }) {
  let Icon = Minus;
  let tone = "xa-soft";
  if (change > 0) [Icon, tone] = [TrendingUp, "xa-up"];
  if (change < 0) [Icon, tone] = [TrendingDown, "xa-down"];
  return (
    <span className={`xa-trend ${tone}`} role="img" aria-label={words(change, digits)}>
      <Icon size={size} strokeWidth={2.3} aria-hidden="true" />
      {change !== 0 && !arrowOnly && Math.abs(change).toFixed(digits)}
    </span>
  );
}

export default Trend;
