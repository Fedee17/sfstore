"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { canOptimizeImage } from "@/lib/images/remote-images";

type ProductGalleryImage = {
  url: string;
  alt: string | null;
  sort_order: number;
  is_primary: boolean;
};

type ProductImageGalleryProps = {
  images?: ProductGalleryImage[];
  placeholder: string;
  productName: string;
  showThumbnails?: boolean;
};

// The photo column: full width on phones, half on tablets, ~600 px on desktop (max-w-6xl, 1.35fr column).
const MAIN_PHOTO_SIZES = "(min-width: 1024px) 610px, (min-width: 768px) 45vw, 100vw";
const THUMBNAIL_SIZES = "68px";
// Catalog photo format (3:4), reserved until a photo reports its own proportion.
const CATALOG_PHOTO_RATIO = 3 / 4;
const PLACEHOLDER_RATIO = 4 / 3;
const ZOOM = 2.5;

function sortImages(images: ProductGalleryImage[]) {
  return [...images].sort((first, second) => {
    if (first.is_primary && !second.is_primary) {
      return -1;
    }

    if (!first.is_primary && second.is_primary) {
      return 1;
    }

    return first.sort_order - second.sort_order;
  });
}

function GalleryArrow({ direction, onClick }: {
  direction: "previous" | "next";
  onClick: () => void;
}) {
  const previous = direction === "previous";

  return (
    <button
      type="button"
      aria-label={previous ? "Foto anterior" : "Foto siguiente"}
      onClick={onClick}
      className={`absolute inset-y-0 my-auto grid size-11 place-items-center rounded-full text-[var(--boutique-olive,#444f25)] before:absolute before:inset-1.5 before:rounded-full before:bg-[#fffcf6] before:shadow-[0_1px_4px_#38291633] hover:before:bg-[#eee9d9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--boutique-focus,#637134)] md:size-12 ${previous ? "left-2" : "right-2"}`}
    >
      <svg aria-hidden="true" className="relative size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={previous ? "m15 3-8 9 8 9" : "m9 3 8 9-8 9"} />
      </svg>
    </button>
  );
}

/** Sideways track of photos (native scroll with snap) whose centered photo is the selected one. */
function usePhotoTrack(imageCount: number, activeIndex: number, onSelect: (index: number) => void) {
  const track = useRef<HTMLDivElement>(null);
  // Photo a button is sliding to: the photos crossed on the way are not «selected». A finger takes over at once.
  const slidingTo = useRef<number | null>(null);

  function showPhoto(index: number) {
    const box = track.current;
    if (!box || index === activeIndex) return;
    slidingTo.current = index;
    onSelect(index);
    box.scrollTo({ left: index * box.clientWidth });
  }

  function followScroll() {
    const box = track.current;
    if (!box) return;
    const index = Math.min(imageCount - 1, Math.round(box.scrollLeft / box.clientWidth));
    if (slidingTo.current !== null && slidingTo.current !== index) return;
    slidingTo.current = null;
    if (index !== activeIndex) onSelect(index);
  }

  function takeOver() {
    slidingTo.current = null;
  }

  return { track, showPhoto, followScroll, takeOver };
}

