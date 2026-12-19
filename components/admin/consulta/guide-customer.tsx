"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { adminMoney } from "@/lib/admin/money";
import { ELECTRONICS_CATEGORY, productTraits } from "@/lib/admin/customer-reply";
import { answeredSteps, EMPTY_GUIDE, GUIDE_KINDS, guideQuestions, kindConfig, nextGuideStep, offerable, questionsText, recommendProducts, replyText, suggestedIds, type GuideKind, type GuideMatch, type GuideQuestion, type GuideState } from "@/lib/admin/product-guide";
import { getQuickCatalogPrimaryImage, type QuickCatalogProduct } from "@/lib/admin/quick-catalog";
import { AdminIcon } from "@/components/admin/admin-icons";
import { adminUi } from "@/components/admin/admin-ui";
import { ProductRow } from "./product-row";
import { More, PhotoTile, tileGrid } from "./reply-parts";
import { CopiedText, type Copy } from "./use-copy";

const KIND_PHOTOS: Partial<Record<GuideKind, string>> = {
  perfume: "/home/category-perfumes.webp", mate: "/home/category-mates.webp", termo: "/home/category-termos.webp",
  accesorio: "/home/category-accesorios.webp", regalo: "/home/regalo-perfumes-960.webp",
};
const focusTitle = (node: HTMLHeadingElement | null) => node?.focus({ preventScroll: true });
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** «60» is 60 mil: nobody asks for a 60 pesos product. */
function typedAmount(text: string) {
  const amount = Number(text.replace(/\D/g, ""));
  return amount > 0 && amount < 1000 ? amount * 1000 : amount;
}

