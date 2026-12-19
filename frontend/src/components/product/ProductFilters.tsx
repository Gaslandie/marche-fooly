"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import styles from "@/styles/catalog.module.css";
import { getSellerCta, hasSellerProfileStatus } from "@/lib/sellerCta";
import { formatPrice } from "@/utils/formatPrice";
import type { CategoryItem } from "@/types/catalog";
import type { SellerCtaStatus } from "@/lib/sellerCta";

type ProductFiltersProps = {
  categories: CategoryItem[];
  totalProducts: number;
  selectedCategory?: string;
  query?: string;
  maxPrice: number;
  maxPriceLimit: number;
  minPriceLimit: number;
  stockOnly: boolean;
  sort?: string;
  view?: string;
  sellerStatus: SellerCtaStatus;
  showSellerEntry: boolean;
};

export default function ProductFilters({
  categories,
  totalProducts,
  selectedCategory,
  query,
  maxPrice,
  maxPriceLimit,
  minPriceLimit,
  stockOnly,
  sort,
  view,
  sellerStatus,
  showSellerEntry,
}: ProductFiltersProps) {
  const filtersId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [rangeValue, setRangeValue] = useState(String(maxPrice));
  const sellerCta = getSellerCta(sellerStatus);
  const hasSellerStatus = hasSellerProfileStatus(sellerStatus);

  const showCounts = !query && !stockOnly && maxPrice === maxPriceLimit;
  const showCategory = (category: CategoryItem) => category.productCount > 0 || category.slug === selectedCategory;
  const otherCategories = categories.filter((category) => !showCategory(category));

  const baseParams = useMemo(() => {
    const params = new URLSearchParams();

    if (query) params.set("q", query);
    if (sort) params.set("sort", sort);
    if (view) params.set("view", view);
    if (stockOnly) params.set("stock", "1");
    if (maxPrice && maxPrice !== maxPriceLimit) params.set("maxPrice", String(maxPrice));

    return params;
  }, [maxPrice, maxPriceLimit, query, sort, stockOnly, view]);

  const buildCategoryHref = (categorySlug?: string) => {
    const params = new URLSearchParams(baseParams.toString());

    if (categorySlug) {
      params.set("category", categorySlug);
    } else {
      params.delete("category");
    }

    const queryString = params.toString();
    return queryString ? `/boutique?${queryString}` : "/boutique";
  };

  const categoryLink = (item: CategoryItem) => (
    <Link
      key={item.slug}
      href={buildCategoryHref(item.slug)}
      className={styles.categoryFilterLink}
      aria-current={selectedCategory === item.slug ? "page" : undefined}
    >
      <span>{item.name}</span>
      {showCounts && <span className={styles.filterCount}>{item.productCount}</span>}
    </Link>
  );

  return (
    <>
      <button
        type="button"
        className={`btn btn-outline-dark d-lg-none ${styles.mobileFilterButton}`}
        onClick={() => setIsOpen((current) => !current)}
        aria-expanded={isOpen}
        aria-controls={filtersId}
      >
        <i className="bi bi-sliders me-1" aria-hidden="true"></i>
        Filtres
      </button>

      <div id={filtersId} className={`${styles.filters} ${isOpen ? "d-block" : "d-none d-lg-block"}`}>
        <section className={styles.filterPanel} aria-label="Filtres des produits">
          <div className={styles.filterHeader}>
            <h2 className={styles.filterTitle}>Filtres</h2>
            <Link href="/boutique" className="small fw-bold text-warning-emphasis">
              Réinitialiser
            </Link>
          </div>

          <div className={styles.filterGroup}>
            <h3>Catégories</h3>
            <div className={styles.categoryFilterList}>
              <Link
                href={buildCategoryHref()}
                className={styles.categoryFilterLink}
                aria-current={!selectedCategory ? "page" : undefined}
              >
                <span>Tous les rayons</span>
                {showCounts && <span className={styles.filterCount}>{totalProducts}</span>}
              </Link>
              {categories.filter(showCategory).map(categoryLink)}
              {otherCategories.length > 0 && (
                <details>
                  <summary>Rayons sans article ({otherCategories.length})</summary>
                  {otherCategories.map(categoryLink)}
                </details>
              )}
            </div>
          </div>

          <form action="/boutique" method="get">
            {query ? <input type="hidden" name="q" value={query} /> : null}
            {selectedCategory ? <input type="hidden" name="category" value={selectedCategory} /> : null}
            {sort ? <input type="hidden" name="sort" value={sort} /> : null}
            {view ? <input type="hidden" name="view" value={view} /> : null}

            {maxPriceLimit > minPriceLimit && (
              <div className={styles.filterGroup}>
                <h3>Budget</h3>
                <div className={styles.priceRangeBox}>
                  <div className={styles.rangeValues}>
                    <span>{formatPrice(minPriceLimit, "GNF")}</span>
                    <span>{formatPrice(Number(rangeValue), "GNF")}</span>
                  </div>
                  <input
                    type="range"
                    className="form-range"
                    min={minPriceLimit}
                    max={maxPriceLimit}
                    step={1}
                    name="maxPrice"
                    value={rangeValue}
                    onChange={(event) => setRangeValue(event.target.value)}
                    aria-label="Budget maximum"
                    aria-valuetext={formatPrice(Number(rangeValue), "GNF")}
                  />
                </div>
              </div>
            )}

            <div className={styles.filterGroup}>
              <h3>Disponibilité</h3>
              <div className={`form-check mb-2 ${styles.formCheck}`}>
                <input className="form-check-input" type="checkbox" name="stock" value="1" id="stock" defaultChecked={stockOnly} />
                <label className="form-check-label fw-semibold" htmlFor="stock">
                  En stock
                </label>
              </div>
            </div>

            <div className={styles.filterActions}>
              <button type="submit" className="btn btn-warning w-100 fw-semibold">
                Appliquer les filtres
              </button>
            </div>
          </form>

          {showSellerEntry && (
            <div className={styles.sellerMiniCard}>
              <h3 className="mf-card-heading">
                <i className={sellerCta.icon} aria-hidden="true"></i>
                <span>{hasSellerStatus ? "Votre espace vendeur" : "Vous vendez aussi ?"}</span>
              </h3>
              <p className={styles.filtersMeta}>
                {hasSellerStatus
                  ? "Suivez votre boutique, votre demande ou vos commandes."
                  : "Créez votre boutique et touchez les clients de Sangarédi."}
              </p>
              <Link href={sellerCta.href} className="btn btn-outline-dark btn-sm w-100 fw-semibold">
                {sellerCta.label}
              </Link>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
