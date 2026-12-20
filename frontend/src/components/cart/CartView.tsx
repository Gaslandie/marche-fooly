/**
 * Composant: CartView (Client Component)
 *
 * Rôle du fichier :
 *   Affichage interactif du panier sur la page /panier. Consomme
 *   `useCart()` pour lire les lignes, les modifier (quantité, retrait,
 *   vidage) et calculer le sous-total d'affichage. Gère deux états :
 *     - panier vide  -> grand encart « explorer la boutique » ;
 *     - panier rempli -> liste d'articles + carte récapitulative.
 *
 * Où il est utilisé :
 *   - app/panier/page.tsx (le titre et le fil d’Ariane restent côté serveur).
 *
 * Règles métier / sécurité :
 *   - Le sous-total affiché est PUREMENT INDICATIF. Le backend
 *     recalculera le total à la création de commande (POST /api/orders).
 *   - Le bouton « Finaliser ma commande » mène vers /checkout (l'ancien
 *     lien pointait par erreur vers /boutique).
 *
 * Note pour GitHub Copilot :
 *   - Lors du tout premier rendu (SSR + 1re hydratation), `lines` est
 *     vide (snapshot serveur de CartProvider). Après l'hydratation
 *     locale via useSyncExternalStore, les lignes réelles apparaissent.
 *     Bref flash possible « panier vide » -> « panier rempli » au reload
 *     — acceptable pour le MVP, à raffiner plus tard via un indicateur
 *     d'hydratation dédié si nécessaire.
 */

"use client";

import Link from "next/link";
import BasketStatus from "./BasketStatus";
import CartItem from "@/components/cart/CartItem";
import { useCart } from "@/components/cart/CartProvider";
import { formatPrice } from "@/utils/formatPrice";
import styles from "@/styles/cart.module.css";

export default function CartView() {
  const { lines, totalQuantity, subtotalDisplay, clearCart, quote, problem, reference } = useCart();
  const currency = lines[0]?.currency ?? "GNF";
  const hasItems = lines.length > 0;

  if (!hasItems) {
    return (
      <section className={styles.cartPage}>
        <div className="container">
          <div className={styles.emptyCartBox}>
            <div className={styles.emptyCartIcon}>
              <i className="bi bi-bag" aria-hidden="true"></i>
            </div>
            <h2 className="h4 fw-bold">Votre panier est vide</h2>
            <p className="text-secondary mb-3">
              Choisissez un article dans la boutique pour commencer.
            </p>
            <div className="d-flex flex-wrap justify-content-center gap-2">
              <Link href="/boutique" className="btn btn-warning fw-bold">
                <i className="bi bi-bag me-1" aria-hidden="true"></i>
                Voir la boutique
              </Link>
              <Link href="/categories" className="btn btn-outline-dark">
                Explorer les catégories
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.cartPage}>
      <div className="container">
        <div className="row g-4 align-items-start">
          {/* Colonne gauche : liste des articles */}
          <div className="col-lg-8">
            <div className={styles.cartCard}>
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <h2 className="h5 fw-bold mb-0">
                  {totalQuantity} article{totalQuantity > 1 ? "s" : ""}
                </h2>
                <button
                  type="button"
                  className="btn btn-link px-0 text-decoration-none fw-semibold"
                  style={{ color: "var(--mf-orange-text)" }}
                  onClick={() => clearCart()}
                >
                  <i className="bi bi-trash me-1" aria-hidden="true"></i>
                  Vider le panier
                </button>
              </div>

              <p className="small text-secondary mb-0">Une seule boutique par commande.</p>
              {lines.map((line) => (
                <CartItem key={line.productId} line={line} />
              ))}
            </div>
          </div>

          {/* Colonne droite : récapitulatif */}
          <div className="col-lg-4">
            <section className={styles.summaryCard} aria-label="Récapitulatif du panier">
              <h2 className="h4 fw-bold mb-3">Résumé de la commande</h2>

              <div className={styles.summaryLine}>
                <span>Sous-total</span>
                <strong>{quote ? formatPrice(subtotalDisplay, currency) : "—"}</strong>
              </div>
              <div className={styles.summaryLine}>
                <span>Frais de livraison</span>
                <strong>{quote ? formatPrice(quote.deliveryFee, currency) : "—"}</strong>
              </div>
              {lines.length > 1 && quote && quote.deliveryFee > 0 && (
                <p className="small text-secondary mb-2">Seuls les frais de livraison les plus élevés sont appliqués.</p>
              )}
              <div className={styles.summaryTotal}>
                <span>Total au retrait</span>
                <strong>{quote ? formatPrice(quote.subtotal, currency) : "—"}</strong>
              </div>

              <div className={styles.summaryTotal}>
                <span>Total avec livraison</span>
                <strong>
                  {quote ? formatPrice(quote.subtotal + quote.deliveryFee, currency) : "—"}
                </strong>
              </div>

              <p className="text-secondary small mt-2 mb-0">
                Vous choisirez le mode de réception avant de confirmer la commande. Paiement à la réception.
              </p>
              <BasketStatus />
              {quote && !problem && !reference && <Link href="/checkout" className="btn btn-warning fw-bold w-100 mt-3">
                Finaliser ma commande{" "}
                <i className="bi bi-arrow-right ms-1" aria-hidden="true"></i>
              </Link>}

              <Link href="/boutique" className="btn btn-outline-dark w-100 mt-2">
                Continuer mes achats
              </Link>

              <Link href="/categories" className={styles.categoriesLink}>
                Explorer les catégories
              </Link>
            </section>
          </div>
        </div>
      </div>
    </section>
  );
}
