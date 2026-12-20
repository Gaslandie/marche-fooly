"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthUser } from "@/types/auth";
import styles from "@/styles/seller.module.css";

const CATEGORIES = [
  "Téléphones & Accessoires",
  "Maison / Cuisine",
  "Électroménagers",
  "Vêtements Femme",
  "Vêtements Homme",
  "Alimentation",
  "Automobile",
  "Sacs / Bijoux",
];

const PRODUCT_COUNTS = [
  "Moins de 10 produits",
  "10 à 50 produits",
  "51 à 100 produits",
  "Plus de 100 produits",
];

function normalizeGuineaPhone(value: string): string | null {
  if (value.length > 32 || !/^[+0-9\s().-]+$/.test(value)) return null;
  const national = value.replace(/[\s().-]/g, "").replace(/^(?:\+224|00224)/, "");
  return /^[1-9][0-9]{8}$/.test(national) ? `+224${national}` : null;
}

type SellerFormProps = {
  user: AuthUser;
};

export default function SellerForm({ user }: SellerFormProps) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fullName = `${user.firstName} ${user.lastName}`.trim();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending || !e.currentTarget.reportValidity()) return;
    setError(null);

    const form = new FormData(e.currentTarget);
    const sellerPhone = String(form.get("sellerPhone") || "").trim();
    const normalizedPhone = normalizeGuineaPhone(sellerPhone);
    const storeName = String(form.get("storeName") || "").trim();
    const shopCategory = String(form.get("shopCategory") || "").trim();
    const sellerLocation = String(form.get("sellerLocation") || "").trim();
    const productCount = String(form.get("productCount") || "").trim();
    const sellerMessage = String(form.get("sellerMessage") || "").trim();

    const description = [
      shopCategory ? `Catégorie principale : ${shopCategory}` : "",
      productCount ? `Nombre de produits : ${productCount}` : "",
      sellerMessage,
    ]
      .filter(Boolean)
      .join("\n");

    if (storeName.length < 2) {
      setError("Le nom de boutique doit contenir au moins 2 caractères, hors espaces.");
      return;
    }
    if (!normalizedPhone) {
      setError("Saisissez les 9 chiffres du téléphone de la boutique, avec ou sans +224.");
      return;
    }
    if (description.length > 1500) {
      setError("Votre présentation est trop longue. Raccourcissez le message pour rester dans la limite de 1 500 caractères, catégorie et nombre de produits compris.");
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/sellers/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          description,
          contactDetails: { phone: normalizedPhone },
          address: {
            city: sellerLocation,
            country: "Guinée",
          },
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (res.status === 401) {
        setError(
          "Votre session a expiré. Connectez-vous puis revenez finaliser votre demande vendeur.",
        );
        return;
      }

      if (!res.ok) {
        setError(body?.message ?? "Création de boutique impossible.");
        return;
      }

      setSent(true);
      router.refresh();
    } catch {
      setError("Service vendeur indisponible. Réessayez plus tard.");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className={styles.formCard} style={{ textAlign: "center", padding: "3rem" }}>
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: "50%",
            background: "var(--mf-green)",
            display: "grid",
            placeItems: "center",
            margin: "0 auto 1.25rem",
            fontSize: "2rem",
            color: "#ffffff",
          }}
        >
          <i className="bi bi-shop-window" aria-hidden="true"></i>
        </div>
        <h2 className="h4 fw-bold mb-2">Demande reçue !</h2>
        <p className="text-secondary mb-4">
          L’équipe examine votre demande. Vous pourrez suivre son état dans votre espace vendeur.
        </p>
        <Link href="/vendeur" className="btn btn-outline-dark">Suivre ma demande</Link>
      </div>
    );
  }

  return (
    <form id="formulaire-vendeur" className={styles.formCard} onSubmit={handleSubmit}>
      <div className="row g-3">
        <div className="col-12">
          <div className="alert alert-light border mb-1" role="status">
            <strong>Compte connecté :</strong>{" "}
            {fullName || user.email}. La boutique sera rattachée à ce compte.
          </div>
        </div>

        <div className="col-md-6">
          <label className={styles.inputLabel} htmlFor="sellerPhone">
            Téléphone de la boutique
          </label>
          <input
            id="sellerPhone"
            name="sellerPhone"
            maxLength={32}
            className={styles.inputField}
            type="tel"
            inputMode="tel"
            placeholder="612 34 56 78"
            required
          />
          <p className="form-text mb-0">
            9 chiffres. +224 est facultatif. Ce numéro sera public pour la boutique.
          </p>
        </div>

        <div className="col-md-6">
          <label className={styles.inputLabel} htmlFor="shopName">
            Nom de la boutique
          </label>
          <input
            id="shopName"
            name="storeName"
            minLength={2}
            maxLength={120}
            className={styles.inputField}
            type="text"
            placeholder="Ex : Boutique Diallo"
            required
          />
        </div>

        <div className="col-md-6">
          <label className={styles.inputLabel} htmlFor="shopCategory">
            Catégorie principale
          </label>
          <select
            id="shopCategory"
            name="shopCategory"
            className={styles.inputField}
            defaultValue=""
            required
            style={{ appearance: "auto" }}
          >
            <option value="" disabled>
              Sélectionner une catégorie
            </option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="col-md-6">
          <label className={styles.inputLabel} htmlFor="sellerLocation">
            Ville de la boutique (facultatif)
          </label>
          <input
            id="sellerLocation"
            name="sellerLocation"
            maxLength={80}
            className={styles.inputField}
            type="text"
            placeholder="Ex : Sangarédi centre"
          />
        </div>

        <div className="col-md-6">
          <label className={styles.inputLabel} htmlFor="productCount">
            Nombre de produits
          </label>
          <select
            id="productCount"
            name="productCount"
            className={styles.inputField}
            defaultValue={PRODUCT_COUNTS[0]}
            style={{ appearance: "auto" }}
          >
            {PRODUCT_COUNTS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="col-12">
          <label className={styles.inputLabel} htmlFor="sellerMessage">
            Message (facultatif)
          </label>
          <textarea
            id="sellerMessage"
            name="sellerMessage"
            maxLength={1500}
            className={styles.inputField}
            placeholder="Présentez rapidement vos produits ou votre boutique..."
            rows={4}
          />
        </div>

        <div className="col-12">
          <div className="form-check">
            <input
              className="form-check-input"
              type="checkbox"
              id="sellerAgree"
              required
            />
            <label className="form-check-label text-secondary small" htmlFor="sellerAgree">
              J&apos;accepte d&apos;être contacté par l&apos;équipe Marché Fooly pour finaliser ma demande.
            </label>
          </div>
        </div>

        <div className="col-12">
          {error && (
            <div className="alert alert-warning mb-3" role="alert">
              {error}
            </div>
          )}
          <button
            className="btn btn-warning fw-bold w-100"
            type="submit"
            disabled={sending}
          >
            {sending ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                Envoi en cours…
              </>
            ) : (
              <>
                <i className="bi bi-shop me-1" aria-hidden="true"></i>
                Envoyer ma demande vendeur
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
