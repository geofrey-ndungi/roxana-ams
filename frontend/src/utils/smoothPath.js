// A smooth line that never rises above or dips below its own points.
export function smoothPath(points) {
  if (!points.length) return "";
  const slopes = points
    .slice(1)
    .map((point, i) => (point.y - points[i].y) / (point.x - points[i].x));
  const tangents = points.map((_, i) => {
    const left = slopes[i - 1];
    const right = slopes[i];
    if (left === undefined) return right ?? 0;
    if (right === undefined) return left;
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
  });
  return points.reduce((path, point, i) => {
    if (i === 0) return `M${point.x} ${point.y}`;
    const before = points[i - 1];
    const third = (point.x - before.x) / 3;
    return `${path} C${before.x + third} ${before.y + tangents[i - 1] * third} ${
      point.x - third
    } ${point.y - tangents[i] * third} ${point.x} ${point.y}`;
  }, "");
}
