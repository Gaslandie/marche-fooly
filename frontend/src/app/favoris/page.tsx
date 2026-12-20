import Pagination, { pageNumber, type ListProps } from "@/components/common/Pagination";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import CartNotEmpty from "@/components/cart/CartNotEmpty";
import ProductCard from "@/components/product/ProductCard";
import WishlistToolbar from "@/components/wishlist/WishlistToolbar";
import { getProducts } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { getMyFavorites } from "@/lib/favorites";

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
    getProducts({ limit: 8 }).catch(() => []),
  ]);

  const wishlistProducts = favoritesResult?.items.map((item) => item.product) ?? [];
  const favoriteIds = new Set(wishlistProducts.map((product) => product.productId));
  const suggested = productSuggestions
    .filter((p) => !favoriteIds.has(p.productId))
    .slice(0, 4);

  const pagination = favoritesResult?.pagination;

  return (
    <section className="container py-4 py-lg-5">
      <div className="d-flex align-items-center flex-wrap gap-3 justify-content-between mb-4">
        <h1 className="h2 fw-bold mb-0">Mes favoris</h1>
        <CartNotEmpty><Link href="/panier" className="btn btn-outline-dark">Voir mon panier</Link></CartNotEmpty>
      </div>
      {!favoritesResult ? (
        <div className="alert alert-warning" role="alert">
          Impossible de charger vos favoris. <Link href="/favoris" className="alert-link">Réessayer</Link>
        </div>
      ) : (
        <>
          {wishlistProducts.length > 0 ? (
            <WishlistToolbar products={wishlistProducts} paginated={favoritesResult.pagination.totalPages > 1} />
          ) : (
            <div className="bg-light rounded-4 p-4 text-center">
              <h2 className="h4 fw-bold">{pagination?.total ? "Aucun favori sur cette page" : "Aucun favori pour le moment"}</h2>
              {pagination?.total ? <Link href="/favoris">Revenir à mes favoris</Link> : (
                <>
                  <p>Sélectionnez le cœur sur un produit pour le retrouver ici.</p>
                  <Link href="/boutique" className="btn btn-warning fw-bold">Explorer la boutique</Link>
                </>
              )}
            </div>
          )}
          <Pagination path="/favoris" pagination={pagination} />
          {suggested.length > 0 && (
            <details className="border-top mt-4 pt-3">
              <summary className="py-2 fw-semibold">Découvrir d’autres produits du catalogue</summary>
              <div className="row g-3 mt-1">
                {suggested.map((product) => (
                  <div key={product.productId} className="col-6 col-lg-3">
                    <ProductCard product={product} headingLevel="h2" />
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}
