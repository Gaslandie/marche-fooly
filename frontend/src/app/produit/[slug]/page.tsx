import { Suspense } from "react";
import { productPath } from "@/lib/productPath";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import ProductCard from "@/components/product/ProductCard";
import ProductDetails from "@/components/product/ProductDetails";
import { getProductBySlug, getProducts } from "@/lib/api";
import { publicMetadata } from "@/lib/seo";
import { siteConfig } from "@/config/site";
import StructuredData from "@/components/common/StructuredData";
import styles from "@/styles/product.module.css";
import catalogStyles from "@/styles/catalog.module.css";

type PageProps = {
  params: Promise<{ slug: string }>;
};

// Détail frais, listes publiques mises en cache séparément.
export const revalidate = 0;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  // fetch identique mémoïsé par Next : pas de second appel réseau ici.
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  return publicMetadata(
    productPath(product.slug, product.productId),
    product.name,
    `Achetez ${product.name} sur Marché Fooly, marketplace locale à Sangarédi. Vendeur : ${product.vendor}.`,
    product.coverImageUrl ? { url: product.coverImageUrl, alt: product.name } : undefined,
  );
}

export default async function ProduitPage({ params }: PageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const canonicalPath = productPath(product.slug, product.productId);
  if (canonicalPath !== "/produit/" + slug) redirect(canonicalPath);
  const categoryLabel = product.categoryName || product.categorySlug;
  const productUrl = siteConfig.url + canonicalPath;
  const breadcrumb = [
    { name: "Accueil", item: `${siteConfig.url}/` },
    { name: "Boutique", item: `${siteConfig.url}/boutique` },
    ...(product.categorySlug ? [{ name: categoryLabel, item: `${siteConfig.url}/boutique?category=${encodeURIComponent(product.categorySlug)}` }] : []),
    { name: product.name, item: productUrl },
  ];

  return (
    <>
      <StructuredData data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Product",
            "@id": `${productUrl}#product`,
            url: productUrl,
            name: product.name,
            description: product.description.trim() || product.shortDescription.trim() || undefined,
            image: product.coverImageUrl ? [new URL(product.coverImageUrl, siteConfig.url).href] : undefined,
            sku: product.sku || undefined,
            category: categoryLabel || undefined,
            offers: {
              "@type": "Offer",
              url: productUrl,
              price: product.price,
              priceCurrency: product.currency,
              availability: `https://schema.org/${product.inStock ? "InStock" : "OutOfStock"}`,
              seller: product.sellerSlug ? { "@type": "Organization", name: product.vendor } : undefined,
            },
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: breadcrumb.map((entry, index) => ({ "@type": "ListItem", position: index + 1, ...entry })),
          },
        ],
      }} />
      {/* ── Breadcrumb hero ───────────────────────────────────────── */}
      <section className={styles.pageHero}>
        <div className="container">
          <nav aria-label="Fil d'Ariane">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link href="/" className={styles.breadcrumbLink}>
                  Accueil
                </Link>
              </li>
              <li className="breadcrumb-item">
                <Link href="/boutique" className={styles.breadcrumbLink}>
                  Boutique
                </Link>
              </li>
              {categoryLabel && (
                <li className="breadcrumb-item">
                  <Link
                    href={`/boutique?category=${product.categorySlug}`}
                    className={styles.breadcrumbLink}
                  >
                    {categoryLabel}
                  </Link>
                </li>
              )}
              <li
                className={`breadcrumb-item active ${styles.breadcrumbCurrent}`}
                aria-current="page"
              >
                {product.name}
              </li>
            </ol>
          </nav>
        </div>
      </section>

      {/* ── Product detail ────────────────────────────────────────── */}
      <section className={styles.detailWrap}>
        <div className="container">
          <ProductDetails product={product} />
        </div>
      </section>

      {product.categorySlug && (
        <Suspense fallback={null}>
          <SimilarProducts category={product.categorySlug} currentId={product.productId} />
        </Suspense>
      )}
    </>
  );
}

// Une panne du catalogue secondaire ne doit pas cacher le prix ni l’achat.
async function SimilarProducts({ category, currentId }: { category: string; currentId: string }) {
  const products = await getProducts({ category, limit: 8 }, AbortSignal.timeout(3500))
    .catch(() => []);
  const similar = products.filter((item) => item.productId !== currentId).slice(0, 4);
  if (!similar.length) return null;

  return (
    <section className={styles.similarSection}>
      <div className="container">
        <div className={catalogStyles.shopHeading}>
          <h2>Produits similaires</h2>
          <Link href="/boutique">Voir la boutique</Link>
        </div>
        <div className={catalogStyles.productGrid}>
          {similar.map((item) => (
            <ProductCard key={item.productId} product={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
