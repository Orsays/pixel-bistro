// HUD du service (phase 2 / lot 9) : jauge de Flow et quête suivie, sous l'ardoise d'état (haut gauche).
// - Flow : niveau, repère du seuil d'entrée, série parfaite en cours ; en Flow, le pourboire bonus est rappelé.
// - Quête : nom, étape, texte de l'étape, une barre par objectif. Clic (souris libre ou tactile) : quête suivante.
import { t } from "./i18n";
import { useUI } from "./store";
import { game } from "../gameplay/game";
import { Icon } from "./icons";
import { getSettings } from "../core/settings";

const pct = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;

export function FlowGauge() {
  const { hud: h } = useUI(); const f = h.flow;
  if (!f) return null;
  const note = f.active ? t("hud.flowBonus", { n: f.bonus }) : f.chain > 0 ? t("hud.chain", { n: f.chain }) : t("hud.flowHint");
  return (
    <div className={"hpanel hflow" + (f.active ? " on" : "")} data-flow={f.active ? "on" : "off"}
      role="meter" aria-label={t("hud.flow")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f.meter * 100)}>
      <span className="hf-lbl"><Icon name="bolt" />{f.active ? t("hud.flowOn") : t("hud.flow")}</span>
      <div className="hf-bar"><i style={{ width: pct(f.meter) }} /><em style={{ left: pct(f.enter) }} title={t("hud.flowEnter")} /></div>
      <small className="hf-note">{note}</small>
    </div>
  );
}

export function QuestCard() {
  const { hud: h } = useUI(); const q = h.quest;
  if (!q) return null;
  const many = q.count > 1, s = getSettings(), key = s.controls === "pc" ? (s.keys.quest?.[0] ?? "KeyJ").replace(/^(Key|Digit)/, "") : "";
  return (
    <button type="button" className={"hpanel hquest" + (many ? " many" : "")} data-hquest={q.id} data-step={q.step}
      onClick={() => game.cycleTrackedQuest()} disabled={!many} title={many ? t("hud.questNext") : undefined}>
      <span className="hq-head">
        <Icon name={q.pinned ? "star" : "letter"} />
        <b>{t(`quest.${q.id}.name`)}</b>
        <small>{t("quest.stepN", { a: q.step + 1, b: q.steps })}</small>
        {many && (key ? <kbd>{key}</kbd> : <Icon name="right" />)}
      </span>
      <span className="hq-text">{t(`quest.${q.id}.${q.stepId}`)}</span>
      {q.goals.map((g, i) => (
        <span key={i} className={"hq-goal" + (g.have >= g.need ? " ok" : "")}>
          {g.need > 1 ? <><span className="hq-bar"><i style={{ width: pct(g.have / g.need) }} /></span><b key={g.have} className="bump">{g.have}/{g.need}</b></>
            : <><Icon name={g.have >= g.need ? "check" : "circle"} /><b>{g.have >= g.need ? t("hud.goalOk") : t("hud.goalTodo")}</b></>}
        </span>
      ))}
    </button>
  );
}