export function GuideCustomer({ products, openId, setOpenId, copy, onOpenProduct }: {
  products: QuickCatalogProduct[]; openId: string | null; setOpenId: (id: string | null) => void; copy: Copy; onOpenProduct: (product: QuickCatalogProduct) => void;
}) {
  const [guide, setGuide] = useState<GuideState>(EMPTY_GUIDE);
  /** Null once the options are on screen. */
  const [step, setStep] = useState<string | null>("kind");
  const [changing, setChanging] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [picked, setPicked] = useState<readonly string[] | null>(null);
  const [edited, setEdited] = useState<{ from: string; text: string } | null>(null);
  const result = useMemo(() => recommendProducts(products, guide, showAll), [products, guide, showAll]);

  const options = offerable(result);
  const ids = picked ?? suggestedIds(result);
  const included = options.filter(match => ids.includes(match.product.id)).length;
  const suggested = replyText(result, ids);
  const message = edited?.from === suggested ? edited.text : suggested;

  const show = (next: string | null) => { setStep(next); setOpenId(null); copy.clear(); window.scrollTo({ top: 0 }); };
  const restart = (kind: GuideKind | null) => { setGuide({ ...EMPTY_GUIDE, kind }); setPicked(null); setShowAll(false); setChanging(false); show(kind ? "budget" : "kind"); };
  const advance = (next: GuideState, from: string) => { setGuide(next); setPicked(null); setChanging(false); show(changing ? null : nextGuideStep(next, from)); };
  const answer = (question: GuideQuestion, values: readonly string[]) => ({ ...guide, answers: { ...guide.answers, [question.key]: values } });
  const toggled = (question: GuideQuestion, value: string) => {
    const current = guide.answers[question.key] ?? [];
    return current.includes(value) ? current.filter(item => item !== value) : question.multiple ? [...current, value] : [value];
  };

  const answers = answeredSteps(guide).filter(item => item.step !== step);
  const question = guideQuestions(guide).find(({ key }) => key === step);
  const refine = guide.kind ? kindConfig(guide.kind).refine ?? [] : [];
  const refined = refine.flatMap(item => (guide.answers[item.key] ?? []).map(value => item.options.find(option => option.value === value)?.label));
  const charger = products.filter(product => product.category?.slug === ELECTRONICS_CATEGORY && product.status === "active").map(getQuickCatalogPrimaryImage).find(Boolean);

  const group = (title: string, matches: GuideMatch[], pickable = true) => matches.length ? <section className="mt-6">
    <h2 className="mb-2 text-lg font-semibold">{title}</h2>
    <ul className={adminUi.list}>{matches.map(({ product, percentage, fits, misses }) => <ProductRow key={product.id} product={product} products={products} copy={copy} percentage={percentage} onOpenProduct={onOpenProduct}
      why={fits.length + misses.length ? [...misses.map(capitalize), ...fits].slice(0, 3) : productTraits(product)}
      open={openId === product.id} onToggle={() => setOpenId(openId === product.id ? null : product.id)}
      pick={pickable ? { checked: ids.includes(product.id), onChange: () => setPicked(ids.includes(product.id) ? ids.filter(id => id !== product.id) : [...ids, product.id]) } : undefined} />)}</ul>
  </section> : null;

  return <>
    {answers.length ? <div role="group" aria-label="Lo que contestó" className="flex flex-wrap items-center gap-2">
      {answers.map(item => <button key={item.step} type="button" aria-label={`Cambiar: ${item.text}`} onClick={() => { setChanging(step === null); show(item.step); }} className={adminUi.chip}>{item.text}</button>)}
      <button type="button" onClick={() => restart(null)} className={adminUi.link + " px-2"}>Empezar de nuevo</button>
    </div> : null}

    {step !== null ? <div>
      <h2 key={step} ref={focusTitle} tabIndex={-1} className="mt-5 mb-3.5 text-[1.375rem] font-semibold tracking-tight outline-none">{step === "kind" ? "¿Qué busca?" : step === "budget" ? "¿Hasta cuánto, de contado?" : question?.title}</h2>
      {step === "kind" ? <div className={tileGrid + " lg:grid-cols-3"}>{(Object.keys(GUIDE_KINDS) as GuideKind[]).map(kind => <PhotoTile key={kind} label={GUIDE_KINDS[kind].label} image={KIND_PHOTOS[kind] ?? charger?.url ?? null} product={!KIND_PHOTOS[kind]} onClick={() => restart(kind)} />)}</div>
        : step === "budget" && guide.kind ? <Budget amounts={kindConfig(guide.kind).budgets} onAnswer={budget => advance({ ...guide, budget }, "budget")} />
        : question ? <Choices key={question.key} question={question} selected={guide.answers[question.key] ?? []}
          onChoose={value => question.multiple ? setGuide(answer(question, toggled(question, value))) : advance(answer(question, [value]), question.key)}
          onAny={() => advance(answer(question, []), question.key)} /> : null}
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1">
        {question?.multiple && guide.answers[question.key]?.length ? <button type="button" onClick={() => advance(guide, question.key)} className={adminUi.primary}>{changing || !nextGuideStep(guide, question.key) ? "Ver opciones" : "Seguir"}</button>
          : guide.kind && step !== "kind" && !changing && options.length ? <button type="button" onClick={() => { setPicked(null); show(null); }} className={adminUi.link}>Ver opciones ya</button> : null}
        <button type="button" onClick={() => copy.copy("questions", questionsText(guide, step))} className={adminUi.link}>Copiar las preguntas para el cliente</button>
      </div>
      <CopiedText id="questions" copied={copy.copied} />
    </div> : <>
      {refine.length ? <More title="Afinar" className="mt-4" hint={refined.join(", ") || refine.map(({ noun }) => noun.toLowerCase()).join(", ")}>
        <div className="grid gap-4">{refine.map(item => <fieldset key={item.key} className="min-w-0">
          <legend className="mb-2 text-sm font-semibold">{item.noun}</legend>
          <div className="flex flex-wrap gap-2">{item.options.map(({ value, label }) => <button key={value} type="button" aria-pressed={guide.answers[item.key]?.includes(value) ?? false} onClick={() => { setPicked(null); setGuide(answer(item, toggled(item, value))); }} className={adminUi.chip}>{label}</button>)}</div>
        </fieldset>)}</div>
      </More> : null}
      <p role="status" className="sr-only">{options.length} opciones</p>
      {!options.length ? <div className={adminUi.empty + " mt-5"}>
        <p className="text-lg font-semibold text-sf-heading">No hay nada con stock para ofrecerle</p>
        <p className="mt-1">{guide.answers.connector?.length ? "Los de otro conector no se muestran: no le sirven." : "Tocá una respuesta de arriba para cambiarla."}</p>
        <Link href="/admin/pedidos/nuevo" className={adminUi.secondary + " mt-4"}>Anotar encargo</Link>
      </div> : !result.exact.length ? <p className={adminUi.note + " mt-5"}>No hay nada que cumpla con todo. Esto es lo más cercano.</p> : null}
      {group("Para ofrecerle", result.exact)}
      {group(result.exact.length ? "También pueden andar" : "Lo más cercano", [...result.partial, ...result.closest])}
      {result.hidden ? <button type="button" onClick={() => { setPicked(ids); setShowAll(true); }} className={adminUi.link + " mt-1"}>Ver {result.hidden} más</button> : null}
      {group("Cumplen, pero están sin stock", result.unavailable, false)}
      {group("Para probar antes", result.decants, false)}
      {options.length ? <>
        <More title="Mensaje" className="mt-7" hint={included ? "se puede corregir" : "elegí al menos un producto"}>
          <label><span className="sr-only">Mensaje para el cliente</span><textarea rows={12} value={message} onChange={event => setEdited({ from: suggested, text: event.target.value })} className={adminUi.field + " py-3 leading-relaxed"} /></label>
        </More>
        {copy.copied?.ok ? null : <CopiedText id="reply" copied={copy.copied} />}
        <div className="sticky bottom-0 z-10 -mx-4 mt-4 flex items-center justify-between gap-4 border-t border-sf-border bg-sf-canvas/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-t-2xl">
          <span className="text-sf-muted max-sm:hidden">{included ? `${included} en la respuesta` : "Elegí al menos un producto"}</span>
          <button type="button" disabled={!included || !message.trim()} onClick={() => copy.copy("reply", message)} className={adminUi.primary + " max-sm:w-full"}>
            {copy.copied?.id === "reply" && copy.copied.ok && copy.copied.text === message ? <><AdminIcon name="check" className="size-5" /><span role="status">Respuesta copiada</span></> : `Copiar respuesta${included ? ` con ${included}` : ""}`}
          </button>
        </div>
      </> : null}
    </>}
  </>;
}

