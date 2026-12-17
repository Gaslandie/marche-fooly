import Link from "next/link";

type Params = Record<string, string | string[] | undefined>;
export type ListProps = { searchParams: Promise<Params> };

export function pageNumber(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(page) && page >= 1 && page <= 10000 ? page : 1;
}

export default function Pagination({ path, pagination, params = {} }: {
  path: string;
  pagination?: { page: number; totalPages: number; total: number };
  params?: Params;
}) {
  if (!pagination || (pagination.totalPages <= 1 && pagination.page <= 1)) return null;
  const { page, totalPages, total } = pagination;
  const href = (target: number) => {
    const query = new URLSearchParams();
    for (const key of ["category", "q", "status", "sort", "maxPrice", "stock", "view"]) {
      const value = params[key];
      if (typeof value === "string" && value) query.set(key, value);
    }
    if (target > 1) query.set("page", String(target));
    return query.size ? path + "?" + query.toString() : path;
  };
  return (
    <nav aria-label="Pagination" className="d-flex flex-wrap align-items-center justify-content-center gap-3 my-4">
      {page > 1 && <Link href={href(Math.min(page - 1, totalPages))} rel="prev" className="btn btn-outline-dark">Précédent</Link>}
      <span className="small" aria-current="page">{page > totalPages ? "Page épuisée" : `Page ${page} sur ${totalPages}`} · {total} au total</span>
      {page < totalPages && <Link href={href(page + 1)} rel="next" className="btn btn-outline-dark">Suivant</Link>}
    </nav>
  );
}
