# Pixel Bistro — Consigne de test (jours 1 à 15)

Merci de tester le jeu ! Le but est de mesurer la difficulté **réelle** des 15 premiers jours, pour régler le jeu.
Compte environ **1 h 30 à 2 h**, en une ou plusieurs fois.

## Ce que le jeu enregistre
À la fin de chaque service, le jeu note sur **ton appareil uniquement** : le jour, l'objectif, les clients servis,
arrivés et fâchés, les plats brûlés, la durée, et si tu as réussi, raté, recommencé, quitté ou continué avec l'aide.
**Rien n'est envoyé automatiquement** et aucune donnée personnelle n'est notée (ni ton nom de partie, ni ton adresse).

## Avant de commencer
1. Ouvre le jeu dans **Chrome, Edge ou Firefox** à jour, sur ordinateur (clavier + souris) de préférence.
2. Si quelqu'un a déjà joué dans ce navigateur : **Réglages → Journal de parties → Effacer le journal**,
   pour que l'export ne contienne que tes parties.
3. Garde les **réglages par défaut** (surtout « Difficulté adaptative » et « Mode assisté » : n'y touche pas).
4. Lance une **Nouvelle partie** et fais le tutoriel (sauf si tu connais déjà le jeu).

## Pendant le test
- Joue **normalement**, comme tu le ferais chez toi. Ne cherche pas à « bien faire » pour le test.
- Va du **jour 1 au jour 15**, ou aussi loin que tu peux en 2 h.
- Si tu rates un jour, rejoue-le autant de fois que tu veux : chaque essai compte.
- Après 2 échecs sur un même jour, le bilan propose de continuer avec l'aide : tu peux l'accepter (c'est noté).
- Tu peux faire une pause (Échap) ou sauvegarder en plein service (V) et reprendre plus tard.
- **Une seule personne par navigateur** : si vous êtes plusieurs, utilisez des ordinateurs ou des navigateurs différents.

Touches utiles : **ZQSD / WASD** se déplacer · **E** utiliser · **F** action secondaire · **G** poser ·
**Tab** tickets · **B** livre de recettes (maintenir : fiches épinglées) · **J** quête suivante · **V** sauvegarde · **Échap** pause.

## À la fin
1. Retourne au menu principal → **Réglages** → section **Journal de parties**.
2. Clique sur **Exporter (JSON)**. Un fichier `pixel-bistro-playlog.json` est téléchargé.
3. Renomme-le avec ton prénom ou un pseudo : `playlog-<pseudo>.json`.
4. Envoie-le à la personne qui t'a proposé le test.

Facultatif mais très utile : 3 lignes de ressenti
- Le jour où c'est devenu difficile (si c'est arrivé) :
- Ce qui t'a le plus bloqué ou agacé :
- Ce que tu as aimé :

---

## Pour l'équipe : exploiter les exports
```bash
npm run calibrate -- playlog-alice.json        # un joueur → docs/CALIBRATION.md
npm run calibrate -- playlog-*.json     # tous les joueurs mélangés (moins précis)
```
- Lancer **un export à la fois** pour situer chaque joueur par rapport aux profils (débutant, moyen, confirmé) ;
  copier le rapport ailleurs entre deux lancements (le fichier est réécrit).
- Viser au moins **5 services terminés par jour** sur les jours mesurés ; en dessous, les écarts sont du bruit.
- Colonnes à regarder d'abord : « Réel réussite » et « Essais » par jour, puis l'écart de chaque profil.
- Le journal ne contient pas de nom : le nom du fichier sert à savoir qui a joué.
