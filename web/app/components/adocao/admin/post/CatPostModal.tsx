"use client";

/* eslint-disable @next/next/no-img-element -- miniaturas simples dentro do modal */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  FemaleIcon,
  HealthIcon,
  HeartIcon,
  InstagramIcon,
  MaleIcon,
  ShareIcon,
  StarIcon,
  XIcon,
} from "@/app/components/icons";
import { buildCaption, sexLabel, shortAge } from "@/app/content/posts";
import type { Cat } from "@/app/lib/cats";
import { formatMonths, monthsBetween } from "@/app/lib/dates";
import {
  BAR_MAX_ITEMS,
  BAR_MIN_ITEMS,
  DEFAULT_FRAMING,
  FRAMES,
  POST_H,
  POST_W,
  canvasToFile,
  getLoadedImage,
  itemsFit,
  loadPostFont,
  panLimits,
  renderSlide,
  type FrameId,
  type Framing,
  type InfoIcon,
  type InfoItem,
  type SlideSpec,
} from "./render";

type Theme = "tema-1" | "tema-2";
type Slide = { key: string; photo: string; frame: FrameId };

const localToday = () => new Date().toLocaleDateString("sv-SE");
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const CHIP_ICONS: Record<InfoIcon, typeof HeartIcon> = {
  female: FemaleIcon,
  male: MaleIcon,
  age: CalendarIcon,
  vet: HealthIcon,
  trait: HeartIcon,
};

