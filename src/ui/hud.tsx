// HUD « bistro » : ardoise d'état (haut gauche), tableau d'objectif + mission + bandeaux (haut centre),
// fil à tickets (droite), barre d'objets façon passe-plat (bas), viseur + invite d'interaction (centre).
// Le centre de l'écran reste dégagé. Icônes : pixel art SVG (src/ui/icons) — aucune police emoji.
// Styles : src/ui/hud.css (le HUD n'utilise plus index.css, hormis les variables de couleur).
import { useEffect, useRef, useState, type CSSProperties } from "react";
import "./hud.css";
import { t } from "./i18n";
import { ui, useUI } from "./store";
import { game } from "../gameplay/game";
import { input } from "../core/input";
import { getSettings } from "../core/settings";
import { actOf } from "../data/days";
import { PinnedCards } from "./recipebook";
import { Icon } from "./icons";
import { FlowGauge, QuestCard } from "./hudTrack";

/** "KeyE" → "E", "Digit1" → "1", "Space" → "Space" (touche remappée affichée telle quelle). */
const keyLabel = (code: string) => (code === "Escape" ? "Esc" : code.replace(/^(Key|Digit)/, ""));
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const pct = (v: number) => `${Math.round(clamp01(v) * 100)}%`;
const patCls = (p: number) => (p < 0.3 ? "low" : p < 0.6 ? "mid" : "");

export function Hud() {
  const { hud: h, dialog } = useUI(); const s = getSettings();
  const touch = s.controls !== "pc";
  return (
    <div className="hud" style={{ "--tk-a": s.ticketOpacity } as CSSProperties}>
      <section className="hleft"><StatusCard /><FlowGauge /><QuestCard /></section>

      {/* --- haut centre : objectif du jour, mission, événement, notification */}
      <section className="hcenter">
        <GoalCard />
        {h.mission && <MissionCard />}
 {h.event && <div className="hribbon"><Icon name={h.eventIcon || "bell"} /><span>{h.event}</span></div>}
        {h.toast && <div key={h.toastKey} className="htoast">{h.toastIcon && <Icon name={h.toastIcon} />}<span>{h.toast}</span></div>}
      </section>

      {/* --- tickets : fil à tickets (Tab ouvre la vue « tickets de caisse ») */}
      {h.ticketsOpen ? <Receipts /> : <TicketRail touch={touch} />}

      {/* PC (lot 14) : souris capturée en service, ces boutons ne se cliquent pas ; la touche est affichée dessus. */}
      <BookButton kbd={touch ? undefined : keyLabel(s.keys.recipes?.[0] ?? "KeyB")} />
      {h.pinsOpen && <PinnedCards pins={h.pins} chop={game.stats?.chopClicks ?? 3} />}
      <button className="hbtn pausebtn" onClick={() => game.pause(true)} aria-label={t("ui.pause")} title={t("ui.pause")}><Icon name="pause" />{!touch && <kbd data-key="pause">{keyLabel(s.keys.pause?.[0] ?? "Escape")}</kbd>}</button>

      {/* --- viseur + interaction */}
      {!touch && <div className={"cross " + (h.prompt ? "on" : "")} />}
      {h.prompt && !touch && <div className="prompt"><kbd>{keyLabel(s.keys.use?.[0] ?? "KeyE")}</kbd><span>{h.prompt}</span>
        {h.promptAlt && <small className="palt"><kbd>{keyLabel(s.keys.alt?.[0] ?? "KeyF")}</kbd>{h.promptAlt}</small>}</div>}

      <HeldBar />

      {h.tutorial && !dialog && (
        <div className="tutorial">
          <div className="tstep"><b>{h.tutorial.step}</b><small>/8</small></div>
          <div className="tbody">
     <span>{h.tutorial.text}</span>
     <div className="tdots">{Array.from({ length: 8 }, (_, i) => <i key={i} className={i < h.tutorial!.step ? "on" : ""} />)}</div>
   </div>
          {/* PC : souris capturée, le bouton ne se clique pas → Échap (pause) puis « Passer le tutoriel » (lot 14). */}
          {touch ? <button className="btn small" onClick={() => game.skipTutorial()}>{t("ui.tutoSkip")}</button>
            : <small className="tskip" data-tskip><kbd>{keyLabel(s.keys.pause?.[0] ?? "Escape")}</kbd> {t("ui.tutoSkipPc")}</small>}
 </div>
      )}
      {touch && <TouchControls />}
      {s.captions && h.toast && <div className="caption"><Icon name="note" /> {h.toast}</div>}
      <small className="fps">{h.fps}</small>
      <Floaters />
    </div>
  );
}

