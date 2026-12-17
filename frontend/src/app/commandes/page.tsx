import Pagination, { pageNumber, type ListProps } from "@/components/common/Pagination";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import OrdersHistory from "@/components/orders/OrdersHistory";
import { getCurrentUser } from "@/lib/auth";
import { getMyOrders, getMyOrderStats } from "@/lib/orders";
import { ORDER_STATUS_CLASS, ORDER_STATUS_LABEL } from "@/lib/orderStatus";
import { formatPrice } from "@/utils/formatPrice";
import styles from "@/styles/orders.module.css";
import catalogStyles from "@/styles/catalog.module.css";

export const metadata: Metadata = {
  title: "Mes commandes",
  description:
    "Suivez l'état de vos commandes sur Marché Fooly et retrouvez l'historique de vos achats locaux à Sangarédi.",
};

// La page dépend du cookie de session : rendu dynamique obligatoire.
export const dynamic = "force-dynamic";


export default async function CommandesPage({ searchParams }: ListProps) {
  const params = await searchParams;
  const page = pageNumber(params.page);
  const status = typeof params.status === "string" && Object.hasOwn(ORDER_STATUS_LABEL, params.status) ? params.status : "";
  const query = typeof params.q === "string" ? params.q.trim().toUpperCase() : "";
  const validQuery = /^[A-Z0-9-]{0,24}$/.test(query);
  // Protection serveur : les visiteurs non connectés sont redirigés.
  const user = await getCurrentUser();
  if (!user) {
    redirect("/mon-compte");
  }

  const [result, stats] = await Promise.all([
    validQuery ? getMyOrders({ limit: 50, page, status, q: query }) : null,
    getMyOrderStats(),
  ]);
  const loadError = result === null;
  const orders = result?.items ?? [];
  const deliveredCount = stats?.deliveredCount ?? "—";
  const inProgressCount = stats?.inProgressCount ?? "—";

  return (
    <>
      {/* ── Hero ──────────────────────────────────────────────────── */}
      <section className={styles.ordersHero}>
        <div className="container">
          <nav aria-label="Fil d'Ariane" className="mb-4">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link href="/" className={styles.breadcrumbLink}>
                  Accueil
                </Link>
              </li>
              <li className="breadcrumb-item">
                <Link href="/mon-compte" className={styles.breadcrumbLink}>
                  Mon compte
                </Link>
              </li>
              <li
                className={`breadcrumb-item active ${styles.breadcrumbCurrent}`}
                aria-current="page"
              >
                Commandes
              </li>
            </ol>
          </nav>

          <div className="row align-items-center g-4 mf-page-heading">
            <div className="col-lg-8">
              <span className={catalogStyles.heroBadge}>
                <i className="bi bi-bag" aria-hidden="true"></i>
                Historique d&apos;achats
              </span>
              <h1 className={`${styles.ordersTitle} mb-3`}>Mes commandes</h1>
              <p className="fs-5 mb-0" style={{ color: "rgba(255,255,255,0.75)" }}>
                Suivez l&apos;état de vos commandes et retrouvez vos achats passés auprès des vendeurs locaux.
              </p>
            </div>
            <div className="col-lg-4 text-center">
              <Link href="/boutique" className="btn btn-outline-light">
                <i className="bi bi-bag-plus me-1" aria-hidden="true"></i>
                Nouvelle commande
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Orders content ────────────────────────────────────────── */}
      <section className={styles.ordersPage}>
        <div className="container">
          <div className="row g-4 align-items-start">
            {/* Left column – order list */}
            <div className="col-lg-9">
              {loadError ? (
                <div className="bg-white rounded-3 shadow-sm p-5 text-center">
                  <i
                    className="bi bi-wifi-off d-block mb-3 text-warning"
                    style={{ fontSize: "2.5rem" }}
                    aria-hidden="true"
                  ></i>
                  <h2 className="h5 fw-bold">
                    {validQuery ? "Impossible de charger vos commandes" : "Référence invalide"}
                  </h2>
                  <p className="text-secondary mb-4">
                    {validQuery ? "Vérifiez votre connexion, puis réessayez." : "Utilisez les lettres, chiffres et tirets de votre référence."}
                  </p>
                  <Link href="/commandes" className="btn btn-dark">
                    <i className="bi bi-arrow-clockwise me-1" aria-hidden="true"></i>
                    Réessayer
                  </Link>
                </div>
              ) : (
                <OrdersHistory orders={orders} query={query} status={status} count={result.pagination.total} />
              )}
              <Pagination params={params} path="/commandes" pagination={result?.pagination} />
            </div>

            {/* Right column – stats */}
            <div className="col-lg-3">
              <div className={styles.statCard}>
                <span className={styles.statValue}>{result?.pagination.total ?? "—"}</span>
                <span className={styles.statLabel}>Commandes au total</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statValue}>{deliveredCount}</span>
                <span className={styles.statLabel}>Livrées</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statValue}>{inProgressCount}</span>
                <span className={styles.statLabel}>En cours</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statValue}>
                  {stats ? formatPrice(stats.totalSpent, "GNF") : "—"}
                </span>
                <span className={styles.statLabel}>Total livré</span>
              </div>

              {/* Légende des statuts */}
              <div className="bg-white rounded-3 shadow-sm p-3 mt-2">
                <p className="fw-bold mb-2" style={{ fontSize: "0.875rem" }}>
                  Légende des statuts
                </p>
                {Object.entries(ORDER_STATUS_LABEL).map(([key, label]) => (
                  <div key={key} className="d-flex align-items-center gap-2 mb-1">
                    <span
                      className={`badge bg-${ORDER_STATUS_CLASS[key]} rounded-pill`}
                      style={{ fontSize: "0.7rem" }}
                    >
                      {label}
                    </span>
                  </div>
                ))}
              </div>

              <Link href="/boutique" className="btn btn-warning fw-bold w-100 mt-3">
                <i className="bi bi-bag me-1" aria-hidden="true"></i>
                Acheter à nouveau
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
