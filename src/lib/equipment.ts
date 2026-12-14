export function isGeneratorSetsCategory(category?: string | null): boolean {
  return (category ?? "").trim().toLowerCase() === "generator sets";
}
