/**
 * Route: app/commande/[reference]/page
 *
 * Rôle du fichier :
 *   Page de confirmation après création d'une commande. Affiche le récap
 *   serveur (référence, statut, items, total, mode de paiement, adresse,
 *   vendeur). Récupère la commande via lib/orders.ts qui appelle le
 *   backend avec le JWT lu dans le cookie httpOnly.
 *
 * Sécurité :
 *   - Protection serveur : sans utilisateur connecté -> redirect /mon-compte.
 *   - Si la commande est introuvable OU n'appartient pas à l'utilisateur,
 *     `getOrderByReference` renvoie null -> notFound() (404). On NE révèle
 *     PAS l'existence d'une commande qui ne nous appartient pas
 *     (alignement avec la stratégie backend 404-not-403).
 *   - `dynamic = "force-dynamic"` : dépend du cookie de session et de
 *     l'état serveur de la commande.
 *
 * Note pour GitHub Copilot :
 *   - Le `params` de Next 15+ est une Promise -> await obligatoire.
 *   - On affiche les libellés français pour `status`, `paymentMethod`,
 *     `fulfillmentMethod` (le backend stocke des codes).
 */

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import CancelOrderButton from "@/components/orders/CancelOrderButton";
import { getCurrentUser } from "@/lib/auth";
import { getOrderByReference } from "@/lib/orders";
import { orderStatusClass, orderStatusLabel } from "@/lib/orderStatus";
import { formatPrice } from "@/utils/formatPrice";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ reference: string }>;
};

export const metadata: Metadata = {
  title: "Détail de ma commande",
  description: "Récapitulatif de votre commande passée sur Marché Fooly.",
};

const PAYMENT_LABEL: Record<string, string> = {
  cash_on_delivery: "Paiement à la livraison",
  pay_on_pickup: "Paiement au retrait",
};

const FULFILLMENT_LABEL: Record<string, string> = {
  home_delivery: "Livraison à domicile",
  seller_pickup: "Retrait en boutique",
};

function getSellerName(seller: unknown): string {
  if (seller && typeof seller === "object" && "storeName" in seller) {
    return String((seller as { storeName: unknown }).storeName);
  }
  return "Vendeur Marché Fooly";
}

