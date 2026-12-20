// Effets sonores et ambiances de Pixel Bistro générés par ElevenLabs (lot 20).
// Usage : node --env-file=.env scripts/gen_sfx_elevenlabs.mjs [--dry] [id ...]
// - Clé : ELEVENLABS_API_KEY dans .env (jamais dans le code ni dans le navigateur ; .env est ignoré par git).
// - Sortie BRUTE (MP3) dans audio_src/elevenlabs/<id>.mp3 : un fichier déjà présent n'est JAMAIS regénéré (pas de
//   crédit dépensé deux fois). Pour refaire un son : supprimer son MP3, puis relancer avec son id.
// - Coût : 40 crédits par seconde (durée imposée). Le script refuse de dépasser BUDGET crédits sur une exécution.
// - Le traitement (découpe des séries, boucles, niveaux, OGG) est fait ensuite par scripts/process_sfx.py.
// Licence : offre gratuite ElevenLabs = usage NON commercial (voir docs/AUDIO_SOURCES.md).
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";

const OUT = "audio_src/elevenlabs";
const BUDGET = 9000;
const CREDITS_PER_S = 40;

// id, durée (s), boucle, influence du texte (0..1), texte. Les séries (« eight separate … ») sont découpées ensuite.
export const SOUNDS = [
  // Interface : palette « ronde, boisée, métal doux »
  ["ui_click", 0.5, false, 0.7, "Soft wooden UI click, a small warm tap on a wooden board, very short, clean, dry"],
  ["ui_hover", 0.5, false, 0.7, "Very soft subtle paper tick, gentle UI hover sound, quiet and short"],
  ["ui_back", 0.5, false, 0.7, "Soft low wooden knock, UI back or cancel sound, warm and short"],
  ["ui_confirm", 0.8, false, 0.7, "Pleasant soft two-note marimba chime rising, UI confirm, warm and cozy"],
  ["ui_error", 0.8, false, 0.7, "Gentle low muted two-note wooden marimba descending, soft UI error, not harsh"],
  ["ui_notification", 1.0, false, 0.7, "Small brass bistro service bell, single soft ring with a short decay"],
  // Moments de jeu (avant : sons synthétisés à la volée)
  ["perfect", 1.2, false, 0.6, "Bright sparkling chime with soft glockenspiel, rewarding success sound, short and cozy"],
  ["note", 0.6, false, 0.8, "Single soft glockenspiel note, clean tone, short decay"],
  ["chord", 1.5, false, 0.6, "Warm major chord on glockenspiel and soft piano, completion sound, cozy"],
  ["combo", 1.2, false, 0.6, "Quick ascending three-note xylophone arpeggio, playful cheerful bonus sound"],
  ["flow_enter", 1.5, false, 0.6, "Soft airy whoosh rising into a warm shimmering chime, subtle and magical"],
  ["jingle", 3.0, false, 0.5, "Short cheerful accordion and glockenspiel jingle, French bistro style, end of a good day, about three seconds"],
  ["happy", 1.2, false, 0.6, "Soft cheerful wooden xylophone flourish of three notes, happy customer"],
  // Portes, argent, vaisselle, cuisine
  ["door_open", 1.2, false, 0.6, "Old wooden shop door opening with a small brass bell jingling, cozy French cafe"],
  ["door_close", 1.0, false, 0.6, "Wooden cafe door closing gently with a soft thud and a faint bell"],
  ["coins_x4", 3.0, false, 0.7, "Four separate coins dropped one by one onto a wooden counter, evenly spaced, clear metallic clinks, nothing else"],
  // Lot 20 : « coins_x4 » a donné une cascade de pièces (inutilisable en 4 pièces) → une pièce seule + variantes de hauteur.
  ["coin_single", 1.0, false, 0.8, "One single coin dropped on a wooden counter, one short clear metallic clink and a tiny bounce, nothing else"],
  ["register_open", 1.5, false, 0.6, "Vintage brass cash register cha-ching with the drawer sliding open"],
  ["dirty_plate", 1.0, false, 0.6, "Ceramic plates and cutlery clattering into a plastic bus tub, short"],
  ["plate_set", 0.8, false, 0.7, "A ceramic plate set down gently on a wooden table, single soft clack"],
  ["chop_x8", 4.0, false, 0.7, "Eight separate knife chops on a wooden cutting board, chopping vegetables, evenly spaced, close and dry, nothing else"],
  ["fry", 2.0, false, 0.6, "Food dropped into a hot frying pan, short sizzle burst, kitchen"],
  ["sizzle", 4.0, false, 0.6, "Burger patty sizzling steadily on a hot griddle, close up, continuous"],
  ["oven_ding", 1.5, false, 0.7, "Mechanical kitchen timer bell, single bright ding"],
  ["pour", 1.5, false, 0.6, "Pouring water from a carafe into a glass, short"],
  // Pas : une prise de huit pas par sol, découpée en 8 fichiers
  ["steps_wood", 4.0, false, 0.7, "Eight footsteps walking at a relaxed steady pace on old wooden floorboards, indoors, evenly spaced, nothing else"],
  ["steps_carpet", 4.0, false, 0.7, "Eight soft footsteps walking at a relaxed steady pace on carpet, indoors, evenly spaced, nothing else"],
  ["steps_tile", 4.0, false, 0.7, "Eight footsteps walking at a relaxed steady pace on ceramic tiles in a kitchen, evenly spaced, nothing else"],
  ["steps_cobble", 4.0, false, 0.7, "Eight footsteps walking at a relaxed steady pace on old cobblestones outdoors, evenly spaced, nothing else"],
  ["steps_grass", 4.0, false, 0.7, "Eight footsteps walking at a relaxed steady pace on grass, evenly spaced, nothing else"],
  // Orage : une prise chacun, variantes par hauteur
  ["thunder_close", 5.0, false, 0.6, "Close thunder crack followed by a rolling rumble"],
  ["thunder_distant", 6.0, false, 0.6, "Distant soft rolling thunder rumble"],
  // Ambiances en boucle
  ["restaurant_murmur", 10.0, true, 0.5, "Cozy small French bistro dining room ambience, gentle murmur of conversations, no music"],
  ["kitchen_hum", 8.0, true, 0.5, "Small restaurant kitchen ambience, soft extractor fan hum and quiet distant kitchen activity, no music"],
  ["cutlery_clink", 8.0, true, 0.5, "Occasional soft clinks of cutlery on plates and glasses in a quiet restaurant, sparse"],
  ["street_life", 10.0, true, 0.5, "Calm old European town square in the evening, distant footsteps and voices, no traffic"],
  ["birds", 8.0, true, 0.5, "Gentle songbirds chirping in a calm town garden"],
  ["rain_light", 8.0, true, 0.5, "Light gentle rain falling, soft and steady"],
  ["rain_heavy", 8.0, true, 0.5, "Heavy steady rain downpour"],
  ["rain_on_roof", 8.0, true, 0.5, "Rain pattering on a roof heard from inside a cozy room"],
  ["rain_on_windows", 8.0, true, 0.5, "Raindrops tapping on a window pane heard from inside"],
  ["runoff", 6.0, true, 0.5, "Rainwater trickling down a gutter and a drainpipe"],
  ["wind_light", 8.0, true, 0.5, "Light gentle breeze outdoors, soft"],
  ["wind_gusts", 8.0, true, 0.5, "Wind gusting outdoors with occasional stronger gusts"],
  ["wind_winter", 8.0, true, 0.5, "Cold winter wind howling softly"],
  ["snow_wind", 8.0, true, 0.5, "Soft wind with blowing snow, hushed winter night"],
];

