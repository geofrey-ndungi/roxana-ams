import { chartItems } from "../school/schoolAnalytics";

// The exams along the bottom of a chart, with a second line to compare with
export const timeline = (sittings, values, compared) =>
  chartItems(sittings, values).map((item) => ({
    ...item,
    previous: compared[item.key],
    label: (
      <>
        {item.name}
        <span>{item.term}</span>
      </>
    ),
  }));

export const isOneYear = (sittings) =>
  new Set(sittings.map(({ term_label: term }) => term.slice(-4))).size < 2;
