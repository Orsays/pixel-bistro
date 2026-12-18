import { useEffect, useRef, useState } from "react";
import { useUI, ui } from "./ui/store";
import { game } from "./gameplay/game";
import { getSettings } from "./core/settings";
import { t } from "./ui/i18n";
import { FirstRun, Cine, DayEnd, Shop, Team, Collection, MapScreen, Journal, MasteryScreen, Settings, Credits, Finale, Pause, Dialogue } from "./ui/screens";
import { TownHud } from "./ui/town";
import { Hud } from "./ui/hud";
import { MainMenu } from "./ui/menu";
import { RecipeBook } from "./ui/recipebook";
import { CellarPanel } from "./ui/cellar";
import { Icon } from "./ui/icons";

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null); const tags = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState(false); const [portrait, setPortrait] = useState(false);
  const u = useUI();
  useEffect(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) { setErr(true); return; }
    game.init(canvas.current!, tags.current!);
    ui.set({ screen: getSettings().first ? "firstrun" : "menu" });
    (window as any).__game = game; (window as any).__ready = true;
    const chk = () => setPortrait(window.innerHeight > window.innerWidth * 1.15 && getSettings().controls !== "pc");
    chk(); window.addEventListener("resize", chk);
    document.addEventListener("fullscreenchange", () => game.resize());
    return () => window.removeEventListener("resize", chk);
  }, []);
  const sc = u.screen; const playing = sc === "play";
  const fs = () => { const d = document.documentElement; d.requestFullscreen?.().catch(() => {}); };
  return (
    <div className="root" data-cb={getSettings().colorblind ? 1 : 0}>
      <canvas ref={canvas} className="gl" />
      <div ref={tags} className="tags" style={{ display: playing ? "block" : "none" }} />
      {err && <div className="screen"><div className="panel"><h2>{t("ui.noWebgl")}</h2></div></div>}
      {u.crash && <div className="screen crash"><div className="panel"><h2>{t("ui.crashTitle")}</h2><p>{t("ui.crashText")}</p><pre className="crashmsg">{u.crash}</pre>
        <button className="btn primary" onClick={() => location.reload()}>{t("ui.reload")}</button></div></div>}
      {sc === "menu" && <MainMenu />}{sc === "firstrun" && <FirstRun />}{sc === "cine" && <Cine />}
      {sc === "play" && <Hud />}{sc === "dayEnd" && <DayEnd />}{sc === "shop" && <Shop />}{sc === "team" && <Team />}
      {sc === "collection" && <Collection />}{sc === "map" && <MapScreen />}{sc === "journal" && <Journal />}{sc === "mastery" && <MasteryScreen />}{sc === "settings" && <Settings />}
      {sc === "credits" && <Credits />}{sc === "recipes" && <RecipeBook />}{sc === "finale" && <Finale />}
      {sc === "town" && <TownHud />}
      {playing && <Pause />}<Dialogue /><CellarPanel />
      {portrait && <div className="rotate"><span><Icon name="rotate" /></span><b>{t("ui.rotate")}</b></div>}
      <button className="fsbtn" onClick={fs} title={t("ui.fullscreen")} aria-label={t("ui.fullscreen")}><Icon name="fullscreen" /></button>
    </div>
  );
}