// Aba (modal) que gera os posts de divulgação de um gatinho para o Instagram,
// usando as molduras do gatil. Só aparece para admins.
export default function CatPostModal({ cat, onClose }: { cat: Cat; onClose: () => void }) {
  const uid = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const photos = useMemo(() => cat.photos.map((p) => p.src), [cat.photos]);

  const [today] = useState(localToday);
  const months = monthsBetween(cat.birthDate, today);

  // ----- escolhas -----
  const [selected, setSelected] = useState<string[]>(photos);
  const [coverSrc, setCoverSrc] = useState(photos[0] ?? "");
  const [useCover, setUseCover] = useState(true);
  const [theme, setTheme] = useState<Theme>("tema-2");
  const [infoIds, setInfoIds] = useState<string[]>(["sexo", "idade"]);
  const [framings, setFramings] = useState<Record<string, Framing>>({});
  const [active, setActive] = useState(0);
  const [caption, setCaption] = useState(() => buildCaption(cat, formatMonths(months)));

  // ----- estado da tela -----
  const [family, setFamily] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canShare] = useState(() => {
    try {
      return Boolean(navigator.canShare?.({ files: [new File([""], "teste.jpg", { type: "image/jpeg" })] }));
    } catch {
      return false;
    }
  });

  // abre como modal de verdade e trava a rolagem da página por trás
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    dialog?.focus();
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    loadPostFont().then((f) => alive && setFamily(f));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  // ----- itens da barra de informações da capa -----
  const allItems = useMemo<InfoItem[]>(
    () => [
      { id: "sexo", icon: cat.sex === "F" ? "female" : "male", label: sexLabel(cat.sex) },
      { id: "idade", icon: "age", label: shortAge(months) },
      ...cat.vetCare.map((v, i) => ({ id: `vet-${i}`, icon: "vet" as const, label: v })),
      ...cat.traits.map((t, i) => ({ id: `trait-${i}`, icon: "trait" as const, label: t })),
    ],
    [cat.sex, cat.vetCare, cat.traits, months],
  );
  const chosenItems = allItems.filter((i) => infoIds.includes(i.id));

  function itemState(item: InfoItem): { on: boolean; disabled: boolean; reason?: string } {
    const on = infoIds.includes(item.id);
    if (on) {
      const last = chosenItems.length <= BAR_MIN_ITEMS;
      return { on, disabled: last, reason: last ? `A barra precisa de pelo menos ${BAR_MIN_ITEMS} itens` : undefined };
    }
    if (chosenItems.length >= BAR_MAX_ITEMS) return { on, disabled: true, reason: `Máximo de ${BAR_MAX_ITEMS} itens` };
    if (family && !itemsFit(family, allItems.filter((i) => infoIds.includes(i.id) || i.id === item.id)))
      return { on, disabled: true, reason: "Não cabe na barra junto com os itens escolhidos" };
    return { on, disabled: false };
  }

  function toggleItem(item: InfoItem) {
    const st = itemState(item);
    if (st.disabled) return;
    setInfoIds((ids) => (st.on ? ids.filter((id) => id !== item.id) : [...ids, item.id]));
  }

  // ----- posts gerados (ordem do carrossel) -----
  const chosenPhotos = photos.filter((p) => selected.includes(p));
  const cover = chosenPhotos.includes(coverSrc) ? coverSrc : chosenPhotos[0];
  const make = (photo: string, frame: FrameId): Slide => ({ key: `${frame}|${photo}`, photo, frame });
  const slides: Slide[] =
    useCover && cover
      ? [make(cover, "capa"), ...chosenPhotos.filter((p) => p !== cover).map((p) => make(p, theme))]
      : chosenPhotos.map((p) => make(p, theme));

  const activeIndex = Math.min(active, Math.max(0, slides.length - 1));
  const current = slides[activeIndex];

  const specFor = (s: Slide): SlideSpec => ({
    photo: s.photo,
    frame: s.frame,
    framing: framings[s.key] ?? DEFAULT_FRAMING,
    cover: s.frame === "capa" ? { name: cat.name, items: chosenItems } : undefined,
  });

  function togglePhoto(src: string) {
    setSelected((list) => (list.includes(src) ? list.filter((p) => p !== src) : [...list, src]));
  }

  function setFraming(key: string, f: Framing) {
    setFramings((all) => ({ ...all, [key]: f }));
  }

  // ----- arrastar para enquadrar -----
  const drag = useRef<{ x: number; y: number; f: Framing; maxX: number; maxY: number; scale: number } | null>(null);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!current) return;
    const img = getLoadedImage(current.photo);
    if (!img) return;
    const f = framings[current.key] ?? DEFAULT_FRAMING;
    const { maxX, maxY } = panLimits(img, current.frame, f);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, f, maxX, maxY, scale: POST_W / e.currentTarget.clientWidth };
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || !current) return;
    const dx = (e.clientX - d.x) * d.scale;
    const dy = (e.clientY - d.y) * d.scale;
    setFraming(current.key, {
      zoom: d.f.zoom,
      x: d.maxX > 0 ? clamp(d.f.x + dx / d.maxX, -1, 1) : 0,
      y: d.maxY > 0 ? clamp(d.f.y + dy / d.maxY, -1, 1) : 0,
    });
  }

  const endDrag = () => {
    drag.current = null;
  };

  // ----- baixar / compartilhar -----
  async function buildFiles() {
    if (!family) throw new Error("Fonte ainda carregando");
    const files: File[] = [];
    for (const [i, s] of slides.entries()) {
      setBusy(`Gerando imagem ${i + 1} de ${slides.length}…`);
      const canvas = document.createElement("canvas");
      await renderSlide(canvas, specFor(s), family);
      files.push(await canvasToFile(canvas, `${cat.slug}-${i + 1}${s.frame === "capa" ? "-capa" : ""}.jpg`));
    }
    return files;
  }

  async function handleDownload() {
    setError(null);
    try {
      const files = await buildFiles();
      for (const [i, file] of files.entries()) {
        setBusy(`Baixando ${i + 1} de ${files.length}…`);
        const url = URL.createObjectURL(file);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        await sleep(400); // o navegador baixa um arquivo de cada vez
      }
    } catch (err) {
      console.error(err);
      setError("Não foi possível gerar as imagens. Confira sua conexão e tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  async function handleShare() {
    setError(null);
    try {
      const files = await buildFiles();
      setBusy(null);
      // a legenda vai junto na área de transferência: no Instagram é só colar
      await navigator.clipboard?.writeText(caption).catch(() => {});
      await navigator.share({ files, title: `${cat.name} para adoção` });
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        console.error(err);
        setError("Não foi possível compartilhar. Tente baixar as imagens.");
      }
    } finally {
      setBusy(null);
    }
  }

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
    } catch {
      setError("Não foi possível copiar. Selecione o texto e copie manualmente.");
    }
  }

  const framing = current ? (framings[current.key] ?? DEFAULT_FRAMING) : DEFAULT_FRAMING;
  const sectionTitle = "mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-main-brown/70";
  const othersCount = useCover ? Math.max(0, chosenPhotos.length - 1) : chosenPhotos.length;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${uid}-title`}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => e.target === dialogRef.current && !busy && onClose()}
      className="m-auto max-h-[94dvh] w-[calc(100%-1.5rem)] max-w-5xl overflow-hidden rounded-3xl bg-white p-0 text-main-brown shadow-2xl outline-none backdrop:bg-main-brown/50 backdrop:backdrop-blur-[2px] open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-main-orange/20 px-5 py-4 sm:px-7">
        <h2 id={`${uid}-title`} className="flex min-w-0 items-center gap-2 text-2xl text-main-blue sm:text-3xl">
          <InstagramIcon width={24} height={24} className="shrink-0" />
          <span className="truncate">Post de {cat.name}</span>
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={Boolean(busy)}
          aria-label="Fechar"
          className="grid size-10 shrink-0 place-items-center rounded-full text-main-brown/60 transition-colors hover:bg-main-orange/15 hover:text-main-brown"
        >
          <XIcon width={22} height={22} />
        </button>
      </header>

      {/* "flex-auto" (e não "flex-1"): evita que o conteúdo suma no Safari/iPhone */}
      <div className="grid min-h-0 flex-auto gap-8 overflow-y-auto overscroll-contain px-5 py-6 sm:px-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* ---------------- Prévia ---------------- */}
        <section aria-label="Prévia" className="md:sticky md:top-0 md:self-start">
          {slides.length === 0 ? (
            <div className="grid aspect-[4/5] place-items-center rounded-2xl border-2 border-dashed border-main-brown/20 p-6 text-center text-sm text-main-brown/60">
              Selecione pelo menos uma foto para gerar o post.
            </div>
          ) : (
            <>
              <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#fffbf2] shadow-md">
                <div
                  className="flex h-full transition-transform duration-300"
                  style={{ transform: `translateX(-${activeIndex * 100}%)` }}
                >
                  {slides.map((s, i) => (
                    <div
                      key={s.key}
                      className={`relative h-full w-full shrink-0 ${i === activeIndex ? "cursor-grab touch-none active:cursor-grabbing" : ""}`}
                      onPointerDown={i === activeIndex ? onPointerDown : undefined}
                      onPointerMove={i === activeIndex ? onPointerMove : undefined}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      aria-hidden={i !== activeIndex}
                    >
                      <SlideCanvas spec={specFor(s)} family={family} onError={() => setError("Não foi possível carregar uma das fotos.")} />
                    </div>
                  ))}
                </div>

                {slides.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActive(Math.max(0, activeIndex - 1))}
                      disabled={activeIndex === 0}
                      aria-label="Post anterior"
                      className="absolute left-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-main-brown shadow transition-opacity disabled:opacity-0"
                    >
                      <ChevronLeftIcon width={18} height={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActive(Math.min(slides.length - 1, activeIndex + 1))}
                      disabled={activeIndex === slides.length - 1}
                      aria-label="Próximo post"
                      className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-main-brown shadow transition-opacity disabled:opacity-0"
                    >
                      <ChevronRightIcon width={18} height={18} />
                    </button>
                  </>
                )}
                <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-main-brown/75 px-2.5 py-1 text-[11px] font-bold text-white">
                  {activeIndex + 1}/{slides.length}
                  {current?.frame === "capa" ? " · Capa" : ""}
                </span>
              </div>

              {/* Enquadramento da foto atual */}
              <div className="mt-3 flex items-center gap-3">
                <label htmlFor={`${uid}-zoom`} className="text-xs font-semibold text-main-brown/70">
                  Zoom
                </label>
                <input
                  id={`${uid}-zoom`}
                  type="range"
                  min={1}
                  max={3}
                  step={0.01}
                  value={framing.zoom}
                  onChange={(e) => current && setFraming(current.key, { ...framing, zoom: Number(e.target.value) })}
                  className="flex-1 accent-main-orange"
                />
                <button
                  type="button"
                  onClick={() => current && setFraming(current.key, DEFAULT_FRAMING)}
                  className="rounded-full border border-main-brown/20 px-3 py-1.5 text-xs font-bold transition-colors hover:border-main-blue hover:text-main-blue"
                >
                  Centralizar
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-main-brown/50">Arraste a foto na prévia para ajustar o enquadramento.</p>
            </>
          )}
        </section>

        {/* ---------------- Opções ---------------- */}
        <div className="space-y-7">
          <section>
            <h3 className={sectionTitle}>
              <span>Fotos</span>
              <span className="font-normal">
                {chosenPhotos.length} de {photos.length} selecionada{photos.length === 1 ? "" : "s"}
              </span>
            </h3>
            <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {photos.map((src, i) => {
                const on = selected.includes(src);
                const isCover = useCover && on && src === cover;
                return (
                  <li key={src} className="relative aspect-square">
                    <button
                      type="button"
                      onClick={() => togglePhoto(src)}
                      aria-pressed={on}
                      aria-label={`${on ? "Remover" : "Usar"} a foto ${i + 1}`}
                      className={`block size-full overflow-hidden rounded-xl ring-2 transition ${
                        on ? "ring-main-orange" : "opacity-45 ring-transparent hover:opacity-80"
                      }`}
                    >
                      <img src={src} alt="" className="size-full object-cover" />
                      <span
                        className={`absolute left-1 top-1 grid size-5 place-items-center rounded-full text-white shadow ${
                          on ? "bg-main-orange" : "bg-white/80"
                        }`}
                      >
                        {on && <CheckIcon width={12} height={12} />}
                      </span>
                    </button>
                    {useCover && on && (
                      <button
                        type="button"
                        onClick={() => setCoverSrc(src)}
                        aria-label={isCover ? `A foto ${i + 1} é a capa` : `Usar a foto ${i + 1} como capa`}
                        aria-pressed={isCover}
                        title={isCover ? "Capa" : "Usar como capa"}
                        className={`absolute bottom-1 right-1 grid size-6 place-items-center rounded-full shadow transition-colors ${
                          isCover ? "bg-main-blue text-white" : "bg-white/90 text-main-brown hover:bg-main-orange"
                        }`}
                      >
                        <StarIcon width={12} height={12} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {useCover && chosenPhotos.length > 0 && (
              <p className="mt-1.5 text-[11px] text-main-brown/50">A estrela azul marca a foto da capa. Toque em outra estrela para trocar.</p>
            )}
          </section>

          <section>
            <h3 className={sectionTitle}>Capa (com nome e informações)</h3>
            <div className="inline-grid grid-cols-2 gap-1 rounded-full bg-main-brown/[0.06] p-1">
              {(
                [
                  [true, "Usar capa"],
                  [false, "Sem capa"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setUseCover(value)}
                  aria-pressed={useCover === value}
                  className={`rounded-full px-5 py-2 text-sm font-semibold transition-colors ${
                    useCover === value ? "bg-main-orange text-main-brown shadow-sm" : "text-main-brown/60"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className={sectionTitle}>
              {useCover ? "Moldura das outras fotos" : "Moldura das fotos"}
              {useCover && othersCount === 0 && <span className="font-normal">selecione mais fotos para usar</span>}
            </h3>
            <div className="flex gap-3">
              {(["tema-1", "tema-2"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  aria-pressed={theme === t}
                  className={`w-24 overflow-hidden rounded-xl text-xs font-bold ring-2 transition ${
                    theme === t ? "ring-main-orange" : "ring-main-brown/10 hover:ring-main-blue/40"
                  } ${useCover && othersCount === 0 ? "opacity-50" : ""}`}
                >
                  <img src={FRAMES[t].mini} alt="" className="aspect-[4/5] w-full object-cover" />
                  <span className={`block py-1 ${theme === t ? "bg-main-orange text-main-brown" : "text-main-brown/70"}`}>
                    {FRAMES[t].label}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {useCover && (
            <section>
              <h3 className={sectionTitle}>
                <span>Informações da capa</span>
                <span className="font-normal">
                  {chosenItems.length} de {BAR_MAX_ITEMS} (mín. {BAR_MIN_ITEMS})
                </span>
              </h3>
              <InfoGroup title="Básico" items={allItems.slice(0, 2)} state={itemState} onToggle={toggleItem} />
              {cat.vetCare.length > 0 && (
                <InfoGroup title="Cuidados veterinários" items={allItems.filter((i) => i.icon === "vet")} state={itemState} onToggle={toggleItem} />
              )}
              {cat.traits.length > 0 && (
                <InfoGroup title="Características" items={allItems.filter((i) => i.icon === "trait")} state={itemState} onToggle={toggleItem} />
              )}
              <p className="mt-1 text-[11px] text-main-brown/50">
                Opções apagadas não cabem na barra junto com as escolhidas. Desmarque uma para liberar espaço.
              </p>
            </section>
          )}

          <section>
            <h3 className={sectionTitle}>
              <label htmlFor={`${uid}-caption`}>Legenda</label>
              <button
                type="button"
                onClick={copyCaption}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-bold text-main-blue transition-colors hover:bg-main-blue/10"
              >
                {copied ? <CheckIcon width={13} height={13} /> : <CopyIcon width={13} height={13} />}
                {copied ? "Copiada!" : "Copiar legenda"}
              </button>
            </h3>
            <textarea
              id={`${uid}-caption`}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={9}
              className="block w-full resize-y rounded-xl border border-main-brown/20 bg-white px-4 py-3 text-sm leading-relaxed text-main-brown focus:border-main-blue focus:outline-none focus:ring-2 focus:ring-main-blue/20"
            />
            <p className="mt-1 text-[11px] text-main-brown/50">
              Gerada com as informações do cadastro. Edite à vontade antes de copiar.
            </p>
          </section>
        </div>
      </div>

      <footer className="shrink-0 border-t border-main-orange/20 px-5 py-4 sm:px-7">
        {error && (
          <p role="alert" className="mb-3 rounded-xl bg-[#e2557a]/10 px-4 py-2.5 text-sm text-[#b3304f]">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          {busy && (
            <p aria-live="polite" className="text-center text-xs text-main-brown/60 sm:mr-auto sm:text-left">
              {busy}
            </p>
          )}
          {canShare && (
            <button
              type="button"
              onClick={handleShare}
              disabled={!slides.length || !family || Boolean(busy)}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-main-brown/25 px-6 py-3 text-sm font-bold transition-colors hover:border-main-blue hover:text-main-blue disabled:opacity-50"
            >
              <ShareIcon width={17} height={17} />
              Compartilhar
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            disabled={!slides.length || !family || Boolean(busy)}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-main-orange px-7 py-3 text-sm font-bold text-main-brown transition-colors hover:bg-main-blue hover:text-white disabled:cursor-wait disabled:opacity-60"
          >
            <DownloadIcon width={17} height={17} />
            Baixar {slides.length === 1 ? "imagem" : `${slides.length} imagens`}
          </button>
        </div>
        {canShare && (
          <p className="mt-2 text-center text-[11px] text-main-brown/50 sm:text-right">
            No celular, “Compartilhar” envia as imagens direto para o Instagram e copia a legenda.
          </p>
        )}
      </footer>
    </dialog>
  );
}

// Um post desenhado no canvas; redesenha quando algo muda (no próximo quadro de tela).
function SlideCanvas({ spec, family, onError }: { spec: SlideSpec; family: string | null; onError: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(spec);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const canvas = ref.current;
    if (!family || !canvas) return;
    let cancelled = false;
    const id = requestAnimationFrame(() => {
      renderSlide(canvas, JSON.parse(key) as SlideSpec, family).catch(() => !cancelled && onErrorRef.current());
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [key, family]);

  return <canvas ref={ref} width={POST_W} height={POST_H} className="block size-full" />;
}

function InfoGroup({
  title,
  items,
  state,
  onToggle,
}: {
  title: string;
  items: InfoItem[];
  state: (i: InfoItem) => { on: boolean; disabled: boolean; reason?: string };
  onToggle: (i: InfoItem) => void;
}) {
  return (
    <div className="mb-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-main-brown/45">{title}</p>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => {
          const st = state(item);
          const Icon = CHIP_ICONS[item.icon];
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onToggle(item)}
                aria-pressed={st.on}
                aria-disabled={st.disabled}
                title={st.reason}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
                  st.on
                    ? "border-main-orange bg-main-orange text-main-brown"
                    : st.disabled
                      ? "cursor-not-allowed border-main-brown/10 text-main-brown/30"
                      : "border-main-brown/20 text-main-brown/80 hover:border-main-blue hover:text-main-blue"
                } ${st.on && st.disabled ? "cursor-not-allowed" : ""}`}
              >
                <Icon width={14} height={14} />
                {item.label}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
