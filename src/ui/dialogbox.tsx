// Boîte de dialogue avec les vendeurs (lot F) : portrait animé selon l'humeur, relation, réplique « machine à écrire »,
// choix au clavier (↑↓ / W S, Entrée, Échap) ou à la souris / au doigt. Tout le texte arrive déjà traduit (store.shopDialog).
import { useEffect, useRef, useState } from "react";
import type { Tier } from "../systems/relations";
import { useUI } from "./store";
import { t } from "./i18n";
import { audio } from "../audio/audio";
import { game } from "../gameplay/game";
import { getSettings } from "../core/settings";
import { Icon } from "./icons";
import "./dialogbox.css";

// Étoiles = palier de relation (0 Inconnu … 4 Proche), systems/relations.ts.
const HEARTS: Record<Tier, number> = { stranger: 0, acquaintance: 1, regular: 2, friend: 3, close: 4 };

export function DialogBox() {
  const { shopDialog: d, catalog } = useUI();
  const [shown, setShown] = useState(0);
  const [sel, setSel] = useState(0);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const text = d?.text ?? "";
  const typing = shown < text.length;
  // Lot 18 : « tout afficher » (clic, Échap) arrête la machine à écrire. Avant, son minuteur continuait et ramenait le
  // texte en arrière : le clic était perdu (un clic sur un choix pendant l'écriture ne faisait rien).
  const revealed = useRef(false);
  const reveal = () => { revealed.current = true; setShown(text.length); };

  // Machine à écrire : relancée à chaque nouvelle réplique (clé incrémentée par le jeu)
  useEffect(() => {
    if (!d) return;
    setSel(0); revealed.current = false;
    if (getSettings().reduceMotion) { setShown(text.length); return; }
    setShown(0);
    let i = 0;
    const id = window.setInterval(() => {
      if (revealed.current) { window.clearInterval(id); return; }
      i += 1;
      setShown(i);
      if (i % 3 === 0 && /\w/.test(text[i] ?? "")) audio.sfx("blip", { voice: d.voice, i: text.charCodeAt(i) });
      if (i >= text.length) window.clearInterval(id);
    }, 20);
    return () => window.clearInterval(id);
  }, [d?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const choices = d?.choices ?? [];
  const enabled = choices.map((c, i) => (c.disabled ? -1 : i)).filter((i) => i >= 0);
  const choose = (i: number) => {
    const c = choices[i]; if (!c) return;
    if (typing) { reveal(); return; }
    if (c.disabled) { audio.sfx("worry"); return; }
    audio.sfx("pop"); game.town.choose(c.id);
  };

  // Clavier (désactivé quand le catalogue est ouvert par-dessus)
  useEffect(() => {
    if (!d || catalog) return;
    const move = (dir: 1 | -1) => {
      if (!enabled.length) return;
      const k = enabled.indexOf(sel), next = enabled[((k < 0 ? 0 : k + dir) + enabled.length) % enabled.length];
      setSel(next); audio.sfx("place");
    };
    const onKey = (e: KeyboardEvent) => {
      switch (e.code) {
 case "ArrowUp": case "KeyW": e.preventDefault(); move(-1); break;
        case "ArrowDown": case "KeyS": e.preventDefault(); move(1); break;
        case "Enter": case "NumpadEnter": case "Space": case "KeyE": e.preventDefault(); choose(sel); break;
        case "Escape": case "Backspace": {
          e.preventDefault();
   if (typing) { reveal(); break; }
   if (d.canBack) { game.town.back(); break; }
   const out = choices.findIndex((c) => c.id === "bye" || c.id === "leave");
          if (out >= 0) choose(out);
   break;
        }
 default:
   if (/^Digit[1-9]$/.test(e.code)) { const n = +e.code.slice(5) - 1; if (n < choices.length) { setSel(n); choose(n); } }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Le premier choix disponible est présélectionné ; focus clavier sur la sélection
  useEffect(() => { if (choices[sel]?.disabled && enabled.length) setSel(enabled[0]); }, [d?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!typing) btns.current[sel]?.focus({ preventScroll: true }); }, [sel, typing]);

  if (!d) return null;
  const hearts = HEARTS[d.relation];
  return (
    <div className={"dlg" + (catalog ? " dlg-dim" : "")} role="dialog" aria-modal="true" aria-label={`${d.vendor} — ${d.shopName}`}>
      <div className={`dlg-portrait mood-${d.mood}`} aria-hidden="true"><Icon name={d.species} /></div>
      <div className="dlg-body">
        <header className="dlg-head">
   <div>
     <b className="dlg-name">{d.vendor}</b> <span className="dlg-shop">· {d.shopName}</span>
          </div>
   <div className="dlg-meta">
     <span className={`dlg-rel rel-${d.relation}`} title={d.relNext ? t("city.relNext", { n: d.relNext.n, r: d.relNext.r }) : ""}>
       {[0, 1, 2, 3].map((k) => <Icon key={k} name={k < hearts ? "star" : "starEmpty"} />)} {t(`city.rel.${d.relation}`)}
     </span>
     {d.discount > 0 && <span className="dlg-off">−{Math.round(d.discount * 100)} %</span>}
     <span className="dlg-money"><Icon name="coin" /> {d.money} €</span>
   </div>
        </header>
 <p className="dlg-text" aria-live="polite" onClick={() => typing && reveal()}>
   {text.slice(0, shown)}{typing && <span className="dlg-caret" aria-hidden="true">_</span>}
 </p>
 <nav className="dlg-choices">
   {choices.map((c, i) => (
     <button key={c.id} ref={(el) => { btns.current[i] = el; }}
       className={`dlg-choice tone-${c.tone}` + (i === sel ? " sel" : "") + (c.disabled ? " off" : "")}
       aria-disabled={!!c.disabled} tabIndex={c.disabled ? -1 : 0}
       onMouseEnter={() => !c.disabled && setSel(i)} onClick={() => choose(i)}>
       <span className="dlg-num">{i + 1}</span>
<span className="dlg-label">{c.label}</span>
       {c.disabled && <small className="dlg-why">{c.disabled}</small>}
     </button>
   ))}
 </nav>
        <footer className="dlg-hint">{t("city.dialogHint")}</footer>
      </div>
    </div>
  );
}
