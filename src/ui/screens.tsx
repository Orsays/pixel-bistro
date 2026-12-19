// Écrans : menu, nouvelle partie, cinématique, bilan, boutique (liège), équipe, collection, carte, journal, réglages, crédits, finale.
import { useEffect, useState, type ReactNode } from "react";
import { t } from "./i18n";
import { ui, useUI } from "./store";
import { game } from "../gameplay/game";
import { getSettings, updateSettings, DEFAULT_KEYS, isTouchDevice } from "../core/settings";
import { BRANCHES, UPGRADES } from "../data/upgrades";
import { buyUpgrade, upgradeState, upgradeEmployee, empHired } from "../gameplay/progression";
import { EMPLOYEES } from "../data/employees";
import { COLLECTIBLES, VISITS, lanternsLit, keyLanternsLit } from "../data/story";
import { docsFound, markSeen, hasItem, collectionProgress } from "../systems/inventory";
import { DOC_ICON, docItem, COLLECTIONS, KEEPSAKE_CHARS, keepsakeItem } from "../data/items";
import { activeQuests, doneQuests, goalValue, TRACKED_FLAG } from "../systems/quests";
import { getFlag } from "../systems/flags";
import { QUESTS } from "../data/quests";
import { actOf } from "../data/days";
import { deserializeMastery, CHALLENGE_IDS, FLOW_TIP_BONUS } from "../gameplay/mastery";
import { NAMED } from "../data/customers";
import { audio } from "../audio/audio";
import { Icon } from "./icons";
import type { Line, RecordKey } from "../gameplay/recap";
import { DialogBox } from "./dialogbox";
import { ShopFront } from "./shopfront";
import "./recap.css";
import { loadLog, downloadLog, clearLog } from "../systems/playlog";
import { rareCatalog, CELLAR_DAY, RARE_USE_MAX } from "../systems/cellar";

/** Portrait d'un personnage : icône pixel de son espèce (rabbit, bear, cat, frog, duck, owl, badger, fox, mouse). */
const Portrait = ({ species }: { species: string }) => <div className="portrait"><Icon name={species} /></div>;
const Stars = ({ n, of }: { n: number; of?: number }) => <span className="starrow">{Array.from({ length: of ?? n }, (_, i) => <Icon key={i} name={i < n ? "star" : "starEmpty"} />)}</span>;
export const Btn = ({ children, onClick, kind = "", disabled }: { children: ReactNode; onClick: () => void; kind?: string; disabled?: boolean }) => (
  <button className={"btn " + kind} disabled={disabled} onClick={() => { audio.start(); audio.sfx("pop"); onClick(); }}>{children}</button>
);
const Panel = ({ title, children, wide, cls = "" }: { title?: string; children: ReactNode; wide?: boolean; cls?: string }) => (
  <div className="screen"><div className={"panel " + (wide ? "wide " : "") + cls}>{title && <h2>{title}</h2>}{children}</div></div>
);
const Bar = ({ v, c = "" }: { v: number; c?: string }) => <div className="bar"><i className={c} style={{ width: `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%` }} /></div>;
let backTo: any = "menu";
/** Échap = Retour (écrans ouverts depuis le menu ; lot A). Inactif si `on` est faux (ex. saisie d'une touche). */
function useEscape(fn: () => void, on = true) {
  useEffect(() => { if (!on) return; const h = (e: KeyboardEvent) => { if (e.code === "Escape") { e.preventDefault(); fn(); } }; window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); });
}
export const openSettings = () => { backTo = ui.get().screen; ui.set({ screen: "settings" }); };
const persist = () => game.persist();

// ---------------------------------------------------------------- Menu : src/ui/menu.tsx (lot A)

