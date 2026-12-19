// Catalogue d'une boutique (lot F) : s'ouvre par-dessus le dialogue (« Voir la marchandise »).
// Prix du jour, tendance, promo, indispensable, stock, remise du soir ; achat immédiat (livré demain / pour le prochain service).
import { useEffect, useRef, useState } from "react";
import { useUI } from "./store";
import { t } from "./i18n";
import { audio } from "../audio/audio";
import { game } from "../gameplay/game";
import { Icon } from "./icons";
import { UP_BY_ID } from "../data/upgrades";
import { CONS_BY_ID, SHOP_BY_ID, type ShopId } from "../data/shops";
import type { Quote } from "../gameplay/economy";
import "./shopfront.css";

const iconOf = (id: string) => UP_BY_ID[id]?.icon ?? CONS_BY_ID[id]?.icon ?? "dot";

function status(q: Quote, money: number): { text: string; cls: string } {
  switch (q.blocked) {
    case "owned": return { text: t("store.owned"), cls: "ok" };
    case "pending": return { text: t("store.pending"), cls: "info" };
    case "out": return { text: t("store.out"), cls: "bad" };
    case "soldout": return { text: t("store.soldout"), cls: "bad" };
    case "basket": return { text: t("store.basket"), cls: "info" };
    case "closed": return { text: t("store.closed"), cls: "bad" };
    case "locked": {
      const u = UP_BY_ID[q.id];
      if (u?.requires && !game.save.upgrades.includes(u.requires)) return { text: t("store.requires", { n: t(`up.${u.requires}.n`) }), cls: "bad" };
      const from = u?.unlock ?? CONS_BY_ID[q.id]?.unlock ?? 1;
      return { text: from > game.save.day ? t("store.from", { n: from }) : t("store.locked"), cls: "bad" };
    }
  }
  if (!q.affordable) return { text: t("store.need", { n: q.price - money }), cls: "poor" };
  return { text: q.kind === "upgrade" ? t("store.deliveryTomorrow") : t("store.forService"), cls: "ok" };
}

function Trend({ v }: { v: -1 | 0 | 1 }) {
  const k = v > 0 ? "trendUp" : v < 0 ? "trendDown" : "trendFlat";
  return <span className={"sf-trend t" + v} title={t(`store.${k}`)} aria-label={t(`store.${k}`)}>{v > 0 ? "↑" : v < 0 ? "↓" : "="}</span>;
}

