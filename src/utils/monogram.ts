export function monogram(name: string) {
  const cleaned = name.trim();
  const first = Array.from(cleaned)[0];
  return first ? first.toUpperCase() : "?";
}