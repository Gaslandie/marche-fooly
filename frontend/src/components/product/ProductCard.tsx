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
  mediaAction?: ReactNode;
  headingLevel?: "h2" | "h3";
};

export default function ProductCard({ product, view = "grid", mediaAction, headingLevel: Heading = "h3" }: ProductCardProps) {
  const image = product.coverThumbUrl || product.coverImageUrl;
  const list = view === "list";

  return (
    <article className={`${styles.productCard} ${list ? styles.productCardList : ""}`}>
      <div className={styles.productMedia}>
        {mediaAction}
        {image ? (
          <ProductImage
            src={image}
            alt=""
            className={styles.productImage}
            loading="lazy"
            decoding="async"
            fill
            responsiveThumb={Boolean(product.coverThumbUrl)}
            sizes={list
              ? "auto, (max-width: 575px) 33vw, 240px"
              : "auto, (max-width: 351px) 100vw, (max-width: 575px) calc(50vw - 18px), (max-width: 1199px) 300px, 420px"}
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
