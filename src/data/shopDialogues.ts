// Dialogues des 6 boutiques (lot F) : un vendeur, une voix. Textes FR/EN intégrés (parité garantie par le type Txt).
// Toutes les boutiques partagent la même structure (accueil → marchandise, conseil, bavardage, marchandage, au revoir) ;
// ce qui change : la personnalité, les sujets de conversation, les répliques selon la relation, le jour et la promo.
import { SHOP_BY_ID, type ShopId } from "./shops";
import { canHaggle, relationOf, promoOf, recommend, nextUnlock, chattedToday, type Relation } from "../gameplay/economy";
import { TIER_IDS } from "../systems/relations";
import { fill, pick, tx, type DChoice, type DCtx, type DNode, type ShopScript, type Txt } from "./dialogues";

interface Topic { id: string; label: Txt; lines: Txt[]; minRel?: Relation; minDay?: number; special?: boolean }
interface Bank {
  first: Txt[]; stranger: Txt[]; regular: Txt[]; friend: Txt[];
  /** Ajouté à l'accueil quand un article est en promo ce soir ({item}). */
  promo: Txt[];
  /** « Et avec ça ? » quand on revient au menu. */
  menu: Txt[];
  bought: Txt[]; nothing: Txt[];
  topicAsk: Txt[]; topics: Topic[];
  haggleAsk: Txt[]; haggleOk: Txt[]; haggleFail: Txt[];
  /** {item} {price} */ advice: Txt[];
  /** {item} {price} {need} */ advicePoor: Txt[];
  adviceNone: Txt[];
  /** {item} {day} */ adviceNext: Txt;
  bye: Txt[]; byeFriend: Txt[];
}

// ---------------------------------------------------------------- libellés communs
const L = {
  browse: ["Voir la marchandise", "Browse the goods"] as Txt,
  closer: ["Voir ça de plus près", "Take a closer look"] as Txt,
  advice: ["Tu me conseilles quoi ?", "What do you recommend?"] as Txt,
  chat: ["Bavarder un peu", "Have a chat"] as Txt,
  haggle: ["Marchander", "Haggle"] as Txt,
  try: ["Tenter ma chance", "Try my luck"] as Txt,
  never: ["Laisse tomber", "Never mind"] as Txt,
  other: ["Autre chose…", "Something else…"] as Txt,
  topic: ["Parler d'autre chose", "Talk about something else"] as Txt,
  nothing: ["Rien, en fait", "Nothing, actually"] as Txt,
  bye: ["Au revoir !", "Goodbye!"] as Txt,
  leave: ["Partir", "Leave"] as Txt,
  stay: ["Attends, encore une chose…", "Wait, one more thing…"] as Txt,
  haggled: ["Déjà tenté ce soir", "Already tried tonight"] as Txt,
  closed: ["Fermé ce soir", "Closed tonight"] as Txt,
};