async function main() {
  const args = process.argv.slice(2), dry = args.includes("--dry"), only = args.filter((a) => !a.startsWith("--"));
  mkdirSync(OUT, { recursive: true });
  const ledgerPath = `${OUT}/ledger.json`;
  const ledger = existsSync(ledgerPath) ? JSON.parse(readFileSync(ledgerPath, "utf8")) : { spent: 0, items: {} };
  const todo = SOUNDS.filter(([id]) => (!only.length || only.includes(id)) && !existsSync(`${OUT}/${id}.mp3`));
  const cost = todo.reduce((a, s) => a + s[1] * CREDITS_PER_S, 0);
  console.log(`${todo.length} sons à générer, ${todo.reduce((a, s) => a + s[1], 0).toFixed(1)} s, ~${Math.round(cost)} crédits (déjà dépensés : ${ledger.spent}).`);
  if (cost > BUDGET) { console.error(`Refus : dépasse le budget de ${BUDGET} crédits.`); process.exitCode = 2; return; }
  if (dry) return;
  const client = new ElevenLabsClient();
  for (const [id, dur, loop, infl, text] of todo) {
    let ok = false;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      try {
 const req = { text, modelId: "eleven_text_to_sound_v3", durationSeconds: dur, promptInfluence: infl, outputFormat: "mp3_44100_128" };
 if (loop) req.loop = true;
 const stream = await client.textToSoundEffects.convert(req);
 const chunks = []; for await (const ch of stream) chunks.push(Buffer.from(ch));
        writeFileSync(`${OUT}/${id}.mp3`, Buffer.concat(chunks));
        ledger.spent += Math.round(dur * CREDITS_PER_S); ledger.items[id] = { dur, loop, text, at: new Date().toISOString() };
        writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1));
        console.log(`OK   ${id} (${dur} s${loop ? ", boucle" : ""})`); ok = true;
      } catch (e) {
 const code = e?.statusCode, msg = JSON.stringify(e?.body?.detail ?? e?.message ?? String(e)).slice(0, 200);
        console.log(`ERR  ${id} : ${code} ${msg}`);
        if (code === 429) { await new Promise((r) => setTimeout(r, 5000 * (attempt + 1))); continue; }
 break; // erreur non transitoire : on n'insiste pas (crédits)
      }
    }
  }
  console.log(`Total dépensé (estimation) : ${ledger.spent} crédits.`);
}
main();
