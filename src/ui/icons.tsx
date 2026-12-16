// Icônes pixel art 12×12 dessinées avec la palette du jeu (remplacent les emoji, absents de Pixelify Sans).
// Une seule source : `Icon` (React) pour le HUD/les écrans, `iconSvg` (chaîne HTML) pour les étiquettes 3D (worldTags).
// Rendu SVG net (shape-rendering crispEdges) : reste pixelisé à toutes les tailles, aucune police emoji requise.
import { P } from "../render/palette";

/** Caractère → couleur de palette ('.' = transparent). */
const PAL: Record<string, string> = {
  k: P.choco, x: P.aubergine, c: P.cream, s: P.sand, t: P.tan, b: P.butter, h: P.honey, w: P.wood, o: P.cocoa,
  r: P.tomato, R: P.tomatoDark, O: P.orange, u: P.burnt, p: P.pink, y: P.mustard, Y: P.mustardDark,
  l: P.lime, L: P.leaf, e: P.mintLight, g: P.sage, G: P.mint, T: P.teal, D: P.deepTeal,
  i: P.steelLight, m: P.steel, M: P.steelDark, S: P.slate, a: P.skyLight, A: P.sky, d: P.dusk, V: P.plum, n: P.night,
};

const recolor = (rows: string[], map: Record<string, string>) => rows.map((r) => [...r].map((ch) => map[ch] ?? ch).join(""));
const mirror = (rows: string[]) => rows.map((r) => [...r.padEnd(12, ".")].reverse().join(""));
const flipV = (rows: string[]) => [...rows].reverse();

