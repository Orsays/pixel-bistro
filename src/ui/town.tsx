// Interface de la soirée en ville (lot F) : bandeau, invite devant les portes, liste des boutiques (navigation tactile),
// livraisons et panier, menu pause. Le dialogue et le catalogue s'affichent par-dessus (dialogbox.tsx, shopfront.tsx).
import { useUI, type TownShop } from "./store";
import type { Tier } from "../systems/relations";
import { t } from "./i18n";
import { game } from "../gameplay/game";
import { audio } from "../audio/audio";
import { Icon } from "./icons";
import { openSettings } from "./screens";
import "./town.css";

// Étoiles = palier de relation (0 Inconnu … 4 Proche), systems/relations.ts.
const HEARTS: Record<Tier, number> = { stranger: 0, acquaintance: 1, regular: 2, friend: 3, close: 4 };

function ShopRow({ s }: { s: TownShop }) {
  return (
    <button className={"tw-shop" + (s.open ? "" : " closed") + (s.visited ? " visited" : "")}
      onClick={() => { audio.start(); audio.sfx("pop"); game.town.goTo(s.id as any); }}
      aria-label={`${s.name} — ${s.open ? t("city.open") : t("city.closed")}`}>
      <span className="tw-ic"><Icon name={s.species} /></span>
      <span className="tw-n">
 <b>{s.name}</b>
        <small>{s.vendor} · {s.open ? (s.until ? t("city.until", { h: s.until }) : t("city.open")) : t("city.closed")}</small>
      </span>
      <span className="tw-side">
 <span className="tw-hearts" title={t(`city.rel.${s.relation}`)}>{[0, 1, 2, 3].map((k) => <Icon key={k} name={k < HEARTS[s.relation] ? "star" : "starEmpty"} />)}</span>
 {s.promo && <em className="tw-promo">{t("city.promo")}</em>}
        {s.visited && <em className="tw-visited">{t("city.visited")}</em>}
      </span>
    </button>
  );
}

export function TownHud() {
  const { town: v, shopDialog } = useUI();
  if (!v || shopDialog) return null;
  return (
    <div className="tw">
      <header className="tw-top">
        <div><b>{t("city.title")}</b> <span>· {t("city.eve", { n: v.day })}</span></div>
 <div className="tw-money"><Icon name="coin" /> {v.money} €</div>
      </header>

      {!v.touch && <div className="tw-cross" aria-hidden="true" />}
      {v.prompt && <div className={"tw-prompt" + (v.promptOk ? "" : " no")}>{!v.touch && v.promptOk && <kbd>E</kbd>} {v.prompt}</div>}
      {v.toast && <div key={v.toastKey} className="tw-toast">{v.toast}</div>}

      <aside className={"tw-panel" + (v.touch ? " touch" : "") + (v.locked && !v.menu ? " locked" : "") + (v.menu ? " front" : "")}>
        <h3>{t("city.shops")}</h3>
        {v.locked && !v.menu && <small className="tw-esc">{t("city.escList")}</small>}
        {v.shops.map((s) => <ShopRow key={s.id} s={s} />)}
        <div className="tw-cart">
   {v.pending.length > 0 && <p><Icon name="house" /> {t("city.pending", { n: v.pending.join(", ") })}</p>}
          {v.basket.length > 0 && <p><Icon name="gift" /> {t("city.basket", { n: v.basket.join(", ") })}</p>}
 </div>
        <button className="tw-home" onClick={() => { audio.sfx("pop"); game.town.leave(); }}><Icon name="lantern" /> {t("city.home")}</button>
      </aside>

      <footer className="tw-hint">{v.touch ? t("city.hintTouch") : t("city.hintPc")}</footer>

      {v.needClick && <button className="tw-click" onClick={() => game.town.resume()}>{t("city.clickToResume")}</button>}

      {v.menu && (
        <div className="tw-menu" role="dialog" aria-modal="true" aria-label={t("city.pause")}>
          <div className="tw-menu-box">
     <h2>{t("city.pause")}</h2>
     <button className="btn primary" onClick={() => game.town.setMenu(false)}>{t("city.resume")}</button>
     <button className="btn" onClick={() => { game.town.leave(); }}>{t("city.home")}</button>
     <button className="btn" onClick={() => openSettings()}><Icon name="gear" /> {t("ui.settings")}</button>
            <button className="btn" onClick={() => game.quitToMenu()}>{t("ui.toMenu")}</button>
   </div>
        </div>
      )}
    </div>
  );
}
