// Livre de recettes (lot C) : couverture cuir, onglets par chapitre, double page papier (sommaire / fiche), épingles.
// Les fiches sont générées par gameplay/cookbook.ts depuis les vraies règles. Accès : menu principal, pause, bouton du HUD,
// touche « Livre » (B par défaut, remappable). Clavier, manette et tactile. Styles : recipebook.css.
import { useEffect, useRef, useState } from "react";
import "./recipebook.css";
import { t } from "./i18n";
import { ui, useUI } from "./store";
import { game } from "../gameplay/game";
import { getSettings } from "../core/settings";
import { loadSlot, writeSlot, newSave, type SaveData } from "../core/save";
import { RECIPES, RECIPE_BY_ID, type Recipe, type Cat } from "../data/recipes";
import { computeStats, priceOf } from "../gameplay/progression";
import { BOOK_CATS, MAX_PINS, stepsOf, ingredientsOf, difficultyOf, tipOf, isUnlocked, unlockHint, togglePin, type BookLine } from "../gameplay/cookbook";
import { audio } from "../audio/audio";
import { Icon } from "./icons";

/** Partie consultée : celle en cours, sinon la dernière jouée, sinon une partie neuve (jour 1, rien d'enregistré). */
function bookContext(): { s: SaveData; save: () => void } {
  if (game.hasSave) return { s: game.save, save: () => game.persist() };
  const last = [1, 2, 3].map((n) => ({ n, d: loadSlot(n) })).filter((x) => x.d).sort((a, b) => b.d!.updated - a.d!.updated)[0];
  if (last) return { s: last.d!, save: () => writeSlot(last.n, last.d!) };
  return { s: newSave(), save: () => {} };
}
/** Texte d'une ligne : les variables `*Key` sont traduites, `times` préfixe « 2× ». */
export function lineText(l: BookLine) {
  const v: Record<string, string | number> = {};
  for (const [k, x] of Object.entries(l.vars ?? {})) if (k.endsWith("Key")) v[k.slice(0, -3)] = t(String(x)); else v[k] = x;
  const s = t(l.key, v);
  return l.vars?.times ? `${t("book.times", { n: l.vars.times })} ${s}` : s;
}
const keyLabel = (code: string) => code.replace(/^(Key|Digit)/, "");