const choiceGrid = "grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]";

function Budget({ amounts, onAnswer }: { amounts: readonly number[]; onAnswer: (budget: number | null) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("amount") as HTMLInputElement;
    const amount = typedAmount(input.value);
    if (amount) onAnswer(amount); else input.focus();
  }
  return <>
    <div className={choiceGrid}>
      {amounts.map(amount => <button key={amount} type="button" onClick={() => onAnswer(amount)} className={adminUi.choice}>Hasta {adminMoney(amount)}</button>)}
      <button type="button" onClick={() => onAnswer(null)} className={adminUi.choiceSoft}>No dijo</button>
    </div>
    <form onSubmit={submit} className="mt-4 flex max-w-[340px] items-end gap-2.5">
      <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-semibold">Otro monto<input name="amount" inputMode="numeric" autoComplete="off" placeholder="$60.000" className={adminUi.field} /></label>
      <button type="submit" className={adminUi.secondary}>Listo</button>
    </form>
  </>;
}

function Choices({ question, selected, onChoose, onAny }: { question: GuideQuestion; selected: readonly string[]; onChoose: (value: string) => void; onAny: () => void }) {
  const [all, setAll] = useState(!question.visible);
  const options = all ? question.options : question.options.filter(({ value }, index) => index < (question.visible ?? 0) || selected.includes(value));
  return <div className={choiceGrid}>
    {options.map(({ value, label }) => <button key={value} type="button" aria-pressed={question.multiple ? selected.includes(value) : undefined} onClick={() => onChoose(value)} className={adminUi.choice}>{label}</button>)}
    {all ? null : <button type="button" onClick={() => setAll(true)} className={adminUi.choiceSoft}>Más aromas</button>}
    <button type="button" onClick={onAny} className={adminUi.choiceSoft}>Da lo mismo</button>
  </div>;
}
