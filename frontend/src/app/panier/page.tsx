import type { Metadata } from "next";
import Link from "next/link";
import CartView from "@/components/cart/CartView";
import styles from "@/styles/cart.module.css";

export const metadata: Metadata = {
  title: "Panier",
  description:
    "Consultez votre panier Marché Fooly, ajustez vos quantités et finalisez vos achats auprès des vendeurs locaux de Sangarédi.",
};

export default function PanierPage() {
  return (
    <>
      {/* ── Hero (Server) ─────────────────────────────────────────── */}
      <section className={styles.cartHero}>
        <div className="container">
          <nav aria-label="Fil d'Ariane" className="mb-3">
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
              <li
                className={`breadcrumb-item active ${styles.breadcrumbCurrent}`}
                aria-current="page"
              >
                Panier
              </li>
            </ol>
          </nav>

          <h1 className={styles.cartTitle}>Mon panier</h1>
        </div>
      </section>
      <CartView />
    </>
  );
}
