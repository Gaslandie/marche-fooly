"use client";

import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { formatPrice } from "@/utils/formatPrice";
import styles from "@/styles/checkout.module.css";

export default function OrderSummary({ pickup }: { pickup: boolean }) {
  const { lines, subtotalDisplay, quote } = useCart();
  const fee = pickup ? 0 : quote?.deliveryFee ?? 0;
  const currency = lines[0]?.currency ?? "GNF";

  if (lines.length === 0) {
    return (
      <section className={styles.summaryCard} aria-label="Récapitulatif de commande">
        <h2 className="h5 fw-bold mb-3">Résumé de commande</h2>
        <p className="text-secondary small mb-3">
          Votre panier est vide. Ajoutez des produits pour pouvoir commander.
        </p>
        <Link href="/panier" className="btn btn-outline-dark w-100">
          <i className="bi bi-arrow-left me-1" aria-hidden="true"></i>
          Retour au panier
        </Link>
      </section>
    );
  }

  return (
    <section className={styles.summaryCard} aria-label="Récapitulatif de commande">
      <h2 className="h5 fw-bold mb-3">Résumé de commande</h2>

      <div className="mb-3">
        {lines.map((line) => (
          <div key={line.productId} className={styles.summaryItem}>
            <div className={styles.summaryItemIcon}>
              <i className={line.icon} aria-hidden="true"></i>
            </div>
            <div className="flex-grow-1">
              <div className={styles.summaryItemName}>{line.name}</div>
              <div className="text-secondary" style={{ fontSize: "0.78rem" }}>
                {line.vendor} · Qté {line.quantity}
              </div>
            </div>
            <div className={styles.summaryItemPrice}>
              {formatPrice(line.price * line.quantity, line.currency)}
            </div>
          </div>
        ))}
      </div>

      <div className={styles.summaryLine}>
        <span>Sous-total</span>
        <strong>{formatPrice(subtotalDisplay, currency)}</strong>
      </div>
      <div className={styles.summaryLine}>
        <span>{pickup ? "Retrait en boutique" : "Livraison"}</span>
        <strong>{quote ? formatPrice(fee, currency) : "—"}</strong>
      </div>
      <div className={styles.summaryTotal} aria-live="polite">
        <span className={styles.summaryTotalLabel}>Total à payer</span>
        <strong className={styles.summaryTotalValue}>
          {quote ? formatPrice(quote.subtotal + fee, currency) : "—"}
        </strong>
      </div>
      <p className="small text-secondary mt-3 mb-0">
        {pickup ? "Paiement au retrait, sans frais de livraison." :
          "Paiement à la livraison. Seul le tarif de livraison le plus élevé du panier est appliqué."}
      </p>
    </section>
  );
}
