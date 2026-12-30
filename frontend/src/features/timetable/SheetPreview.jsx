import { footerText, layoutSheet, MM_PER_POINT, SHEET_FONT } from "./timetableSheet";

// The first of the pages, as it will be printed
function SheetPreview({ page, pageCount, periods, options, logo, label }) {
  const footer = footerText(options, 1, pageCount);
  const { width, height, items } = layoutSheet({ page, periods, options, footer });

  return (
    <div
      className="pd-paper"
      style={{ "--ratio": width / height }}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        fontFamily={SHEET_FONT}
        role="img"
        aria-label={label}
      >
        {items.map((item, index) => {
          if (item.type === "rect") {
            return (
              <rect
                key={index}
                x={item.x}
                y={item.y}
                width={item.width}
                height={item.height}
                fill={item.fill}
                stroke={item.stroke}
                strokeWidth={0.2}
              />
            );
          }
          if (item.type === "logo") {
            return (
              <image
                key={index}
                href={logo}
                x={item.x}
                y={item.y}
                width={item.size}
                height={item.size}
              />
            );
          }
          return (
            <text
              key={index}
              x={item.x}
              y={item.y}
              fontSize={item.size * MM_PER_POINT}
              fontWeight={item.bold ? 700 : 400}
              fill={item.color}
              style={{ whiteSpace: "pre" }}
              textAnchor={item.anchor}
            >
              {item.text}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export default SheetPreview;