/** Éléments flottants (lot 3) : « +12 € » qui monte, pièces en arc vers l'argent, tampon « Parfait ! » près des tickets. */
function Floaters() {
  const { floats } = useUI();
  return (
    <div className="floats" aria-hidden="true">
      {floats.map((f) => f.kind === "coin"
        ? <span key={f.id} className="fl-coin" style={{ left: f.x, top: f.y, ["--dx" as string]: `${f.dx}px`, ["--dy" as string]: `${f.dy}px`, animationDelay: `${f.delay ?? 0}s` }}><i style={{ animationDelay: `${f.delay ?? 0}s` }}><Icon name="coin" /></i></span>
        : <span key={f.id} className={"fl-" + f.kind + " " + (f.cls ?? "")} style={{ left: f.x, top: f.y }}>{f.kind === "stamp" && <Icon name={f.cls === "perfect" ? "star" : "check"} />}{f.text}</span>)}
    </div>
  );
}

/** Compteur qui roule vers sa nouvelle valeur (easeOutCubic, ~0,6 s). */
function useRolling(target: number, dur = 600) {
  const [v, setV] = useState(target); const from = useRef(target);
  useEffect(() => {
    if (from.current === target) return;
    const start = performance.now(), a = from.current; let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - k, 3), cur = Math.round(a + (target - a) * e);
      from.current = cur; setV(cur);
      if (k < 1) raf = requestAnimationFrame(step); else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, dur]);
  return v;
}

/** Ardoise d'état : jour / acte, argent, heure + course du soleil, réputation. */
function StatusCard() {
  const { hud: h } = useUI(); const money = useRolling(h.money);
  return (
    <section className="hpanel hstatus">
      <header className="hs-head">
        <b>{t("ui.dayN", { n: h.day })}</b>
        <small>{h.endless ? t("ui.endlessTitle") : t("ui.actN", { n: actOf(h.day) })}</small>
      </header>
      <div className="hs-money" aria-label={`${h.money} €`}>
 <Icon name="coin" /><b key={h.money} className="bump">{money}</b><span>€</span>
      </div>
      <div className="hs-clock" title={pct(h.frac)}>
        <Icon name="clock" /><span>{h.clock}</span>
        <div className={"hs-track " + (h.frac > 0.8 ? "late" : "")}><em style={{ left: pct(h.frac) }} /></div>
      </div>
      <div className="hs-rep" title={t("ui.rep")} aria-label={`${t("ui.rep")} ${h.starsRep}/5`}>
        {[0, 1, 2, 3, 4].map((i) => <Icon key={i} name={i < h.starsRep ? "star" : "starEmpty"} />)}
      </div>
    </section>
  );
}

/** Objectif du jour : clients servis / objectif, barre segmentée. */
function GoalCard() {
  const { hud: h } = useUI(); const met = h.served >= h.goal && h.goal > 0;
  return (
    <div className={"hpanel hgoal " + (met ? "met" : "")}>
      <span className="hg-lbl"><Icon name={met ? "check" : "group"} />{t("ui.goal")}</span>
      <span className="hg-count"><b key={h.served} className="bump">{h.served}</b><small>/{h.goal}</small></span>
      <div className="hseg"><i style={{ width: pct(h.served / Math.max(1, h.goal)) }} /></div>
    </div>
  );
}

/** Mission : intitulé, avancement chiffré (ou % de la journée pour « ne brûle rien »), barre, prime. */
function MissionCard() {
  const { hud: h } = useUI();
  const state = h.missionDone ? "done" : h.missionFailed ? "failed" : "";
  const prog = h.missionPct ? `${h.missionCur} %` : `${Math.min(h.missionCur, h.missionTarget)}/${h.missionTarget}`;
  return (
    <div className={"hmission " + state}>
      <Icon name={h.missionDone ? "check" : h.missionFailed ? "cross" : "circle"} />
      <div className="mbody">
 <div className="mline"><span>{h.mission}</span><b>{h.missionFailed ? t("ui.missionFail") : prog}</b></div>
        <div className="hbar sm"><i className={h.missionDone ? "full" : h.missionFailed ? "low" : ""} style={{ width: pct(h.missionFailed ? 1 : h.missionCur / Math.max(1, h.missionTarget)) }} /></div>
      </div>
      <small className="reward"><Icon name="coin" />{t("ui.missionReward", { n: h.missionReward })}</small>
    </div>
  );
}

