import Image from "next/image";
import Link from "next/link";
import ProductCard from "@/components/product/ProductCard";
import { siteConfig } from "@/config/site";
import { getSellerCta, hasSellerProfileStatus } from "@/lib/sellerCta";
import type { SellerCtaStatus } from "@/lib/sellerCta";
import type { CategoryItem, ProductItem } from "@/types/catalog";
import styles from "@/app/page.module.css";
import catalog from "@/styles/catalog.module.css";

type HomePageProps = {
  sellerStatus: SellerCtaStatus;
  showSellerEntry: boolean;
  categories: CategoryItem[];
  products: ProductItem[];
};

export default function HomePage({
  sellerStatus,
  showSellerEntry,
  categories,
  products,
}: HomePageProps) {
  const seller = getSellerCta(sellerStatus);
  const hasSeller = hasSellerProfileStatus(sellerStatus);
  const count = categories.reduce((n, category) => n + category.productCount, 0);

  return (
    <div className={`container ${styles.page}`}>
      <section className={styles.intro}>
        <div className={styles.visual}>
          <Image
            src="/images/banners/home-hero-marketplace-complete.jpg"
            alt="Commerçante de Marché Fooly devant son étal"
            fill
            loading="eager"
            fetchPriority="high"
            sizes="(max-width: 575px) calc(100vw - 24px), (max-width: 767px) 516px, 50vw"
          />
        </div>
        <div>
          <h1>Le marché de Sangarédi</h1>
          <p>Livraison ou retrait chez le vendeur</p>
          <div className={styles.actions}>
            <Link href="/boutique" className="btn btn-warning">Voir la boutique</Link>
            {showSellerEntry && <Link href={seller.href}>{seller.label}</Link>}
          </div>
        </div>
      </section>

      <section aria-labelledby="home-products">
        <div className={styles.heading}>
          <h2 id="home-products">Produits locaux</h2>
          <Link href="/categories">Tous les rayons <i className="bi bi-chevron-right" aria-hidden="true" /></Link>
        </div>
        {products.length > 0 ? (
          <div className={catalog.productGrid}>
            {products.map((product) => (
              <ProductCard key={product.productId} product={product} />
            ))}
          </div>
        ) : (
          <p className="text-secondary">Aucun article disponible pour le moment.</p>
        )}
        {count > products.length && (
          <div className="text-center mt-4">
            <Link href="/boutique" className="btn btn-outline-dark">Voir les {count} produits</Link>
          </div>
        )}
      </section>

      {showSellerEntry && (
        <section className={styles.seller}>
          <div>
            <h2>{hasSeller ? "Votre boutique" : "Vendre sur Marché Fooly"}</h2>
            <p className="mb-0">{hasSeller
              ? "Retrouvez vos demandes, vos articles et vos commandes."
              : "Créez un compte et demandez votre boutique. Après validation, publiez vos produits et recevez vos commandes."}</p>
          </div>
          <Link href={seller.href} className="btn btn-outline-dark">{seller.label}</Link>
        </section>
      )}
      <div className={styles.help}>
        <span><i className="bi bi-bag-check me-2" aria-hidden="true" />Paiement à la livraison ou au retrait</span>
        <Link href="/aide">Centre d’aide</Link>
        <a href={siteConfig.whatsappHref} target="_blank" rel="noopener noreferrer">
          <i className="bi bi-whatsapp me-2" aria-hidden="true" />WhatsApp
        </a>
      </div>
    </div>
  );
}
