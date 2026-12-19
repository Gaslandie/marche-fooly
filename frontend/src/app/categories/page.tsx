import type { Metadata } from "next";
import Link from "next/link";
import CategoryCard from "@/components/category/CategoryCard";
import { getCategories } from "@/lib/api";
import { getSellerCta } from "@/lib/sellerCta";
import { getSellerNavigationState } from "@/lib/sellerNavigation";
import { publicMetadata } from "@/lib/seo";
import styles from "@/styles/catalog.module.css";

// Rendu par visiteur ; le catalogue public garde son cache de 60 secondes.
export const revalidate = 0;

export const metadata: Metadata = publicMetadata(
  "/categories",
  "Catégories",
  "Explorez les catégories de Marché Fooly : alimentation, téléphones, mode, maison, automobile et autres produits disponibles à Sangarédi.",
);

export default async function CategoriesPage() {
  // Données réelles : API backend (GET /api/categories), déjà triées côté
  // serveur par sortOrder. Pendant le chargement -> app/categories/loading.tsx.
  // En cas d'échec réseau/serveur -> app/categories/error.tsx.
  const [categories, sellerNavigation] = await Promise.all([
    getCategories(),
    getSellerNavigationState(),
  ]);
  const sellerCta = getSellerCta(sellerNavigation.sellerStatus, {
    defaultLabel: "Créer ma boutique",
  });

  const available = categories.filter((category) => category.productCount > 0);
  const empty = categories.filter((category) => category.productCount === 0);

  return (
    <section className={`container ${styles.shopLayout}`}>
      <div className={styles.shopHeading}>
        <h1>Catégories <span>{categories.length} rayon{categories.length === 1 ? "" : "s"}</span></h1>
        <Link href="/boutique">Voir la boutique</Link>
      </div>
      {available.length > 0 ? (
        <div className={styles.categories}>
          {available.map((category) => <CategoryCard key={category.slug} category={category} />)}
        </div>
      ) : (
        <p>Aucun article disponible pour le moment.</p>
      )}
      {empty.length > 0 && (
        <details className={styles.otherCategories}>
          <summary>Rayons sans article pour le moment ({empty.length})</summary>
          <div className={styles.categories}>
            {empty.map((category) => <CategoryCard key={category.slug} category={category} />)}
          </div>
        </details>
      )}
      <div className={styles.categoryHelp}>
        {sellerNavigation.showSellerEntry && (
          <Link href={sellerCta.href} className="btn btn-outline-dark">{sellerCta.label}</Link>
        )}
        <Link href="/contact">Nous contacter</Link>
      </div>
    </section>
  );
}
