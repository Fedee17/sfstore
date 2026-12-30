"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { AddToCartButton } from "@/components/add-to-cart-button";
import { reducedMotionQuery, useCarouselPause, useCarouselRotation } from "@/components/use-carousel-rotation";
import { brand, brandLinks } from "@/lib/brand";
import { getHomeCardPricing } from "@/lib/catalog/home-card-presentation";
import type { HomeReel } from "@/lib/instagram/home-reels";
import { formatWebPrice } from "@/lib/web-transfer-pricing";
import styles from "./home-reels.module.css";

const newTab = <span className="sr-only"> (se abre en una pestaña nueva)</span>;
const icons = { play: "M8 5.5v13l11-6.5z", pause: "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z", previous: "m15 6-6 6 6 6", next: "m9 6 6 6-6 6" };
const Icon = ({ name }: { name: keyof typeof icons }) => <svg aria-hidden="true" viewBox="0 0 24 24" data-line={name === "previous" || name === "next" || undefined}><path d={icons[name]} /></svg>;

function ReelProduct({ entry: { product, available } }: { entry: HomeReel["products"][number] }) {
  const pricing = getHomeCardPricing(product);
  const href = `/producto/${product.slug}`;
  return (
    <li className={styles.product}>
      {product.primaryImageUrl ? <img src={product.primaryImageUrl} alt="" width={84} height={84} loading="lazy" decoding="async" className={styles.productPhoto} /> : <span aria-hidden="true" className={styles.productPhoto} />}
      <div className={styles.productText}>
        <Link href={href} className={styles.productName}>{product.name}</Link>
        {available && pricing ? <p className={styles.productPrice}>{product.homePriceFrom ? "Desde " : ""}<strong>{formatWebPrice(pricing.special)}</strong> de contado</p>
          : <p className={styles.productPrice}>Agotado</p>}
      </div>
      <div className={styles.productAction}>
        {available && product.kind !== "family" ? <AddToCartButton product={product} buttonClassName={styles.buy} />
          : <Link href={href} className={styles.view}>{available ? "Elegir opción" : "Ver producto"}<span className="sr-only"> {product.name}</span></Link>}
      </div>
    </li>
  );
}

/** Two products at a time (owner request 30/12), sliding on by themselves until the visitor points at, touches or focuses them. */
function ReelProducts({ products }: { products: HomeReel["products"] }) {
  const track = useRef<HTMLUListElement>(null);
  const [visible, setVisible] = useState(false);
  const [hovering, setHovering] = useState(false);
  const { stopped, hold, pause } = useCarouselPause(8000);
  const moves = products.length > 2;

  useEffect(() => {
    if (!track.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.5 });
    observer.observe(track.current);
    return () => observer.disconnect();
  }, []);

  function turn(direction: 1 | -1) {
    const list = track.current;
    if (!list) return;
    const [first, second] = list.children as unknown as HTMLElement[];
    const step = second.offsetLeft - first.offsetLeft;
    const at = Math.round(list.scrollLeft / step);
    const last = products.length - 2;
    const next = direction > 0 ? (at >= last ? 0 : Math.min(at + 2, last)) : (at <= 0 ? last : Math.max(at - 2, 0));
    list.scrollTo({ left: next * step, behavior: window.matchMedia(reducedMotionQuery).matches ? "auto" : "smooth" });
  }
  useCarouselRotation(moves && visible && !hovering && !stopped, () => turn(1));

  return (
    <div onPointerEnter={event => { if (event.pointerType === "mouse") setHovering(true); }} onPointerLeave={() => setHovering(false)} onPointerDown={pause}
      onFocus={event => { if (event.target.matches(":focus-visible")) hold(); }} onBlur={pause}>
      <div className={styles.count}>
        <p>En este video{products.length > 1 ? `: ${products.length} productos` : ""}</p>
        {moves ? <div className={styles.turns}>
          <button type="button" className={styles.arrow} aria-label="Productos anteriores" onClick={() => turn(-1)}><Icon name="previous" /></button>
          <button type="button" className={styles.arrow} aria-label="Más productos" onClick={() => turn(1)}><Icon name="next" /></button>
        </div> : null}
      </div>
      <ul ref={track} aria-label="Productos de este video" className={styles.products} data-many={products.length > 1 || undefined}>{products.map(entry => <ReelProduct key={entry.product.id} entry={entry} />)}</ul>
    </div>
  );
}