const D: Record<string, string[]> = {
  // ------------------------------------------------------------------ ingrédients
  bun: ["", "", "", "...kkkkkk...", "..khbhhbhk..", ".khhhhhhhhk.", ".khhhhhhhhk.", ".kttttttttk.", "..kkkkkkkk.."],
  patty: ["", "", "", "..kkkkkkkk..", ".krrRrrprrk.", ".krprrRrrrk.", ".kRrrrprrRk.", "..kkkkkkkk.."],
  tomato: ["", ".....L......", "....LLL.....", "..kkkLkkk...", ".krrrrrrrk..", "krrbrrrrrrk.", "krrrrrrrrrk.", "krrrrrrrrrk.", ".krrrrrrRk..", "..kkkkkkk..."],
  lettuce: ["", "", "...kkkkk....", "..klllllk...", ".kllLlLllk..", "kllLllLlllk.", "klLllLllLlk.", ".kllLlLllk..", "..klllllk...", "...kkkkk...."],
  cheese: ["", "", "", "........kk..", "......kkyyk.", "....kkyyyyk.", "..kkyyyyyyk.", ".kyyYyyyyyk.", ".kyyyyyYyyk.", ".kkkkkkkkkk."],
  potato: ["", "", "", "...kkkkk....", "..ktttttk...", ".ktthttttk..", ".ktttttthtk.", ".kthttttttk.", "..ktttttkk..", "...kkkkk...."],
  onion: ["", ".....g......", ".....g......", "....kgk.....", "...kssdk....", "..ksssdsk...", ".kssdsssdk..", ".ksssdsssk..", "..ksssssk...", "...kkkkk...."],
  bacon: ["", "", "", "..kkkkkkkkk.", ".kRRpRRpRRk.", "kRpRRpRRpRk.", "kkkkkkkkkkk.", "..kkkkkkkkk.", ".kRRpRRpRRk.", "kRpRRpRRpRk.", "kkkkkkkkkk.."],
  sausage: ["", "", "", "", "", "..kkkkkkkk..", ".kuuuuuuuuk.", "kuOuuuuuuuuk", ".kuuuuuuuuk.", "..kkkkkkkk.."],
  tortilla: ["", "", "", "...kkkkkk...", ".kkccscccckk", "kcscccccscck", "kcccscccccck", ".kkcccccskk.", "...kkkkkk..."],
  chicken: ["", "....kkkk....", "...kYYYYk...", "..kYyyyYYk..", "..kYyyyyYk..", "..kYYyyYYk..", "...kYYYYk...", "....kkck....", ".....kck....", "....kcckk...", "....kkkk...."],
  broccoli: ["", "...kkkkk....", "..kLLlLLk...", ".kLlLLlLLk..", ".kLLLlLLLk..", "..kkLLLkk...", "....kgk.....", "....kgk.....", "...kgggk....", "...kkkkk...."],
  batter: ["", ".......k....", "......kik...", ".....kik....", ".kkkkkikkkk.", ".kssssssssk.", "..kAAAAAAk..", "..kAAAAAAk..", "...kkkkkk..."],
  ketchup: [".....kk.....", "....kcck....", "....krrk....", "...krrrrk...", "..krrrrrrk..", "..krbbbbrk..", "..krbrrbrk..", "..krbbbbrk..", "..krrrrrrk..", "..krrrrrrk..", "..kkkkkkkk.."],
  // ------------------------------------------------------------------ plats
  burger: ["", "...kkkkkk...", "..khbhhhbhk.", ".khhhhhhhhhk", ".klLlLlLlLlk", ".krrrrrrrrrk", ".kyyyyyyyyyk", ".koooooooook", ".koooooooook", ".khhhhhhhhhk", "..kkkkkkkkk."],
  hotdog: ["", "", "", ".kkkkkkkkkk.", "khhhhhhhhhhk", "kuuuuuuuuuuk", "kuyuyuyuyuuk", "kuuuuuuuuuuk", "khhhhhhhhhhk", ".kkkkkkkkkk."],
  taco: ["", "", "....kkkk....", "..kkLlrLkk..", ".kLlrLlrLlk.", "kyyyyyyyyyyk", "kyysyyyysyyk", ".kyyyyyyyyk.", "..kkyyyykk..", "....kkkk...."],
  salad: ["", "", "...L.l.L....", "..lLrlLrLl..", "kkkkkkkkkkkk", "kcccccccccck", ".kAAAAAAAAk.", ".kAaAAAAAAk.", "..kAAAAAAk..", "...kkkkkk..."],
  fries: ["", "..y..y.y.y..", "..yy.yyyyy..", "..yyyyyyyy..", ".krrrrrrrrk.", ".krrrrrrrrk.", ".krrbbbbrrk.", "..krrrrrrk..", "..krrrrrrk..", "..kkkkkkkk.."],
  rings: ["", "", "...kkkkkk...", "..khhYhhhk..", ".khYkkkkhhk.", ".khk....khk.", ".khk....kYk.", ".khhkkkkhhk.", "..khhhYhhk..", "...kkkkkk..."],
  cola: ["........k...", ".......kr...", "......kr....", "..kkkkrkkk..", "..kcccccck..", "..krrrrrrk..", "..krccccrk..", "..krrrrrrk..", "...krrrrk...", "...krrrrk...", "...kkkkkk..."],
  lemon: ["", ".........kk.", "........kyyk", "..kkkkkkyyk.", "..kbbbbbbk..", "..kyyyyyyk..", "..kybyyyyk..", "..kyyyyyyk..", "..kyyyyyyk..", "...kyyyyk...", "...kkkkkk..."],
  coffee: ["", "....c..c....", ".....c..c...", "....c..c....", ".kkkkkkkk...", ".koooooockk.", ".kcccccck.k.", ".kcccccckkk.", "..kcccck....", ".kkkkkkkkk..", "..kkkkkkk..."],
  icecream: ["", "....kkkk....", "...kppppk...", "..kppbpppk..", "..kcccccck..", "..kkkkkkkk..", "...khhhhk...", "...khthhk...", "....khhk....", "....khtk....", ".....kk....."],
  milkshake: ["......r.....", "....kckk....", "...kcccck...", "..kkkkkkkk..", "..kppppppk..", "..kpbppppk..", "...kppppk...", "...kppppk...", "....kppk....", "....kkkk....", "...kkkkkk..."],
  cookie: ["", "", "...kkkkk....", "..khhhhhk...", ".khohhhohk..", ".khhhhhhhk..", ".khhohhhhk..", ".khhhhhohk..", "..khhhhhk...", "...kkkkk...."],
  waffle: ["", "", ".kkkkkkkkkk.", ".khhthhthhk.", ".ktttttttttk", ".khhthhthhk.", ".khhthhthhk.", ".ktttttttttk", ".khhthhthhk.", ".kkkkkkkkkk."],
  plate: ["", "", "", "", "...kkkkkk...", ".kkcccccckk.", "kccciiiiccck", ".kkcccccckk.", "...kkkkkk..."],
  dirty: ["", ".......AA...", "......A..A..", "..AA...AA...", ".A..A.......", "..AAkkkkk...", ".kkccccccckk", "kccoiiioccck", ".kkcccccckk.", "...kkkkkk..."],
  // ------------------------------------------------------------------ recettes spéciales
  lantern: [".....kk.....", "....kkkk....", "...kuuuuk...", "..kryyyyrk..", "..kryybyrk..", "..kryyyyrk..", "..kryyyyrk..", "..kryyyyrk..", "...kuuuuk...", "....kkkk....", ".....kk.....", ".....yy....."],
  sparkle: [".....Y......", ".....y......", "....yby.....", "YyyybbbyyyY.", "....yby.....", ".....y......", ".....Y...Y..", "........yby.", ".........Y.."],
  storm: ["", "...kkkk.....", "..kiiiikkk..", ".kiiiiiiiik.", "kiiiiiiiiiik", ".kkkkkykkkk.", ".....yy.....", "....yy......", "...yyyyy....", ".....yy.....", "....y......."],
  // ------------------------------------------------------------------ améliorations
  flame: ["", ".....k......", "....kOk.....", "...kOOk.....", "...kOyOk....", "..kOyyOk.k..", "..kOyyyOkOk.", ".kOyybyyOOk.", ".kOybbbyyOk.", ".kOyybbyyOk.", "..kOOOOOOk..", "...kkkkkk..."],
  timer: [".....kk.....", "....kkkk....", "...kkkkkk...", "..kcccccck..", ".kcccckccck.", ".kcccckccck.", ".kcccckkkck.", ".kcccccccck.", "..kcccccck..", "...kkkkkk..."],
  knife: ["", "", ".........kk.", "........kik.", ".......kik..", "......kik...", ".....kik....", "....kik.....", "...kok......", "..kok.......", ".kok........", ".kk........."],
  hand: ["", "...kkkkk....", "..ksksksk...", "..ksksksk.k.", "..ksssssksk.", "..ksssssssk.", "..kssssssk..", "...ksssssk..", "...kssssk...", "...kkkkkk..."],
  bolt: [".......kkk..", "......kyyk..", ".....kyyk...", "....kyyk....", "...kyyyykk..", "..kkkkyyyk..", ".....kyyk...", "....kyyk....", "...kyyk.....", "...kyk......", "...kk......."],
  grill: ["", "", "..c..c..c...", "...c..c..c..", "..c..c..c...", ".kkkkkkkkkk.", ".kMMMMMMMMk.", ".kSMSMSMSMk.", ".kkkkkkkkkk.", "..kOyOyOyk..", "..kkkkkkkk.."],
  wind: ["", "", ".......TT...", "TTTTTTT..T..", ".......TT...", "..TTTTTTTT..", "..........T.", ".TTTTTTTTT..", "..........T."],
  house: ["", ".....kk.....", "....krrk....", "...krrrrk...", "..krrrrrrk..", ".krrrrrrrrk.", "kkkkkkkkkkkk", ".kcccccccck.", ".kcAAccwwck.", ".kcAAccwwck.", ".kcccccwwck.", ".kkkkkkkkkk."],
  chair: ["", "..kk........", "..kwk.......", "..kwk.......", "..kwk.......", "..kwk.......", "..kwkkkkkk..", "..kwwwwwwwk.", "..kkkkkkkkk.", "..kk.....kk.", "..kk.....kk."],
  sofa: ["", "", "", "..kkkkkkkk..", ".kkppppppkk.", "kpkppppppkpk", "kpkkkkkkkkpk", "kppppppppppk", "kkkkkkkkkkkk", ".kk......kk."],
  umbrella: ["", ".....kk.....", "...kkrrkk...", "..krcrrcrk..", ".krcrrrcrrk.", "kkkkkkkkkkkk", ".....kk.....", ".....kk.....", ".....kk.....", "...kkkkkk..."],
  party: ["", "..y..r...A..", "......A.....", "...r.......y", "......kkk...", ".....kyrk.A.", "....kryyk...", "...kyyrk....", "..kryyk.....", ".kyyrk......", ".kkkk......."],
  stairs: ["", "", "........kkkk", "........kwwk", ".....kkkkwwk", ".....kwwwwwk", "..kkkkwwwwwk", "..kwwwwwwwwk", "kkkwwwwwwwwk", "kwwwwwwwwwwk", "kkkkkkkkkkkk"],
  leaf: ["", "..........k.", "........kkL.", "......kLLLk.", "....kLLlLLk.", "...kLLlLLk..", "..kLLlLLk...", "..kLlLLk....", "..klLkk.....", ".kkkk.......", "k..........."],
  gift: ["", "..kk....kk..", "..kyk..kyk..", "...kykkyk...", ".kkkkkkkkkk.", ".krrrryrrrk.", ".kkkkkkkkkk.", "..krrryrrk..", "..krrryrrk..", "..krrryrrk..", "..kkkkkkkk.."],
  menu: ["", "..kkkkkkk...", "..kcccccck..", "..kcoooock..", "..kcccccck..", "..kcooocck..", "..kcccccck..", "..kcoooock..", "..kcccccck..", "..kkkkkkkk.."],
  gradcap: ["", "", ".....kk.....", "...kkxxkk...", ".kkxxxxxxkk.", "kxxxxxxxxxxk", ".kkxxxxxxkky", "...kxxxxk..y", "...kxxxxk..y", "....kkkk..yy"],
  cabinet: ["", "..kkkkkkkk..", "..kTTTTTTk..", "..kTTkkTTk..", "..kTTTTTTk..", "..kkkkkkkk..", "..kTTTTTTk..", "..kTTkkTTk..", "..kTTTTTTk..", "..kkkkkkkk.."],
  letter: ["", "", "", ".kkkkkkkkkk.", ".kckcccckck.", ".kcckcckcck.", ".kccckrkccck", ".kcccccccck.", ".kkkkkkkkkk."],
  plant: ["", "....L..L....", "...LlL.LL...", "..LlLLLlL...", "...LLlLLL...", ".....LL.....", "..kkkkkkkk..", "..kuuuuuuk..", "...kuuuuk...", "...kuuuuk...", "...kkkkkk..."],
  frame: ["", ".kkkkkkkkkk.", ".kwwwwwwwwk.", ".kwaaaaaawk.", ".kwaayaaawk.", ".kwaaaLaawk.", ".kwaLLLLawk.", ".kwLLLLLLwk.", ".kwwwwwwwwk.", ".kkkkkkkkkk."],
  rug: ["", "", "", "kkkkkkkkkkkk", "krrrrrrrrrrk", "kcccccccccck", "kyyyyyyyyyyk", "kcccccccccck", "krrrrrrrrrrk", "kkkkkkkkkkkk", ".c.c.c.c.c.c"],
  note: ["", "......kk....", "......kTk...", "......kkTk..", "......k.kTk.", "......k..kk.", "......k.....", "...kkkk.....", "..kTTTk.....", "..kTTTk.....", "...kkk......"],
  // ------------------------------------------------------------------ événements
  group: ["", "", "..kkk..kkk..", ".kpppkkpppk.", ".kpppkkpppk.", "..kkk..kkk..", ".kTTTkkAAAk.", "kTTTTTkAAAAk", "kTTTTTkAAAAk", "kkkkkkkkkkkk"],
  bus: ["", "", ".kkkkkkkkkk.", ".kyyyyyyyyk.", ".kaakaakaak.", ".kaakaakaak.", ".kyyyyyyyyk.", ".kyyyyyyyyk.", ".kkMkkkkMkk.", "..kMk..kMk..", "...k....k..."],
  tent: ["", ".....k......", ".....kr.....", ".....kk.....", "....krck....", "...krcrck...", "..krcrcrck..", ".krcrcrcrck.", "kkkkkkkkkkkk", ".kcrc..crck.", ".kkkk..kkkk."],
  tag: ["", "", ".......kkkk.", "......kyyyk.", ".....kyykyk.", "....kyyyyyk.", "...kyyyyyk..", "..kyyyyyk...", ".kyyyyyk....", ".kyyyyk.....", "..kkkk......"],
  wrench: ["", "........kk..", ".......kiik.", "........kik.", ".......kiik.", "......kiikk.", ".....kiik...", "....kiik....", "...kiik.....", "..kiik......", ".kiik.......", ".kkk........"],
  magnifier: ["", "..kkkk......", ".kaaaak.....", "kaabaaak....", "kaaaaaak....", "kaaaaaak....", ".kaaaak.....", "..kkkkkk....", "......kok...", ".......kok..", "........kok.", ".........kk."],
  tophat: ["", "...kkkkkk...", "...kxxxxk...", "...kxxxxk...", "...kxxxxk...", "...krrrrk...", "...kxxxxk...", ".kkkkkkkkkk.", ".kxxxxxxxxk.", ".kkkkkkkkkk."],
  // ------------------------------------------------------------------ interface
  coin: ["", "", "...kkkkkk...", "..kyyyyyyk..", ".kybyyyyyYk.", ".kyyyYYyyYk.", ".kyyYyyyyYk.", ".kyyyYYyyYk.", ".kyyyyyyyYk.", "..kYYYYYYk..", "...kkkkkk..."],
  star: [".....kk.....", "....kyyk....", "....kyyk....", "kkkkyyyykkkk", "kyyyyybyyyyk", ".kyyyyyyyyk.", "..kyyyyyyk..", "..kyyyyyyk..", ".kyyykkyyyk.", ".kyyk..kyyk.", "kyk......kyk", "kk........kk"],
  clock: ["", "...kkkkkk...", "..kcccccck..", ".kcccckccck.", ".kcccckccck.", ".kcccckccck.", ".kcccckkkck.", ".kcccccccck.", ".kcccccccck.", "..kcccccck..", "...kkkkkk..."],
  check: ["", "", "..........kk", ".........kGk", "........kGk.", "kk.....kGk..", "kGk...kGk...", ".kGk.kGk....", "..kGkGk.....", "...kGk......", "....k......."],
  circle: ["", "...kkkkkk...", "..k......k..", ".k........k.", ".k........k.", ".k........k.", ".k........k.", ".k........k.", "..k......k..", "...kkkkkk..."],
  cross: ["", "kk......kk..", "krk....krk..", ".krk..krk...", "..krkkrk....", "...krrk.....", "..krkkrk....", ".krk..krk...", "krk....krk..", "kk......kk.."],
  alert: ["", "....kkkk....", "....kyyk....", "....kyyk....", "....kyyk....", "....kyyk....", "....kkkk....", "............", "....kkkk....", "....kyyk....", "....kkkk...."],
  window: ["", "krcrcrcrcrck", "kkkkkkkkkkkk", ".kaaaakaaak.", ".kabaakaaak.", ".kaaaakaaak.", ".kkkkkkkkkk.", ".kaaaakaaak.", ".kaaaakaaak.", ".kkkkkkkkkk."],
  play: ["", "", "..kk........", "..kck.......", "..kcck......", "..kccck.....", "..kcccck....", "..kccck.....", "..kcck......", "..kck.......", "..kk........"],
  pause: ["", "", "..kkk..kkk..", "..kck..kck..", "..kck..kck..", "..kck..kck..", "..kck..kck..", "..kck..kck..", "..kck..kck..", "..kck..kck..", "..kkk..kkk.."],
  trash: ["", "....kkkk....", ".kkkkkkkkkk.", ".kiiiiiiiik.", ".kkkkkkkkkk.", "..kimimimk..", "..kimimimk..", "..kimimimk..", "..kimimimk..", "..kimimimk..", "..kkkkkkkk.."],
  swap: ["", "", "...k........", "..kk........", ".kkkkkkkkkk.", "..kk........", "...k........", "........k...", "........kk..", ".kkkkkkkkkk.", "........kk..", "........k..."],
  right: ["", "....k.......", "....kk......", "....kkk.....", "....kkkk....", "....kkkkk...", "....kkkkk...", "....kkkk....", "....kkk.....", "....kk......", "....k......."],
  fullscreen: ["", ".kkk....kkk.", ".k........k.", ".k........k.", "............", "............", "............", "............", ".k........k.", ".k........k.", ".kkk....kkk."],
  bell: ["", ".....kk.....", "....kyyk....", "...kyyyyk...", "...kybyyk...", "..kyyyyyyk..", "..kyyyyyyk..", ".kyyyyyyyyk.", "kkkkkkkkkkkk", ".....kk....."],
  speech: ["", ".kkkkkkkkkk.", "kcccccccccck", "kcckcckcckck", "kcccccccccck", ".kkkkcckkkk.", "....kck.....", "....kk......"],
  lock: ["", "...kkkkk....", "..kk...kk...", "..k.....k...", "..k.....k...", ".kkkkkkkkk..", ".kyyyyyyyk..", ".kyyykyyyk..", ".kyyykyyyk..", ".kyyyyyyyk..", ".kkkkkkkkk.."],
  download: ["", ".....kk.....", ".....kk.....", ".....kk.....", ".....kk.....", ".....kk.....", "..kk.kk.kk..", "...kkkkkk...", "....kkkk....", ".....kk.....", "k..........k", "kkkkkkkkkkkk"],
  gear: ["", ".....kk.....", "..kk.kk.kk..", "..kkkkkkkk..", "...kkcckk...", "kkkkc..ckkkk", "kkkkc..ckkkk", "...kkcckk...", "..kkkkkkkk..", "..kk.kk.kk..", ".....kk....."],
  rotate: ["", "...kkkkk....", "...kaaak....", "...kaaak.k..", "...kaaak..k.", "...kaaak..k.", "...kaaak.kkk", "...kaaak..k.", "...kkckk....", "...kkkkk...."],
  pcmouse: ["", "...kkkkkk...", "..kcckccck..", "..kcckccck..", "..kkkkkkkk..", "..kcccccck..", "..kcccccck..", "..kcccccck..", "..kcccccck..", "...kcccck...", "....kkkk...."],
  joystick: ["", ".....kk.....", "....krrk....", "....krrk....", ".....kk.....", ".....kk.....", ".....kk.....", "..kkkkkkkk..", ".kMMMMMMMMk.", ".kMrMMMMMMk.", ".kkkkkkkkkk."],
  tap: ["", "....kk......", "...kssk.....", "...kssk.....", "...ksskkk...", "...ksskssk..", ".kkksssssk..", ".kssssssssk.", "..ksssssssk.", "...ksssssk..", "...kkkkkkk.."],
  key: ["", "", "", "", ".kkkk.......", "kyyyykkkkkkk", "ky..kyyyyyyk", "kyyyykkykkyk", ".kkkk..k..k."],
  map: ["", "", "kkkkkkkkkkkk", "kegeeeAAeeek", "keeeeAAeerek", "kegeAAeeeeek", "keeAAeeegeek", "keAAeeeeeeek", "kkkkkkkkkkkk"],
  book: ["", "", ".kkkkkkkkkk.", "kcccckkcccck", "kcoockkcoock", "kcccckkcccck", "kcoockkcoock", "kcccckkcccck", "kkkkkkkkkkkk"],
  splat: ["", "..r...r.....", "...r.rr..r..", ".rr.rrrrr...", "...rrrrrrr..", "..rrrrrrrr.r", "r.rrrrrrrr..", "...rrrrr.r..", "..r..r......"],
  dot: ["", "", "", "", "....kkk.....", "...kyyyk....", "...kyyyk....", "...kyyyk....", "....kkk....."],
  // ------------------------------------------------------------------ portraits (espèces)
  rabbit: ["..kk...kk...", ".kck..kck...", ".kpk..kpk...", ".kck..kck...", ".kcckkcck...", "kccccccccck.", "kckcccckcck.", "kcccpppccck.", "kccccpcccck.", ".kccccccck..", "..kkkkkkk..."],
  bear: ["", ".kk.....kk..", "kook...kook.", ".kooooooook.", "kooooooooook", "kokoooookook", "koootttoook.", "kootkktoook.", ".kootttook..", "..kkkkkkk..."],
  cat: ["", ".k.......k..", ".kk.....kk..", ".kmk...kmk..", ".kmmkkkmmk..", "kmmmmmmmmmk.", "kmymmmmmymk.", "kmmmmpmmmmk.", "kmmmkmkmmmk.", ".kmmmmmmmk..", "..kkkkkkk..."],
  frog: ["", ".kkk...kkk..", "kckgk.kckgk.", "kggggkggggk.", "kgggggggggk.", "kgkkkkkkkgk.", "kggggggggggk", ".kgggggggk..", "..kkkkkkk..."],
  duck: ["", "...kkkk.....", "..kyyyyk....", ".kyykyyk....", ".kyyyyyOOk..", ".kyyyyyOOOk.", "..kyyyykkk..", ".kyyyyyyyk..", "kyyyyyyyyk..", ".kkkkkkkk..."],
  owl: ["", ".k.......k..", ".kk.....kk..", ".kwkkkkkwk..", "kwwwwwwwwwk.", "kwccwwccwwk.", "kwckwwckwwk.", "kwwwOOwwwwk.", "kwttwwttwwk.", ".kwwwwwwwk..", "..kkkkkkk..."],
  badger: ["", "..kk...kk...", ".kMk...kMk..", ".kMkkkkkMk..", "kMMMcccMMMk.", "kMkMcccMkMk.", "kMMMcccMMMk.", ".kMMcxcMMk..", "..kMcccMk...", "...kkkkk...."],
  fox: ["", ".k.......k..", ".kOk...kOk..", ".kOOkkkOOk..", "kOOOOOOOOOk.", "kOkOOOOOkOk.", "kOOOOOOOOOk.", ".kccOOOcck..", "..kccxcck...", "...kkkkk...."],
  mouse: ["", ".kkk...kkk..", "kpppk.kpppk.", "kpppkkkpppk.", ".kkmmmmmkk..", "..kmkmmkmk..", "..kmmmmmmk..", "...kmpmmk...", "....kkkk...."],
};
// Variantes (mêmes dessins, autres couleurs / orientations)
D.mustard = recolor(D.ketchup, { r: "y", b: "c" });
D.dressing = recolor(D.ketchup, { r: "g", b: "c" });
D.starEmpty = recolor(D.star, { y: "t", b: "t" });
D.lanternOff = recolor(D.lantern, { y: "S", b: "S", r: "M", u: "M" });
D.left = mirror(D.right);
D.upload = flipV(D.download);

