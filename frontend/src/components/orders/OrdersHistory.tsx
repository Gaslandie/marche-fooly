import Link from "next/link";
import OrderCard from "@/components/orders/OrderCard";
import OrdersToolbar from "@/components/orders/OrdersToolbar";
import type { PublicOrder } from "@/lib/orders";

type Props = {
  orders: PublicOrder[];
  query: string;
  status: string;
  count: number;
};

export default function OrdersHistory({ orders, query, status, count }: Props) {
  if (orders.length === 0 && !status && !query && !count) {
    return (
      <div className="bg-white rounded-3 shadow-sm p-5 text-center">
        <i
          className="bi bi-bag-x d-block mb-3"
          style={{ fontSize: "2.5rem", color: "var(--mf-orange)" }}
          aria-hidden="true"
        ></i>
        <h2 className="h4 fw-bold">Aucune commande pour le moment</h2>
        <p className="text-secondary mb-4">
          Vous n&apos;avez pas encore passé de commande. Découvrez les
          produits des vendeurs locaux de Sangarédi.
        </p>
        <Link href="/boutique" className="btn btn-warning fw-bold">
          <i className="bi bi-bag me-1" aria-hidden="true"></i>
          Voir la boutique
        </Link>
      </div>
    );
  }

  return (
    <>
      <OrdersToolbar key={query + ":" + status} count={count} query={query} status={status} />
      {orders.length === 0 ? (
        <div className="bg-white rounded-3 shadow-sm p-5 text-center">
          <i
            className="bi bi-search d-block mb-3"
            style={{ fontSize: "2.5rem", color: "var(--mf-orange)" }}
            aria-hidden="true"
          ></i>
          <h2 className="h5 fw-bold">Aucune commande ne correspond</h2>
          <p className="text-secondary mb-4">
            Ajustez votre recherche ou le filtre de statut.
          </p>
          <Link href="/commandes" className="btn btn-outline-dark">Réinitialiser les filtres</Link>
        </div>
      ) : (
        orders.map((order) => (
          <OrderCard key={order.reference} order={order} />
        ))
      )}
    </>
  );
}
