"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

type Props = Omit<ImageProps, "src"> & { src: string; mobileSrc?: string };

export default function ProductImage({ mobileSrc, ...props }: Props) {
  const [failed, setFailed] = useState("");
  if (!props.src || failed === props.src) {
    return <span className="d-flex w-100 h-100 align-items-center justify-content-center text-secondary"
      role="img" aria-label={props.alt ? "Image indisponible · " + props.alt : "Image indisponible"}>
      <i className="bi bi-image" aria-hidden="true" />
    </span>;
  }
  // La galerie laisse 60 px de marges. À 540 px ou moins, la version
  // de 480 px couvre le cadre. Si elle échoue, réessayer avec la grande.
  const small = mobileSrc && mobileSrc !== props.src && mobileSrc !== failed ? mobileSrc : null;
  const image = (
    <Image {...props} alt={props.alt} unoptimized={!props.src.startsWith("/images/")}
      onError={({ currentTarget }) => setFailed(small && currentTarget.currentSrc === small ? small : props.src)} />
  );
  if (!small) return image;
  return (
    <picture className="position-absolute top-0 start-0 w-100 h-100">
      <source media="(max-width: 540px)" srcSet={small} />
      {image}
    </picture>
  );
}
