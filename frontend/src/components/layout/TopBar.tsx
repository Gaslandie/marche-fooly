import Link from "next/link";
import { siteConfig } from "@/config/site";
import type { SellerCta } from "@/lib/sellerCta";

export default function TopBar({ seller }: { seller: SellerCta | null }) {
  return (
    <div className="mf-support-links">
      <Link href="/contact">Contact</Link>
      <a href={siteConfig.whatsappHref} target="_blank" rel="noopener noreferrer">
        <i className="bi bi-whatsapp me-2" aria-hidden="true" />
        WhatsApp
      </a>
      {seller && <Link href={seller.href} className="mf-seller-link">{seller.label}</Link>}
    </div>
  );
}
