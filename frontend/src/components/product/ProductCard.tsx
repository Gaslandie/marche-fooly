import { productPath } from "@/lib/productPath";
import Link from "next/link";
import type { ReactNode } from "react";
import AddToCartButton from "@/components/cart/AddToCartButton";
import ProductImage from "@/components/product/ProductImage";
import styles from "@/styles/catalog.module.css";
import type { ProductItem, ProductViewMode } from "@/types/catalog";
import { formatPrice } from "@/utils/formatPrice";

type ProductCardProps = {
  product: ProductItem;
  view?: ProductViewMode;
  catalogIndex?: number;
  mediaAction?: ReactNode;
  headingLevel?: "h2" | "h3";
};

export default function ProductCard({ product, view = "grid", catalogIndex, mediaAction, headingLevel: Heading = "h3" }: ProductCardProps) {
  const image = product.coverThumbUrl || product.coverImageUrl;
  const list = view === "list";
  const eager = catalogIndex !== undefined && catalogIndex < (list ? 2 : 4);
  // Les premières images doivent être découvertes avant le calcul de la grille.
  const cardSizes = list
    ? "(max-width: 575px) 33vw, 240px"
    : "(max-width: 351px) calc(100vw - 26px), (max-width: 575px) calc(50vw - 18px), (max-width: 767px) 252px, (max-width: 1199px) 222px, (max-width: 1399px) 256px, 304px";

  return (
    <article className={`${styles.productCard} ${list ? styles.productCardList : ""}`}>
      <div className={styles.productMedia}>
        {mediaAction}
        {image ? (
          <ProductImage
            src={image}
            alt=""
            className={styles.productImage}
            deferUntilNear={catalogIndex !== undefined && catalogIndex >= 6}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={catalogIndex === 0 ? "high" : undefined}
            decoding="async"
            fill
            responsiveThumb={image !== product.coverImageUrl}
            sizes={eager ? cardSizes : `auto, ${cardSizes}`}
          />
        ) : (
          <i className={product.icon} aria-hidden="true" />
        )}
      </div>
      <div className={styles.productBody}>
        <Heading className={styles.productTitle}>
          <Link href={productPath(product.slug, product.productId)}>{product.name}</Link>
        </Heading>
        <div className={styles.productVendor}>{product.vendor}</div>
        <strong className={styles.productPrice}>{formatPrice(product.price, product.currency)}</strong>
        <div className={styles.productMeta}>
          <span className={product.inStock ? styles.available : styles.unavailable}>
            {product.stockLabel}
          </span>
          {product.badge && <span>{product.badge}</span>}
        </div>
        <div className={styles.productActions}>
          <AddToCartButton product={product} quantityControls />
        </div>
      </div>
    </article>
  );
}
