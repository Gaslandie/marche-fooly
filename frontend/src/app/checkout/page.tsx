/**
 * Route: app/checkout/page
 *
 * Rôle du fichier :
 *   Page de finalisation de commande. Protégée côté serveur :
 *     - utilisateur non connecté -> redirect("/mon-compte?retour=/checkout")
 *   Pré-charge l'utilisateur et le passe au `CheckoutForm` (Client) qui
 *   se charge de la logique métier (panier via useCart, soumission via
 *   /api/orders).
 *
 * Sécurité :
 *   - `getCurrentUser()` valide la session côté serveur.
 *   - `dynamic = "force-dynamic"` : la page dépend du cookie de session.
 *   - L'état du panier (panier vide -> notice + retour /panier) est géré
 *     côté client par CheckoutForm/OrderSummary (le panier vit en
 *     localStorage, invisible côté serveur).
 */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import CheckoutForm from "@/components/checkout/CheckoutForm";
import { getCurrentUser } from "@/lib/auth";
import styles from "@/styles/checkout.module.css";

export const metadata: Metadata = {
  title: "Finaliser ma commande",
  description:
    "Choisissez la livraison ou le retrait, vérifiez le total et confirmez votre commande.",
};

export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/mon-compte?retour=/checkout");
  }

  return (
    <section className={styles.checkoutPage}>
      <div className="container">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <h1 className="h3 fw-bold mb-0 text-start">Finaliser ma commande</h1>
          <Link href="/panier" className="btn btn-outline-dark">
            <i className="bi bi-arrow-left me-1" aria-hidden="true"></i>
            Retour au panier
          </Link>
        </div>
        <CheckoutForm user={user} />
      </div>
    </section>
  );
}
