// i18n : t(clé, variables). FR par défaut, EN complet. Une clé manquante renvoie la clé (et est détectée par les tests).
import { FR, EN } from "./strings";
import { getSettings } from "../core/settings";

export function t(key: string, vars?: Record<string, string | number>): string {
  const dict = getSettings().lang === "en" ? EN : FR;
  let s = dict[key] ?? FR[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
export const has = (key: string) => key in FR && key in EN;
