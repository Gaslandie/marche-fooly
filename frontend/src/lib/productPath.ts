// Le slug reste lisible et l'identifiant distingue deux offres homonymes.
export function productPath(slug: string, id: string) {
  return `/produit/${encodeURIComponent(slug)}~${encodeURIComponent(id)}`;
}