/** Fil à tickets : chaque commande est pincée sur une barre en métal. */
/** Bouton « livre » : toucher bref = ouvrir le livre (pause) ; maintenir = fiches épinglées (souris et tactile). */
function BookButton({ kbd }: { kbd?: string }) {
  const timer = useRef(0);
  const down = () => { timer.current = window.setTimeout(() => { timer.current = 0; game.showPins(true); }, 250); };
  const up = () => { if (timer.current) { window.clearTimeout(timer.current); timer.current = 0; game.openBook(); } else game.showPins(false); };
  return <button className="hbtn bookbtn" onPointerDown={down} onPointerUp={up} onPointerCancel={() => { window.clearTimeout(timer.current); timer.current = 0; game.showPins(false); }} onContextMenu={(e) => e.preventDefault()}
    aria-label={t("book.open")} title={t("book.open")}><Icon name="book" />{kbd && <kbd data-key="recipes">{kbd}</kbd>}</button>;
}

function TicketRail({ touch }: { touch: boolean }) {
  const { hud: h } = useUI(); const s = getSettings();
  return (
    <aside className="rail" aria-label={t("ui.tickets")}>
      <div className="railbar">
 <span><Icon name="menu" />{t("ui.tickets")}</span>
        {h.tickets.length > 0 && <b>{h.tickets.length}</b>}
      </div>
      {!touch && <small className="railhint"><kbd>{keyLabel(s.keys.tickets?.[0] ?? "Tab")}</kbd>{t("ui.receipts")}</small>}
      {h.tickets.length === 0 && <small className="empty">{t("ui.noTickets")}</small>}
      {h.tickets.map((k) => (
        // Couleur du ticket : crème → orange doux à mesure que la patience baisse (--wait 0..1), jamais de rouge (lot 11).
        <div key={k.id} className={"ticket " + (k.named ? "named " : "") + (k.id === h.ticketSel ? "pinned " : "") + (k.pct < 0.3 ? "urgent" : "")}
          style={{ "--wait": Math.max(0, Math.min(1, (0.75 - k.pct) / 0.6)).toFixed(2) } as CSSProperties}>
   <div className="where">
     <Icon name={k.where === "W" ? "window" : "chair"} />
            <span>{k.where === "W" ? t("ui.window") : t("ui.table", { id: k.where })}</span>
     {k.pct < 0.3 ? <Icon name="alert" className="urgent-ico" label={t("ui.urgent")} /> : (k.named || k.id === h.ticketSel) && <Icon name="star" className="named-star" />}
   </div>
          <div className="items">
     {k.items.map((i, n) => <span key={n} className={"it " + (i.done ? "done" : "")}><Icon name={i.icon} label={t("recipe." + i.id)} /></span>)}
   </div>
          <div className="hbar sm"><i className={patCls(k.pct)} style={{ width: pct(k.pct) }} /></div>
        </div>
      ))}
    </aside>
  );
}

/** Passe-plat : pile d'assiettes + emplacements des mains (1, 2, 3…), nom de l'objet actif au-dessus. */
function HeldBar() {
  const { hud: h } = useUI();
  const n = Math.max(h.hands, h.held.length);
  const cur = h.held[Math.min(h.active, h.held.length - 1)];
  return (
    <div className="heldbar">
      {cur && <div key={cur.label + h.active} className="hb-label">{cur.label}</div>}
      <div className="hb-row">
        <div className="hb-plates" title={t("ui.plates")} aria-label={`${t("ui.plates")} ${h.plates}`}>
   <Icon name="plate" /><b className={h.plates === 0 ? "out" : ""}>{h.plates}</b>
        </div>
 <div className="hb-slots">
          {Array.from({ length: n }, (_, i) => {
     const it = h.held[i];
     return (
       <div key={i + "|" + (it ? it.icon + it.label : "")} className={"hb-slot " + (it ? "full in " : "") + (it && i === h.active ? "on" : "")} title={it?.label}>
         {i < 3 && <small className="hb-key">{i + 1}</small>}
  {it && <Icon name={it.icon} />}
       </div>
     );
          })}
        </div>
      </div>
    </div>
  );
}

const PREP: Record<string, string> = { cooked: "prep_cooked", chopped: "prep_chopped", raw: "prep_raw", done: "prep_done" };