/** Full-screen photos: swipe or arrows to change, one tap to enlarge where it was tapped and another to go back. */
function PhotoViewer({ images, photoRatios, failedImages, activeIndex, onSelect, onClose, productName }: {
  images: ProductGalleryImage[];
  photoRatios: Record<string, number>;
  failedImages: Record<string, boolean>;
  activeIndex: number;
  onSelect: (index: number) => void;
  onClose: () => void;
  productName: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const zoomedPane = useRef<HTMLDivElement>(null);
  const openedAt = useRef(activeIndex);
  // Point of the photo that was tapped (0 to 1 on each axis); null while the whole photo is shown.
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const imageCount = images.length;
  const { track, showPhoto, followScroll, takeOver } = usePhotoTrack(imageCount, activeIndex, (index) => {
    setZoom(null);
    onSelect(index);
  });

  useLayoutEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
    track.current?.scrollTo({ left: openedAt.current * track.current.clientWidth, behavior: "instant" });
    return () => { document.body.style.overflow = overflow; };
  }, [track]);

  useLayoutEffect(() => {
    const pane = zoomedPane.current;
    if (!zoom || !pane) return;
    pane.scrollTo({ left: zoom.x * pane.scrollWidth - pane.clientWidth / 2, top: zoom.y * pane.scrollHeight - pane.clientHeight / 2, behavior: "instant" });
  }, [zoom]);

  return (
    <dialog ref={dialog} aria-label={`Fotos de ${productName}`} onClose={onClose}
      className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none flex-col overflow-hidden bg-[var(--boutique-canvas,#fcf7ef)] p-0 text-[var(--boutique-ink,#102033)] open:flex">
      <button type="button" aria-label="Cerrar fotos" onClick={() => dialog.current?.close()}
        className="absolute end-3 top-3 z-10 grid size-11 place-items-center rounded-full bg-[var(--boutique-surface,#fffcf6)] text-[var(--boutique-olive,#444f25)] shadow-[0_1px_4px_#38291633] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--boutique-focus,#637134)]">
        <svg aria-hidden="true" className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m6 6 12 12M6 18 18 6" /></svg>
      </button>
      <div className="min-h-0 flex-1 [container-type:size]">
        <div ref={track} onScroll={followScroll} onPointerDown={takeOver}
          className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-contain scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto">
          {images.map((image, index) => {
            const active = index === activeIndex;
            const scale = active && zoom ? ZOOM : 1;
            const ratio = photoRatios[image.url] ?? CATALOG_PHOTO_RATIO;
            return (
              <div key={`${image.url}-${index}`} ref={active ? zoomedPane : undefined} aria-hidden={!active || undefined}
                // With a mouse the enlarged photo follows the pointer; a finger drags it.
                onPointerMove={active && zoom ? ({ currentTarget: pane, pointerType, clientX, clientY }) => {
                  if (pointerType !== "mouse") return;
                  const box = pane.getBoundingClientRect();
                  pane.scrollTo({ left: (clientX - box.left) / box.width * (pane.scrollWidth - pane.clientWidth), top: (clientY - box.top) / box.height * (pane.scrollHeight - pane.clientHeight), behavior: "instant" });
                } : undefined}
                className={`flex w-full shrink-0 snap-center snap-always [scrollbar-width:none] ${scale > 1 ? "overflow-auto overscroll-contain" : "overflow-hidden"}`}>
                {failedImages[image.url] ? <p className="m-auto text-sm">Imagen no disponible.</p> : (
                  <button type="button" tabIndex={active ? undefined : -1} aria-label={scale > 1 ? "Ver la foto entera" : "Acercar la foto"}
                    onClick={({ currentTarget, clientX, clientY, detail }) => {
                      const box = currentTarget.getBoundingClientRect();
                      // The keyboard has no point to enlarge: the center.
                      setZoom(zoom ? null : detail === 0 ? { x: .5, y: .5 } : { x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height });
                    }}
                    className={`m-auto block shrink-0 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--boutique-focus,#637134)] ${scale > 1 ? "cursor-zoom-out" : "cursor-zoom-in"}`}
                    style={{ width: `calc(min(100cqw, 100cqh * ${ratio}) * ${scale})` }}>
                    <Image src={image.url} alt={image.alt ?? productName} width={900} height={1200} sizes={scale > 1 ? "250vw" : "100vw"}
                      unoptimized={!canOptimizeImage(image.url)} loading={Math.abs(index - activeIndex) <= 1 ? "eager" : "lazy"} draggable={false}
                      className="block h-auto w-full max-w-none" style={{ aspectRatio: ratio }} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {imageCount > 1 ? <div className="relative mx-auto my-2 grid h-12 w-48 shrink-0 place-items-center">
        <GalleryArrow direction="previous" onClick={() => showPhoto((activeIndex - 1 + imageCount) % imageCount)} />
        <p aria-live="polite" className="text-sm font-semibold"><span className="sr-only">Foto </span>{activeIndex + 1} de {imageCount}</p>
        <GalleryArrow direction="next" onClick={() => showPhoto((activeIndex + 1) % imageCount)} />
      </div> : null}
    </dialog>
  );
}

export function ProductImageGallery({
  images = [],
  placeholder,
  productName,
  showThumbnails = true,
}: ProductImageGalleryProps) {
  const sortedImages = sortImages(images).filter((image) => image.url);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  // Review 21/11 (CLS 0.17 on desktop): until a photo loads, reserve a 3:4 box (the catalog photo format) so the page does not jump.
  // 01/12: the optimizer serves a copy resized to the column, so the shown size comes from the photo's own proportion
  // (stored on load) and the column, never from the delivered file's pixel size.
  const [photoRatios, setPhotoRatios] = useState<Record<string, number>>({});
  const activeIndex = sortedImages[selectedIndex] ? selectedIndex : 0;

  const imageCount = sortedImages.length;
  const hasNavigation = imageCount > 1;
  const hasThumbnails = showThumbnails && hasNavigation;
  const firstPhotoReady = Boolean(sortedImages[0] && (photoRatios[sortedImages[0].url] || failedImages[sortedImages[0].url]));
  // The first photo sets the height and the others fit inside it: what is under the photos does not move when they change
  // (mobile review 31/12: 122 px up and down).
  const firstUrl = sortedImages[0]?.url;
  const trackRatio = !firstUrl || failedImages[firstUrl] ? PLACEHOLDER_RATIO : photoRatios[firstUrl] ?? CATALOG_PHOTO_RATIO;

  const { track, showPhoto, followScroll, takeOver } = usePhotoTrack(imageCount, activeIndex, setSelectedIndex);
  const [viewerOpen, setViewerOpen] = useState(false);
  // The photo last seen full screen is the one left in the page.
  useEffect(() => {
    if (!viewerOpen) return;
    const box = track.current;
    box?.scrollTo({ left: activeIndex * box.clientWidth, behavior: "instant" });
  }, [viewerOpen, activeIndex, track]);

  function closeViewer() {
    setViewerOpen(false);
    // The focus goes to the photo left on screen, not to the one that opened the viewer.
    track.current?.children[activeIndex]?.querySelector("button")?.focus({ preventScroll: true });
  }

  function markImageFailed(url: string) {
    setFailedImages((current) => current[url] ? current : { ...current, [url]: true });
  }

  function markImageLoaded(url: string, image: HTMLImageElement) {
    const ratio = image.naturalWidth / image.naturalHeight;
    if (!Number.isFinite(ratio) || ratio <= 0) return;
    setPhotoRatios((current) => current[url] ? current : { ...current, [url]: ratio });
  }

  return (
    <div role="group" aria-label="Galería de fotos" className={`min-w-0 [--gallery-max-height:32rem] lg:[--gallery-max-height:42rem] [@media(max-height:500px)]:[--gallery-max-height:70dvh] ${hasThumbnails ? "lg:grid lg:grid-cols-[4.5rem_minmax(0,1fr)] lg:items-start lg:gap-4" : ""}`}>
      <div className={`@container relative min-w-0 ${hasThumbnails ? "lg:col-start-2 lg:row-start-1" : ""}`}>
        {/* Owner request 31/12: photos slide with the finger. Native scroll with snap, so vertical scrolling stays the browser's.
            The outer margins and inner paddings cancel out: they leave room for the photo shadow. */}
        <div
          ref={track}
          onScroll={hasNavigation && !viewerOpen ? followScroll : undefined}
          onPointerDown={takeOver}
          className="-mx-3 -mb-6 flex snap-x snap-mandatory items-start overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-smooth pb-6 [scrollbar-width:none] motion-reduce:scroll-auto"
          style={{ "--photo-height": `min(100cqw / ${trackRatio}, var(--gallery-max-height))`, height: "calc(var(--photo-height) + 1.5rem)" } as CSSProperties}
        >
          {(imageCount ? sortedImages : [null]).map((image, index) => {
            const unavailable = !image || failedImages[image.url];
            const photoRatio = unavailable ? null : photoRatios[image.url] ?? CATALOG_PHOTO_RATIO;
            return (
              <div key={image ? `${image.url}-${index}` : "placeholder"} aria-hidden={index !== activeIndex || undefined} className="flex h-(--photo-height) w-full shrink-0 snap-center snap-always items-center justify-center px-3">
                {unavailable ? (
                  <div className="flex aspect-[4/3] max-h-(--photo-height) w-full flex-col items-center justify-center rounded-3xl bg-[var(--boutique-ink,#102033)] px-12 text-center text-[var(--boutique-canvas,#F7F9FC)]" role="img" aria-label={`Imagen no disponible de ${productName}`}>
                    <span className="break-all text-5xl font-semibold">{placeholder}</span>
                    <span className="mt-3 text-sm">{hasNavigation ? "Imagen no disponible. Probá otra foto." : "Imagen no disponible."}</span>
                  </div>
                ) : (
                  // Originals come without dimensions: width/height are only the nominal 3:4 format; the style sets the size.
                  <button type="button" tabIndex={index === activeIndex ? undefined : -1} aria-haspopup="dialog" aria-label={`Ampliar foto ${index + 1} de ${productName}`}
                    onClick={() => setViewerOpen(true)}
                    className="relative block min-w-0 cursor-zoom-in rounded-3xl focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--boutique-focus,#637134)]"
                    style={{ width: `min(100%, calc(var(--photo-height) * ${photoRatio}))` }}>
                    <Image
                      src={image.url}
                      width={900}
                      height={1200}
                      sizes={MAIN_PHOTO_SIZES}
                      unoptimized={!canOptimizeImage(image.url)}
                      // The next photo is ready before the finger gets there, but never competes with the first one.
                      loading={index === 0 || (firstPhotoReady && Math.abs(index - activeIndex) <= 1) ? "eager" : "lazy"}
                      fetchPriority={index === 0 ? "high" : undefined}
                      draggable={false}
                      ref={(element) => {
                        if (!element?.complete || !element.currentSrc) return;
                        if (element.naturalWidth === 0) markImageFailed(image.url);
                        else markImageLoaded(image.url, element);
                      }}
                      alt={image.alt ?? productName}
                      className="block h-auto w-full rounded-3xl object-contain shadow-[var(--boutique-shadow,none)]"
                      style={{ aspectRatio: photoRatio ?? CATALOG_PHOTO_RATIO }}
                      onLoad={({ currentTarget }) => markImageLoaded(image.url, currentTarget)}
                      onError={() => markImageFailed(image.url)}
                    />
                    <span aria-hidden="true" className="absolute end-3 bottom-3 grid size-9 place-items-center rounded-full bg-[#fffcf6] text-[var(--boutique-olive,#444f25)] shadow-[0_1px_4px_#38291633]">
                      <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5M10.5 8v5M8 10.5h5" /></svg>
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {hasNavigation ? <>
          <p aria-live="polite" className="sr-only">{`Foto ${activeIndex + 1} de ${imageCount}`}</p>
          {/* A swipe that starts on an arrow would not move the photos: with a finger, swiping and the thumbnails are enough. */}
          <div className={hasThumbnails ? "pointer-coarse:hidden" : undefined}>
            <GalleryArrow direction="previous" onClick={() => showPhoto((activeIndex - 1 + imageCount) % imageCount)} />
            <GalleryArrow direction="next" onClick={() => showPhoto((activeIndex + 1) % imageCount)} />
          </div>
        </> : null}
      </div>
      {viewerOpen ? <PhotoViewer images={sortedImages} photoRatios={photoRatios} failedImages={failedImages} activeIndex={activeIndex}
        onSelect={setSelectedIndex} onClose={closeViewer} productName={productName} /> : null}

      {hasThumbnails ? (
        <div className="mt-3 flex flex-wrap justify-center gap-2.5 md:mt-4 md:gap-4 lg:col-start-1 lg:row-start-1 lg:mt-0 lg:flex-col lg:items-center lg:gap-3">
          {sortedImages.map((image, index) => (
            <button
              key={`${image.url}-${index}`}
              type="button"
              onClick={() => showPhoto(index)}
              className={`grid h-12 w-16 grid-rows-[minmax(0,1fr)] place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--boutique-olive,#003B73)] md:h-[4.25rem] md:w-[4.25rem] ${
                index === activeIndex ? "outline-2 outline-offset-2 outline-[var(--boutique-focus,#0072CE)]" : ""
              }`}
              aria-label={`Ver imagen ${index + 1} de ${productName}`}
              aria-pressed={index === activeIndex}
            >
              {failedImages[image.url] ? <span aria-hidden="true" className="text-lg text-[var(--boutique-muted,#45576A)]">—</span> : (
                <Image
                  src={image.url}
                  alt=""
                  width={68}
                  height={90}
                  sizes={THUMBNAIL_SIZES}
                  unoptimized={!canOptimizeImage(image.url)}
                  loading="lazy"
                  onError={() => markImageFailed(image.url)}
                  className="block h-auto max-h-full w-auto max-w-full rounded-lg object-contain"
                />
              )}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}


