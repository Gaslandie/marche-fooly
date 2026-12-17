import Pagination, { pageNumber, type ListProps } from "@/components/common/Pagination";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import ProductCard from "@/components/product/ProductCard";
import WishlistToolbar from "@/components/wishlist/WishlistToolbar";
import { getProducts } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { getMyFavorites } from "@/lib/favorites";
import styles from "@/styles/wishlist.module.css";
import catalogStyles from "@/styles/catalog.module.css";

export const metadata: Metadata = {
  title: "Mes favoris",
  description:
    "Retrouvez vos produits favoris sur Marché Fooly et ajoutez-les rapidement au panier pour acheter localement à Sangarédi.",
};

export const dynamic = "force-dynamic";

export default async function FavorisPage({ searchParams }: ListProps) {
  const page = pageNumber((await searchParams).page);
  const user = await getCurrentUser();
  if (!user) redirect("/mon-compte?retour=/favoris");

  const [favoritesResult, productSuggestions] = await Promise.all([
    getMyFavorites({ limit: 50, page }),
    getProducts({ limit: 8 }),
  ]);

  const wishlistProducts = favoritesResult?.items.map((item) => item.product) ?? [];
  const favoriteIds = new Set(wishlistProducts.map((product) => product.productId));
  const suggested = productSuggestions
    .filter((p) => !favoriteIds.has(p.productId))
    .slice(0, 4);

  const inStockCount = wishlistProducts.filter((p) => p.inStock).length;
  const unavailableCount = wishlistProducts.length - inStockCount;
  const vendorCount = new Set(wishlistProducts.map((p) => p.vendor)).size;
  const loadError = favoritesResult === null;

  return (
    <>
      {/* ── Hero ──────────────────────────────────────────────────── */}
      <section className={styles.wishlistHero}>
        <div className="container">
          <nav aria-label="Fil d'Ariane" className="mb-4">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link href="/" className={styles.breadcrumbLink}>
                  Accueil
                </Link>
              </li>
              <li
                className={`breadcrumb-item active ${styles.breadcrumbCurrent}`}
                aria-current="page"
              >
                Favoris
              </li>
            </ol>
          </nav>

          <div className="row align-items-center g-4 mf-page-heading">
            <div className="col-lg-8">
              <span className={catalogStyles.heroBadge}>
                <i className="bi bi-heart-fill" aria-hidden="true"></i>
                Produits sauvegardés
              </span>
              <h1 className={`${styles.wishlistTitle} mb-3`}>Mes favoris</h1>
              <p className="fs-5 text-secondary mb-0">
                Retrouvez rapidement les produits qui vous intéressent et ajoutez-les au
                panier quand vous êtes prêt à commander.
              </p>
            </div>
            <div className="col-lg-4 text-center">
              <Link href="/boutique" className="btn btn-outline-dark">
                <i className="bi bi-bag me-1" aria-hidden="true"></i>
                Découvrir plus de produits
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Wishlist content ──────────────────────────────────────── */}
      <section className={styles.wishlistPage}>
        <div className="container">
          <div className="row g-4 align-items-start">
            {/* Left column */}
            <div className="col-lg-9">
              {loadError ? (
                <div className="alert alert-warning" role="alert">
                  Impossible de charger vos favoris pour le moment.
                </div>
              ) : (
                <WishlistToolbar products={wishlistProducts} />
              )}
              <Pagination path="/favoris" pagination={favoritesResult?.pagination} />
            </div>

            {/* Right column – summary + tip */}
            <div className="col-lg-3">
              <section className={styles.wishlistSummary} aria-label="Récapitulatif des favoris">
                <h2 className="h4 fw-bold mb-3">Résumé favoris</h2>

                <div className={styles.summaryStat}>
                  <span>Total favoris</span>
                  <strong>{favoritesResult?.pagination.total ?? "—"}</strong>
                </div>
                <div className={styles.summaryStat}>
                  <span>En stock sur cette page</span>
                  <strong>{inStockCount}</strong>
                </div>
                <div className={styles.summaryStat}>
                  <span>Indisponibles sur cette page</span>
                  <strong>{unavailableCount}</strong>
                </div>
                <div className={styles.summaryStat}>
                  <span>Vendeurs sur cette page</span>
                  <strong>{vendorCount}</strong>
                </div>

                <Link href="/panier" className="btn btn-warning fw-bold w-100 mt-4">
                  Voir mon panier
                </Link>
                <Link href="/boutique" className="btn btn-outline-dark w-100 mt-2">
                  Ajouter d&apos;autres produits
                </Link>
              </section>

              {/* Tip card */}
              <div className={`${styles.tipCard} text-center`}>
                <span className="badge bg-warning text-dark rounded-pill mb-3 mf-heading-label">
                  Conseil FOOLY
                </span>
                <h2 className="h5 fw-bold">Les bons produits partent vite</h2>
                <p className="mb-3" style={{ color: "rgba(255,255,255,0.6)" }}>
                  Ajoutez vos favoris au panier pour ne pas perdre les meilleures offres locales.
                </p>
                <Link href="/panier" className="btn btn-light fw-bold">
                  Passer au panier
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Suggested products ────────────────────────────────────── */}
      <section className={styles.suggestSection}>
        <div className="container">
          <div className="mf-heading-group mb-4">
            <div>
              <span className={catalogStyles.eyebrow}>Suggestions</span>
              <h2 className={catalogStyles.sectionTitle}>Produits à découvrir</h2>
              <p className={catalogStyles.sectionDescription}>
                Complétez votre liste avec des articles populaires sur Marché Fooly.
              </p>
            </div>
            <Link href="/boutique" className="btn btn-outline-dark">
              Voir toute la boutique
            </Link>
          </div>

          <div className="row g-4">
            {suggested.map((p) => (
              <div key={p.productId} className="col-sm-6 col-lg-3">
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