/** Vue Tab : tickets de caisse interactifs (clic = épingler, molette/Q/R = changer). Le ticket sélectionné détaille chaque recette. */
function Receipts() {
  const { hud: h } = useUI(); const s = getSettings();
  const k0 = keyLabel(s.keys.tickets?.[0] ?? "Tab");
  return (
    <div className="receipts" role="dialog" aria-label={t("ui.receipts")}>
      <div className="rhead">
        <b><Icon name="menu" />{t("ui.receipts")}</b>
 <small>{t("ui.receiptHelp", { k: k0 })}</small>
        <button className="hbtn rclose" onClick={() => game.toggleTickets(false)} aria-label={t("ui.close")} title={t("ui.close")}><Icon name="cross" /></button>
      </div>
      {h.tickets.length === 0 && <p className="rempty">{t("ui.noTickets")}</p>}
      <div className="rlist">
        {h.tickets.map((k) => {
          const sel = k.id === h.ticketSel;
   const who = k.named ? t("char." + k.named) : t("ui.customer");
   return (
     <button key={k.id} className={"receipt " + (sel ? "sel " : "") + (k.named ? "named" : "")} onClick={() => game.selectTicket(k.id)} aria-pressed={sel}>
       <div className="rtop">
         <span className="rno">{t("ui.receiptNo", { n: String(k.id).padStart(3, "0") })}</span>
  {sel && <span className="rpin"><Icon name="star" />{t("ui.pinned")}</span>}
       </div>
       <div className="rwho">
  <Icon name={k.species} />
         <div><b>{who}</b><small>{k.where === "W" ? t("ui.window") : t("ui.table", { id: k.where })}</small></div>
       </div>
       <div className="rsep" />
       {k.items.map((it, n) => (
         <div key={n} className={"rline " + (it.done ? "done" : "")}>
    <div className="rrow"><Icon name={it.icon} /><span>{t("recipe." + it.id)}</span><b>{it.done ? t("ui.itemServed") : `${it.price} €`}</b></div>
    {sel && it.parts.length > 1 && (
      <ul className="rparts">
        {it.parts.map((p, j) => <li key={j}><Icon name={p.icon} /><span>{t("ing." + p.type)}</span><small>{t("ui." + (PREP[p.state] ?? "prep_raw"))}</small></li>)}
      </ul>
    )}
  </div>
       ))}
       <div className="rsep" />
       {k.combo && <div className="rcombo"><Icon name="sparkle" />{t("ui.comboTag")}</div>}
       <div className="rtotal"><span>{t("ui.total")}</span><b>{k.total} €</b></div>
<div className="hbar sm"><i className={patCls(k.pct)} style={{ width: pct(k.pct) }} /></div>
       <small className="rwait"><Icon name="clock" />{t("ui.waited", { n: k.waited })}</small>
     </button>
   );
        })}
      </div>
    </div>
  );
}

function Joystick() {
  const ref = useRef<HTMLDivElement>(null); const knob = useRef<HTMLDivElement>(null); const id = useRef<number | null>(null);
  const upd = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    input.joy.x = dx; input.joy.y = -dy; knob.current!.style.transform = `translate(${dx * 34}px,${dy * 34}px)`;
  };
  return (
    <div ref={ref} className="joy" onPointerDown={(e) => { id.current = e.pointerId; (e.target as HTMLElement).setPointerCapture(e.pointerId); upd(e); }}
      onPointerMove={(e) => id.current === e.pointerId && upd(e)} onPointerUp={() => { id.current = null; input.joy.x = input.joy.y = 0; knob.current!.style.transform = ""; }} onPointerCancel={() => { id.current = null; input.joy.x = input.joy.y = 0; }}>
      <div ref={knob} className="knob" />
    </div>
  );
}

function TouchControls() {
  const s = getSettings(); const A = s.controls === "touchA";
  const buzz = () => navigator.vibrate?.(8);
  const B = (cls: string, label: React.ReactNode, act: any, aria: string) => <button className={"tbtn " + cls} aria-label={aria} onPointerDown={(e) => { e.preventDefault(); buzz(); input.press(act); }}>{label}</button>;
  return (
    <div className={"touch " + (s.lefty ? "lefty" : "")}>
      {A && <Joystick />}
      {A && <div className="cross" />}
      <div className="tbtns">{B("big", "E", "use", "E")}{B("", "F", "alt", "F")}{B("", <Icon name="trash" />, "drop", t("ui.k_drop"))}{B("sm", <Icon name="swap" />, "next", "next")}{B("sm", <Icon name="menu" />, "tickets", t("ui.receipts"))}</div>
      {!A && <>
        <button className="arrow l" aria-label="<" onPointerDown={(e) => { e.preventDefault(); game.nodeStep(-1); }}><Icon name="left" /></button>
        <button className="arrow r" aria-label=">" onPointerDown={(e) => { e.preventDefault(); game.nodeStep(1); }}><Icon name="right" /></button>
      </>}
    </div>
  );
}

export const actLabel = (d: number) => t("ui.actN", { n: actOf(d) });
export { ui };
