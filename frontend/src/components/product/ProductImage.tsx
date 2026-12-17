"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

// Le serveur fournit déjà un WebP léger pour les listes et un grand pour
// la fiche. L'accès passe toujours par les contrôles du service média.
export default function ProductImage(props: Omit<ImageProps, "src"> & { src: string }) {
  const [failed, setFailed] = useState("");
  if (!props.src || failed === props.src) {
    return <span className="d-flex w-100 h-100 align-items-center justify-content-center text-secondary"
      role="img" aria-label={props.alt ? "Image indisponible · " + props.alt : "Image indisponible"}>
      <i className="bi bi-image" aria-hidden="true" />
    </span>;
  }
  return <Image {...props} alt={props.alt} unoptimized={!props.src.startsWith("/images/")}
    onError={() => setFailed(props.src)} />;
}
