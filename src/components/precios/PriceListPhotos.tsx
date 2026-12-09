import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Link2, Loader2, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { compressImage } from "@/lib/imageCompress";
import { updatePriceListPhotos, uploadCatalogPhoto } from "@/services/priceListService";

const MAX_PHOTOS = 20;

type Props = {
  itemId: string;
  photos: string[];
  /** Avisa el nuevo orden: la primera es la portada (photo_url). */
  onChange: (photos: string[]) => void;
};

/** Fotos de la unidad para el catalogo de Mi JD: subir varias, ordenar, elegir portada y borrar. */
export function PriceListPhotos({ itemId, photos, onChange }: Props) {
  const [list, setList] = useState(photos);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function persist(next: string[]) {
    const previous = list;
    setList(next);
    setError("");
    try {
      await updatePriceListPhotos(itemId, next);
      onChange(next);
    } catch (err) {
      setList(previous);
      setError(err instanceof Error ? err.message : "No se pudieron guardar las fotos.");
    }
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_PHOTOS - list.length;
    const selected = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, room);
    if (!selected.length) return;
    setError("");
    const urls: string[] = [];
    try {
      for (const [index, file] of selected.entries()) {
        setBusy(`Subiendo ${index + 1} de ${selected.length}…`);
        urls.push(await uploadCatalogPhoto(itemId, await compressImage(file)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir la foto.");
    } finally {
      setBusy("");
      if (inputRef.current) inputRef.current.value = "";
    }
    if (urls.length) await persist([...list, ...urls]);
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    void persist(next);
  }

  function makeCover(index: number) {
    const next = [list[index], ...list.filter((_, i) => i !== index)];
    void persist(next);
  }

  function addLink() {
    const url = link.trim();
    if (!/^https?:\/\//i.test(url)) {
      setError("El link tiene que empezar con https://");
      return;
    }
    setLink("");
    void persist([...list, url]);
  }

  return (
    <div className="col-span-2 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">Fotos para Mi JD ({list.length}/{MAX_PHOTOS}) · la primera es la portada</span>
        {busy ? <span className="flex items-center gap-1 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" />{busy}</span> : null}
      </div>

      {list.length ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {list.map((url, index) => (
            <div key={`${url}-${index}`} className="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
              <img src={url} alt={`Foto ${index + 1}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
              {index === 0 ? (
                <span className="absolute left-1 top-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">Portada</span>
              ) : null}
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/70 to-transparent p-1">
                <div className="flex gap-0.5">
                  <button type="button" aria-label="Mover a la izquierda" className="rounded p-1 text-white hover:bg-white/20 disabled:opacity-30" disabled={index === 0} onClick={() => move(index, -1)}><ArrowLeft className="h-3.5 w-3.5" /></button>
                  <button type="button" aria-label="Mover a la derecha" className="rounded p-1 text-white hover:bg-white/20 disabled:opacity-30" disabled={index === list.length - 1} onClick={() => move(index, 1)}><ArrowRight className="h-3.5 w-3.5" /></button>
                  {index > 0 ? <button type="button" aria-label="Usar de portada" title="Usar de portada" className="rounded p-1 text-white hover:bg-white/20" onClick={() => makeCover(index)}><Star className="h-3.5 w-3.5" /></button> : null}
                </div>
                <button
                  type="button"
                  aria-label="Quitar foto"
                  className="rounded p-1 text-white hover:bg-red-500/80"
                  onClick={() => void persist(list.filter((_, i) => i !== index))}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">
          Sin fotos. Subí varias: frente, laterales, interior, tablero y baúl. Se ven en el catálogo de Mi JD.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={(event) => void upload(event.target.files)} />
        <Button variant="outline" disabled={Boolean(busy) || list.length >= MAX_PHOTOS} onClick={() => inputRef.current?.click()}>
          <ImagePlus className="mr-2 h-4 w-4" />Subir fotos
        </Button>
        <div className="flex min-w-[220px] flex-1 gap-2">
          <Input value={link} placeholder="o pegá el link de una foto" onChange={(event) => setLink(event.target.value)} />
          <Button variant="ghost" disabled={!link.trim()} onClick={addLink} aria-label="Agregar link"><Link2 className="h-4 w-4" /></Button>
        </div>
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
