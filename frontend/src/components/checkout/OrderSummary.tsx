"use client";

import { useCart } from "@/components/cart/CartProvider";
import { formatPrice } from "@/utils/formatPrice";
import styles from "@/styles/checkout.module.css";

export default function OrderSummary({ pickup, choosing }: { pickup: boolean; choosing: boolean }) {
  const { lines, quote } = useCart();
  const fee = pickup ? 0 : quote?.deliveryFee ?? 0;
  const currency = lines[0]?.currency ?? "GNF";

  if (!lines.length) return null;

  return (
    <section className={styles.summaryCard} aria-label="Récapitulatif de commande">
      <h2 className="h5 fw-bold mb-3">Résumé de la commande</h2>

      <div className="mb-3">
        {lines.map((line) => (
          <div key={line.productId} className={styles.summaryItem}>
            <div className={styles.summaryItemIcon}>
              <i className={line.icon} aria-hidden="true"></i>
            </div>
            <div className="flex-grow-1">
              <div className={styles.summaryItemName}>{line.name}</div>
              <div className="text-secondary" style={{ fontSize: "0.78rem" }}>
                {line.vendor} · Quantité {line.quantity}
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
        <strong>{quote ? formatPrice(quote.subtotal, currency) : "—"}</strong>
      </div>
      <div className={styles.summaryLine}>
        <span>{pickup ? "Retrait en boutique" : "Frais de livraison"}</span>
        <strong>{quote ? formatPrice(fee, currency) : "—"}</strong>
      </div>
      {choosing && (
        <div className={styles.summaryTotal}>
          <span className={styles.summaryTotalLabel}>Total au retrait</span>
          <strong className={styles.summaryTotalValue}>{quote ? formatPrice(quote.subtotal, currency) : "—"}</strong>
        </div>
      )}
      <div className={styles.summaryTotal} aria-live="polite">
        <span className={styles.summaryTotalLabel}>{pickup ? "Total au retrait" : "Total avec livraison"}</span>
        <strong className={styles.summaryTotalValue}>
          {quote ? formatPrice(quote.subtotal + fee, currency) : "—"}
        </strong>
      </div>
      <p className="small text-secondary mt-3 mb-0">
        {choosing ? "Choisissez la livraison ou le retrait à l’étape suivante."
          : pickup ? "Paiement au retrait, sans frais de livraison." : "Paiement à la livraison."}
        {!pickup && lines.length > 1 && fee > 0 && " Seul le tarif de livraison le plus élevé est appliqué."}
      </p>
    </section>
  );
}