/** Alias : noms historiques ou synonymes → dessin. */
const ALIAS: Record<string, string> = { onionrings: "rings", dough: "cookie", vegpatty: "broccoli", lemonade: "lemon", hands: "hand", photo: "frame", page: "book", plan: "map", money: "coin", music: "note" };

type Run = [number, number, number, string];
const cache = new Map<string, Run[]>();
function runs(name: string): Run[] {
  const key = D[name] ? name : ALIAS[name] && D[ALIAS[name]] ? ALIAS[name] : "dot";
  let r = cache.get(key);
  if (r) return r;
  r = [];
  D[key].forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x]; let w = 1;
      while (x + w < row.length && row[x + w] === ch) w++;
      if (PAL[ch]) r!.push([x, y, w, PAL[ch]]);
      x += w;
    }
  });
  cache.set(key, r); return r;
}

/** Vrai si le nom (ou son alias) correspond à un dessin. */
export const hasIcon = (name: string) => !!D[name] || !!(ALIAS[name] && D[ALIAS[name]]);
export const ICON_NAMES = Object.keys(D);

/** Version chaîne (pour innerHTML : étiquettes 3D). */
export function iconSvg(name: string, cls = "ico"): string {
  return `<svg class="${cls}" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">${runs(name).map(([x, y, w, c]) => `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${c}"/>`).join("")}</svg>`;
}

/** Version React. `label` = texte accessible (sinon icône décorative). */
export function Icon({ name, className = "", label }: { name: string; className?: string; label?: string }) {
  return (
    <svg className={"ico " + className} viewBox="0 0 12 12" shapeRendering="crispEdges" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {label && <title>{label}</title>}
      {runs(name).map(([x, y, w, c], i) => <rect key={i} x={x} y={y} width={w} height={1} fill={c} />)}
    </svg>
  );
}
