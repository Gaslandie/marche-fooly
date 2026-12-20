import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SellerForm from "@/components/seller/SellerForm";
import AccordionFaq from "@/components/common/AccordionFaq";
import { getCurrentUser } from "@/lib/auth";
import { hasBackOfficeAccess } from "@/lib/admin";
import { getMySellerProfile } from "@/lib/seller";
import { publicMetadata } from "@/lib/seo";
import styles from "@/styles/seller.module.css";

export const metadata: Metadata = publicMetadata(
  "/devenir-vendeur",
  "Devenir vendeur",
  "Créez votre boutique sur Marché Fooly et vendez vos produits à Sangarédi. Une marketplace locale pour commerçants et vendeurs indépendants.",
);

export const revalidate = 0;

const FAQ_ITEMS = [
  {
    question: "Quels vendeurs peuvent rejoindre Marché Fooly ?",
    answer:
      "Commerçants locaux, vendeurs indépendants, boutiques physiques, particuliers et petites entreprises de Sangarédi ou des villes voisines.",
  },
  {
    question: "Comment les clients passent-ils commande ?",
    answer:
      "Les clients choisissent leurs produits, les ajoutent au panier et confirment leur commande. Vous retrouvez les commandes dans votre espace vendeur pour préparer la livraison ou le retrait.",
  },
  {
    question: "Comment les clients paient-ils ?",
    answer:
      "Les clients paient à la livraison ou lors du retrait auprès du vendeur. Le paiement en ligne n’est pas disponible.",
  },
];

export default async function DevenirVendeurPage() {
  const [user, sellerProfile] = await Promise.all([
    getCurrentUser(),
    getMySellerProfile(),
  ]);
  const isBackOfficeUser = user ? hasBackOfficeAccess(user.role) : false;
  const sellerStatus = isBackOfficeUser ? null : sellerProfile?.status ?? null;
  const statusText = {
    approved: "Votre boutique est approuvée. Vous pouvez gérer vos produits et vos commandes.",
    pending: "Votre demande est en cours d’examen. Vous pourrez publier vos produits une fois la boutique approuvée.",
    rejected: "Votre demande a été refusée. Contactez l’équipe pour connaître les démarches possibles.",
    suspended: "Votre boutique est suspendue. Contactez l’équipe pour en connaître la raison.",
  };

  return (
    <div className={`container py-4 py-lg-5 ${styles.application}`}>
      {isBackOfficeUser ? (
        <section id="formulaire-vendeur">
          <h1 className="h2 fw-bold">Compte de gestion</h1>
          <p>Pour ouvrir une boutique, utilisez un compte client distinct de votre compte de gestion.</p>
          <Link className="btn btn-dark" href="/admin">Retour à l’administration</Link>
        </section>
      ) : sellerProfile && sellerStatus ? (
        <section id="formulaire-vendeur">
          <h1 className="h2 fw-bold text-break">{sellerProfile.storeName}</h1>
          <p>{statusText[sellerStatus]}</p>
          <Link href="/vendeur" className="btn btn-warning fw-bold">
            {sellerStatus === "approved" ? "Ouvrir mon espace vendeur" : "Consulter le statut de ma boutique"}
          </Link>
        </section>
      ) : (
        <>
          <div className="row g-4 align-items-center mb-4">
            <div className={user ? "col-12" : "col-md-7"}>
              <h1 className="h2 fw-bold mb-3">Devenir vendeur</h1>
              <p className="mb-0">
                {user ? "Présentez votre boutique ci-dessous." : "Connectez-vous ou créez un compte pour présenter votre boutique."}
                {" "}L’équipe FOOLY examinera votre demande. Après validation, vous pourrez publier vos produits et recevoir des commandes.
              </p>
              {!user && (
                <Link id="formulaire-vendeur" href="/mon-compte?retour=/devenir-vendeur" className="btn btn-warning fw-bold mt-3">
                  Se connecter ou créer un compte
                </Link>
              )}
            </div>
            {!user && (
              <div className="col-md-5">
                <Image src="/images/banners/seller-hero.jpg" width={480} height={300}
                  className={styles.photo} alt="" sizes="(max-width: 767px) 100vw, 360px" />
              </div>
            )}
          </div>
          {user && <SellerForm user={user} />}
          <section className="mt-4">
            <h2 className="h4 fw-bold mb-3">Vendre sur Marché Fooly</h2>
            <AccordionFaq items={FAQ_ITEMS} defaultOpen={-1} />
          </section>
        </>
      )}
      <p className="mt-4 mb-0">Besoin d’aide ? <Link className="text-decoration-underline" href="/contact">Contacter l’équipe FOOLY</Link></p>
    </div>
  );
}