// ---------------------------------------------------------------- les six voix
const BANKS: Record<ShopId, Bank> = {
  // Barnabé, blaireau quincaillier : bourru, généreux, parle comme un établi.
  hardware: {
    first: [["Hm ? Une nouvelle tête. Barnabé, quincaillier. Ici, rien de joli : que du solide. Tu tiens le bistro des Lanternes, c'est ça ? Alors t'as besoin de moi.", "Hm? A new face. Barnabé, hardware. Nothing pretty here: just sturdy stuff. You run the Lanterns bistro, right? Then you need me."]],
    stranger: [["Bonsoir. Fais attention aux clous par terre.", "Evening. Mind the nails on the floor."], ["Ah, c'est toi. Ta plaque tient le coup ?", "Ah, it's you. Your grill holding up?"], ["Entre, entre. Je range les vis, mais je t'écoute.", "Come in, come in. I'm sorting screws, but I'm listening."]],
    regular: [["Tiens, {player} ! J'ai remis de l'huile dans les charnières, ça grince moins. Comme toi quand t'as bien mangé.", "Well, {player}! Oiled the hinges, they squeak less. Like you after a good meal."], ["Encore là ? Bon signe. Un cuisinier qui revient, c'est un cuisinier qui casse.", "Back again? Good sign. A cook who comes back is a cook who breaks things."], ["Salut, {player}. Assieds-toi pas sur le carton, c'est des couteaux.", "Hi, {player}. Don't sit on that box, it's knives."]],
    friend: [["{player} ! Je t'ai mis de côté une vis en laiton. Elle sert à rien, mais elle brille. Cadeau.", "{player}! Saved you a brass screw. Useless, but shiny. A gift."], ["Ah, mon client préféré. Faut pas le dire aux autres.", "Ah, my favourite customer. Don't tell the others."]],
    promo: [["Et ce soir, {item} est moins cher. Faut que ça sorte, j'ai plus de place.", "And tonight, {item} is cheaper. It's got to go, I'm out of room."]],
    menu: [["Autre chose ? Je ferme pas tant que t'as pas fini.", "Anything else? I'm not closing till you're done."], ["Hm. Je t'écoute.", "Hm. I'm listening."]],
    bought: [["Bon choix. C'est du costaud, ça te survivra. Les Bâtisseurs livrent demain à l'aube.", "Good pick. That's sturdy stuff, it'll outlive you. Delivery at dawn."], ["Marché conclu. Prends-en soin, et elle prendra soin de tes clients.", "Deal. Take care of it, and it'll take care of your customers."]],
    nothing: [["Rien ? Pas grave. Regarder, c'est déjà réfléchir.", "Nothing? No matter. Looking is thinking."], ["Hm. Reviens quand ta plaque fera des siennes.", "Hm. Come back when your grill acts up."]],
    topicAsk: [["De quoi tu veux causer ? Je parle mieux les mains occupées.", "What d'you want to talk about? I talk better with busy hands."]],
    topics: [
      { id: "trade", label: ["Le métier de quincaillier", "Being a hardware dealer"], lines: [
        ["Mon père vendait des clous, mon grand-père aussi. Moi je vends des plaques de cuisson. Faut bien évoluer.", "My father sold nails, so did my grandfather. I sell grills. Gotta move with the times."],
        ["Un bon outil, ça s'entend. Une plaque qui chante, c'est une plaque qui chauffe juste.", "You can hear a good tool. A grill that sings is a grill that heats right."],
        ["Le secret ? Jamais vendre ce que je n'utiliserais pas moi-même. Sauf les nains de jardin.", "The secret? Never sell what I wouldn't use myself. Except garden gnomes."]] },
      { id: "fastfoodix", label: ["FastFoodix", "FastFoodix"], minDay: 4, lines: [
        ["FastFoodix m'a commandé deux cents friteuses. En plastique. J'ai refusé. On a sa fierté.", "FastFoodix ordered two hundred fryers from me. Plastic ones. I said no. A badger has pride."],
        ["Leurs cuisines sont pleines de boutons et vides d'amour. Toi, au moins, tu sais ce que tu fais.", "Their kitchens are full of buttons and empty of love. You, at least, know what you're doing."]] },
      { id: "rumor", label: ["Les rumeurs du quartier", "Neighbourhood rumours"], minDay: 6, minRel: "acquaintance", special: true, lines: [
        ["On dit qu'il y a une cave sous ton bistro. Moi je dis rien, mais j'ai vendu une grosse clé à quelqu'un, il y a longtemps.", "Word is there's a cellar under your bistro. I'm saying nothing, but I sold a big key to someone, long ago."],
        ["Les lanternes de ta façade… mon père les a forgées. Il disait qu'elles s'allument pour les gens qui le méritent.", "The lanterns on your front… my father forged them. He said they light up for folks who deserve it."]] },
    ],
    haggleAsk: [["Marchander ? Avec moi ? Hm. Vas-y, convaincs-moi.", "Haggle? With me? Hm. Go on, convince me."]],
    haggleOk: [["… Bon. {off} % de moins ce soir, parce que t'as l'air honnête. Le dis à personne.", "… Fine. {off}% off tonight, because you look honest. Tell no one."]],
    haggleFail: [["Non. Le prix, c'est le prix. Mais j'aime bien qu'on essaie.", "No. The price is the price. But I like that you tried."]],
    advice: [["Pour toi ? {item}. {price} € ce soir. Ça change une cuisine, crois-moi.", "For you? {item}. {price} € tonight. It changes a kitchen, trust me."]],
    advicePoor: [["Il te faudrait {item}, mais c'est {price} € et il te manque {need} €. Fais un bon service demain et reviens.", "You'd want {item}, but it's {price} € and you're {need} € short. Have a good service tomorrow and come back."]],
    adviceNone: [["J'ai plus rien pour toi ce soir. T'as déjà tout le bon matos.", "Nothing more for you tonight. You've got all the good gear already."]],
    adviceNext: ["Patience : {item} arrive en rayon au jour {day}.", "Patience: {item} hits the shelves on day {day}."],
    bye: [["Hm. Bonne soirée. Ferme bien ta porte.", "Hm. Good evening. Lock your door."], ["À la prochaine. Et nettoie ta plaque.", "Next time. And clean your grill."]],
    byeFriend: [["File, {player}. Et passe le bonjour à tes fourneaux.", "Off you go, {player}. Say hi to your stoves."]],
  },

  // Roussette, renarde menuisière : calme, poétique, parle du bois comme d'un être vivant.
  carpenter: {
    first: [["Bienvenue à l'Atelier du Chêne. Je suis Roussette. Respire : ça sent la sciure et la patience. Tu viens pour ta salle ?", "Welcome to the Oak Workshop. I'm Roussette. Breathe: it smells of sawdust and patience. Here for your dining room?"]],
    stranger: [["Bonsoir. Le bois travaille encore à cette heure-ci, tu l'entends craquer ?", "Evening. The wood's still settling at this hour, hear it creak?"], ["Entre doucement, le vernis sèche.", "Step in gently, the varnish is drying."]],
    regular: [["{player}. Tes clients s'assoient bien, sur mes chaises ? Une bonne chaise, ça ne se remarque pas. C'est ça, le compliment.", "{player}. Your customers sit well on my chairs? A good chair goes unnoticed. That's the compliment."], ["Ah, te revoilà. J'ai fini une table en merisier, elle a un nœud en forme de cœur.", "Ah, there you are. I finished a cherrywood table, it has a heart-shaped knot."]],
    friend: [["{player}. Je t'ai gravé un petit renard sous ton comptoir, la dernière fois. Tu ne l'as pas vu ? Tant mieux.", "{player}. I carved a little fox under your counter last time. You didn't notice? Good."], ["Mon ami·e du bistro. Prends le tabouret, il est fait pour toi.", "My bistro friend. Take the stool, it's made for you."]],
    promo: [["Ce soir, {item} est à prix doux. Le bois de la semaine était beau.", "Tonight, {item} is at a gentle price. This week's wood was lovely."]],
    menu: [["Prends ton temps. Le chêne, lui, a mis cent ans.", "Take your time. The oak took a hundred years."], ["Autre chose ?", "Anything else?"]],
    bought: [["Merci. Je la ponce une dernière fois cette nuit, elle sera chez toi demain matin.", "Thank you. I'll sand it one last time tonight, it'll be yours tomorrow morning."], ["Elle est entre de bonnes mains. Les tables aiment les endroits où l'on rit.", "It's in good hands. Tables love places where people laugh."]],
    nothing: [["Ce n'est pas grave. Le bon meuble attend la bonne personne.", "That's fine. The right furniture waits for the right person."]],
    topicAsk: [["De quoi veux-tu qu'on parle ?", "What shall we talk about?"]],
    topics: [
      { id: "wood", label: ["Le bois", "Wood"], lines: [
        ["Le chêne est têtu, le hêtre est docile, le pin est pressé. Je les choisis comme on choisit une équipe.", "Oak is stubborn, beech is gentle, pine is in a hurry. I pick them the way you'd pick a team."],
        ["Chaque cerne, c'est une année. Ta table aura vu plus d'hivers que nous deux réunis.", "Every ring is a year. Your table will have seen more winters than the two of us together."],
        ["On ne force jamais le bois. On l'écoute, et il te dit où couper.", "You never force wood. You listen, and it tells you where to cut."]] },
      { id: "room", label: ["Ta salle", "Your dining room"], minDay: 3, lines: [
 ["Une salle, c'est comme une forêt : il faut de l'espace entre les arbres pour que les gens circulent.", "A dining room is like a forest: you need space between the trees for people to move."],
        ["Plus de tables, plus de clients. Mais garde de la place pour tes serveurs, sinon ça devient un embouteillage de plateaux.", "More tables, more customers. But leave room for your staff, or it turns into a tray traffic jam."]] },
      { id: "terrace", label: ["La terrasse", "The terrace"], minDay: 7, special: true, lines: [
 ["Une terrasse au soleil, des parasols, l'odeur des frites… Bruno, aux Bâtisseurs, pourrait te construire ça.", "A sunny terrace, parasols, the smell of fries… Bruno, at the Builders, could build that for you."],
        ["Les gens mangent plus lentement dehors. Ils laissent aussi de plus gros pourboires. La lumière rend généreux.", "People eat slower outside. They also tip more. Sunlight makes folks generous."]] },
    ],
    haggleAsk: [["Négocier ? Le bois a un prix… mais la sciure, je la donne. Essaie.", "Negotiate? Wood has a price… but sawdust I give away. Go on."]],
    haggleOk: [["D'accord. {off} % pour toi ce soir. Le chêne ne m'en voudra pas.", "Alright. {off}% for you tonight. The oak won't mind."]],
    haggleFail: [["Non, pas ce soir. Mais j'apprécie la façon dont tu demandes.", "No, not tonight. But I like the way you ask."]],
    advice: [["{item}, je crois. {price} € ce soir. Ta salle respirera mieux.", "{item}, I think. {price} € tonight. Your room will breathe better."]],
    advicePoor: [["Je pense à {item} pour toi, mais c'est {price} €. Il te manque {need} €. Rien ne presse.", "I'm thinking {item} for you, but it's {price} €. You're {need} € short. No rush."]],
    adviceNone: [["Ta salle est complète pour l'instant. C'est rare. Profite.", "Your room is complete for now. That's rare. Enjoy it."]],
    adviceNext: ["Au jour {day}, j'aurai {item}. Je le travaille déjà.", "On day {day}, I'll have {item}. I'm already working on it."],
    bye: [["Bonne nuit. Que le bois te soit doux.", "Good night. May wood be kind to you."]],
    byeFriend: [["À bientôt, {player}. Passe quand tu veux, même juste pour l'odeur.", "See you, {player}. Drop by anytime, even just for the smell."]],
  },

  // Mimi, souris épicière : bavarde, rapide, connaît tous les potins, vit pour le marché du samedi.
  grocer: {
    first: [["Oh ! Un nouveau visage ! Mimi, du Panier doré ! Tu es le chef des Lanternes ? Tout le monde en parle ! Bon, tout le monde, c'est moi et ma cousine. Bienvenue !", "Oh! A new face! Mimi, from the Golden Basket! You're the Lanterns chef? Everyone's talking! Well, everyone is me and my cousin. Welcome!"]],
    stranger: [["Bonsoir bonsoir ! Attention, les pêches sont mûres, ne les écrase pas !", "Evening, evening! Careful, the peaches are ripe, don't squash them!"], ["Entre ! J'ai du pain d'hier, du café de demain et des potins de la semaine !", "Come in! I've got yesterday's bread, tomorrow's coffee and this week's gossip!"]],
    regular: [["{player} ! Alors, ce service ? Raconte ! Non, attends, d'abord moi : le boulanger s'est fiancé !", "{player}! So, the service? Tell me! No, wait, me first: the baker got engaged!"], ["Ah, mon chef préféré ! Enfin, un de mes chefs préférés. Tu es dans le top trois.", "Ah, my favourite chef! Well, one of my favourites. You're top three."]],
    friend: [["{player} ! Je t'ai gardé la dernière boîte d'épices dorées, sous le comptoir, chut !", "{player}! I saved you the last tin of golden spices, under the counter, shh!"], ["Mon chef numéro un ! Oui, numéro un, j'ai mis à jour le classement.", "My number one chef! Yes, number one, I updated the ranking."]],
    promo: [["Et ce soir, {item} est en promo ! Profite, profite !", "And tonight, {item} is on sale! Go on, go on!"]],
    menu: [["Et avec ça ? Et avec ça ? Pardon, c'est l'habitude.", "Anything else? Anything else? Sorry, force of habit."], ["Autre chose, mon chef ?", "Anything else, chef?"]],
    bought: [["Merci ! Tes clients vont adorer, je le sens dans mes moustaches.", "Thanks! Your customers will love it, I can feel it in my whiskers."], ["Ajouté ! Les provisions servent au prochain service, pas de gaspillage, hein !", "Added! Provisions are for your next service, no waste, okay!"]],
    nothing: [["Rien ? Bon, bon. Je ne suis pas vexée. Un peu. Non, pas du tout !", "Nothing? Okay, okay. I'm not hurt. A little. No, not at all!"]],
    topicAsk: [["Oh oui, bavardons ! C'est mon sport préféré. De quoi ?", "Oh yes, let's chat! It's my favourite sport. About what?"]],
    topics: [
      { id: "gossip", label: ["Les potins", "The gossip"], lines: [
        ["Le hibou de Bon Service a un carnet où il note tout. TOUT. Même l'heure où je ferme mes volets.", "The owl from Good Service keeps a notebook where he writes everything down. EVERYTHING. Even when I close my shutters."],
        ["Capucine, la fleuriste, chante en arrosant. Faux. Mais avec tellement de cœur !", "Capucine, the florist, sings while watering. Off-key. But with so much heart!"],
 ["Barnabé fait semblant d'être grognon, mais il pleure devant les films de castors. Je le sais, j'étais au cinéma.", "Barnabé pretends to be grumpy, but he cries at beaver films. I know, I was at the cinema."]] },
      { id: "market", label: ["Le marché du samedi", "Saturday market"], lines: [
        ["Le samedi, c'est le marché ! Il y a toujours une provision en promo, c'est garanti, juré-craché. Enfin, juré.", "Saturday is market day! There's always a provision on sale, guaranteed, cross my heart. Well, cross it."],
        ["Mon secret pour le marché : arriver tôt, sourire beaucoup, et goûter tout ce qui se goûte.", "My market secret: arrive early, smile a lot, and taste everything tasteable."]] },
      { id: "recipe", label: ["Une recette secrète ?", "A secret recipe?"], minDay: 7, minRel: "acquaintance", special: true, lines: [
 ["Une recette secrète ? Ta grand-mère en cachait partout dans ce bistro, tu sais. Des pages volantes, des notes… Cherche bien.", "A secret recipe? Your grandmother hid them all over that bistro, you know. Loose pages, notes… Look closely."],
        ["Les épices dorées, c'est elle qui me les a fait découvrir. Une pincée dans la sauce, et les clients reviennent.", "Golden spices, she's the one who showed me. A pinch in the sauce and customers come back."]] },
    ],
    haggleAsk: [["Marchander ? Oh, j'adore ! On fait comme au marché ?", "Haggle? Oh, I love it! Like at the market?"]],
    haggleOk: [["Bon, d'accord, d'accord ! {off} % pour toi, parce que tu as fait le coup des yeux tristes.", "Okay, okay! {off}% for you, because you did the sad-eyes thing."]],
    haggleFail: [["Ah non, pas ce soir, les fournisseurs m'ont plumée ! Demain, peut-être !", "Oh no, not tonight, my suppliers fleeced me! Tomorrow, maybe!"]],
    advice: [["{item} ! Sans hésiter ! {price} € ce soir, c'est donné. Bon, presque donné.", "{item}! No doubt! {price} € tonight, it's a steal. Well, almost."]],
    advicePoor: [["J'aimerais te vendre {item}, mais c'est {price} €, et il te manque {need} €. Je te le garde à l'œil !", "I'd love to sell you {item}, but it's {price} € and you're {need} € short. I'll keep an eye on it!"]],
    adviceNone: [["Tu as déjà tout ce qu'il te faut ! C'est rare, un chef organisé.", "You already have everything you need! Rare, an organised chef."]],
    adviceNext: ["Au jour {day}, je reçois {item}. Je te préviendrai ! Enfin, si j'y pense.", "On day {day}, I'm getting {item}. I'll let you know! If I remember."],
    bye: [["Bonne soirée ! Mange un fruit ! Dors bien ! Reviens vite !", "Good evening! Eat a fruit! Sleep well! Come back soon!"]],
    byeFriend: [["À demain, {player} ! Je te garde une pêche. La plus belle. Peut-être.", "See you tomorrow, {player}! I'll save you a peach. The best one. Maybe."]],
  },

  // Capucine, lapine fleuriste et musicienne : joyeuse, parle en couleurs et en fanfares.
  florist: {
    first: [["Bienvenue chez Fleur & Fanfare ! Je suis Capucine. Ici, on vend des fleurs, et parfois je joue du tuba. Pas en même temps. Enfin, rarement.", "Welcome to Flower & Fanfare! I'm Capucine. We sell flowers, and sometimes I play the tuba. Not at the same time. Well, rarely."]],
    stranger: [["Bonsoir ! Les jonquilles te disent bonjour.", "Good evening! The daffodils say hello."], ["Oh, une visite ! Les roses ont redressé la tête.", "Oh, a visitor! The roses perked up."]],
    regular: [["{player} ! Tes clients ont aimé les fleurs ? Moi, je trouve que les fleurs aiment tes clients.", "{player}! Did your customers like the flowers? I think the flowers like your customers."], ["Te revoilà ! J'ai composé une petite marche pour ton bistro. Ta-ta-taaa !", "You're back! I composed a little march for your bistro. Ta-ta-taaa!"]],
    friend: [["{player} ! J'ai appelé une nouvelle tulipe comme toi. Elle est un peu fatiguée mais très courageuse.", "{player}! I named a new tulip after you. She's a bit tired but very brave."], ["Mon rayon de soleil préféré ! Viens sentir les pivoines.", "My favourite ray of sunshine! Come smell the peonies."]],
    promo: [["Ce soir, {item} est en fête : prix réduit !", "Tonight, {item} is celebrating: reduced price!"]],
    menu: [["Et quoi d'autre, mon bouton d'or ?", "What else, buttercup?"], ["Autre chose ? Les fleurs ont tout leur temps.", "Anything else? Flowers have all the time in the world."]],
    bought: [["Merveilleux ! Ta salle va sentir le printemps.", "Wonderful! Your room will smell like spring."], ["Merci ! Je l'emballe avec un ruban. Et une petite note de musique.", "Thank you! I'll wrap it with a ribbon. And a little musical note."]],
    nothing: [["Pas aujourd'hui ? Ce n'est rien, une fleur, ça se choisit avec le cœur.", "Not today? That's fine, flowers are chosen with the heart."]],
    topicAsk: [["Bavardons ! De quoi veux-tu parler, mon pétale ?", "Let's chat! What would you like to talk about, petal?"]],
    topics: [
      { id: "flowers", label: ["Le langage des fleurs", "The language of flowers"], lines: [
        ["Le tournesol dit « je t'admire », la marguerite dit « je ne sais pas », et l'ortie dit « ne me touche pas ». Elle a raison.", "Sunflowers say « I admire you », daisies say « I'm not sure », and nettles say « don't touch me ». They're right."],
        ["Un bouquet sur une table, et les clients parlent plus doucement. C'est de la magie, ou de la botanique.", "A bouquet on a table and customers speak softer. It's magic, or botany."]] },
      { id: "music", label: ["La fanfare", "The brass band"], lines: [
        ["Je joue dans la fanfare du quartier. Le jukebox de ton bistro, c'est un peu mon cousin.", "I play in the neighbourhood band. Your bistro's jukebox is a bit like my cousin."],
        ["La musique, c'est comme l'engrais : un peu, ça fait pousser. Trop, ça brûle tout.", "Music is like fertiliser: a little makes things grow. Too much burns everything."]] },
      { id: "lanterns", label: ["Les lanternes", "The lanterns"], minDay: 5, minRel: "acquaintance", special: true, lines: [
        ["Le soir, depuis mon balcon, je compte les lanternes allumées sur ta façade. Il y en a un peu plus chaque semaine.", "In the evening, from my balcony, I count the lit lanterns on your front. A few more every week."],
        ["Ta grand-mère m'achetait des guirlandes pour les fêtes. Elle disait qu'un bistro sans lumière, c'est une chanson sans refrain.", "Your grandmother bought garlands from me for the holidays. She said a bistro without lights is a song without a chorus."]] },
    ],
    haggleAsk: [["Marchander des fleurs ? Quelle audace ! J'adore l'audace. Essaie !", "Haggle over flowers? What nerve! I love nerve. Go on!"]],
    haggleOk: [["Tu as gagné ! {off} % pour toi, et un sourire offert.", "You win! {off}% for you, and a free smile."]],
    haggleFail: [["Oh non, mes fleurs ont un prix fixe ce soir. Elles sont susceptibles.", "Oh no, my flowers have a fixed price tonight. They're touchy."]],
    advice: [["{item} ! {price} € ce soir. Tes clients en seront tout attendris.", "{item}! {price} € tonight. Your customers will be so touched."]],
    advicePoor: [["Je verrais bien {item} chez toi, mais c'est {price} €, il te manque {need} €. Les fleurs t'attendront.", "I can picture {item} at yours, but it's {price} €, you're {need} € short. The flowers will wait."]],
    adviceNone: [["Ton bistro est déjà un jardin. Je n'ai plus rien à ajouter. Pour l'instant !", "Your bistro is already a garden. Nothing left to add. For now!"]],
    adviceNext: ["Au jour {day}, {item} sera en boutique. Je le sens déjà pousser.", "On day {day}, {item} will be in. I can feel it growing."],
    bye: [["Au revoir ! Que tes tables fleurissent !", "Goodbye! May your tables bloom!"]],
    byeFriend: [["Bonne nuit, {player} ! Ta-ta-taaa ! C'était ta marche.", "Good night, {player}! Ta-ta-taaa! That was your march."]],
  },

  // Hector, hibou de Bon Service : formateur méticuleux, carnet à la main, bienveillant derrière les chiffres.
  service: {
    first: [["Bonsoir. Hector, Bon Service. Formation, organisation, bien-être de l'équipe. J'ai noté votre arrivée : 19 h 42. Asseyez-vous, je vous prie.", "Good evening. Hector, Good Service. Training, organisation, staff wellbeing. I noted your arrival: 7:42 pm. Please, have a seat."]],
    stranger: [["Bonsoir. Je consulte mon carnet… Oui, vous avez un rendez-vous. Avec la réussite.", "Good evening. Let me check my notebook… Yes, you have an appointment. With success."], ["Entrez. Essuyez vos pattes, merci.", "Come in. Wipe your feet, thank you."]],
    regular: [["{player}. Ponctuel, comme toujours. Enfin, presque toujours. J'arrondis en votre faveur.", "{player}. Punctual as ever. Well, almost ever. I round up in your favour."], ["Ah, {player}. Votre équipe se porte bien ? J'ai une page entière sur elle.", "Ah, {player}. Is your team well? I have a whole page on them."]],
    friend: [["{player} ! J'ai rangé mon carnet. Ce soir, on parle d'égal à égal.", "{player}! I've put my notebook away. Tonight, we talk as equals."], ["Mon meilleur élève. Ne le répétez pas, les autres seraient jaloux.", "My best student. Don't repeat that, the others would be jealous."]],
    promo: [["Note importante : {item} bénéficie d'un tarif préférentiel ce soir.", "Important note: {item} has a preferential rate tonight."]],
    menu: [["Je vous écoute. Prenez votre temps, mais pas trop.", "I'm listening. Take your time, but not too much."], ["Autre point à l'ordre du jour ?", "Any other item on the agenda?"]],
    bought: [["Excellent investissement. Une équipe soutenue est une équipe qui sourit.", "Excellent investment. A supported team is a smiling team."], ["C'est noté. Votre personnel vous remerciera, même s'il ne le dira pas.", "Noted. Your staff will thank you, even if they won't say it."]],
    nothing: [["Rien ce soir. C'est aussi une décision. Je la note.", "Nothing tonight. That's a decision too. I'll note it."]],
    topicAsk: [["De quoi souhaitez-vous discuter ?", "What would you like to discuss?"]],
    topics: [
      { id: "team", label: ["Mon équipe", "My team"], lines: [
 ["Une équipe heureuse travaille plus vite. Une équipe fatiguée casse des assiettes. J'ai les statistiques.", "A happy team works faster. A tired team breaks plates. I have the statistics."],
        ["Un petit cadeau de temps en temps fait des merveilles. Le chocolat, surtout. Toujours le chocolat.", "A small gift now and then works wonders. Chocolate, mostly. Always chocolate."],
        ["Formez vos employés : chaque niveau gagné, c'est du temps gagné en service.", "Train your staff: every level gained is time saved during service."]] },
      { id: "service", label: ["L'art du service", "The art of service"], lines: [
        ["Règle numéro un : le client à la fenêtre est pressé. Règle numéro deux : il l'est encore plus que vous ne croyez.", "Rule one: the customer at the window is in a hurry. Rule two: even more than you think."],
 ["Un menu complet, servi chaud, avec un sourire. Voilà la formule. Le sourire est gratuit, profitez-en.", "A full menu, served hot, with a smile. That's the formula. The smile is free, use it."]] },
      { id: "notebook", label: ["Votre carnet", "Your notebook"], minDay: 6, minRel: "acquaintance", special: true, lines: [
        ["Mon carnet ? Trente ans de notes. Votre grand-mère y figure, page 112 : « service impeccable, tarte aux pommes inoubliable ».", "My notebook? Thirty years of notes. Your grandmother is in it, page 112: « flawless service, unforgettable apple pie »."],
 ["J'ai aussi une page sur FastFoodix. Elle est très courte. Et très sévère.", "I also have a page on FastFoodix. It is very short. And very harsh."]] },
    ],
    haggleAsk: [["Une négociation ? Soit. Présentez vos arguments.", "A negotiation? Very well. Present your case."]],
    haggleOk: [["Argumentaire recevable. {off} % de remise, consignés dans mon carnet.", "Your case is admissible. {off}% discount, recorded in my notebook."]],
    haggleFail: [["Refusé. Mais votre présentation était claire. Huit sur dix.", "Declined. But your presentation was clear. Eight out of ten."]],
    advice: [["Je recommande {item}. {price} € ce soir. Rapport qualité-prix : excellent.", "I recommend {item}. {price} € tonight. Value for money: excellent."]],
    advicePoor: [["{item} serait idéal, mais à {price} € il vous manque {need} €. Un service de plus, et ce sera bon.", "{item} would be ideal, but at {price} € you're {need} € short. One more service and you'll be set."]],
    adviceNone: [["Votre équipe est parfaitement équipée. Je n'ai rien à ajouter. C'est rare, je le note.", "Your team is perfectly equipped. Nothing to add. That's rare, I'm noting it."]],
    adviceNext: ["Au jour {day}, je proposerai {item}. C'est déjà inscrit à mon planning.", "On day {day}, I'll offer {item}. It's already in my schedule."],
    bye: [["Bonne soirée. Dormez sept heures minimum, c'est prouvé.", "Good evening. Sleep seven hours minimum, it's proven."]],
    byeFriend: [["Au revoir, {player}. Et… bravo. Pour tout.", "Goodbye, {player}. And… well done. For everything."]],
  },

  // Bruno, ours chef de chantier : jovial, voit grand, parle fort, adore les plans.
  builders: {
    first: [["HO ! Un client ! Bruno, Les Bâtisseurs ! Cuisine, terrasse, étage, toit : on te monte tout ça ! Tu veux agrandir ton bistro ? Évidemment que tu veux !", "HO! A customer! Bruno, the Builders! Kitchen, terrace, upstairs, roof: we'll build it all! Want to expand your bistro? Of course you do!"]],
    stranger: [["Salut ! Pousse les plans, assieds-toi sur les briques.", "Hi! Push the blueprints aside, sit on the bricks."], ["HO ! Bonsoir ! Attention, le casque est obligatoire. Non, je rigole.", "HO! Evening! Careful, hard hats are mandatory. Kidding."]],
    regular: [["{player} ! J'ai encore dessiné ton bistro. Avec une tour. Bon, la tour, on verra.", "{player}! I drew your bistro again. With a tower. Well, we'll see about the tower."], ["Mon client préféré ! Tu viens voir les plans ? J'ai mis des fenêtres partout.", "My favourite customer! Come to see the plans? I put windows everywhere."]],
    friend: [["{player}, mon pote ! Les gars m'ont demandé quand on rebosse chez toi. Ils adorent tes frites.", "{player}, buddy! The crew asked when we're working at yours again. They love your fries."], ["HO, l'architecte ! Enfin, c'est moi l'architecte. Mais toi t'as l'âme.", "HO, the architect! Well, I'm the architect. But you've got the soul."]],
    promo: [["Et bonne nouvelle : {item} est à prix cassé ce soir. Pas le bâtiment, le prix !", "And good news: {item} is at a knockdown price tonight. The price, not the building!"]],
    menu: [["Quoi d'autre ? Un ascenseur ? Une piscine ? Je rigole. Quoique.", "What else? An elevator? A pool? Kidding. Or am I."], ["Je t'écoute, chef !", "I'm listening, chef!"]],
    bought: [["MARCHÉ CONCLU ! Les gars commencent à l'aube. Tu ne reconnaîtras pas ton bistro !", "DEAL! The crew starts at dawn. You won't recognise your bistro!"], ["Signé ! Je vais chercher mon mètre, ça va être magnifique.", "Signed! I'm grabbing my tape measure, it'll be gorgeous."]],
    nothing: [["Pas encore prêt ? Pas grave. Les grands projets mûrissent.", "Not ready yet? No problem. Big projects take time to ripen."]],
    topicAsk: [["Vas-y, cause ! Je parle mieux que je ne cloue. Non, c'est faux.", "Go on, talk! I talk better than I hammer. No, that's a lie."]],
    topics: [
      { id: "site", label: ["La vie de chantier", "Life on site"], lines: [
 ["Sur un chantier, la règle d'or : on mesure deux fois, on coupe une fois, et on mange trois fois.", "On site, the golden rule: measure twice, cut once, eat three times."],
        ["Mes gars sont les meilleurs. Un peu bruyants. Beaucoup bruyants. Mais les meilleurs.", "My crew are the best. A bit loud. Very loud. But the best."]] },
      { id: "plans", label: ["Les plans du bistro", "The bistro plans"], minDay: 6, lines: [
        ["Une cuisine plus grande, c'est plus de mains et plus d'assiettes. Ça change la vie d'un cuistot.", "A bigger kitchen means more hands and more plates. It changes a cook's life."],
        ["Une terrasse d'abord, puis un étage, puis un jardin sur le toit. Dans cet ordre, c'est logique et c'est beau.", "A terrace first, then upstairs, then a rooftop garden. In that order, it's logical and it's beautiful."]] },
      { id: "dream", label: ["Le grand projet", "The big project"], minDay: 10, minRel: "acquaintance", special: true, lines: [
        ["Mon rêve ? Un jardin sur ton toit, avec des lanternes et une vue sur toute la ville. On y arrivera, toi et moi.", "My dream? A garden on your roof, with lanterns and a view of the whole town. We'll get there, you and me."],
        ["Ton bistro, je l'ai visité quand j'étais ourson. Ta grand-mère m'avait donné une crêpe. Je lui dois bien un étage.", "I visited your bistro when I was a cub. Your grandmother gave me a crêpe. I owe her a floor at least."]] },
    ],
    haggleAsk: [["Négocier avec Bruno ? HO HO ! T'as du cran. Allez, vas-y !", "Haggle with Bruno? HO HO! You've got guts. Go on!"]],
    haggleOk: [["D'accord, d'accord ! {off} % pour toi. Mais tu nourris les gars pendant le chantier.", "Alright, alright! {off}% for you. But you feed the crew during the job."]],
    haggleFail: [["Non non non ! Le béton a augmenté. Le béton augmente toujours.", "No no no! Concrete went up. Concrete always goes up."]],
    advice: [["{item} ! {price} € ce soir. Ça va tout changer chez toi, crois-moi.", "{item}! {price} € tonight. It'll change everything at yours, trust me."]],
    advicePoor: [["Pour toi, ce serait {item}. Mais c'est {price} €, il te manque {need} €. Un gros chantier, ça se prépare !", "For you, it'd be {item}. But it's {price} €, you're {need} € short. A big job takes saving up!"]],
    adviceNone: [["Pour l'instant, ton bistro est au maximum de ce que je peux faire. Reviens plus tard, j'aurai de nouveaux plans.", "Right now, your bistro is as big as I can make it. Come back later, I'll have new plans."]],
    adviceNext: ["Au jour {day}, j'aurai les plans pour {item}. Prépare ta tirelire !", "On day {day}, I'll have the plans for {item}. Start saving!"],
    bye: [["Salut ! Et regarde où tu marches, y'a des briques partout.", "Bye! And watch your step, there are bricks everywhere."]],
    byeFriend: [["À plus, {player} ! On va te faire le plus beau bistro de la ville !", "See ya, {player}! We'll make you the finest bistro in town!"]],
  },
};

