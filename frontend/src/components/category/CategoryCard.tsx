import Link from "next/link";
import styles from "@/styles/catalog.module.css";
import type { CategoryItem } from "@/types/catalog";

export default function CategoryCard({ category }: { category: CategoryItem }) {
  const count = category.productCount;
  return (
    <Link href={`/boutique?category=${encodeURIComponent(category.slug)}`} className={styles.categoryRow}>
      <i className={category.icon} aria-hidden="true" />
      <div>
        <h2>{category.name}</h2>
        {category.description && <p>{category.description}</p>}
        <span>{count === 0 ? "Aucun article pour le moment" : `${count} produit${count > 1 ? "s" : ""}`}</span>
      </div>
      <i className="bi bi-chevron-right" aria-hidden="true" />
    </Link>
  );
}
