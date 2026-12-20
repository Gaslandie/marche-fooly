/**
 * Route: app/mon-compte/page
 *
 * Rôle du fichier :
 *   Page « Mon compte ». Protégée côté serveur :
 *     - utilisateur NON connecté  -> affiche AuthTabs (connexion/inscription) ;
 *     - utilisateur connecté      -> affiche son tableau de bord réel.
 *
 * Sécurité :
 *   - L'état de connexion est déterminé côté serveur via getSellerNavigationState()
 *     (lecture du cookie httpOnly + validation backend). On ne fait
 *     jamais confiance au navigateur.
 *   - `dynamic = "force-dynamic"` : la page dépend du cookie de session,
 *     elle ne doit pas être pré-rendue / mise en cache.
 *
 * Limites connues :
 *   - Pas encore d'édition du profil ni de changement de mot de passe
 *     DEPUIS cette page (les boutons placeholder ont été retirés).
 *     Le mot de passe oublié est géré via /mot-de-passe-oublie.
 */

import type { Metadata } from "next";
import Link from "next/link";
import AuthTabs from "@/components/account/AuthTabs";
import AccountSidebar from "@/components/account/AccountSidebar";
import CartNotEmpty from "@/components/cart/CartNotEmpty";
import { getSellerNavigationState } from "@/lib/sellerNavigation";
import { getMyFavoriteCount } from "@/lib/favorites";
import { getMyOrderStats } from "@/lib/orders";
import { formatPrice } from "@/utils/formatPrice";
import styles from "@/styles/account.module.css";

export const metadata: Metadata = {
  title: "Mon compte",
  description:
    "Consultez vos informations, vos achats, vos favoris et vos notifications sur Marché Fooly.",
};

// La page dépend du cookie de session : rendu dynamique obligatoire.
export const dynamic = "force-dynamic";

export default async function MonComptePage() {
  // Vérification de session côté serveur (cookie httpOnly + backend).
  const { user, sellerStatus } = await getSellerNavigationState();
  let orderStats: Awaited<ReturnType<typeof getMyOrderStats>> = null;
  let favoriteCount: number | null = null;
  if (user) {
    [orderStats, favoriteCount] = await Promise.all([
      getMyOrderStats(),
      getMyFavoriteCount(),
    ]);
  }

  if (!user) {
    return (
      <section className="container pt-4 pb-5">
        <div className="row justify-content-center">
          <div className="col-lg-7">
            <h1 className="h3 fw-bold mb-3">Mon compte</h1>
            <AuthTabs />
            <CartNotEmpty>
              <div className="text-center mt-3">
                <Link href="/boutique" className="btn btn-outline-dark">Continuer mes achats</Link>
              </div>
            </CartNotEmpty>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.accountPage}>
      <div className="container">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <h1 className="h3 fw-bold text-start mb-0">Mon compte</h1>
          <CartNotEmpty>
            <Link href="/panier" className="btn btn-outline-dark">Voir mon panier</Link>
          </CartNotEmpty>
        </div>
        <div className="row g-4 align-items-start">
          {/* Left column – sidebar */}
          <div className="col-lg-3">
            <AccountSidebar user={user} sellerStatus={sellerStatus} />
          </div>

          {/* Right column – panels */}
          <div className="col-lg-9">
            {/* Profile info – real data */}
            <div className={styles.infoCard}>
              <h2 className={styles.infoCardTitle}>Informations personnelles</h2>
              {[
                { label: "Prénom", value: user.firstName },
                { label: "Nom", value: user.lastName },
                { label: "E-mail", value: user.email, verified: user.isEmailVerified },
                { label: "Téléphone", value: user.phone, verified: user.isPhoneVerified },
                {
                  label: "Ville",
                  value: user.address?.city || "Non renseignée",
                },
              ].map(({ label, value, verified }) => (
                <div key={label} className={styles.infoRow}>
                  <span className={styles.infoLabel}>{label}</span>
                  <span className={styles.infoValue}>
                    {value || "Non renseigné"}
                    {value && typeof verified === "boolean" && (
                      <small className="d-block text-secondary fw-normal">{verified ? "Vérifié" : "Non vérifié"}</small>
                    )}
                  </span>
                </div>
              ))}
            </div>

            {/* Quick stats réelles liées au compte connecté */}
            <div className="row g-3 mb-4">
              {[
                {
                  icon: "bi bi-bag-check",
                  value: orderStats?.totalOrders ?? "—",
                  label: "Mes achats",
                  color: "var(--mf-orange)",
                },
                {
                  icon: "bi bi-heart",
                  value: favoriteCount ?? "—",
                  label: "Favoris",
                  color: "var(--mf-green)",
                },
                {
                  icon: "bi bi-cash-stack",
                  value: orderStats ? formatPrice(orderStats.totalSpent, "GNF") : "—",
                  label: "Montant des achats terminés",
                  color: "var(--mf-blue)",
                },
              ].map(({ icon, value, label, color }) => (
                <div key={label} className="col-sm-4">
                  <div className="bg-white rounded-3 shadow-sm p-3 text-center">
                    <i className={`${icon} fs-2 mb-2`} style={{ color }} aria-hidden="true"></i>
                    <div className="fw-bold fs-5">{value}</div>
                    <div className="text-secondary small">{label}</div>
                  </div>
                </div>
              ))}
            </div>

            <Link href="/mot-de-passe-oublie" className="text-decoration-underline">
              Réinitialiser mon mot de passe par e-mail
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
