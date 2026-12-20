import type { Metadata } from "next";
import Link from "next/link";
import AccordionFaq from "@/components/common/AccordionFaq";
import { siteConfig } from "@/config/site";
import { getSellerCta, hasSellerProfileStatus } from "@/lib/sellerCta";
import { getSellerNavigationState } from "@/lib/sellerNavigation";
import { publicMetadata } from "@/lib/seo";
import styles from "@/styles/aide.module.css";

export const metadata: Metadata = publicMetadata(
  "/aide",
  "Centre d'aide",
  "Centre d'aide Marché Fooly : réponses aux questions sur les achats, commandes, vendeurs, livraison, paiement, compte client et support à Sangarédi.",
);

export const revalidate = 0;

const FAQ_ITEMS = [
  {
    question: "Comment trouver un produit ou le garder pour plus tard ?",
    answer: "Utilisez la recherche de produits en haut du site ou ouvrez une catégorie. Sélectionnez le cœur pour retrouver le produit dans vos favoris. Ajouter un article aux favoris ne le réserve pas.",
  },
  {
    question: "Faut-il un compte pour commander ?",
    answer: "Vous pouvez parcourir le catalogue et remplir votre panier sans compte. Pour finaliser la commande, connectez-vous ou créez votre compte. Vous retrouverez ensuite le suivi dans « Mes achats ».",
  },
  {
    question: "Comment modifier mon panier ou acheter dans plusieurs boutiques ?",
    answer: "Dans le panier, ajustez les quantités ou retirez un produit avant de confirmer. Chaque commande regroupe les produits d’une seule boutique. Passez une commande séparée pour chaque vendeur.",
  },
  {
    question: "Quels sont les frais de livraison à Sangarédi ?",
    answer: "Le panier affiche les frais de livraison. Pour plusieurs articles d’une même boutique, seul le tarif de livraison le plus élevé s’applique. Si vous choisissez le retrait chez le vendeur, les frais de livraison sont de 0 GNF.",
  },
  {
    question: "Quand et comment payer ma commande ?",
    answer: "Le paiement se fait à la réception, à la livraison ou au retrait en boutique. Il n’y a pas de paiement en ligne.",
  },
  {
    question: "Comment suivre ou annuler ma commande ?",
    answer: "Dans « Mes achats », ouvrez la commande pour consulter son état. Pour un retrait, attendez la mention « Prête à retirer » avant de vous déplacer. L’option d’annulation reste disponible jusqu’à la livraison ou au retrait.",
  },
  {
    question: "Qui vend les produits et comment contacter un vendeur ?",
    answer: "Les produits sont proposés par les boutiques présentes sur Marché Fooly. Pour une question sur une vente, contactez l’équipe FOOLY en indiquant le nom du produit, la boutique ou la référence de la commande.",
  },
];

export default async function AidePage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() ?? "";
  const { sellerStatus, showSellerEntry } = await getSellerNavigationState();
  const sellerCta = getSellerCta(sellerStatus);
  const faqItems = [...FAQ_ITEMS];
  if (showSellerEntry) {
    faqItems.push(
      hasSellerProfileStatus(sellerStatus)
        ? {
            question: "Où suivre ma demande ou gérer ma boutique ?",
            answer: "Ouvrez votre espace vendeur pour consulter l’état de votre demande. Une fois la boutique approuvée, vous y gérez les produits et les commandes reçues.",
          }
        : {
            question: "Comment devenir vendeur ?",
            answer: "Connectez-vous puis remplissez le formulaire « Devenir vendeur ». L’équipe FOOLY examine votre demande avant de vous donner accès à la publication de produits.",
          },
    );
  }

  const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const matchingFaq = faqItems.filter((item) => {
    const text = normalize(`${item.question} ${item.answer}`);
    return terms.every((term) => text.includes(term));
  });

  return (
    <div className={`container py-4 py-lg-5 ${styles.help}`}>
      <h1 className="h2 fw-bold mb-4">Centre d’aide</h1>
      <form action="/aide#faq" method="get" role="search" aria-label="Aide">
        <label className="fw-semibold mb-2" htmlFor="help-query">Rechercher dans l’aide</label>
        <div className="d-flex gap-2">
          <input id="help-query" className="form-control" type="search" name="q"
            placeholder="Livraison, retrait, paiement…" defaultValue={query} />
          <button className="btn btn-dark" type="submit">Rechercher</button>
        </div>
      </form>
      <section id="faq" className={styles.questions}>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h2 className="h4 fw-bold m-0 text-break">
            {query ? `Résultats pour « ${query} »` : "Questions fréquentes"}
          </h2>
          {query && <Link href="/aide#faq">Effacer la recherche</Link>}
        </div>
        {matchingFaq.length ? <AccordionFaq key={query} items={matchingFaq} /> : (
          <p>Aucune réponse trouvée. Essayez un autre mot ou contactez l’équipe.</p>
        )}
      </section>
      <section id="guides" className="py-4 border-top">
        <h2 className="h5 fw-bold">Accès directs</h2>
        <div className={styles.links}>
          <Link href="/commandes">Mes achats</Link>
          <Link href="/panier">Mon panier</Link>
          <Link href="/favoris">Mes favoris</Link>
          <Link href="/mon-compte">Mon compte</Link>
          <Link href="/boutique">Produits</Link>
          <Link href="/categories">Catégories</Link>
          {showSellerEntry && <Link id="vendeurs" href={sellerCta.href}>{sellerCta.label}</Link>}
        </div>
      </section>
      <section className="p-3 p-md-4 bg-light rounded-4">
        <h2 className="h5 fw-bold">Besoin d’aide supplémentaire ?</h2>
        <div className={styles.links}>
          <Link href="/contact">Écrire à l’équipe FOOLY</Link>
          <a href={siteConfig.whatsappHref} target="_blank" rel="noopener noreferrer">Contacter sur WhatsApp</a>
        </div>
      </section>
    </div>
  );
}
