import Link from "next/link";
import { siteConfig } from "@/config/site";

export const metadata = { title: "Conditions d’utilisation et données personnelles" };

export default function ConditionsPage() {
  return (
    <article className="container py-5" style={{ maxWidth: 780 }}>
      <h1 className="h2 fw-bold">Utiliser Marché Fooly</h1>
      <p className="text-secondary">Conditions d’utilisation et données personnelles · 17 décembre 2026</p>
      <p>Marché Fooly met en relation les acheteurs et les boutiques de Sangarédi. Vous pouvez consulter les articles sans compte. Connectez-vous pour commander et suivre vos achats.</p>
      <h2 className="h4 mt-4">Commander et payer</h2>
      <p>Chaque commande concerne une seule boutique. Vérifiez le vendeur, les articles, les quantités, votre téléphone et le total avant de confirmer. Les prix sont en francs guinéens.</p>
      <p>Vous payez au retrait ou à la livraison. Le retrait en boutique est gratuit. Pour une livraison, seul le tarif le plus élevé des articles du panier est ajouté au sous-total. Si tous les articles sont livrés gratuitement, aucun frais ne s’ajoute.</p>
      <h2 className="h4 mt-4">Suivre ou annuler un achat</h2>
      <p>Retrouvez la référence et le statut dans <Link href="/commandes">Mes achats</Link>. Tant que la commande n’est pas livrée ou retirée, vous pouvez l’annuler. Le vendeur peut aussi annuler en indiquant le motif. En cas de problème, indiquez la référence au service client.</p>
      <h2 className="h4 mt-4" id="donnees">Les informations utilisées</h2>
      <p>Votre nom, votre e-mail et votre téléphone servent à gérer le compte. Le site utilise un cookie de connexion. Votre navigateur conserve le panier. Sur un téléphone partagé, déconnectez-vous après vos achats.</p>
      <p>Pour préparer et remettre une commande, la boutique concernée et l’équipe habilitée ont accès aux articles, au téléphone de contact, aux indications de livraison et aux notes que vous ajoutez. Ces informations et le statut de la commande figurent dans l’historique. Ne saisissez jamais de code secret dans une note.</p>
      <h2 className="h4 mt-4">Une question sur une commande ou vos données ?</h2>
      <p>Pour une demande d’accès, de correction ou de suppression, écrivez à <a href={"mailto:" + siteConfig.email}>{siteConfig.email}</a> ou utilisez le <Link href="/contact">formulaire de contact</Link>. Vous pouvez aussi appeler le <a href={siteConfig.phoneHref}>{siteConfig.phone}</a>.</p>
      <Link href="/aide" className="btn btn-outline-dark">Centre d’aide</Link>
    </article>
  );
}
