// Menu principal (lot A, extension « ville »). Une enseigne de bistro suspendue (le titre) et, à droite, les choix présentés
// comme des tickets de commande pincés sur un rail de laiton — le même langage « papier, bois, métal » que le fil à tickets du jeu.
// Navigation : souris, toucher, clavier (flèches ou ZQSD, Entrée, Échap) et manette (croix / stick, A, B). Styles : menu.css.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./menu.css";
import { t } from "./i18n";
import { ui } from "./store";
import { game } from "../gameplay/game";
import { getSettings, updateSettings } from "../core/settings";
import { loadSlot, writeSlot, deleteSlot, downloadSave, importSave, legacyList, restoreTarget, restoreLegacy, downloadLegacy, type SaveData, type LegacyInfo } from "../core/save";
import { audio } from "../audio/audio";
import { Icon } from "./icons";
import { openSettings } from "./screens";

/** Version affichée dans le menu (package.json est resté à 0.0.0, celui du gabarit). */
export const GAME_VERSION = "0.9";

const slots = () => [1, 2, 3].map((n) => ({ n, d: loadSlot(n) }));
const latest = () => slots().filter((s) => s.d).sort((a, b) => b.d!.updated - a.d!.updated)[0] ?? null;
const starsOf = (d: SaveData) => Math.max(1, Math.ceil(d.rep / 20));
/** « il y a 3 min », « hier »… dans la langue du jeu. */
function ago(ts: number) {
  const rtf = new Intl.RelativeTimeFormat(getSettings().lang, { numeric: "auto" });
  const s = (ts - Date.now()) / 1000, a = Math.abs(s);
  return a < 60 ? rtf.format(0, "second") : a < 3600 ? rtf.format(Math.round(s / 60), "minute") : a < 86400 ? rtf.format(Math.round(s / 3600), "hour") : rtf.format(Math.round(s / 86400), "day");
}
const Stars = ({ n }: { n: number }) => <span className="mt-stars" aria-label={`${n}/5`}>{Array.from({ length: 5 }, (_, i) => <Icon key={i} name={i < n ? "star" : "starEmpty"} />)}</span>;

/** Navigation clavier / manette dans un écran : focus initial, flèches ou ZQSD, Échap = retour, manette (croix, stick, A, B). */
function useMenuNav(ref: RefObject<HTMLElement | null>, onBack: (() => void) | null, key: unknown) {
  useEffect(() => {
    const root = ref.current; if (!root) return;
    const items = () => [...root.querySelectorAll<HTMLElement>("[data-nav]:not([disabled])")];
    if (!root.contains(document.activeElement)) items()[0]?.focus();
    const move = (d: number) => {
      const l = items(); if (!l.length) return;
      const i = l.indexOf(document.activeElement as HTMLElement);
      l[i < 0 ? 0 : (i + d + l.length) % l.length].focus(); audio.sfx("place");
    };
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.tagName === "INPUT" && (e.target as HTMLInputElement).type === "text";
      if (e.code === "Escape" && onBack) { e.preventDefault(); onBack(); return; }
      if (typing) return;
      if (e.code === "ArrowDown" || e.code === "KeyS" || e.code === "ArrowRight" || e.code === "KeyD") { e.preventDefault(); move(1); }
      else if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "ArrowLeft" || e.code === "KeyA") { e.preventDefault(); move(-1); }
    };
    // Manette : fronts montants, répétition lente si on maintient la direction.
    let raf = 0, prev: boolean[] = [], held = 0;
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const p = navigator.getGamepads?.()[0]; if (!p) return;
      const up = !!p.buttons[12]?.pressed || p.axes[1] < -0.55, down = !!p.buttons[13]?.pressed || p.axes[1] > 0.55;
      const now = [up, down, !!p.buttons[0]?.pressed, !!p.buttons[1]?.pressed];
      if ((up || down) && (!prev[0] && !prev[1] || ++held > 18)) { move(down ? 1 : -1); held = 0; } else if (!up && !down) held = 0;
      if (now[2] && !prev[2]) (document.activeElement as HTMLElement)?.click();
      if (now[3] && !prev[3]) onBack?.();
      prev = now;
    };
    window.addEventListener("keydown", onKey); raf = requestAnimationFrame(poll);
    return () => { window.removeEventListener("keydown", onKey); cancelAnimationFrame(raf); };
  }, [ref, onBack, key]);
}