export function RecipeBook() {
  useUI();
  const ctx = useRef(bookContext()).current; const s = ctx.s;
  const stats = computeStats(s);
  const [cat, setCat] = useState<Cat>(() => (RECIPE_BY_ID[s.cookbook.pins[0]]?.cat ?? "burger"));
  const list = RECIPES.filter((r) => r.cat === cat);
  const [sel, setSel] = useState(0);
  const [, bump] = useState(0); const [full, setFull] = useState(false);
  const r: Recipe = list[Math.min(sel, list.length - 1)];
  const open = isUnlocked(r, s);
  const unlockedN = RECIPES.filter((x) => isUnlocked(x, s)).length;
  const close = () => { ui.set({ screen: (game.bookBack === "recipes" ? "menu" : game.bookBack) as any }); };
  const setChapter = (d: number) => { const i = BOOK_CATS.indexOf(cat); setCat(BOOK_CATS[(i + d + BOOK_CATS.length) % BOOK_CATS.length]); setSel(0); setFull(false); audio.sfx("place"); };
  const move = (d: number) => { setSel((v) => (v + d + list.length) % list.length); setFull(false); audio.sfx("pop"); };
  const pin = () => { if (!open) return; const ok = togglePin(s.cookbook, r.id); setFull(!ok); if (ok) { ctx.save(); audio.sfx("stamp"); } bump((x) => x + 1); };
  // Clavier + manette (refs : les gestionnaires voient toujours l'état courant).
  const act = useRef({ close, setChapter, move, pin }); act.current = { close, setChapter, move, pin };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const a = act.current, c = e.code;
      if (c === "Escape" || getSettings().keys.recipes?.includes(c)) { e.preventDefault(); a.close(); }
      else if (c === "ArrowDown" || c === "KeyS") { e.preventDefault(); a.move(1); }
      else if (c === "ArrowUp" || c === "KeyW") { e.preventDefault(); a.move(-1); }
      else if (c === "ArrowRight" || c === "KeyE" || c === "PageDown" || c === "KeyD") { e.preventDefault(); a.setChapter(1); }
      else if (c === "ArrowLeft" || c === "KeyQ" || c === "PageUp" || c === "KeyA") { e.preventDefault(); a.setChapter(-1); }
      else if ((c === "Enter" || c === "Space") && !(e.target as HTMLElement)?.closest?.("button")) { e.preventDefault(); a.pin(); }
    };
    let raf = 0, prev: boolean[] = [];
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const p = navigator.getGamepads?.()[0]; if (!p) return;
      const now = [12, 13, 4, 5, 0, 1, 14, 15].map((i) => !!p.buttons[i]?.pressed); const a = act.current;
      const edge = (k: number) => now[k] && !prev[k];
      if (edge(0)) a.move(-1); if (edge(1)) a.move(1); if (edge(2) || edge(6)) a.setChapter(-1); if (edge(3) || edge(7)) a.setChapter(1); if (edge(4)) a.pin(); if (edge(5)) a.close();
      prev = now;
    };
    window.addEventListener("keydown", onKey); raf = requestAnimationFrame(poll);
    return () => { window.removeEventListener("keydown", onKey); cancelAnimationFrame(raf); };
  }, []);
  // Le sommaire garde la recette choisie visible.
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => { listRef.current?.querySelector(".bk-item.on")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [sel, cat]);
  const st = s.cookbook.stats[r.id]; const pinned = s.cookbook.pins.includes(r.id);
  const diff = difficultyOf(r);
  return (
    <div className={"screen bkscreen" + (getSettings().reduceMotion ? " bk-calm" : "")}>
      <div className="book" role="dialog" aria-label={t("book.title")}>
        <nav className="bk-tabs" role="tablist" aria-label={t("book.title")}>
          {BOOK_CATS.map((c) => (
     <button key={c} role="tab" aria-selected={c === cat} className={"bk-tab" + (c === cat ? " on" : "")} onClick={() => { setCat(c); setSel(0); setFull(false); audio.sfx("place"); }}>
       <Icon name={RECIPES.find((x) => x.cat === c)!.icon} /><span>{t("book.cat." + c)}</span>
     </button>))}
 </nav>
        <div className="bk-spread">
   <section className="bk-page bk-index">
     <h2>{t("book.cat." + cat)}</h2>
     <ol className="bk-list" ref={listRef}>
       {list.map((x, i) => { const u = isUnlocked(x, s); return (
         <li key={x.id}>
    <button className={"bk-item" + (i === sel ? " on" : "") + (u ? "" : " locked")} aria-current={i === sel} onClick={() => { setSel(i); setFull(false); audio.sfx("pop"); }}>
      <span className="bk-ico"><Icon name={x.icon} /></span>
      <span className="bk-name">{u ? t("recipe." + x.id) : t("book.locked")}</span>
      {s.cookbook.pins.includes(x.id) && <Icon name="star" className="bk-pinmark" label={t("book.pinned")} />}
    </button>
  </li>); })}
            </ol>
     <p className="bk-count">{t("book.count", { a: unlockedN, b: RECIPES.length })}</p>
          </section>
          <article key={r.id} className={"bk-page bk-sheet" + (open ? "" : " locked")} aria-live="polite">
     <header className="bk-head">
       <span className="bk-plate"><Icon name={r.icon} /></span>
       <div><h3>{open ? t("recipe." + r.id) : t("book.locked")}</h3>
         {open && <p className="bk-facts">
    <span><b>{t("book.price")}</b> {priceOf(r, stats)} €</span>
    <span><b>{t("book.diff")}</b> <i className="bk-pips" aria-hidden="true">{[1, 2, 3].map((k) => <em key={k} className={k <= diff ? "on" : ""} />)}</i> {t("book.diff" + diff)}</span>
         </p>}
       </div>
{pinned && <span className="bk-stamp">{t("book.pinned")}</span>}
     </header>
     {open ? <>
       <p className="bk-stats">{st ? <>{t("book.served", { n: st.n })} — {t("book.best", { q: Math.round(st.best * 100) })}</> : t("book.never")}</p>
       <h4>{t("book.ings")}</h4>
       <ul className="bk-ings">{ingredientsOf(r).map((g) => <li key={g.id}><Icon name={g.icon} /><span>{t("ing." + g.id)}</span>{g.n > 1 && <b>×{g.n}</b>}</li>)}</ul>
       <h4>{t("book.steps")}</h4>
       <ol className="bk-steps">{stepsOf(r, stats.chopClicks).map((l, i) => <li key={i}><Icon name={l.icon} /><span>{lineText(l)}</span></li>)}</ol>
       <p className="bk-tip"><Icon name={tipOf(r).icon} /><span><b>{t("book.tip")}</b> {lineText(tipOf(r))}</span></p>
       <div className="bk-actions">
         <button className={"bk-btn" + (pinned ? "" : " primary")} onClick={pin} aria-pressed={pinned}><Icon name="star" />{t(pinned ? "book.unpin" : "book.pin")} <small>({s.cookbook.pins.length}/{MAX_PINS})</small></button>
         {full && <span className="bk-warn" role="status"><Icon name="alert" />{t("book.pinsFull")}</span>}
       </div>
     </> : <p className="bk-hint"><Icon name={unlockHint(r, s).icon} /><span>{lineText(unlockHint(r, s))}</span></p>}
   </article>
        </div>
 <footer className="bk-foot">
   <small>{t("book.help")}</small>
          {getSettings().controls === "pc" && <small>{t("book.helpPins", { k: keyLabel(getSettings().keys.recipes?.[0] ?? "KeyB") })}</small>}
   <button className="bk-btn bk-close" onClick={close}><Icon name="cross" />{t("ui.close")}</button>
 </footer>
      </div>
    </div>
  );
}

/** Fiches épinglées (HUD, touche « Livre » maintenue) : compactes, opaques, dans le même papier que les tickets. */
export function PinnedCards({ pins, chop }: { pins: string[]; chop: number }) {
  return (
    <aside className="pins" aria-label={t("book.pinsTitle")}>
      <div className="pins-bar"><Icon name="book" /><b>{t("book.pinsTitle")}</b></div>
      {pins.length === 0 && <p className="pin-card empty">{t("book.noPins")}</p>}
      {pins.map((id) => { const r = RECIPE_BY_ID[id]; if (!r) return null; const steps = stepsOf(r, chop).filter((l) => l.key !== "book.step.serve"); return (
        <div key={id} className="pin-card">
          <div className="pin-head"><Icon name={r.icon} /><b>{t("recipe." + id)}</b></div>
          <ol className="pin-steps">{steps.map((l, i) => <li key={i} title={lineText(l)}><Icon name={l.icon} />{l.vars?.times ? <sup>{l.vars.times}</sup> : null}</li>)}</ol>
          {steps.filter((l) => l.key === "book.step.cook" || l.key === "book.step.cookSafe").map((l, i) => <small key={i} className="pin-note"><Icon name="timer" />{lineText(l)}</small>)}
        </div>); })}
    </aside>
  );
}
