import type { Metadata } from "next";
import Link from "next/link";
import ContactForm from "@/components/contact/ContactForm";
import { siteConfig } from "@/config/site";
import { hasSellerProfileStatus } from "@/lib/sellerCta";
import { getSellerNavigationState } from "@/lib/sellerNavigation";
import { publicMetadata } from "@/lib/seo";
import styles from "@/styles/contact.module.css";

export const metadata: Metadata = publicMetadata(
  "/contact",
  "Contact",
  "Contactez Marché Fooly à Sangarédi, Guinée. Assistance clients, vendeurs, commandes, partenariats et informations sur la marketplace locale.",
);

export const revalidate = 0;

export default async function ContactPage() {
  const { sellerStatus } = await getSellerNavigationState();
  return (
    <div className={`container py-4 py-lg-5 ${styles.contact}`}>
      <h1 className="h2 fw-bold mb-4">Contacter Marché Fooly</h1>
      <div className="row g-4">
        <aside className="col-lg-4">
          <div className="rounded-4 bg-light p-3 p-md-4">
            <h2 className="h5 fw-bold mb-1">Assistance à {siteConfig.location}</h2>
            <p className="text-secondary mb-3">{siteConfig.supportHours}</p>
            <div className="d-flex flex-column align-items-start gap-2">
              <a className="btn btn-success" href={siteConfig.whatsappHref} target="_blank" rel="noopener noreferrer">
                <i className="bi bi-whatsapp me-2" aria-hidden="true" />Écrire sur WhatsApp
              </a>
              <a href={siteConfig.phoneHref}>Appeler le {siteConfig.phone}</a>
              <a className="text-break" href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>
            </div>
            <div className="d-flex flex-column align-items-start border-top mt-3 pt-2">
              <Link href="/commandes">Suivre mes achats</Link>
              <Link href="/aide">Consulter les questions fréquentes</Link>
            </div>
          </div>
        </aside>
        <div className="col-lg-8">
          <ContactForm hasSellerStatus={hasSellerProfileStatus(sellerStatus)} />
        </div>
      </div>
    </div>
  );
}