/** Ticket du rail : un bouton papier avec icône, texte, détail facultatif. */
function Ticket({ icon, label, sub, onClick, main, disabled, children }: { icon: string; label: string; sub?: ReactNode; onClick: () => void; main?: boolean; disabled?: boolean; children?: ReactNode }) {
  return (
    <button data-nav className={"mt" + (main ? " mt-main" : "")} disabled={disabled} onClick={() => { audio.start(); audio.sfx("pop"); onClick(); }}>
      <Icon name={icon} />
      <span className="mt-body"><b>{label}</b>{sub && <small>{sub}</small>}{children}</span>
    </button>
  );
}

export function MainMenu() {
  const [sub, setSub] = useState<"" | "slots" | "new" | "endless">("");
  const [, rerender] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const rail = useRef<HTMLElement>(null);
  const last = latest();
  const endl = slots().some((s) => s.d?.endless.unlocked);
  useMenuNav(rail, null, sub + leaving);
  /** Lancement : court fondu (aucun si « Réduire les mouvements »), puis l'action. */
  const launch = (fn: () => void) => { if (leaving) return; if (getSettings().reduceMotion) { fn(); return; } setLeaving(true); window.setTimeout(fn, 280); };
  const resume = () => { if (!last) return; launch(() => { game.ensureSystems(); game.loadSave(last.d!, last.n, false); game.resumeSave(); }); };
  const setLang = (lang: "fr" | "en") => { updateSettings({ lang }); rerender((v) => v + 1); };
  if (sub) return <Slots mode={sub === "slots" ? "continue" : sub} onBack={() => setSub("")} launch={launch} leaving={leaving} />;
  const fs = () => { const d = document.documentElement; if (document.fullscreenElement) document.exitFullscreen?.(); else d.requestFullscreen?.().catch(() => {}); };
  const lang = getSettings().lang;
  return (
    <div className={"screen mmenu" + (leaving ? " leaving" : "") + (getSettings().reduceMotion ? " mm-calm" : "")}>
      <header className="mm-sign">
        <span className="mm-bracket" aria-hidden="true" />
        <div className="mm-board">
          <span className="mm-lamp"><Icon name="lantern" /></span>
          <h1>{t("ui.title")}</h1>
          <p>{t("ui.subtitle")}</p>
        </div>
      </header>
      <nav className="mm-rail" ref={rail} aria-label={t("ui.title")}>
        <span className="mm-bar" aria-hidden="true" />
        <Ticket main icon={last ? "play" : "lock"} label={t("ui.continue")} disabled={!last} onClick={resume}
          sub={last ? <>{last.d!.playerName} — {t("ui.dayN", { n: last.d!.day })} — {last.d!.money} €</> : t("ui.noSave")}>
          {last && <span className="mt-meta"><Stars n={starsOf(last.d!)} /><em>{t("ui.lastSession", { d: ago(last.d!.updated) })}</em></span>}
        </Ticket>
        <Ticket icon="sparkle" label={t("ui.newGame")} onClick={() => setSub("new")} />
        {(last || legacyList().length > 0) && <Ticket icon="cabinet" label={t("ui.savedGames")} onClick={() => setSub("slots")} />}
        <Ticket icon="book" label={t("book.open")} onClick={() => game.openBook()} />
        {endl && <Ticket icon="clock" label={t("ui.endless")} onClick={() => setSub("endless")} />}
        <Ticket icon="frame" label={t("ui.collection")} onClick={() => ui.set({ screen: "collection" })} />
        <Ticket icon="gear" label={t("ui.settings")} onClick={openSettings} />
        <Ticket icon="letter" label={t("ui.credits")} onClick={() => ui.set({ screen: "credits" })} />
      </nav>
      <footer className="mm-foot">
        <span className="mm-lang" role="group" aria-label={t("ui.language")}>
          {(["fr", "en"] as const).map((l) => <button key={l} className={"mm-chip" + (lang === l ? " on" : "")} aria-pressed={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}
        </span>
        <button className="mm-chip mm-icon" onClick={fs} aria-label={t("ui.fullscreen")} title={t("ui.fullscreen")}><Icon name="fullscreen" /></button>
        <small className="mm-ver">{t("ui.version", { v: GAME_VERSION })}</small>
      </footer>
    </div>
  );
}

/** Parties enregistrées (continuer / nouvelle partie / mode infini) : 3 tickets, export, suppression et remplacement confirmés. */
function Slots({ mode, onBack, launch, leaving }: { mode: "continue" | "new" | "endless"; onBack: () => void; launch: (fn: () => void) => void; leaving: boolean }) {
  const [rev, setRev] = useState(0);
  const [naming, setNaming] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<{ n: number; d: SaveData; why: "replace" | "delete" } | null>(null);
  const [name, setName] = useState(t("ui.defaultName")); const [look, setLook] = useState(0);
  // Anciennes parties (lot 15) : restauration d'une copie de l'archive d'avant v7, dans un emplacement vide seulement.
  const [restore, setRestore] = useState<{ info: Extract<LegacyInfo, { ok: true }>; into: number } | null>(null);
  const [note, setNote] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const back = restore ? () => setRestore(null) : confirm ? () => setConfirm(null) : naming !== null ? () => setNaming(null) : onBack;
  useMenuNav(box, back, `${rev}|${naming}|${confirm?.n}|${confirm?.why}|${restore?.info.n}|${note}`);
  const askRestore = (info: Extract<LegacyInfo, { ok: true }>) => { const into = restoreTarget(info.n); if (into === null) { setNote(t("ui.legacyFull")); return; } setNote(""); setRestore({ info, into }); };
  const doRestore = () => {
    if (!restore) return; const r = restoreLegacy(restore.info.n, restore.into); setRestore(null);
    setNote(r.ok ? t("ui.legacyDone", { m: r.slot }) : t(r.reason === "full" || r.reason === "taken" ? "ui.legacyFull" : "ui.legacyFail")); setRev((x) => x + 1);
  };
  // Emplacements lus AVANT les archives : la lecture d'un emplacement d'avant v7 crée son archive (loadSlot).
  const list = slots();
  const legacy = mode === "continue" ? legacyList() : [];
  const play = (n: number, d: SaveData | null) => {
    audio.start();
    if (mode === "new") { if (d) setConfirm({ n, d, why: "replace" }); else setNaming(n); return; }
    if (!d) return;
    launch(() => {
      game.ensureSystems();
      if (mode === "endless") { const s = JSON.parse(JSON.stringify(d)) as SaveData; s.day = d.endless.day; game.loadSave(s, n, true); game.showDayCine(); return; }
      game.loadSave(d, n, false); game.resumeSave();
    });
  };
  const title = t(mode === "new" ? "ui.newGame" : mode === "endless" ? "ui.endless" : "ui.savedGames");
  return (
    <div className={"screen mmenu mm-sub" + (leaving ? " leaving" : "") + (getSettings().reduceMotion ? " mm-calm" : "")}>
      <div className="mm-sheet" ref={box} role="dialog" aria-label={title}>
        <h2 className="mm-head"><Icon name={mode === "new" ? "sparkle" : "cabinet"} />{naming !== null ? t("ui.newGame") : title}</h2>
        {restore ? (
          <div className="mm-confirm" data-legacy-confirm>
            <p>{t("ui.legacyConfirm", { a: restore.info.name, d: restore.info.day, m: restore.into })}</p>
            <div className="mm-row">
              <button data-nav className="mm-btn primary" onClick={doRestore}><Icon name="upload" />{t("ui.legacyRestore")}</button>
              <button data-nav className="mm-btn" onClick={() => setRestore(null)}>{t("ui.back")}</button>
            </div>
          </div>
        ) : confirm ? (
          <div className="mm-confirm">
            <p>{t(confirm.why === "replace" ? "ui.confirmReplace" : "ui.confirmDelete", { n: confirm.d.playerName, d: confirm.d.day })}</p>
            <div className="mm-row">
              <button data-nav className="mm-btn danger" onClick={() => { const c = confirm; setConfirm(null); if (c.why === "delete") { deleteSlot(c.n); setRev((r) => r + 1); } else setNaming(c.n); }}>
  <Icon name={confirm.why === "delete" ? "trash" : "swap"} />{t(confirm.why === "replace" ? "ui.replace" : "ui.delete")}</button>
              <button data-nav className="mm-btn" onClick={() => setConfirm(null)}>{t("ui.keep")}</button>
            </div>
          </div>
        ) : naming !== null ? (
          <div className="mm-form">
            <label className="mm-field">{t("ui.yourName")}<input data-nav type="text" value={name} maxLength={14} onChange={(e) => setName(e.target.value)} /></label>
            <div className="mm-field">{t("ui.look")}
              <div className="mm-row">{["#9bc79a", "#e8803a", "#6aa7c9", "#e9a8a0"].map((c, i) => (
  <button key={i} data-nav className={"mm-swatch" + (look === i ? " on" : "")} style={{ background: c }} aria-pressed={look === i} aria-label={`${t("ui.look")} ${i + 1}`} onClick={() => setLook(i)} />))}</div>
            </div>
            <div className="mm-row">
              <button data-nav className="mm-btn primary" onClick={() => launch(() => game.newGame(name.trim() || t("ui.defaultName"), look, naming))}><Icon name="play" />{t("ui.start")}</button>
              <button data-nav className="mm-btn" onClick={() => setNaming(null)}>{t("ui.back")}</button>
            </div>
          </div>
        ) : (
          <>
            {list.map(({ n, d }) => {
              const off = mode !== "new" && (!d || (mode === "endless" && !d.endless.unlocked));
              return (
                <div key={n + "|" + rev} className="mm-slot">
                  <button data-nav className="mt" disabled={off} onClick={() => play(n, d)}>
                    <Icon name={d ? "plate" : off ? "lock" : "sparkle"} />
                    <span className="mt-body">
                      <b>{t("ui.slot", { n })}{d ? ` — ${d.playerName}` : ""}</b>
                      <small>{d ? <>{t("ui.dayN", { n: mode === "endless" ? d.endless.day : d.day })} — {d.money} € — {t("ui.lastSession", { d: ago(d.updated) })}</> : mode === "new" ? t("ui.startHere") : t("ui.empty")}</small>
                      {d && <span className="mt-meta"><Stars n={starsOf(d)} /></span>}
                    </span>
                  </button>
                  {d && <>
                    <button data-nav className="mm-chip mm-icon" onClick={() => downloadSave(d)} title={t("ui.export")} aria-label={`${t("ui.export")} ${t("ui.slot", { n })}`}><Icon name="download" /></button>
                    <button data-nav className="mm-chip mm-icon" onClick={() => setConfirm({ n, d, why: "delete" })} title={t("ui.delete")} aria-label={`${t("ui.delete")} ${t("ui.slot", { n })}`}><Icon name="trash" /></button>
                  </>}
                </div>
              );
            })}
            {legacy.length > 0 && (
              <section className="mm-legacy" data-legacy={legacy.length}>
                <h3>{t("ui.legacyTitle")}</h3>
                <p>{t("ui.legacyDesc")}</p>
                {legacy.map((l) => (
                  <div key={l.n + "|" + rev} className="mm-legacy-row" data-legacy-slot={l.n}>
                    <span>{l.ok ? t("ui.legacyRow", { n: l.n, a: l.name, d: l.day, m: l.money }) : t("ui.legacyBad", { n: l.n })}</span>
                    {l.ok && <button data-nav className="mm-chip" data-legacy-restore={l.n} onClick={() => askRestore(l)}><Icon name="upload" />{t("ui.legacyRestore")}</button>}
                    <button data-nav className="mm-chip mm-icon" data-legacy-download={l.n} onClick={() => downloadLegacy(l.n)} title={t("ui.legacyDownload")} aria-label={`${t("ui.legacyDownload")} ${t("ui.slot", { n: l.n })}`}><Icon name="download" /></button>
                  </div>
                ))}
                {note && <p className="mm-note" role="status">{note}</p>}
              </section>
            )}
            <div className="mm-row">
              <label data-nav tabIndex={0} className="mm-btn" onKeyDown={(e) => { if (e.code === "Enter" || e.code === "Space") { e.preventDefault(); (e.currentTarget.querySelector("input") as HTMLInputElement).click(); } }}><Icon name="upload" />{t("ui.import")}<input type="file" accept=".json,application/json" onChange={async (e) => {
                const f = e.target.files?.[0]; if (!f) return; const s = importSave(await f.text());
                if (!s) { alert(t("ui.saveBad")); return; } const n = [1, 2, 3].find((i) => !loadSlot(i)) ?? 1; writeSlot(n, s); setRev((r) => r + 1); }} /></label>
              <button data-nav className="mm-btn" onClick={onBack}>{t("ui.back")}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
