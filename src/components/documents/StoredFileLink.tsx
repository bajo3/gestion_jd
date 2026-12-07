import type { ReactNode } from "react";
import { useSignedUrl } from "@/lib/storedFiles";

/** Enlace a un archivo guardado (PDF, foto de DNI) que funciona aunque el bucket sea privado. */
export function StoredFileLink({ url, className, children }: { url: string; className?: string; children: ReactNode }) {
  const href = useSignedUrl(url);
  return (
    <a
      href={href || undefined}
      target="_blank"
      rel="noreferrer"
      className={className}
      aria-disabled={!href}
      onClick={(event) => {
        if (!href) event.preventDefault();
      }}
    >
      {children}
    </a>
  );
}
