"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import OrderSummary from "./OrderSummary";
import BasketStatus from "@/components/cart/BasketStatus";
import { formatPrice } from "@/utils/formatPrice";
import { useCart } from "@/components/cart/CartProvider";
import type { AuthUser } from "@/types/auth";
import styles from "@/styles/checkout.module.css";

type Mode = "delivery" | "pickup";

function normalizeGuineaPhone(value: string): string | null {
  if (value.length > 32 || !/^[+0-9\s().-]+$/.test(value)) return null;
  const national = value.replace(/[\s().-]/g, "").replace(/^(?:\+224|00224)/, "");
  return /^[1-9][0-9]{8}$/.test(national) ? `+224${national}` : null;
}

/**
 * Barre d'étapes : le libellé de la 3e étape suit le mode choisi à la 2e
 * (adresse requise en livraison, simple confirmation en retrait).
 */
function buildSteps(mode: Mode) {
  return [
    { icon: "bi bi-person", label: "Contact" },
    { icon: "bi bi-bag", label: "Réception" },
    mode === "pickup"
      ? { icon: "bi bi-bag-check", label: "Retrait" }
      : { icon: "bi bi-truck", label: "Adresse" },
  ];
}

type Props = {
  user: AuthUser;
};

export default function CheckoutForm({ user }: Props) {
  const router = useRouter();
  const { lines, clearCart, quote, problem, attemptId, refresh, reference: existing } = useCart();

  const [step, setStep] = useState(0);
  const stepTitleRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current !== step) stepTitleRef.current?.focus();
    previousStep.current = step;
  }, [step]);

  // Téléphone : pré-rempli, éditable (peut différer du téléphone du compte).
  const [phone, setPhone] = useState(user.phone ?? "");

  // Adresse de livraison (pré-remplie si dispo, éditable, optionnelle si pickup).
  const [street, setStreet] = useState(user.address?.street ?? "");
  const [city, setCity] = useState(user.address?.city ?? "Sangarédi");
  const [region, setRegion] = useState(user.address?.region ?? "Boké");
  const [country, setCountry] = useState(user.address?.country ?? "Guinée");
  const [postalCode, setPostalCode] = useState(user.address?.postalCode ?? "");
  const [notes, setNotes] = useState("");

  const [mode, setMode] = useState<Mode>("delivery");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const steps = buildSteps(mode);
  const canSubmit = Boolean(quote && !problem && attemptId && !existing);
  const fee = mode === "delivery" ? quote?.deliveryFee ?? 0 : 0;
  const total = quote ? formatPrice(quote.subtotal + fee, "GNF") : "—";

  /* ── État panier vide ──────────────────────────────────────────── */
  if (lines.length === 0) {
    return (
      <div className={styles.formCard}>
        <h2 className={styles.sectionTitle}>Votre panier est vide</h2>
        <p className="text-secondary mb-3">
          Ajoutez au moins un produit pour pouvoir passer commande.
        </p>
        <Link href="/boutique" className="btn btn-outline-dark">
          <i className="bi bi-arrow-left me-1" aria-hidden="true"></i>
          Voir la boutique
        </Link>
      </div>
    );
  }

  /* ── Validation par étape ──────────────────────────────────────── */
  function validateStep(currentStep: number): string | null {
    if (currentStep === 0) {
      if (!phone.trim()) return "Téléphone requis.";
      if (!normalizeGuineaPhone(phone.trim())) return "Saisissez 9 chiffres, avec ou sans +224.";
      return null;
    }
    // Étape 1 : choix du mode (toujours valide, un mode est toujours coché).
    // Étape 2 : l'adresse est BLOQUANTE dès qu'on est en livraison à
    // domicile — c'est tout l'intérêt de choisir le mode avant l'adresse.
    if (currentStep === 2 && mode === "delivery") {
      if (!street.trim() || !city.trim()) {
        return "Adresse et ville requises pour une livraison à domicile.";
      }
    }
    return null;
  }

  /* ── Construction du payload ───────────────────────────────────── */
  function buildPayload() {
    const paymentMethod =
      mode === "pickup" ? "pay_on_pickup" : "cash_on_delivery";
    const fulfillmentMethod =
      mode === "pickup" ? "seller_pickup" : "home_delivery";

    const payload: Record<string, unknown> = {
      attemptId, accountId: user.id, quoteId: quote?.[fulfillmentMethod],
      items: lines.map((l) => ({
        product: l.productId,
        quantity: l.quantity,
      })),
      paymentMethod,
      fulfillmentMethod,
      customerPhone: normalizeGuineaPhone(phone.trim()),
    };

    if (mode === "delivery") {
      payload.shippingAddress = {
        street: street.trim(),
        city: city.trim(),
        region: region.trim(),
        country: country.trim(),
        postalCode: postalCode.trim(),
      };
    }

    const trimmedNotes = notes.trim();
    if (trimmedNotes) payload.notes = trimmedNotes;

    return payload;
  }

  /* ── Soumission finale ─────────────────────────────────────────── */
  async function submitOrder() {
    if (!canSubmit) return;
    setErrorMessage(null);

    // Validations frontend minimales (le backend est la source de vérité).
    if (!phone.trim()) {
      setStep(0);
      setErrorMessage("Téléphone requis.");
      return;
    }
    if (mode === "delivery" && (!street.trim() || !city.trim())) {
      setStep(2);
      setErrorMessage("Adresse et ville requises pour une livraison à domicile.");
      return;
    }

    setSubmitting(true);
    let body: { success?: boolean; message?: string; order?: { reference?: string } | null } | null = null;
    let httpOk = false;
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload()),
      });
      httpOk = res.ok;
      body = await res.json();
    } catch {
      setSubmitting(false);
      refresh();
      setErrorMessage(
        "Service de commande indisponible. Vérifiez votre connexion et réessayez.",
      );
      return;
    }

    if (!httpOk || !body?.success || !body.order?.reference) {
      setSubmitting(false);
      refresh();
      setErrorMessage(body?.message ?? "Impossible de créer la commande.");
      return;
    }

    const reference = body.order.reference;
    clearCart(attemptId);
    router.replace(`/commande/${reference}`);
  }

  /* ── Soumission du formulaire (Continuer / Confirmer) ──────────── */
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const error = validateStep(step);
    if (error) {
      setErrorMessage(error);
      return;
    }
    if (!event.currentTarget.reportValidity()) return;
    setErrorMessage(null);
    if (step < steps.length - 1) {
      setStep((s) => s + 1);
    } else {
      void submitOrder();
    }
  }

  /* ── Rendu ─────────────────────────────────────────────────────── */
  return (
    <div className="row g-4 align-items-start">
      <div className="col-lg-8">
      {/* Barre d'étapes */}
      <div className={styles.stepsBar}>
        {steps.map((s, i) => {
          const cls =
            i < step ? styles.stepDone : i === step ? styles.stepActive : "";
          return (
            <div key={s.label} className={`${styles.step} ${cls}`} aria-current={i === step ? "step" : undefined}>
              <div className={styles.stepIcon}>
                <i className={s.icon} aria-hidden="true"></i>
              </div>
              <span className={styles.stepLabel}>{s.label}</span>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} noValidate>
        {/* Étape 0 — Informations personnelles */}
        {step === 0 && (
          <div className={styles.formCard}>
            <h2 ref={stepTitleRef} tabIndex={-1} className={styles.sectionTitle}>Vos informations</h2>
            <p className="text-secondary small mb-4">
              Vous commandez en tant que <strong>{user.firstName} {user.lastName}</strong>
              {" · "}{user.email}.
            </p>
            <div className="row g-3">
              <div className="col-12">
                <label className={styles.inputLabel} htmlFor="telephone">
                  Téléphone pour cette commande
                </label>
                <input
                  id="telephone"
                  maxLength={32}
                  name="customerPhone"
                  className={styles.inputField}
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="612 34 56 78"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  disabled={submitting}
                />
                <p className="form-text mb-0">Le vendeur utilisera ce numéro pour vous joindre. Saisissez 9 chiffres, avec ou sans +224.</p>
              </div>
            </div>
          </div>
        )}

        {/* Étape 2 (livraison à domicile) — Adresse, REQUISE.
            Le mode a été choisi à l'étape précédente : on peut donc exiger
            adresse + ville ici, au lieu de laisser passer. */}
        {step === 2 && mode === "delivery" && (
          <div className={styles.formCard}>
            <h2 ref={stepTitleRef} tabIndex={-1} className={styles.sectionTitle}>Adresse de livraison</h2>
            <p className="text-secondary small mb-4">
              L&apos;adresse et la ville sont <strong>requises</strong> pour la
              livraison à domicile.
            </p>
            <div className="row g-3">
              <div className="col-12">
                <label className={styles.inputLabel} htmlFor="adresse">
                  Adresse&nbsp;<span className="text-danger">*</span>
                </label>
                <input
                  id="adresse"
                  maxLength={180}
                  className={styles.inputField}
                  type="text"
                  placeholder="Quartier, rue…"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  required
                  disabled={submitting}
                />
              </div>
              <div className="col-sm-6">
                <label className={styles.inputLabel} htmlFor="ville">
                  Ville&nbsp;<span className="text-danger">*</span>
                </label>
                <input
                  id="ville"
                  maxLength={80}
                  className={styles.inputField}
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                  disabled={submitting}
                />
              </div>
              <div className="col-sm-6">
                <label className={styles.inputLabel} htmlFor="region">
                  Région
                </label>
                <input
                  id="region"
                  maxLength={80}
                  className={styles.inputField}
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  disabled={submitting}
                />
              </div>
              <div className="col-sm-6">
                <label className={styles.inputLabel} htmlFor="country">
                  Pays
                </label>
                <input
                  id="country"
                  maxLength={80}
                  className={styles.inputField}
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  disabled={submitting}
                />
              </div>
              <div className="col-sm-6">
                <label className={styles.inputLabel} htmlFor="postalCode">
                  Code postal
                </label>
                <input
                  id="postalCode"
                  maxLength={20}
                  className={styles.inputField}
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  disabled={submitting}
                />
              </div>
            </div>
          </div>
        )}

        {/* Étape 2 (retrait en boutique) — Simple confirmation, aucune
            adresse nécessaire. */}
        {step === 2 && mode === "pickup" && (
          <div className={styles.formCard}>
            <h2 ref={stepTitleRef} tabIndex={-1} className={styles.sectionTitle}>Récapitulatif du retrait</h2>
            <p className="text-secondary mb-0">
              <i className="bi bi-shop me-2" aria-hidden="true"></i>
              Vous paierez sur place chez <strong>{lines[0].vendor}</strong>. Attendez la mention « Prête à retirer » avant de vous déplacer.
            </p>
          </div>
        )}

        {/* Étape 2 (les deux modes) — Note pour le vendeur (optionnelle). */}
        {step === 2 && (
          <div className={styles.formCard}>
            <label className={styles.inputLabel} htmlFor="note">
              Note pour le vendeur (facultative)
            </label>
            <textarea
              id="note"
              className={styles.inputField}
              placeholder={
                mode === "delivery"
                  ? "Instructions particulières pour la livraison…"
                  : "Instructions particulières pour le retrait…"
              }
              rows={3}
              style={{ resize: "none" }}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={800}
              disabled={submitting}
            />
          </div>
        )}

        {/* Étape 1 — Mode de réception + paiement (AVANT l'adresse, pour
            pouvoir exiger celle-ci à l'étape suivante si livraison). */}
        {step === 1 && (
          <div className={styles.formCard}>
            <h2 ref={stepTitleRef} tabIndex={-1} className={styles.sectionTitle}>Comment souhaitez-vous recevoir votre commande ?</h2>

            {/* Option 1 : Livraison à domicile */}
            <div
              role="button"
              aria-pressed={mode === "delivery"}
              tabIndex={0}
              className={`${styles.paymentOption} ${mode === "delivery" ? styles.paymentOptionSelected : ""}`}
              onClick={() => setMode("delivery")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setMode("delivery");
                }
              }}
            >
              <div className={styles.paymentIcon}>
                <i className="bi bi-cash-stack" aria-hidden="true"></i>
              </div>
              <div>
                <div className={styles.paymentLabel}>Livraison à domicile</div>
                <p className={styles.paymentDesc}>
                  {quote && (quote.deliveryFee > 0 ? `Frais de livraison de ${formatPrice(quote.deliveryFee, "GNF")}. ` : "Livraison gratuite. ")}
                  Paiement en espèces à la livraison.
                </p>
              </div>
              <div className="ms-auto">
                <Radio selected={mode === "delivery"} />
              </div>
            </div>

            {/* Option 2 : Retrait boutique + paiement au retrait */}
            <div
              role="button"
              aria-pressed={mode === "pickup"}
              tabIndex={0}
              className={`${styles.paymentOption} ${mode === "pickup" ? styles.paymentOptionSelected : ""}`}
              onClick={() => setMode("pickup")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setMode("pickup");
                }
              }}
            >
              <div className={styles.paymentIcon}>
                <i className="bi bi-shop" aria-hidden="true"></i>
              </div>
              <div>
                <div className={styles.paymentLabel}>Retrait en boutique</div>
                <p className={styles.paymentDesc}>
                  Retrait gratuit. Vous payez chez le vendeur.
                </p>
              </div>
              <div className="ms-auto">
                <Radio selected={mode === "pickup"} />
              </div>
            </div>
          </div>
        )}

        <BasketStatus checkout />
        {step === 2 && canSubmit && (
          <p aria-live="polite" className="d-flex justify-content-between flex-wrap gap-2 fw-bold">
            <span>{mode === "delivery" ? "Total avec livraison" : "Total au retrait"}</span>
            <span>{total}</span>
          </p>
        )}
        {errorMessage && (
          <div className="alert alert-danger py-2 px-3 small" role="alert">
            <i className="bi bi-exclamation-triangle me-1" aria-hidden="true"></i>
            {errorMessage}
          </div>
        )}

        <div className="d-flex flex-wrap gap-2 mt-2">
          {step > 0 && (
            <button
              type="button"
              className="btn btn-outline-dark"
              onClick={() => {
                setErrorMessage(null);
                setStep((s) => s - 1);
              }}
              disabled={submitting}
            >
              <i className="bi bi-arrow-left me-1" aria-hidden="true"></i>
              Retour
            </button>
          )}
          <button
            type="submit"
            className="btn btn-warning fw-bold flex-grow-1"
            disabled={submitting || (step === 2 && !canSubmit)}
          >
            {submitting ? (
              <>
                <span
                  className="spinner-border spinner-border-sm me-2"
                  role="status"
                  aria-hidden="true"
                ></span>
                Envoi de la commande…
              </>
            ) : step < steps.length - 1 ? (
              <>
                {step === 0 ? "Choisir le mode de réception" : mode === "delivery" ? "Indiquer mon adresse" : "Vérifier le retrait"}
                <i className="bi bi-arrow-right ms-1" aria-hidden="true"></i>
              </>
            ) : (
              <>
                <i className="bi bi-bag-check me-1" aria-hidden="true"></i>
                Confirmer la commande
              </>
            )}
          </button>
        </div>
      </form>
      </div>
      <div className="col-lg-4">
        <OrderSummary pickup={step > 0 && mode === "pickup"} choosing={step === 0} />
      </div>
    </div>
  );
}

/** Petit indicateur radio rond, réutilisé pour les 3 options. */
function Radio({ selected }: { selected: boolean }) {
  return (
    <div
      className="rounded-circle border d-flex align-items-center justify-content-center"
      style={{
        width: 20,
        height: 20,
        borderColor: selected ? "var(--mf-orange)" : undefined,
      }}
    >
      {selected && (
        <div
          className="rounded-circle"
          style={{ width: 10, height: 10, background: "var(--mf-orange)" }}
        />
      )}
    </div>
  );
}