export function FirstRun() {
  const pick = (c: "pc" | "touchA" | "touchB") => { updateSettings({ controls: c, first: false }); ui.set({ screen: "menu" }); };
  const touch = isTouchDevice();
  return (
    <Panel title={t("ui.chooseControls")}>
      <div className="choices">
        {[["pc", "cPc", "cPcD", "pcmouse"], ["touchA", "cTouchA", "cAD", "joystick"], ["touchB", "cTouchB", "cBD", "tap"]].map(([k, a, b, ic]) => (
          <button key={k} className={"card " + ((touch ? k === "touchB" : k === "pc") ? "rec" : "")} onClick={() => pick(k as any)}><span className="big"><Icon name={ic} /></span><b>{t("ui." + a)}</b><small>{t("ui." + b)}</small></button>
        ))}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- Cinématique
export function Cine() {
  const { cine } = useUI(); const [n, setN] = useState(0);
  const full = cine ? cine.text : "";
  useEffect(() => { setN(0); const id = setInterval(() => setN((x) => x + 2), 30); return () => clearInterval(id); }, [cine?.title]);
  if (!cine) return null;
  const done = reduce() || n >= full.length; /* avant : avec « réduire les animations », texte complet mais gains et bouton Commencer cachés jusqu'à la fin de l'animation invisible */ const fact = cine.kind === "day" ? (t(`fact.${cine.day}`) !== `fact.${cine.day}` ? t(`fact.${cine.day}`) : "") : "";
  const finish = () => { if (cine.kind === "day") game.startService(); else game.afterEndCine(); };
  return (
    <div className="cine">
      <div className="cinebox">
        <small>{cine.kind === "day" ? `${t("ui.actN", { n: actOf(cine.day) })} · ${t("ui.dayN", { n: cine.day })}` : t("ui.epilogue")}</small>
        <h2>{cine.title}</h2>
        <p>{reduce() ? full : full.slice(0, n)}</p>
        {done && cine.lines?.map((l, i) => <p key={i} className="gain"><Icon name="sparkle" /> {l}</p>)}
        {done && fact && <p className="fact"><b>{t("ui.didYouKnow")}</b> {fact}</p>}
        <div className="row">{!done && <Btn onClick={() => setN(9999)}>{t("ui.nextLine")}</Btn>}{done && <Btn kind="primary" onClick={finish}>{cine.kind === "day" ? t("ui.begin") : t("ui.next")}</Btn>}<Btn onClick={finish}>{t("ui.skip")}</Btn></div>
      </div>
    </div>
  );
}
const reduce = () => getSettings().reduceMotion;

// ---------------------------------------------------------------- Dialogue & bilan
export function Dialogue() {
  const { dialog, shopDialog } = useUI();

  // (les hooks d'abord : un retour anticipé avant eux casse l'ordre des hooks quand shopDialog change)
  const [reply, setReply] = useState<string | null>(null);
  useEffect(() => setReply(null), [dialog?.lineKey]);
  // Vendeurs (lot F) : dialogue + catalogue par-dessus
  if (shopDialog) return <><DialogBox /><ShopFront /></>;

  // Visites des personnages pendant le service

  if (!dialog) return null;
  const nm = NAMED[dialog.char];
  const id = dialog.lineKey.replace("visit.", "");
  return (
    <div className="dialog">
      <Portrait species={nm?.species ?? "owl"} />
      <div className="dbody"><b>{t("char." + dialog.char)}</b>
        <p>{reply ? t(reply) : t(dialog.textKey ?? dialog.lineKey)}</p>
        <div className="row">
          {!reply && dialog.choices ? dialog.choices.map((c) => <Btn key={c.key} onClick={() => { setReply(c.reply); game.chooseVisit(id, c.key); }}>{t(`${dialog.lineKey}.${c.key}`)}</Btn>) : <Btn kind="primary" onClick={() => game.closeDialog()}>{t("ui.nextLine")}</Btn>}
        </div>
      </div>
    </div>
  );
}

// Bilan animé (lot 7) : les lignes se révèlent une à une (chiffres qui roulent, gamme montante), puis les étoiles,
// la mission, les records (tampons), et enfin « Demain » + « Envies en suspens ». Clic / Espace / Entrée : tout afficher.
// Étapes : 0 verdict · 1–7 lignes · 8 détails · 9–11 étoiles · 12 mission · 13 records · 14 = tout affiché.
const RC_ROWS = 7, RC_STARS = 9, RC_MISSION = 12, RC_RECORDS = 13, RC_FINAL = 14;
const rcDelay = (step: number) => (step === 0 ? 900 : step < RC_STARS ? 300 : step < RC_MISSION ? 430 : 480);
/** Nombre qui roule de 0 à `to` (ease-out cubique, 550 ms) ; instantané si `instant`. */
function Count({ to, fmt, instant }: { to: number; fmt: (v: number) => string; instant: boolean }) {
  const [v, setV] = useState(instant ? to : 0);
  useEffect(() => {
    if (instant) { setV(to); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (now: number) => { const k = Math.min(1, (now - t0) / 550); setV(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [to, instant]);
  return <>{fmt(v)}</>;
}
const RcLine = ({ l }: { l: Line }) => (
  <div className="rc-line"><Icon name={l.icon} />
    <span>{t(l.key, { n: l.nKey && typeof l.n === "string" ? t(l.n) : l.n ?? "", name: l.name ? t(l.name) : "" })}
      {l.progress !== undefined && l.progress < 1 && <i className="rc-prog"><i style={{ width: `${Math.round(Math.max(0.04, l.progress) * 100)}%` }} /></i>}</span>
  </div>
);

export function DayEnd() {
  const { dayEnd: d } = useUI();
  const [step, setStep] = useState(0); const [skipped, setSkipped] = useState(false);
  // Nouveau bilan : on repart du début (ou tout de suite à la fin si « Réduire les mouvements »).
  useEffect(() => { const r = reduce(); setStep(r ? RC_FINAL : 0); setSkipped(r); }, [d]);
  // Déroulé + sons de chaque étape.
  useEffect(() => {
    if (!d || skipped) return;
    if (step >= 1 && step <= RC_ROWS) { audio.sfx("note", { i: (step - 1) * 2 }); if (step === 4 && d.earned > 0) audio.sfx("coin", { n: 4 }); }
    else if (step >= RC_STARS && step < RC_MISSION) { const k = step - RC_STARS; if (k < d.stars) audio.sfx(k === 2 ? "perfect" : "chord", { i: k * 3 }); }
    else if (step === RC_MISSION && d.missionDone) audio.sfx("collect");
    else if (step === RC_RECORDS && d.records.length) { audio.sfx("stamp"); window.setTimeout(() => audio.sfx("combo", { i: d.records.length }), 120); }
    else if (step === RC_FINAL && d.teaser.length) audio.sfx("event");
    if (step >= RC_FINAL) return;
    const id = window.setTimeout(() => setStep((s) => s + 1), rcDelay(step));
    return () => window.clearTimeout(id);
  }, [step, skipped, d]);
  // Passer l'animation : clic n'importe où (hors boutons), Espace, Entrée ou Échap.
  useEffect(() => {
    if (!d || step >= RC_FINAL) return;
    const skip = () => { setSkipped(true); setStep(RC_FINAL); audio.sfx("pop"); };
    const onKey = (e: KeyboardEvent) => { if (e.code === "Space" || e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Escape") { e.preventDefault(); e.stopPropagation(); skip(); } };
    const onDown = (e: PointerEvent) => { if (!(e.target as HTMLElement)?.closest?.("button")) skip(); };
    window.addEventListener("keydown", onKey, true); window.addEventListener("pointerdown", onDown, true);
    return () => { window.removeEventListener("keydown", onKey, true); window.removeEventListener("pointerdown", onDown, true); };
  }, [d, step]);
  if (!d) return null;
  const done = step >= RC_FINAL;
  const eur = (v: number) => `${v} €`;
  const rows: { label: string; to: number; fmt: (v: number) => string; rec?: RecordKey }[] = [
    { label: t("ui.served"), to: d.served, fmt: (v) => `${v} / ${d.goal}`, rec: "served" },
    { label: t("recap.perfect"), to: d.perfect, fmt: String, rec: "perfect" },
    { label: t("recap.streak"), to: d.bestStreak, fmt: (v) => `×${v}`, rec: "streak" },
    { label: t("ui.earned"), to: d.earned, fmt: eur, rec: "earned" },
    { label: t("ui.tips"), to: d.tips, fmt: eur, rec: "tips" },
    { label: t("ui.wages"), to: d.wages, fmt: (v) => (v > 0 ? `-${v} €` : "0 €") },
    { label: t("ui.net"), to: d.net, fmt: eur },
  ];
  return (
    <Panel title={`${t("ui.dayDone")} — ${t("ui.dayN", { n: d.day })}`} cls="recap-panel">
      <div className="recap" data-step={step}>
        <div className="rc-main">
          <div className={"verdict " + (d.met ? "ok" : "soft")}>{d.met ? t("ui.goalMet") : t("ui.goalMissed")}</div>
          {rows.map((r, i) => { const on = step >= i + 1; return (
            <div key={r.label} className={"stat rc-row" + (on ? " in" : "") + (i === RC_ROWS - 1 ? " rc-net" : "")}>
              <span>{r.label}{r.rec && step >= RC_RECORDS && d.records.includes(r.rec) && <em className="rc-rec">{t("recap.record")}</em>}</span>
              <b>{on ? <Count to={r.to} fmt={r.fmt} instant={skipped} /> : r.fmt(0)}</b>
            </div>); })}
          <div className={"rc-extra rc-row" + (step >= RC_ROWS + 1 ? " in" : "")}>{t("recap.extra", { a: d.combos, b: d.angry, c: d.burnt })}</div>
          <div className="stars rc-stars" aria-label={`${d.stars}/3`}>
            {[0, 1, 2].map((k) => { const shown = step >= RC_STARS + k, on = shown && k < d.stars; return <span key={k} className={"rc-star" + (shown ? " shown" : "") + (on ? " on" : "")}><Icon name={on ? "star" : "starEmpty"} /></span>; })}
          </div>
          <div className={"mission rc-row" + (d.missionDone ? " ok" : "") + (step >= RC_MISSION ? " in" : "")}><Icon name={d.missionDone ? "check" : "circle"} /> {d.mission}{d.met && d.missionDone && <b> · {t("ui.missionReward", { n: d.missionReward })}</b>}</div>
          {d.records.length > 1 && step >= RC_RECORDS && <p className="rc-recs">{t("recap.records", { n: d.records.length })}</p>}
          {!done && <p className="rc-skip">{t("recap.skip")}</p>}
        </div>
        <div className="rc-side">
          {d.unlocks.length > 0 && !d.teaser.length && done && <p className="gain"><Icon name="sparkle" /> {d.unlocks.map((n) => t("ui.newRecipe", { n })).join(" · ")}</p>}
          {done && (d.teaser.length > 0 || d.wishes.length > 0) && (
            <div className="rc-cards">
              {d.teaser.length > 0 && <div className="rc-card rc-next"><h4>{t("recap.tomorrow", { n: d.day + 1 })}</h4>{d.teaser.map((l, i) => <RcLine key={i} l={l} />)}</div>}
              {d.wishes.length > 0 && <div className="rc-card rc-wish"><h4>{t("recap.wishes")}</h4>{d.wishes.map((l, i) => <RcLine key={i} l={l} />)}</div>}
            </div>)}
          {!d.met && done && <p className="fact"><b>{t("ui.advice")}</b> {d.advice}</p>}
        </div>
      </div>
      <div className="row rc-actions">
        {d.met ? <Btn kind="primary" onClick={() => game.afterDayEnd()}>{t("ui.next")}</Btn> : <Btn kind="primary" onClick={() => game.startService()}>{t("ui.retry")}</Btn>}
        {!d.met && d.fails >= 2 && <Btn onClick={() => game.assistSkip()}>{t("ui.assistContinue")}</Btn>}
        {!d.met && <Btn onClick={() => game.quitToMenu()}>{t("ui.toMenu")}</Btn>}
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- Boutique / équipe
export function Shop() {
  useUI(); const s = game.save;
  // Campagne : les achats se font en ville (prix du jour, relations). Le tableau montre l'état ; achat direct en mode infini seulement.
  if (!game.endless) {
    const nm = (id: string) => game.town.itemName(id);
    return (
      <Panel title={t("ui.shop")} wide>
 <div className="money"><Icon name="coin" /> {s.money} €</div>
        <p className="fact"><Icon name="lantern" /> {t("city.boardTown")}</p>
        <div className="cork">
   <div className="branch"><h3>{t("city.boardPending")}</h3>{s.eco.pending.length ? s.eco.pending.map((p) => <div key={p.id} className="note ok"><span className="ic"><Icon name={UPGRADES.find((u) => u.id === p.id)?.icon ?? "house"} /></span><b>{nm(p.id)}</b></div>) : <small>{t("city.nothing")}</small>}</div>
   <div className="branch"><h3>{t("city.boardBasket")}</h3>{s.eco.boosts.length ? s.eco.boosts.map((b) => <div key={b} className="note ok"><span className="ic"><Icon name="gift" /></span><b>{nm(b)}</b></div>) : <small>{t("city.nothing")}</small>}</div>
   <div className="branch"><h3>{t("city.boardOwned")}</h3>{s.upgrades.length ? UPGRADES.filter((u) => s.upgrades.includes(u.id)).map((u) => <div key={u.id} className="note owned"><span className="ic"><Icon name={u.icon} /></span><b>{t(`up.${u.id}.n`)}</b></div>) : <small>{t("city.nothing")}</small>}</div>
        </div>
        <NavBar />
      </Panel>
    );
  }
  const buy = (id: string) => { if (buyUpgrade(s, id)) { audio.sfx("coin"); game.refreshWorld(); persist(); ui.set({}); } };
  return (
    <Panel title={t("ui.shop")} wide>
      <div className="money"><Icon name="coin" /> {s.money} €</div>
      <div className="cork">
        {BRANCHES.map((b) => (
          <div key={b} className="branch"><h3>{t("branch." + b)}</h3>
            {UPGRADES.filter((u) => u.branch === b).map((u) => { const st = upgradeState(s, u.id); return (
              <button key={u.id} className={"note " + st} disabled={st !== "ok"} onClick={() => buy(u.id)} title={t(`up.${u.id}.d`)}>
                <span className="ic"><Icon name={u.icon} /></span><b>{t(`up.${u.id}.n`)}</b><small>{t(`up.${u.id}.d`)}</small>
                <em>{st === "owned" ? t("ui.owned") : st === "locked" ? (s.day < u.unlock ? t("ui.lockedDay", { n: u.unlock }) : t("ui.requires", { n: t(`up.${u.requires}.n`) })) : st === "poor" ? t("ui.need", { n: u.cost - s.money }) : `${u.cost} €`}</em>
              </button>); })}
          </div>))}
      </div>
      <NavBar />
    </Panel>
  );
}
export function NavBar() {
  const s = game.save;
  return (
    <div className="row nav">
      <Btn onClick={() => ui.set({ screen: "team" })}>{t("ui.team")}</Btn><Btn onClick={() => ui.set({ screen: "map" })}>{t("ui.map")}</Btn><Btn onClick={() => ui.set({ screen: "journal" })}>{t("ui.journal")}</Btn><Btn onClick={() => ui.set({ screen: "mastery" })}>{t("mastery.title")}</Btn>
      <Btn onClick={() => ui.set({ screen: "collection" })}>{t("ui.collection")}</Btn><Btn onClick={openSettings}><Icon name="gear" /> {t("ui.settings")}</Btn>
      {game.endless && <Btn onClick={() => { s.endless.board.push({ days: s.day - 31, money: s.money, date: new Date().toLocaleDateString() }); s.endless.board.sort((a, b) => b.days - a.days).splice(8); game.persist(); game.quitToMenu(); }}>{t("ui.endRun")}</Btn>}
      <Btn kind="primary" onClick={() => game.showDayCine()}>{t("ui.nextDay")} ({s.day})</Btn>
    </div>
  );
}

export function Team() {
  useUI(); const s = game.save;
  return (
    <Panel title={t("ui.team")} wide>
      <div className="money"><Icon name="coin" /> {s.money} €</div>
      <div className="team">
        {EMPLOYEES.map((e) => { const st = s.emp[e.id]; const hired = empHired(s, e.id); return (
          <div key={e.id} className={"emp " + (hired ? "" : "off")}>
            <Portrait species={e.species} />
            <h3>{t(`emp.${e.id}.name`)}</h3><small>{t(`emp.${e.id}.role`)} · {t("ui.wage", { n: e.wage })}</small>
            {hired ? <>
              <p>{t(`emp.${e.id}.bio`)}</p>
              <div className="traits">{e.traits.map((x) => <span key={x}>{t("trait." + x)}</span>)}</div>
              <div className="lbl">{t("ui.mood")}</div><Bar v={st.mood} c={st.mood < 0.35 ? "low" : ""} />
              <div className="lbl">{t("ui.bond")} · {t("ui.level", { n: st.level })}</div><Bar v={st.bond / 5} />
              <label className="lbl">{t("ui.order")}<select value={st.order} onChange={(ev) => { st.order = ev.target.value; persist(); ui.set({}); }}>{e.orders.map((o) => <option key={o} value={o}>{t("order." + o)}</option>)}</select></label>
              {st.level < e.levels.length ? <Btn onClick={() => { if (upgradeEmployee(s, e.id)) { audio.sfx("coin"); persist(); ui.set({}); } }} disabled={s.money < e.levels[st.level].cost}>{t("ui.train")}: {t(`emp.${e.id}.t${st.level + 1}`)} ({e.levels[st.level].cost} €)</Btn> : <small>{t("ui.maxed")}</small>}
              <Btn onClick={() => { if (s.money >= e.gift) { s.money -= e.gift; st.mood = Math.min(1, st.mood + 0.35); st.bond += 0.3; audio.sfx("collect"); persist(); ui.set({}); } }} disabled={s.money < e.gift}><Icon name="gift" /> {t("ui.gift")} ({e.gift} €)</Btn>
              {[1, 2, 3].map((i) => <p key={i} className={"story " + (st.level >= i ? "" : "lock")}>{st.level >= i ? t(`emp.${e.id}.s${i}`) : <Icon name="lock" />}</p>)}
            </> : <p>{t("ui.notHired", { n: e.hireDay })}</p>}
          </div>); })}
      </div>
      <div className="row"><Btn onClick={() => ui.set({ screen: game.phase === "idle" && game.save.completed >= 0 ? "shop" : "shop" })}>{t("ui.back")}</Btn></div>
    </Panel>
  );
}

// ---------------------------------------------------------------- Collection / carte / journal
export function Collection() {
  const [sel, setSel] = useState<string | null>(null);
  const s = game.save, inv = s.inventory;
  const found = docsFound(inv), fresh = new Set(inv.unseen);
  const c = sel ? COLLECTIBLES.find((x) => x.id === sel) : null;
  useEffect(() => () => markSeen(game.save.inventory), []); // nouveautés « vues » en quittant l'écran
  return (
    <Panel title={t("ui.collection")} wide>
      <p>{t("ui.found", { a: found.length, b: COLLECTIBLES.length })}</p>
      <div className="grid40">{COLLECTIBLES.map((x) => <button key={x.id} className={"cell " + (found.includes(x.id) ? "on" : "") + (fresh.has(docItem(x.id)) ? " new" : "")} onClick={() => found.includes(x.id) && setSel(x.id)}>{found.includes(x.id) ? <Icon name={DOC_ICON[x.kind]} label={t(`collect.kind.${x.kind}`)} /> : "?"}</button>)}</div>
      {c && <div className="reading"><b>{t(`collect.kind.${c.kind}`)}</b><p>{t(`collect.${c.id}`)}</p></div>}
      <h3>{t("inv.collections")}</h3>
      <div className="collections">{COLLECTIONS.map((col) => { const p = collectionProgress(inv, col, s.flags); const money = col.reward.find((e) => e.type === "money"); return (
        <p key={col.id} data-col={col.id} className={"colrow" + (p.done ? " done" : "")}><Icon name={col.icon} /> {t(`inv.col.${col.id}`)} — {p.have}/{p.total} · {p.claimed ? <b>{t("inv.claimed")}</b> : t("inv.reward", { n: money && "n" in money ? money.n : 0 })}</p>); })}</div>
      <h3>{t("inv.keepsakes")}</h3>
      <div className="row">{KEEPSAKE_CHARS.map((ch) => <span key={ch} data-keepsake={ch} className={"cell " + (hasItem(inv, keepsakeItem(ch)) ? "on" : "")}>{hasItem(inv, keepsakeItem(ch)) ? <Icon name="gift" label={t(`inv.keep.${ch}`)} /> : "?"}</span>)}</div>
      {/* Lot 17 : ingrédients rares de la cave (avant : visibles seulement dans la cave). */}
      <h3>{t("inv.rares")}</h3>
      <p className="rares-hint">{t("inv.raresHint", { d: CELLAR_DAY, n: RARE_USE_MAX })}</p>
      <div className="rares">{rareCatalog(inv).map((r) => (
        <div key={r.id} data-rare={r.id} data-n={r.n} className={"rare-cell cell" + (r.found ? " on" : "") + (fresh.has(r.id) ? " new" : "")}>
          {r.found ? <>
            <Icon name={r.icon} label={t("inv.item." + r.id)} />
            <b>{t("inv.item." + r.id)}</b>
            <small>{Object.keys(r.fx).map((k) => t("cellar.fx." + k)).join(", ")}</small>
            <em>{t("inv.rareOwned", { n: r.n })}</em>
          </> : <><Icon name="lock" label={t("inv.rareUnknown")} /><small>{t("inv.rareUnknown")}</small></>}
        </div>
      ))}</div>
      <Btn onClick={() => ui.set({ screen: game.phase === "idle" && ui.get().dayEnd == null && !game.save.seen.length ? "menu" : game.save.seen.length ? backFromCollection() : "menu" })}>{t("ui.back")}</Btn>
    </Panel>
  );
}
const backFromCollection = () => (game.phase === "idle" && ui.get().cine === null && ui.get().dayEnd && game.save.completed >= 0 && lastScreenShop ? "shop" : lastScreenShop ? "shop" : "menu") as any;
let lastScreenShop = false;
ui.sub(() => { const sc = ui.get().screen; if (sc === "shop") lastScreenShop = true; if (sc === "menu") lastScreenShop = false; });

export function MapScreen() {
  const s = game.save; const act = actOf(Math.min(30, s.day));
  return (
    <Panel title={t("ui.map")}>
      <div className="map">{[1, 2, 3, 4, 5].map((a) => <div key={a} className={"node " + (a === act ? "cur" : a < act ? "done" : "")}><span><Icon name={a <= lanternsLit(s.completed) ? "lantern" : "lanternOff"} /></span><b>{t("ui.actN", { n: a })}</b><small>{t("ui.act" + a)}</small></div>)}</div>
      <p>{t("ui.lanterns", { a: lanternsLit(s.completed) })} · {t("ui.keyLanterns", { a: keyLanternsLit(s.completed) })}</p>
      <Btn onClick={() => ui.set({ screen: "shop" })}>{t("ui.back")}</Btn>
    </Panel>
  );
}
export function Journal() {
  const s = game.save; const days = Array.from({ length: Math.min(30, s.completed) }, (_, i) => i + 1);
  const active = activeQuests(s.quests, QUESTS), done = doneQuests(s.quests, QUESTS);
  // Lot 9 : quête suivie dans le HUD (choix du joueur, sinon la plus avancée). rev : rafraîchit après un clic.
  const [, setRev] = useState(0); const pinned = getFlag(s.flags, TRACKED_FLAG);
  const track = (id: string | null) => { game.trackQuest(id); setRev((r) => r + 1); };
  return (
    <Panel title={t("ui.journalTitle")} wide>
      <h3>{t("quest.title")}</h3>
      {!active.length && !done.length && <p>{t("quest.none")}</p>}
      {active.length > 0 && <p className="track-hint">{t("quest.trackHint")}</p>}
      <div className="quests">{active.map((def) => { const p = s.quests.q[def.id], step = def.steps[p.step]; return (
          <div key={def.id} className="entry quest" data-quest={def.id}><b>{t(`quest.${def.id}.name`)}</b> <span>{t("quest.stepN", { a: p.step + 1, b: def.steps.length })}</span>
          <p>{t(`quest.${def.id}.${step.id}`)}</p>
          <p className="prog">{step.goals.map((g, i) => { const v = goalValue(g, p, i, s); return `${v.have}/${v.need}`; }).join(" · ")}</p>
          {pinned === def.id
            ? <button className="btn small on" data-track={def.id} onClick={() => track(null)}><Icon name="star" /> {t("quest.tracked")}</button>
            : <button className="btn small" data-track={def.id} onClick={() => track(def.id)}>{t("quest.track")}</button>}</div>); })}
        {done.map((def) => <p key={def.id} className="quest done" data-quest={def.id}><Icon name="check" /> {t(`quest.${def.id}.name`)}</p>)}</div>
      <h3>{t("quest.days")}</h3>
      <div className="journal">{days.map((d) => <div key={d} className="entry"><b>{t("ui.dayN", { n: d })} — {t(`story.d${d}.t`)}</b> <Stars n={s.stars[String(d)] ?? 0} /><p>{t(`story.d${d}.p`)}</p>
        {VISITS.filter((v) => v.day === d && s.seen.includes("v:" + v.id)).map((v) => <p key={v.id} className="quote">« {t("visit." + v.id)} » — {t("char." + v.char)}</p>)}</div>)}</div>
      <Btn onClick={() => ui.set({ screen: "shop" })}>{t("ui.back")}</Btn>
    </Panel>
  );
}

// ---------------------------------------------------------------- Maîtrise (phase 2 / lot 1)
/** Valeur courante d'une condition d'astuce, pour afficher la progression d'une astuce verrouillée. */
function tipProgress(cond: string, m: ReturnType<typeof deserializeMastery>): number {
  const s = game.save, k = m.counters;
  switch (cond) {
    case "serve_10_perfect_steaks": return k.perfectSteaks;
    case "serve_20_perfect_fries": return k.perfectFries;
    case "reach_chain_5": return m.chain.bestEver;
    case "serve_30_tables": return k.tablesServed;
    case "serve_10_combos": return k.combosServed;
    case "hire_3_employees": return Object.values(s.emp ?? {}).filter((e) => e.hired).length;
    case "buy_5_upgrades": return s.upgrades.length;
    default: return 0;
  }
}
export function MasteryScreen() {
  const m = deserializeMastery(game.save.mastery);
  const grades = Object.values(m.grades);
  const n = (g: string) => grades.filter((x) => x === g).length;
  return (
    <Panel title={t("mastery.title")} wide>
      <div className="journal mastery">
        <div className="entry">
   <b>{t("mastery.chain")}</b> — {t("mastery.recordChain", { n: m.chain.bestEver })}
   <p>{t("mastery.flowBest", { t: Math.round(m.flow.bestTime) })} · {t("mastery.totalScore", { n: m.totalScore })}</p>
          <p className="quote">{t("mastery.flowHow", { n: FLOW_TIP_BONUS })}</p>
   <p>{t("mastery.gradeCounts", { s: n("S"), a: n("A"), b: n("B"), c: n("C"), d: n("D") })}</p>
        </div>
        <div className="entry"><b>{t("mastery.challenges")}</b>
          {CHALLENGE_IDS.map((id) => { const c = m.challenges[id]; const pct = Math.round((c.progress / c.target) * 100); return (
            <div key={id} className="mastery-row">
       <p><b>{t(c.nameKey)}</b> — {t(c.descKey, { target: c.target })} <span className={c.completed ? "quote" : ""}>{c.completed ? t("mastery.challengeCompleted") : t("mastery.challengeProgress", { current: Math.floor(c.progress), target: c.target })}</span></p>
       <div className="mastery-bar" role="progressbar" aria-valuemin={0} aria-valuemax={c.target} aria-valuenow={Math.floor(c.progress)}><i style={{ width: pct + "%" }} /></div>
       <small>{t("mastery.reward", { r: t(`mastery.reward.${id}`) })}</small>
     </div>); })}
        </div>
        <div className="entry"><b>{t("mastery.tips")}</b>
   {m.tips.map((tp) => <p key={tp.id}>{tp.unlocked ? <><b>{t(tp.titleKey)}</b> — {t(tp.bodyKey)}</> : <><b>{t("mastery.tipLocked")}</b> — {t(`mastery.lock.${tp.unlockCondition}`, { c: tipProgress(tp.unlockCondition, m) })}</>}</p>)}
        </div>
        <div className="entry"><b>{t("mastery.counters")}</b>
          <p>{t("mastery.cnt.steaks", { n: m.counters.perfectSteaks })} · {t("mastery.cnt.fries", { n: m.counters.perfectFries })} · {t("mastery.cnt.tables", { n: m.counters.tablesServed })}</p>
          <p>{t("mastery.cnt.combos", { n: m.counters.combosServed })} · {t("mastery.cnt.fast", { n: m.counters.fastOrders })} · {t("mastery.cnt.tips", { n: Math.round(m.counters.tipsTotal) })}</p>
        </div>
      </div>
      <Btn onClick={() => ui.set({ screen: "shop" })}>{t("ui.back")}</Btn>
    </Panel>
  );
}

// ---------------------------------------------------------------- Réglages
function Slider({ k, min = 0, max = 1, step = 0.05, label }: { k: string; min?: number; max?: number; step?: number; label: string }) {
  const [s, set] = useState(getSettings());
  return <label className="field">{label}<input type="range" min={min} max={max} step={step} value={(s as any)[k]} onChange={(e) => { updateSettings({ [k]: +e.target.value } as any); set(getSettings()); }} /></label>;
}
function Check({ k, label }: { k: string; label: string }) {
  const [s, set] = useState(getSettings());
  return <label className="field chk"><input type="checkbox" checked={!!(s as any)[k]} onChange={(e) => { updateSettings({ [k]: e.target.checked } as any); set(getSettings()); }} />{label}</label>;
}
export function Settings() {
  const [s, set] = useState(getSettings()); const [bind, setBind] = useState<string | null>(null);
  const up = (p: any) => { updateSettings(p); set(getSettings()); };
  const back = () => { game.applySettings(); ui.set({ screen: backTo === "settings" ? "menu" : backTo }); };
  useEscape(back, !bind);
  useEffect(() => {
    if (!bind) return; const h = (e: KeyboardEvent) => { e.preventDefault(); const keys = { ...getSettings().keys, [bind]: [e.code] }; up({ keys }); setBind(null); };
    window.addEventListener("keydown", h, true); return () => window.removeEventListener("keydown", h, true);
  }, [bind]);
  const sel = (k: string, opts: [string | number, string][]) => <select value={(s as any)[k]} onChange={(e) => up({ [k]: isNaN(+e.target.value) ? e.target.value : +e.target.value })}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
  return (
    <Panel title={t("ui.settings")} wide>
      <div className="setgrid">
        <label className="field">{t("ui.language")}{sel("lang", [["fr", "Français"], ["en", "English"]])}</label>
        <label className="field">{t("ui.controls")}{sel("controls", [["pc", t("ui.cPc")], ["touchA", t("ui.cTouchA")], ["touchB", t("ui.cTouchB")]])}</label>
        <Slider k="sens" min={0.3} max={2.5} step={0.1} label={t("ui.sens")} /><Slider k="fov" min={60} max={95} step={1} label={t("ui.fov")} />
        <Check k="headBob" label={t("ui.headBob")} /><Check k="invertY" label={t("ui.invertY")} /><Check k="lefty" label={t("ui.lefty")} />
        <Slider k="master" label={t("ui.master")} /><Slider k="music" label={t("ui.music")} /><Slider k="sfx" label={t("ui.sfx")} /><Slider k="ambience" label={t("ui.ambience")} /><Slider k="weather" label={t("ui.weather")} />
        <label className="field">{t("ui.quality")}{sel("quality", [["auto", t("ui.qAuto")], ["high", t("ui.qHigh")], ["low", t("ui.qLow")]])}</label>
        <label className="field">{t("ui.resolution")}{sel("resolution", [[180, "320×180"], [270, "480×270"], [360, "640×360"]])}</label>
        <Slider k="dither" label={t("ui.dither")} /><Slider k="outlines" label={t("ui.outlines")} /><Slider k="grain" label={t("ui.grain")} /><Slider k="vignette" label={t("ui.vignette")} /><Check k="saver" label={t("ui.saver")} />
        <Slider k="textSize" min={0.8} max={1.6} step={0.1} label={t("ui.textSize")} /><Check k="reduceMotion" label={t("ui.reduceMotion")} /><Check k="reduceFlash" label={t("ui.reduceFlash")} />
 <Slider k="feel" label={t("ui.feel")} /><Slider k="ticketOpacity" min={0.7} max={1} step={0.01} label={t("ui.ticketOpacity")} /><Check k="haptics" label={t("ui.haptics")} />
        <Check k="colorblind" label={t("ui.colorblind")} /><Check k="captions" label={t("ui.captions")} /><Check k="assist" label={`${t("ui.assist")} — ${t("ui.assistDesc")}`} />
        <Check k="adaptive" label={`${t("ui.adaptive")} — ${t("ui.adaptiveDesc")}`} />
      </div>
      <h3>{t("ui.keys")}</h3>
      <div className="keys">{Object.keys(DEFAULT_KEYS).map((a) => <button key={a} className="btn small" onClick={() => setBind(a)}>{t("ui.k_" + a)}: {bind === a ? t("ui.rebind") : s.keys[a].join(" / ")}</button>)}
        <button className="btn small" onClick={() => up({ keys: JSON.parse(JSON.stringify(DEFAULT_KEYS)) })}>{t("ui.resetKeys")}</button></div>
      <PlayLog />
      <div className="row"><Btn onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>{t("ui.fullscreen")}</Btn>
        <Btn kind="primary" onClick={back}>{t("ui.back")}</Btn></div>
    </Panel>
  );
}

/** Journal de parties (lot 12) : compte, export JSON/CSV, effacement confirmé. */
function PlayLog() {
  const [n, setN] = useState(() => loadLog().length);
  const clear = () => { if (n && window.confirm(t("ui.playlogConfirm", { n }))) { clearLog(); setN(0); } };
  return (
    <section className="playlog" data-playlog={n}>
      <h3>{t("ui.playlog")}</h3>
      <p>{t("ui.playlogDesc", { n })}</p>
      <div className="row">
        <button className="btn small" data-playlog-export="json" disabled={!n} onClick={() => downloadLog("json")}><Icon name="download" /> {t("ui.playlogJson")}</button>
        <button className="btn small" data-playlog-export="csv" disabled={!n} onClick={() => downloadLog("csv")}><Icon name="download" /> {t("ui.playlogCsv")}</button>
        <button className="btn small" data-playlog-clear disabled={!n} onClick={clear}>{t("ui.playlogClear")}</button>
      </div>
    </section>
  );
}

export function Credits() {
  useEscape(() => ui.set({ screen: "menu" }));
  return <Panel title={t("ui.credits")}><p className="pre">{t("ui.creditsText")}</p><Btn onClick={() => ui.set({ screen: "menu" })}>{t("ui.back")}</Btn></Panel>;
}

export function Finale() {
  const s = game.save; const pct = Math.round((docsFound(s.inventory).length / COLLECTIBLES.length) * 100);
  const bond = Math.round((Object.values(s.emp).reduce((a, e) => a + Math.min(1, e.bond / 5), 0) / 5) * 100);
  return (
    <Panel title={t("ui.finale")}>
      <h3>{t("ui.thanks")}</h3>
      <p>{t("story.credits1")}</p><p>{t("story.credits2")}</p>
      <p>{t("ui.collectPct", { a: pct })} {pct >= 50 && <b>— {t("ui.bonusScene1")}</b>}</p>
      <p>{t("ui.bondAvg", { a: bond })} {bond >= 40 && <b>— {t("ui.bonusScene2")}</b>}</p>
      <p className="gain"><Icon name="sparkle" /> {t("ui.endlessUnlocked")}</p>
      <Btn kind="primary" onClick={() => game.quitToMenu()}>{t("ui.toMenu")}</Btn>
    </Panel>
  );
}

export function Pause() {
  const { paused, lockPaused, dialog, cellar } = useUI();
  if (!paused || dialog || cellar) return null;
  return (
    <div className="screen pause"><div className="panel">
      <h2>{t("ui.pause")}</h2>
      {lockPaused ? <Btn kind="primary" onClick={() => game.pause(false)}>{t("ui.clickToPlay")}</Btn> : <Btn kind="primary" onClick={() => game.pause(false)}>{t("ui.resume")}</Btn>}
      <Btn onClick={() => { game.pause(false); game.restartDay(); }}>{t("ui.restartDay")}</Btn>
      {game.tut.on ? <Btn onClick={() => { game.skipTutorial(); game.pause(false); }}>{t("ui.tutoSkip")}</Btn>
        : <Btn onClick={() => { game.save.tutorialDone = false; game.pause(false); game.restartDay(); }}>{t("ui.replayTuto")}</Btn>}
      <Btn onClick={() => game.openBook()}><Icon name="book" /> {t("book.open")}</Btn>
      <Btn onClick={openSettings}>{t("ui.settings")}</Btn>
      <Btn onClick={() => { game.persist(); game.quitToMenu(); }}>{t("ui.toMenu")}</Btn>
      <small>{t("ui.lockHelp")}</small>
    </div></div>
  );
}
