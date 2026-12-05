const LABELS = ["A", "B", "C"];

export function assignVariantLabels(variants, random = Math.random) {
  if (!Array.isArray(variants) || variants.length !== LABELS.length) {
    throw new TypeError("Se requieren exactamente tres variantes.");
  }

  const shuffled = [...variants];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  return shuffled.map((variant, index) => ({ label: LABELS[index], variant }));
}
