// Conséquences des choix de dialogue (phase 2 / lot 3), décrites par des données et appliquées par systems/flags.ts.
// Campagne actuelle (ancienne histoire, en attendant la nouvelle de STORY_BIBLE.md) : 7 visites à choix.
// Règle d'équilibre : aucune option n'est punitive ; chaque réponse rapporte une petite récompense de valeur proche
// (≈ +2 réputation ou ≈ +5 €), mais de nature différente, et la visite suivante du personnage s'en souvient.
import { VISITS } from "./story";
import { type Cond, type DecisionDef, type Effect, type FlagState, test, visitDecisionId } from "../systems/flags";
import type { RelState } from "../systems/relations";

/** Décisions des visites à choix (options « a » / « b »), dérivées de data/story.ts. */
export const VISIT_DECISIONS: DecisionDef[] = VISITS.filter((v) => v.choice).map((v) => ({ id: visitDecisionId(v.id), day: v.day, options: ["a", "b"] }));
export const visitDecision = (visitId: string) => VISIT_DECISIONS.find((d) => d.id === visitDecisionId(visitId));

const rep = (n: number): Effect => ({ type: "rep", n });
const money = (n: number): Effect => ({ type: "money", n });
/** Affinité gagnée à chaque visite d'un personnage récurrent (une fois par jour) et en répondant à son choix. */
export const VISIT_REL_GAIN = 4, CHOICE_REL_GAIN = 5;
const rel = (who: string): Effect => ({ type: "rel", who, n: CHOICE_REL_GAIN });

/** Effets immédiats de chaque réponse. Avant : +5 € quelle que soit la réponse. */
export const VISIT_CHOICE_EFFECTS: Record<string, { a: Effect[]; b: Effect[] }> = {
  renard3: { a: [rel("renard"), rep(2)], b: [rel("renard"), money(6)] },          // critique : « amour » (article flatteur) / « moutarde » (il commande en plus)
  canard3: { a: [rel("canard"), rep(2)], b: [rel("canard"), money(5)] },          // lettre lue à voix haute (la salle écoute) / lue seul·e (pourboire du facteur)
  lapine3: { a: [rel("lapine"), rep(1), { type: "set", key: "story.spices_hint", value: true }], b: [rel("lapine"), money(6)] }, // indice des épices / part de tarte payée d'avance
  ours3: { a: [rel("ours"), rep(2)], b: [rel("ours"), money(6)] },
  grenouille3: { a: [rel("grenouille"), rep(2)], b: [rel("grenouille"), money(5)] },
  cendre5: { a: [rel("cendre"), money(5)], b: [rel("cendre"), rep(2)] },   // indice clair / énigme (la salle adore)
  gruau6: { a: [rel("gruau"), money(4)], b: [rel("gruau"), rep(3)] },    // moitié de l'addition / la soupe de sa mère
};

/** Répliques de la visite suivante selon le choix précédent (clé de texte `visit.<id>.<suffix>`). */
export interface LineVariant { visit: string; suffix: string; when: Cond }
const after = (choiceVisit: string, opt: "a" | "b"): Cond => ({ decision: visitDecisionId(choiceVisit), is: opt });
export const LINE_VARIANTS: LineVariant[] = [
  { visit: "renard4", suffix: "after_a", when: after("renard3", "a") }, { visit: "renard4", suffix: "after_b", when: after("renard3", "b") },
  { visit: "canard4", suffix: "after_a", when: after("canard3", "a") }, { visit: "canard4", suffix: "after_b", when: after("canard3", "b") },
  { visit: "lapine4", suffix: "after_a", when: after("lapine3", "a") }, { visit: "lapine4", suffix: "after_b", when: after("lapine3", "b") },
  { visit: "ours4", suffix: "after_a", when: after("ours3", "a") }, { visit: "ours4", suffix: "after_b", when: after("ours3", "b") },
  { visit: "grenouille4", suffix: "after_a", when: after("grenouille3", "a") }, { visit: "grenouille4", suffix: "after_b", when: after("grenouille3", "b") },
  { visit: "cendre6", suffix: "after_a", when: after("cendre5", "a") }, { visit: "cendre6", suffix: "after_b", when: after("cendre5", "b") },
];

/** Clé de texte de la réplique d'une visite : 1re variante dont la condition est vraie, sinon la réplique de base. */
export function visitLineKey(visitId: string, flags: FlagState, rel?: RelState): string {
  const v = LINE_VARIANTS.find((x) => x.visit === visitId && test(flags, x.when, rel));
  return v ? `visit.${visitId}.${v.suffix}` : `visit.${visitId}`;
}