/**
 * «Mirá antes de elegir» (owner requests 25/12): the reels of the store's Instagram fanned out like cards, playing like
 * stories, with the products they show. On screen the reel in front plays silently and hands over to the next one; no
 * video is requested before that, nor with reduced motion or data saving until it is played. A reel whose
 * file fails opens in Instagram.
 */
export function HomeReels({ reels }: { reels: HomeReel[] }) {
  const [selectedId, setSelectedId] = useState(reels[0].id);
  const [mode, setMode] = useState<"preview" | "playing" | "paused">("preview");
  const [sound, setSound] = useState(false);
  const [visible, setVisible] = useState(false);
  const [preview, setPreview] = useState(false);
  const [shownId, setShownId] = useState<string | null>(null);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const fan = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  /** The visitor is on the products: the reel repeats instead of taking them away. */
  const browsing = useRef(false);
  const touch = useRef<{ x: number; moved: boolean }>({ x: 0, moved: false });

  const index = Math.max(0, reels.findIndex(entry => entry.id === selectedId));
  const reel = reels[index];
  const fileOf = (entry: HomeReel) => failed.has(entry.id) ? null : entry.video;
  const video = fileOf(reel);
  const playing = visible && Boolean(video) && (mode === "playing" || (mode === "preview" && preview));

  useEffect(() => {
    if (!fan.current) return;
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      setPreview(!saving && !window.matchMedia(reducedMotionQuery).matches);
    }, { threshold: 0.5 });
    observer.observe(fan.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = player.current;
    if (!element) return;
    element.muted = !sound;
    if (!playing) return element.pause();
    // Only a browser that refuses to start lands here; a change of reel interrupts the play and is not a refusal.
    element.play().catch((error: unknown) => { if (error instanceof DOMException && error.name === "NotAllowedError") { setSound(false); setMode("paused"); } });
  }, [playing, sound, video]);

  function show(position: number) {
    browsing.current = false;
    bar.current?.style.setProperty("--progress", "0");
    setSelectedId(reels[(position + reels.length) % reels.length].id);
  }
  function choose(position: number) {
    show(position);
    setMode(current => current === "paused" ? "playing" : current);
  }
  /** The reel ended: the next one that can be played here, or this one again. */
  function handOver() {
    const next = browsing.current ? index : reels.map((_, step) => (index + step + 1) % reels.length).find(position => fileOf(reels[position])) ?? index;
    if (next !== index) return show(next);
    void player.current?.play().catch(() => setMode("paused"));
  }
  function pressStage() {
    if (touch.current.moved) return;
    if (sound) return setMode(playing ? "paused" : "playing");
    if (player.current) player.current.currentTime = 0;
    setSound(true);
    setMode("playing");
  }
  function release(event: PointerEvent) {
    const distance = event.clientX - touch.current.x;
    touch.current.moved = event.pointerType !== "mouse" && Math.abs(distance) > 40;
    if (touch.current.moved && reels.length > 1) choose(index + (distance < 0 ? 1 : -1));
  }

  const half = Math.floor(reels.length / 2);
  return (
    <section id="reels" aria-labelledby="reels-title" className="mx-auto max-w-6xl px-3 py-6 sm:px-8 lg:py-10 min-[73.75rem]:max-w-none min-[73.75rem]:px-0">
      <div className={styles.panel}>
        <header className={styles.head}>
          <h2 id="reels-title" className={styles.heading}>Mirá antes de elegir</h2>
          <p className={styles.lead}>Los abrimos, los comparamos y te los mostramos de cerca. ¿Te gustó? Sumalo al carrito desde acá.</p>
          <a href={brandLinks.instagram} target="_blank" rel="noopener noreferrer" className={styles.follow}>Seguinos en @{brand.instagram}{newTab}</a>
        </header>

        <div className={styles.show}>
          <div ref={fan} className={styles.fan} onPointerDown={event => { touch.current = { x: event.clientX, moved: false }; }} onPointerUp={release}>
            {reels.map((entry, position) => {
              const offset = reels.length === 1 ? 0 : (position - index + reels.length + half) % reels.length - half;
              const cover = entry.cover ? <img src={entry.cover} alt="" width={360} height={640} loading="lazy" decoding="async" draggable={false} /> : <span className={styles.noCover}>{entry.title}</span>;
              return <button key={entry.id} type="button" tabIndex={-1} aria-hidden="true" onClick={() => { if (offset && !touch.current.moved) choose(position); }} className={styles.card} data-front={offset === 0 || undefined} data-far={Math.abs(offset) > 2 || undefined}
                style={{ "--offset": offset, "--depth": Math.abs(offset) } as CSSProperties}>{cover}</button>;
            })}
            <div className={styles.stage}>
              {/* One player for every reel: phones keep the sound allowed on it. */}
              {visible || mode !== "preview" || shownId ? <video ref={player} src={video ?? undefined} muted playsInline preload="none" aria-hidden="true" className={styles.video} data-on={(video && shownId === reel.id) || undefined}
                onPlaying={() => setShownId(reel.id)} onEnded={handOver}
                onTimeUpdate={event => { const { currentTime, duration } = event.currentTarget; if (duration > 0) bar.current?.style.setProperty("--progress", String(currentTime / duration)); }}
                onError={() => { if (video) setFailed(current => new Set(current).add(reel.id)); }} /> : null}
              <span aria-hidden="true" className={styles.bars}>{reels.map((entry, position) => <span key={entry.id} ref={position === index ? bar : undefined} data-state={position < index ? "seen" : position === index ? "now" : undefined} />)}</span>
              {video ? <button type="button" onClick={pressStage} className={styles.press}>
                <span className={styles.pill}><Icon name={sound && playing ? "pause" : "play"} />{!sound ? "Ver con sonido" : playing ? "Pausar" : "Seguir viendo"}</span>
                <span className="sr-only">: {reel.title}</span>
              </button> : <a href={reel.permalink} target="_blank" rel="noopener noreferrer" className={styles.press}><span className={styles.pill}>Ver en Instagram{newTab}</span></a>}
              {!sound && playing ? <button type="button" onClick={() => setMode("paused")} className={styles.still} aria-label="Pausar la vista previa"><Icon name="pause" /></button> : null}
            </div>
          </div>
          {reels.length > 1 ? <div className={styles.moves}>
            <button type="button" className={styles.arrow} aria-label="Video anterior" onClick={() => choose(index - 1)}><Icon name="previous" /></button>
            <span>{index + 1} de {reels.length}</span>
            <button type="button" className={styles.arrow} aria-label="Video siguiente" onClick={() => choose(index + 1)}><Icon name="next" /></button>
          </div> : null}
        </div>

        <div key={reel.id} className={styles.details} onPointerEnter={() => { browsing.current = true; }} onPointerLeave={event => { if (event.pointerType === "mouse") browsing.current = false; }}
          onFocus={() => { browsing.current = true; }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) browsing.current = false; }}>
          <h3 className={styles.title}>{reel.title}</h3>
          {reel.products.length ? <ReelProducts products={reel.products} />
            : <Link href="/buscar" className={styles.browse}>Ver todos los productos</Link>}
        </div>
      </div>
    </section>
  );
}
