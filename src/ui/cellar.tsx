// Panneau de la cave (phase 2 / lot 8) : bocal du jour à ranger, ingrédients rares utilisables pendant le service.
// Le service est en pause tant que le panneau est ouvert (game.openCellarPanel / closeCellar). Échap : remonter.
import { useEffect } from "react";
import { t } from "./i18n";
import { useUI } from "./store";
import { game } from "../gameplay/game";
import { ITEM_BY_ID } from "../data/items";
import { Icon } from "./icons";
import { Btn } from "./screens";
import "./cellar.css";

export function CellarPanel() {
  const { cellar: c } = useUI();
  const open = !!c;
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); game.closeCellar(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  if (!c) return null;
  const jar = ITEM_BY_ID[c.jar];
  const limit = c.active.length >= c.usedMax;
  return (
    <div className="screen cellar" role="dialog" aria-label={t("cellar.title")}>
      <div className="panel">
        <h2><Icon name="key" /> {t("cellar.title")}</h2>
        <p className="cellar-intro">{t(c.first ? "cellar.first" : "cellar.intro")}</p>
        <section className="cellar-jar" data-jar={c.jar}>
          <span className="cellar-ico"><Icon name={jar.icon} /></span>
          <div><b>{t("cellar.jar")}</b><span>{t("inv.item." + c.jar)}</span></div>
          <Btn kind="primary" disabled={c.jarTaken || c.jarFull} onClick={() => game.cellarTakeJar()}>
            {c.jarTaken ? t("cellar.taken") : c.jarFull ? t("cellar.full") : t("cellar.take")}
          </Btn>
        </section>
        <h3>{t("cellar.owned")} <small>{t("cellar.active", { a: c.active.length, b: c.usedMax })}</small></h3>
        {c.owned.length === 0 ? <p className="cellar-empty">{t("cellar.empty")}</p> : (
          <ul className="cellar-list">
            {c.owned.map((r) => (
              <li key={r.id} data-rare={r.id} className={c.active.includes(r.id) ? "on" : ""}>
                <span className="cellar-ico"><Icon name={r.icon} /></span>
                <span className="cellar-name">{t("inv.item." + r.id)} <small>x{r.n}</small></span>
                <span className="cellar-fx">{Object.keys(r.fx).map((k) => t("cellar.fx." + k)).join(", ")}</span>
                <Btn disabled={limit} onClick={() => game.cellarUse(r.id)}>{t("cellar.use")}</Btn>
              </li>
            ))}
          </ul>
        )}
        {c.note && <p key={c.noteKey} className="cellar-note" aria-live="polite">{c.note}</p>}
        <Btn kind="primary" onClick={() => game.closeCellar()}>{t("cellar.close")}</Btn>
      </div>
    </div>
  );
}
