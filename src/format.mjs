const pct = (x, d = 4) => Number(x.toFixed(d));
export function formatGradient(result, format = "json") {
  const stops = result.result;
  if (format === "hex") return stops.map((s) => s.color).join(" ");
  if (format === "css")
    return `linear-gradient(90deg, ${stops.map((s) => `${s.color} ${pct(s.position * 100, 2)}%`).join(", ")})`;
  if (format === "json") return JSON.stringify(result, null, 2);
  throw new TypeError(`Unknown format: ${format}`);
}
