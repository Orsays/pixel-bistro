# STORY BIBLE — « Les Lanternes du Bistro »

**Ton** : mystère doux, tendresse, humour. Pas de violence, pas de peur. « Juste un jour de plus ».

## Pitch
À Marmitonville, le Bistro des Lanternes a fermé le jour où Mamie Odette (chouette-cheffe) a disparu, laissant un mot :
« Si vous lisez ceci, rallumez les lanternes. La suite est dans les recettes. » Le/la Nouveau·elle (neveu/nièce) reçoit les clés.
FastFoodix, chaîne du Baron Gruau (blaireau élégant), veut racheter la rue. Le Grand Livre des Recettes, pages dispersées dans le resto, cache la vérité.

## Mystère
Sous le bistro dort la **Cave aux Lanternes** où poussent les épices dorées. Odette est partie chercher les trois lanternes-clés
chez d'anciens amis pour sceller la cave avant que le Baron ne la trouve. Retenue par une tempête de neige en montagne, elle est retrouvée saine et sauve.
Le Baron, qui avait perdu le goût des choses simples, change de cap en goûtant la soupe de sa propre enfance.

## Personnages
- **Le/la Nouveau·elle** — joueur, silencieux·se, réponses courtes à deux choix.
- **Mamie Odette** — chouette, mentor absente (lettres, recettes).
- **Baron Gruau** — blaireau, antagoniste doux, client « d'inspection » dès le jour 7.
- **Monsieur Cendre** — chat gris de la table du fond, laisse des indices dans ses commandes.
- **Renard Roux** — critique « La Fourchette d'Or », fan du cure-dent mignon. **Canard Coin-Coin** — facteur bavard, apporte les lettres.
  **Madame Lapine** — offre des recettes. **Tonton Ours** — livreur de Gruau, secrètement gentil. **Petite Grenouille** — enfant curieuse de la cave.
- **Équipe** : Mirabelle (lapine, serveuse rapide et étourdie, jour 3), Gaston (ours, grognon au cœur tendre, ex-chef FastFoodix, jour 8),
  Cannelle (chatte perfectionniste, desserts/boissons, jour 13), Pépin (grenouille bricoleur-plongeur, jour 18), Chevalier Bouchon (canard chevaleresque, tacos, jour 23).

## Actes
1. **Rallumer les lanternes** (j1-6) — tutoriel, burgers + frites, 1re page du Livre, M. Cendre, Mirabelle. Fin : 1re lanterne.
2. **Le quartier se réveille** (j7-12) — hot-dogs, terrasse, Baron en inspection, Gaston, ancien plan : une cave.
3. **Les épices dorées** (j13-18) — tacos, salades, cuisine agrandie, Cannelle, porte cachée de la cave, promos FastFoodix.
4. **La tempête** (j19-25) — desserts, étage panoramique, Pépin, Bouchon, Odette localisée, rushs, critique, révélation sur le Baron.
5. **Les trois lanternes** (j26-30) — banquet (j26), soirée critique (j28), rush final (j30). Retrouvailles, excuses (presque) du Baron.
6. **Épilogue** — fête de réouverture, générique, mode « Service sans fin ».

## Arcs de clients (3 à 6 apparitions, 2 choix)
Renard (j2,5,10,16,22,28) · Canard (j4,9,14,19,24,27) · Lapine (j6,11,15,20,26) · Ours (j8,13,18,23,29) · Grenouille (j12,17,21,25,30) · Cendre (j1,3,6,9,12,15,18,21,24,27,30).
Les textes sont dans `src/ui/i18n/fr.ts` / `en.ts` (clés `story.*`, `visit.*`, `collect.*`).

## Collectibles (40)
12 lettres d'Odette, 10 pages du Grand Livre, 8 photos, 5 clés, 5 plans. Définis dans `src/data/collectibles.ts`.
Pages 3/6/9 débloquent des recettes secrètes ; le pourcentage trouvé détermine la petite scène bonus du générique, la moyenne d'affinité de l'équipe en détermine une autre.