// ---------------------------------------------------------------- construction du script commun
// Rang des paliers (systems/relations.ts). Banques de répliques : `regular` = dès Connaissance, `friend` = dès Habitué (anciens seuils 3 et 8 points).
const relRank = (r: Relation) => TIER_IDS.indexOf(r);
const visitsKey = (s: ShopId) => `visits_${s}`;
const seenKey = (s: ShopId) => `seen_${s}`;
export const topicKey = (s: ShopId, id: string) => `t_${s}_${id}`;

/** Variables communes des répliques. */
function vars(c: DCtx, extra: Record<string, string | number> = {}) {
  return { player: c.save.playerName, resto: c.save.restaurant, name: SHOP_BY_ID[c.shop].vendor.name, ...extra };
}
const topicsFor = (b: Bank, c: DCtx) => b.topics.filter((t) => c.day >= (t.minDay ?? 0) && relRank(relationOf(c.save.relations, c.shop)) >= relRank(t.minRel ?? "stranger"));

export function buildScript(shop: ShopId): ShopScript {
  const b = BANKS[shop];

  /** Choix principaux (accueil, menu, après le catalogue). */
  const main = (c: DCtx): DChoice[] => {
    const special = topicsFor(b, c).find((t) => t.special);
    return [
      { id: "browse", label: L.browse, action: { type: "catalog" }, next: "afterBrowse" },
      { id: "advice", label: L.advice, next: "advice" },
      ...(special ? [{ id: "special", label: special.label, action: { type: "chat", topic: special.id }, next: "chatLine", tone: "info" } as DChoice] : []),
      { id: "chat", label: L.chat, next: "topics", tone: "info" },
      { id: "haggle", label: L.haggle, next: "haggleAsk", disabled: (x) => (canHaggle(x.eco, shop, x.day) ? null : tx(L.haggled, x.lang)) },
      { id: "bye", label: L.bye, next: "bye", tone: "close" },
    ];
  };
  const toMenu: DChoice = { id: "menu", label: L.other, next: "menu" };
  const bye: DChoice = { id: "bye", label: L.bye, next: "bye", tone: "close" };

  const nodes: Record<string, DNode> = {
    hello: {
      id: "hello",
      // Une visite comptée par soir (revenir à l'accueil le même soir ne recompte pas).
      onEnter: (c) => c.eco.flags[seenKey(shop)] === c.day ? [] : [
        { type: "flag", key: visitsKey(shop), value: (c.eco.flags[visitsKey(shop)] ?? 0) + 1 },
        { type: "flag", key: seenKey(shop), value: c.day },
      ],
      say: (c) => {
        const first = (c.eco.flags[visitsKey(shop)] ?? 0) <= 1;
        const rel = relRank(relationOf(c.save.relations, shop));
        const pool = first ? b.first : rel >= relRank("regular") ? b.friend : rel >= relRank("acquaintance") ? b.regular : b.stranger;
        let s = fill(pick(pool, c, "hello"), vars(c));
        const promo = promoOf(c.seed, shop, c.day);
        if (promo) s += " " + fill(pick(b.promo, c, "promo"), vars(c, { item: c.itemName(promo) }));
        return s;
      },
      mood: (c) => (relRank(relationOf(c.save.relations, shop)) >= relRank("regular") ? "happy" : "idle"),
      choices: main,
    },
    menu: { id: "menu", say: (c) => fill(pick(b.menu, c, `menu${c.eco.flags[visitsKey(shop)] ?? 0}`), vars(c)), choices: main },
    afterBrowse: {
      id: "afterBrowse",
      say: (c) => {
        const got = c.last?.bought ?? [];
 return got.length ? fill(pick(b.bought, c, got.join()), vars(c, { item: c.itemName(got[0]), n: got.length })) : fill(pick(b.nothing, c, "nothing"), vars(c));
      },
      mood: (c) => ((c.last?.bought?.length ?? 0) > 0 ? "happy" : "idle"),
      choices: main,
    },
    advice: {
      id: "advice",
      say: (c) => {
        const r = recommend(c.seed, c.eco, c.save, shop, c.day);
 if (!r) {
   const nx = nextUnlock(shop, c.day);
          const base = fill(pick(b.adviceNone, c, "none"), vars(c));
   return nx ? `${base} ${fill(tx(b.adviceNext, c.lang), vars(c, { item: c.itemName(nx.id), day: nx.day }))}` : base;
        }
        const v = vars(c, { item: c.itemName(r.id), price: r.price, need: Math.max(0, r.price - c.save.money) });
        return fill(pick(r.affordable ? b.advice : b.advicePoor, c, r.id), v);
      },
      mood: "work",
      choices: (c) => [
        ...(recommend(c.seed, c.eco, c.save, shop, c.day) ? [{ id: "browse", label: L.closer, action: { type: "catalog" }, next: "afterBrowse" } as DChoice] : []),
 toMenu, bye,
      ],
    },
    topics: {
      id: "topics",
      say: (c) => fill(pick(b.topicAsk, c, "ask"), vars(c)),
      choices: (c) => [
        ...topicsFor(b, c).map((t): DChoice => ({ id: `t:${t.id}`, label: t.label, action: { type: "chat", topic: t.id }, next: "chatLine", tone: t.special ? "info" : "main" })),
        { id: "none", label: L.nothing, next: "menu" },
      ],
    },
    chatLine: {
      id: "chatLine",
      say: (c) => {
 const t = b.topics.find((x) => x.id === c.last?.topic) ?? b.topics[0];
        // Le jeu incrémente le compteur du sujet avant d'entrer ici : chaque visite raconte la suite.
        const n = Math.max(1, c.eco.flags[topicKey(shop, t.id)] ?? 1);
        return fill(tx(t.lines[(n - 1) % t.lines.length], c.lang), vars(c));
      },
      mood: (c) => (c.last?.gained || chattedToday(c.eco, shop, c.day) ? "happy" : "idle"),
      choices: () => [{ id: "topics", label: L.topic, next: "topics", tone: "info" }, toMenu, bye],
    },
    haggleAsk: {
      id: "haggleAsk",
      say: (c) => fill(pick(b.haggleAsk, c, "ask"), vars(c)),
      mood: "work",
      choices: () => [
        { id: "try", label: L.try, action: { type: "haggle" }, next: "haggleResult" },
 { id: "never", label: L.never, next: "menu" },
      ],
    },
    haggleResult: {
      id: "haggleResult",
      say: (c) => (c.last?.ok
        ? fill(pick(b.haggleOk, c, "ok"), vars(c, { off: Math.round((c.last.off ?? 0) * 100) }))
 : fill(pick(b.haggleFail, c, "fail"), vars(c))),
      mood: (c) => (c.last?.ok ? "happy" : "angry"),
      choices: () => [{ id: "browse", label: L.browse, action: { type: "catalog" }, next: "afterBrowse" }, toMenu, bye],
    },
    bye: {
      id: "bye",
      say: (c) => fill(pick(relRank(relationOf(c.save.relations, shop)) >= relRank("regular") ? b.byeFriend : b.bye, c, "bye"), vars(c)),
      mood: "happy",
      choices: () => [
 { id: "leave", label: L.leave, action: { type: "leave" }, tone: "close" },
 { id: "stay", label: L.stay, next: "menu" },
      ],
    },
  };
  return { shop, entry: "hello", nodes };
}

const cache = new Map<ShopId, ShopScript>();
export function getShopScript(shop: ShopId): ShopScript {
  let s = cache.get(shop);
  if (!s) { s = buildScript(shop); cache.set(shop, s); }
  return s;
}
/** Libellé « fermé ce soir » (UI de la ville). */
export const closedLabel = L.closed;
/** Nombre de sujets connus (tests). */
export const topicCount = (shop: ShopId) => BANKS[shop].topics.length;