export function ShopFront() {
  const { catalog, rev } = useUI();
  // Lot 18 : la sélection suit l'ARTICLE (identifiant), pas sa position. Avant : après un achat la liste se réordonne,
  // l'index restait le même et désignait un autre article (deux clics au même endroit = deux achats différents).
  const [selId, setSelId] = useState<string | null>(null);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const shopId = catalog as ShopId | null;
  const quotes: Quote[] = shopId ? game.town.catalogQuotes() : [];
  // Ordre d'affichage : achetables d'abord, puis le reste (déjà acquis en dernier)
  const rank = (q: Quote) => (q.blocked === null ? (q.affordable ? 0 : 1) : q.blocked === "owned" ? 4 : q.blocked === "pending" || q.blocked === "basket" ? 3 : 2);
  const list = [...quotes].sort((a, b) => rank(a) - rank(b) || (a.kind === b.kind ? 0 : a.kind === "upgrade" ? -1 : 1));
  const money = game.save.money;
  const sel = Math.max(0, list.findIndex((q) => q.id === selId));
  const setSel = (i: number) => setSelId(list[i]?.id ?? null);
  const cur = list[Math.min(sel, Math.max(0, list.length - 1))];

  useEffect(() => { setSelId(null); }, [shopId]);
  useEffect(() => { rows.current[sel]?.focus({ preventScroll: false }); }, [sel, shopId]);

  const buyIt = (q?: Quote) => {
    if (!q) return;
    if (q.blocked || !q.affordable) { audio.sfx("worry"); return; }
    game.town.buyItem(q.id);
  };
  const close = () => { audio.sfx("pop"); game.town.closeCatalog(); };

  useEffect(() => {
    if (!shopId) return;
    const onKey = (e: KeyboardEvent) => {
      // Les touches du catalogue ne doivent pas atteindre la boîte de dialogue : en fermant le catalogue (Échap),
      // React réinstalle aussitôt le clavier du dialogue, qui recevait la même touche (retour arrière involontaire).
      if (["ArrowUp", "KeyW", "ArrowDown", "KeyS", "Enter", "NumpadEnter", "Space", "Escape", "Backspace", "KeyB"].includes(e.code)) e.stopImmediatePropagation();
      switch (e.code) {
        case "ArrowUp": case "KeyW": e.preventDefault(); setSel((sel - 1 + list.length) % Math.max(1, list.length)); audio.sfx("place"); break;
 case "ArrowDown": case "KeyS": e.preventDefault(); setSel((sel + 1) % Math.max(1, list.length)); audio.sfx("place"); break;
        case "Enter": case "NumpadEnter": case "Space": e.preventDefault(); buyIt(cur); break;
 case "Escape": case "Backspace": case "KeyB": e.preventDefault(); close(); break;
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  if (!shopId) return null;
  const def = SHOP_BY_ID[shopId];
  const disc = quotes[0]?.discount ?? 0;
  void rev;
  return (
    <div className="sf" role="dialog" aria-modal="true" aria-label={`${def.name} — ${t("store.title")}`}>
      <header className="sf-head">
        <h2><Icon name={def.icon} /> {def.name} <small>· {t("store.title")}</small></h2>
        <div className="sf-tags">
   {disc > 0 && <span className="sf-disc">{t("store.discount", { n: Math.round(disc * 100) })}</span>}
          <span className="sf-money"><Icon name="coin" /> {t("store.money", { n: money })}</span>
        </div>
      </header>
      {list.length === 0 ? <p className="sf-empty">{t("store.empty")}</p> : (
 <div className="sf-main">
          <div className="sf-list" role="listbox" aria-label={t("store.title")}>
     {list.map((q, i) => {
       const st = status(q, money);
return (
         <button key={q.id} ref={(el) => { rows.current[i] = el; }} role="option" aria-selected={i === sel}
           className={"sf-row" + (i === sel ? " sel" : "") + (q.blocked ? " blocked" : "") + (!q.affordable && !q.blocked ? " poor" : "")}
           onClick={() => setSel(i)} onDoubleClick={() => buyIt(q)} title={t("store.rowHint")}>
    <span className="sf-ic"><Icon name={iconOf(q.id)} /></span>
           <span className="sf-n">
      <b>{game.town.itemName(q.id)}</b>
      <small className={"sf-st " + st.cls}>{st.text}</small>
    </span>
    <span className="sf-badges">
      {q.promo && <em className="b-promo">{t("store.promo")}</em>}
      {q.essential && <em className="b-ess">{t("store.essential")}</em>}
      {q.low && <em className="b-low">{t("store.low", { n: q.left ?? 0 })}</em>}
           </span>
           {q.blocked === "owned" ? <span className="sf-price done"><Icon name="check" /></span> : <span className={"sf-price" + (q.promo ? " promo" : "")}>{q.price} € <Trend v={q.trend} /></span>}
         </button>
);
     })}
   </div>
   {cur && (
     <aside className="sf-detail">
<div className="sf-big"><Icon name={iconOf(cur.id)} /></div>
       <h3>{game.town.itemName(cur.id)}</h3>
       <p>{game.town.itemDesc(cur.id)}</p>
<ul className="sf-facts">
         <li>{t("store.catalogPrice", { n: cur.base })} · <Trend v={cur.trend} /></li>
  {cur.kind === "consumable" && cur.left !== undefined && <li>{t("store.stock", { n: cur.left })}</li>}
         <li className={status(cur, money).cls}>{status(cur, money).text}</li>
</ul>
<button className="sf-buy" disabled={!!cur.blocked || !cur.affordable} onClick={() => buyIt(cur)}>
         {cur.blocked === "owned" ? t("store.owned") : t("store.buy", { n: cur.price })}
       </button>
     </aside>
   )}
 </div>
      )}
      <footer className="sf-foot">
        <span>{t("store.hint")}</span>
        <button className="sf-close" onClick={close}>{t("store.close")}</button>
      </footer>
    </div>
  );
}
