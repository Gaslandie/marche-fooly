import Link from "next/link";
import ProductBuyBox from "@/components/product/ProductBuyBox";
import ProductGallery from "@/components/product/ProductGallery";
import type { ProductItem } from "@/types/catalog";
import { formatPrice } from "@/utils/formatPrice";
import styles from "@/styles/product.module.css";

type Props = {
  product: ProductItem;
};

export default function ProductDetails({ product }: Props) {
  const categoryLabel = product.categoryName || product.categorySlug;
  const description =
    product.description.trim() ||
    product.shortDescription?.trim() ||
    "Aucune description détaillée n'a encore été fournie pour ce produit.";
  const pickupLocation = [
    product.pickupAddress?.city,
    product.pickupAddress?.region,
    product.pickupAddress?.country,
  ]
    .filter(Boolean)
    .join(", ");
  const deliveryLabel = product.isFreeDelivery
    ? "Gratuite"
    : product.deliveryFee > 0
      ? formatPrice(product.deliveryFee, product.currency)
      : "";

  const specs = [
    { label: "Catégorie", value: categoryLabel },
    { label: "Référence", value: `MF-${product.productId.toUpperCase()}` },
    { label: "Stock", value: `${product.stockQuantity} unité${product.stockQuantity > 1 ? "s" : ""}` },
    { label: "SKU", value: product.sku },
  ].filter(({ value }) => Boolean(value));

  const summary = product.shortDescription?.trim();

  return (
    <>
      <div className={styles.productLayout}>
        <ProductGallery
          images={product.images}
          productName={product.name}
          fallbackIcon={product.icon}
        />
        <div className={styles.productInfo}>
          <h1>{product.name}</h1>
          <div className={styles.meta}>
            <span>{product.vendor}</span>
            <strong className={product.inStock ? styles.inStock : "text-danger"}>
              {product.stockLabel}
            </strong>
            {product.badge && <span>{product.badge}</span>}
          </div>
          <div className={styles.productPrice}>{formatPrice(product.price, product.currency)}</div>
          {summary && summary !== product.name && <p className="mb-2">{summary}</p>}

          <dl className={styles.fulfillment}>
            {deliveryLabel && <div><dt>Livraison</dt><dd>{deliveryLabel}</dd></div>}
            <div><dt>Retrait</dt><dd>{pickupLocation || "Chez le vendeur"}</dd></div>
          </dl>

          <ProductBuyBox product={product} />
          <p className="text-secondary small mb-0">Paiement à la livraison ou au retrait.</p>
        </div>
      </div>

      <div className={styles.productDetails}>
        <div>
          {description !== summary && (
            <>
              <h2>Description</h2>
              <p className={styles.description}>{description}</p>
            </>
          )}
          <h2>Vendu par {product.vendor}</h2>
          <div className="d-flex flex-wrap gap-3">
            <Link href="/contact">Contacter Marché Fooly</Link>
            <Link href="/boutique">Voir tous les produits</Link>
          </div>
        </div>
        <div>
          <h2>Caractéristiques</h2>
          <dl className="mb-0">
            {specs.map(({ label, value }) => (
              <div key={label} className={styles.specRow}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </>
  );
}