export default async function OrderConfirmationPage({ params }: PageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/mon-compte");

  const { reference } = await params;
  const order = await getOrderByReference(reference);
  if (!order) notFound();

  const isPickup = order.fulfillmentMethod === "seller_pickup";
  const statusLabel = orderStatusLabel(order.status, isPickup);
  const paymentLabel = PAYMENT_LABEL[order.paymentMethod] ?? order.paymentMethod;
  const fulfillmentLabel =
    FULFILLMENT_LABEL[order.fulfillmentMethod] ?? order.fulfillmentMethod;
  const sellerName = getSellerName(order.seller);

  return (
    <>
      <section className="container py-4">
        <nav aria-label="Fil d'Ariane" className="mb-4">
          <ol className="breadcrumb mb-0">
            <li className="breadcrumb-item">
              <Link href="/">Accueil</Link>
            </li>
            <li className="breadcrumb-item">
              <Link href="/commandes">Mes achats</Link>
            </li>
            <li className="breadcrumb-item active" aria-current="page">
              {order.reference}
            </li>
          </ol>
        </nav>

        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <h1 className="h3 fw-bold text-start text-break mb-0">Commande {order.reference}</h1>
          <span className={`badge rounded-pill fs-6 bg-${orderStatusClass(order.status)}`}>
            {statusLabel}
          </span>
        </div>
        {order.status === "pending" && (
          <p className="text-secondary">Votre commande est enregistrée. Le vendeur doit encore la confirmer.</p>
        )}

        {isPickup && (order.status === "confirmed" || order.status === "preparing") && (
          <p className="text-secondary">Attendez la mention « Prête à retirer » avant de vous déplacer.</p>
        )}
        {isPickup && order.status === "shipped" && (
          <p>
            Votre commande est disponible chez <strong>{sellerName}</strong>. Vous paierez sur place.
            {" "}<Link className="text-decoration-underline" href="/contact">Demander le lieu exact du retrait</Link>
          </p>
        )}
        {order.status === "cancelled" && (
          <div className="alert alert-danger" role="status">
            <h2 className="h6 fw-bold mb-2">
              <i className="bi bi-x-circle me-2" aria-hidden="true"></i>
              Annulation
              {order.cancelledBy === "seller"
                ? " par le vendeur"
                : order.cancelledBy === "customer"
                  ? " à votre demande"
                  : ""}
            </h2>
            {order.cancellationReason ? (
              <p className="mb-0">
                <strong>Motif&nbsp;:</strong> {order.cancellationReason}
              </p>
            ) : (
              <p className="mb-0">
                Aucun motif n’a été précisé. <Link className="text-decoration-underline" href="/contact">Contacter Marché Fooly</Link>
              </p>
            )}
          </div>
        )}

        <div className="row g-4">
          {/* Récap principal */}
          <div className="col-lg-8">
            <div className="bg-white rounded-3 shadow-sm p-4 mb-4">
              <h2 className="h5 fw-bold mb-3">Articles commandés</h2>

              {order.items.map((item, index) => (
                <div
                  key={`${item.productName}-${index}`}
                  className="d-flex flex-wrap justify-content-between gap-2 py-3 border-bottom text-break"
                >
                  <div>
                    <div className="fw-semibold">{item.productName}</div>
                    <div className="text-secondary small">
                      Quantité&nbsp;: {item.quantity}
                      {item.sku ? ` · Code produit ${item.sku}` : ""}
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="fw-bold">
                      {formatPrice(item.subtotal, order.currency)}
                    </div>
                    <div className="text-secondary small">
                      {formatPrice(item.unitPrice, order.currency)} / unité
                    </div>
                  </div>
                </div>
              ))}

              <div className="d-flex justify-content-between mt-3">
                <span>Sous-total</span>
                <span>{formatPrice(order.subtotalAmount, order.currency)}</span>
              </div>
              <div className="d-flex justify-content-between">
                <span>{isPickup ? "Retrait en boutique" : "Frais de livraison"}</span>
                <span>
                  {order.deliveryFee > 0
                    ? formatPrice(order.deliveryFee, order.currency)
                    : "Gratuit"}
                </span>
              </div>
              <div className="d-flex justify-content-between border-top pt-3 mt-3">
                <strong>{order.status === "cancelled" ? "Total annulé" : "Total"}</strong>
                <strong style={{ color: "var(--mf-orange-text)", fontSize: "1.25rem" }}>
                  {formatPrice(order.totalAmount, order.currency)}
                </strong>
              </div>
            </div>

            {order.notes && (
              <div className="bg-white rounded-3 shadow-sm p-4 mb-4">
                <h2 className="h6 fw-bold mb-2">Note pour le vendeur</h2>
                <p className="mb-0 text-secondary">{order.notes}</p>
              </div>
            )}
          </div>

          {/* Détails livraison / paiement */}
          <div className="col-lg-4">
            <div className="bg-white rounded-3 shadow-sm p-4 mb-4">
              <h2 className="h6 fw-bold mb-3">
                <i className="bi bi-shop me-2" aria-hidden="true"></i>
                Vendeur
              </h2>
              <p className="mb-0">{sellerName}</p>
            </div>

            <div className="bg-white rounded-3 shadow-sm p-4 mb-4">
              <h2 className="h6 fw-bold mb-3">
                <i className={isPickup ? "bi bi-shop me-2" : "bi bi-truck me-2"} aria-hidden="true"></i>
                Mode de réception
              </h2>
              <p className="mb-2">
                <strong>{fulfillmentLabel}</strong>
              </p>
              {!isPickup && order.shippingAddress.city && (
                <p className="text-secondary small mb-0">
                  {order.shippingAddress.street}
                  <br />
                  {order.shippingAddress.city}
                  {order.shippingAddress.region
                    ? `, ${order.shippingAddress.region}`
                    : ""}
                  <br />
                  {order.shippingAddress.country}
                  {order.shippingAddress.postalCode
                    ? ` · ${order.shippingAddress.postalCode}`
                    : ""}
                </p>
              )}
            </div>

            <div className="bg-white rounded-3 shadow-sm p-4 mb-4">
              <h2 className="h6 fw-bold mb-3">
                <i className="bi bi-credit-card me-2" aria-hidden="true"></i>
                Mode de paiement
              </h2>
              <p className="mb-0">{paymentLabel}</p>
            </div>

            <div className="bg-white rounded-3 shadow-sm p-4 mb-4">
              <h2 className="h6 fw-bold mb-3">
                <i className="bi bi-telephone me-2" aria-hidden="true"></i>
                Votre téléphone de contact
              </h2>
              <p className="mb-0">{order.customerPhone}</p>
            </div>

            <div className="d-grid gap-2">
              <Link href="/commandes" className="btn btn-warning fw-bold">
                Voir mes achats
              </Link>
              <Link href="/boutique" className="btn btn-outline-dark">
                Retour à la boutique
              </Link>
              {/* Annulation acheteur : masqué automatiquement dès que la
                  commande est livrée ou déjà annulée. */}
              <CancelOrderButton
                reference={order.reference}
                status={order.status}
                className="btn btn-outline-danger w-100"
              />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
