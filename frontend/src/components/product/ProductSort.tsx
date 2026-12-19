"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import styles from "@/styles/catalog.module.css";
import type { ProductSortKey, ProductViewMode } from "@/types/catalog";

type ProductSortProps = {
  sort: ProductSortKey;
  view: ProductViewMode;
};

const sortOptions: Array<{ value: ProductSortKey; label: string }> = [
  { value: "recommended", label: "Tri conseillé" },
  { value: "price-asc", label: "Prix croissant" },
  { value: "price-desc", label: "Prix décroissant" },
];

export default function ProductSort({ sort, view }: ProductSortProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const updateParam = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (key === "sort") params.delete("page");

    if (!value || (key === "sort" && value === "recommended") || (key === "view" && value === "grid")) {
      params.delete(key);
    } else {
      params.set(key, value);
    }

    router.push(params.toString() ? `${pathname}?${params.toString()}` : pathname);
  };

  return (
    <div className={styles.shopToolbar}>
      <select
        className="form-select"
        aria-label="Trier les produits"
        value={sort}
        onChange={(event) => updateParam("sort", event.target.value)}
      >
        {sortOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <div className={styles.viewButtons}>
        {(["grid", "list"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            className={styles.viewButton}
            onClick={() => updateParam("view", mode)}
            aria-label={mode === "grid" ? "Vue grille" : "Vue liste"}
            aria-pressed={view === mode}
          >
            <i className={mode === "grid" ? "bi bi-grid-3x3-gap" : "bi bi-list-ul"} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
