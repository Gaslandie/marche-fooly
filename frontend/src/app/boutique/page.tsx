import Pagination, { pageNumber } from "@/components/common/Pagination";
import type { Metadata } from "next";
import Link from "next/link";
import ProductCard from "@/components/product/ProductCard";
import ProductFilters from "@/components/product/ProductFilters";
import ProductSort from "@/components/product/ProductSort";
import { getCategories, getPublicProductsPage, toProductItem } from "@/lib/api";
import { getSellerNavigationState } from "@/lib/sellerNavigation";
import { publicMetadata } from "@/lib/seo";
import styles from "@/styles/catalog.module.css";
import type { ProductSortKey, ProductViewMode } from "@/types/catalog";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

// Rendu par visiteur ; le catalogue public garde son cache de 60 secondes.
export const revalidate = 0;

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = (await searchParams) ?? {};
  const page = pageNumber(params.page);
  const tail = page > 1 ? `page=${page}` : "";
  const metadata = publicMetadata(
    tail ? "/boutique?" + tail : "/boutique",
    "Boutique",
    "Découvrez les produits disponibles sur Marché Fooly : téléphones, électroménager, mode, maison, accessoires et bonnes affaires à Sangarédi.",
  );
  // Une recherche ou un filtre personnel ne crée pas une page Google supplémentaire.
  if (readParam(params.q)?.trim() || params.maxPrice || params.stock) {
    return { ...metadata, alternates: { canonical: null }, robots: { index: false, follow: true } };
  }
  const categorySlug = readParam(params.category);
  if (!categorySlug) return metadata;
  const category = (await getCategories()).find((item) => item.slug === categorySlug);
  if (!category) return { ...metadata, robots: { index: false, follow: true } };
  const categoryMetadata = publicMetadata(
    `/boutique?category=${encodeURIComponent(category.slug)}${tail ? "&" + tail : ""}`,
    `${category.name} à Sangarédi`,
    `Découvrez les produits de la catégorie ${category.name} sur Marché Fooly. Achetez auprès des vendeurs locaux à Sangarédi, Guinée.`,
  );
  return category.productCount > 0
    ? categoryMetadata
    : { ...categoryMetadata, robots: { index: false, follow: true } };
}

function readParam(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

function normalizeSort(value?: string): ProductSortKey {
  const allowed: ProductSortKey[] = ["recommended", "price-asc", "price-desc"];
  return allowed.includes(value as ProductSortKey) ? (value as ProductSortKey) : "recommended";
}

function normalizeView(value?: string): ProductViewMode {
  return value === "list" ? "list" : "grid";
}

export default async function BoutiquePage({ searchParams }: PageProps) {
  const params = (await searchParams) ?? {};
  const category = readParam(params.category);
  const query = readParam(params.q)?.trim().slice(0, 100) ?? "";
  const stockOnly = readParam(params.stock) === "1";
  const sort = normalizeSort(readParam(params.sort));
  const view = normalizeView(readParam(params.view));

  // Produits réels : API backend (GET /api/products). Seuls les filtres
  // réellement supportés par l'API sont envoyés côté serveur.
  const page = pageNumber(params.page);
  const requested = Number(readParam(params.maxPrice));
  const validMax = Number.isSafeInteger(requested) && requested >= 0 ? requested : undefined;
  const [data, apiCategories, sellerNavigation] = await Promise.all([
    getPublicProductsPage({
      category, q: query, limit: 24, page, sort, bounds: 1,
      maxPrice: validMax, stock: stockOnly ? 1 : undefined,
    }),
    getCategories(),
    getSellerNavigationState(),
  ]);
  const priceLimits = data.priceLimits ?? { min: 0, max: 0 };
  const maxPrice = Math.min(validMax ?? priceLimits.max, priceLimits.max);
  const filteredProducts = data.items.map(toProductItem);
  const totalPublicProducts = apiCategories.reduce(
    (total, item) => total + item.productCount,
    0,
  );
  const categoryLabel =
    apiCategories.find((item) => item.slug === category)?.name ??
    "";
  const count = data.pagination.total;
  const matchingCategory = query && apiCategories.find(
    (item) => item.productCount > 0 && item.name.localeCompare(query, "fr", { sensitivity: "base" }) === 0,
  );

  return (
    <section className={`container ${styles.shopLayout}`}>
      <div className={styles.shopHeading}>
        <h1>
          {query ? (
            <>{count} résultat{count === 1 ? "" : "s"} pour « {query} »{categoryLabel && ` · ${categoryLabel}`}</>
          ) : (
            <>{categoryLabel || "Boutique"} <span>{count} produit{count === 1 ? "" : "s"}</span></>
          )}
        </h1>
        <Link href="/categories">Tous les rayons</Link>
      </div>

      <div className={styles.shopContent}>
        <ProductFilters
          key={[category, query, stockOnly, maxPrice].join(":")}
          categories={apiCategories}
          totalProducts={totalPublicProducts}
          selectedCategory={category}
          query={query}
          maxPrice={maxPrice}
          maxPriceLimit={priceLimits.max}
          minPriceLimit={priceLimits.min}
          stockOnly={stockOnly}
          sort={sort}
          view={view}
          sellerStatus={sellerNavigation.sellerStatus}
          showSellerEntry={sellerNavigation.showSellerEntry}
        />
        <ProductSort sort={sort} view={view} />

        <div className={styles.results}>
          {filteredProducts.length > 0 ? (
            <div className={view === "list" ? styles.productList : styles.productGrid}>
              {filteredProducts.map((product) => (
                <ProductCard key={product.productId} product={product} view={view} headingLevel="h2" />
              ))}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <h2>Aucun produit trouvé</h2>
              {matchingCategory ? (
                <>
                  <p>Ce nom correspond à un rayon. Vous pouvez consulter tous ses produits.</p>
                  <Link className="btn btn-warning" href={`/boutique?category=${encodeURIComponent(matchingCategory.slug)}`}>
                    Voir le rayon {matchingCategory.name}
                  </Link>
                </>
              ) : (
                <p>{categoryLabel && !query && !stockOnly && validMax === undefined
                  ? "Ce rayon ne contient aucun article pour le moment."
                  : "Essayez un autre mot ou modifiez les filtres."}</p>
              )}
              <Link href="/boutique" className="btn btn-outline-dark">Voir toute la boutique</Link>
            </div>
          )}
          <Pagination pagination={data.pagination} path="/boutique" params={params} />
        </div>
      </div>
    </section>
  );
}
