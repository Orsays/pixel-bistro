# BALANCE

Simulateur analytique (`scripts/balance.ts`, Node sans rendu) : estime pour chaque jour le nombre de clients servis par un joueur virtuel de compétence réglable
(travail manuel par client ÷ parallélisme dû aux emplacements de cuisson, mains, employés et vitesse de cuisson), puis rejoue la boutique (achats auto).
C'est un **modèle de débit**, pas une relecture image par image : il sert à vérifier la forme de la courbe (jamais impossible, jamais trivial) et à repérer les jours à risque.
Les valeurs finales ont été ajustées en conséquence dans `src/data/*`.

### Joueur virtuel « débutant » (compétence 0.7)

| Jour | Objectif | Servis (est.) | Gain | Fin de journée | Stats |
|---|---|---|---|---|---|
| 1 | 5 | 5 | 94 € | 134 € | tables 0, plaque 2, mains 2, équipe 0 ✔ |
| 2 | 6 | 5 | 103 € | 87 € | tables 0, plaque 2, mains 2, équipe 0 ✘ (retry doux) |
| 3 | 7 | 8 | 175 € | 66 € | tables 0, plaque 3, mains 2, équipe 1 ✔ |
| 4 | 8 | 8 | 175 € | 135 € | tables 1, plaque 3, mains 2, équipe 1 ✔ |
| 5 | 9 | 8 | 192 € | 111 € | tables 1, plaque 3, mains 2, équipe 1 ✘ (retry doux) |
| 6 | 10 | 8 | 210 € | 75 € | tables 1, plaque 3, mains 2, équipe 1 ✘ (retry doux) |
| 7 | 11 | 9 | 238 € | 177 € | tables 1, plaque 3, mains 2, équipe 1 ✘ (retry doux) |
| 8 | 12 | 10 | 259 € | 121 € | tables 1, plaque 3, mains 2, équipe 2 ✘ (retry doux) |
| 9 | 13 | 11 | 285 € | 61 € | tables 1, plaque 3, mains 2, équipe 2 ✘ (retry doux) |
| 10 | 14 | 13 | 337 € | 33 € | tables 1, plaque 3, mains 3, équipe 2 ✘ (retry doux) |
| 11 | 15 | 14 | 368 € | 186 € | tables 2, plaque 3, mains 3, équipe 2 ✘ (retry doux) |
| 12 | 16 | 15 | 412 € | 263 € | tables 2, plaque 3, mains 3, équipe 2 ✘ (retry doux) |
| 13 | 17 | 16 | 435 € | 204 € | tables 2, plaque 3, mains 3, équipe 3 ✘ (retry doux) |
| 14 | 18 | 17 | 485 € | 275 € | tables 3, plaque 3, mains 3, équipe 3 ✘ (retry doux) |
| 15 | 19 | 18 | 504 € | 125 € | tables 3, plaque 3, mains 3, équipe 3 ✘ (retry doux) |
| 16 | 20 | 22 | 617 € | 298 € | tables 3, plaque 4, mains 3, équipe 3 ✔ |
| 17 | 21 | 22 | 617 € | 211 € | tables 3, plaque 4, mains 3, équipe 3 ✔ |
| 18 | 22 | 24 | 695 € | 254 € | tables 3, plaque 4, mains 3, équipe 4 ✔ |
| 19 | 22 | 27 | 782 € | 184 € | tables 3, plaque 4, mains 4, équipe 4 ✔ |
| 20 | 23 | 31 | 898 € | 90 € | tables 3, plaque 4, mains 4, équipe 4 ✔ |
| 21 | 24 | 32 | 990 € | 148 € | tables 3, plaque 4, mains 4, équipe 4 ✔ |
| 22 | 25 | 34 | 1052 € | 118 € | tables 3, plaque 4, mains 4, équipe 4 ✔ |
| 23 | 26 | 35 | 1082 € | 197 € | tables 3, plaque 4, mains 4, équipe 5 ✔ |
| 24 | 27 | 35 | 1082 € | 86 € | tables 3, plaque 4, mains 4, équipe 5 ✔ |
| 25 | 28 | 36 | 1156 € | 369 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 26 | 29 | 36 | 1156 € | 1062 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 27 | 30 | 37 | 1188 € | 647 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 28 | 31 | 38 | 1221 € | 1155 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 29 | 32 | 38 | 1221 € | 413 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 30 | 33 | 39 | 1253 € | 1623 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |

### Joueur virtuel « moyen » (compétence 0.8)

| Jour | Objectif | Servis (est.) | Gain | Fin de journée | Stats |
|---|---|---|---|---|---|
| 1 | 5 | 6 | 112 € | 152 € | tables 0, plaque 2, mains 2, équipe 0 ✔ |
| 2 | 6 | 6 | 123 € | 125 € | tables 0, plaque 2, mains 2, équipe 0 ✔ |
| 3 | 7 | 9 | 197 € | 126 € | tables 0, plaque 3, mains 2, équipe 1 ✔ |
| 4 | 8 | 10 | 219 € | 129 € | tables 1, plaque 3, mains 2, équipe 1 ✔ |
| 5 | 9 | 9 | 216 € | 129 € | tables 1, plaque 3, mains 2, équipe 1 ✔ |
| 6 | 10 | 10 | 274 € | 137 € | tables 1, plaque 3, mains 2, équipe 1 ✔ |
| 7 | 11 | 10 | 265 € | 96 € | tables 1, plaque 3, mains 2, équipe 1 ✘ (retry doux) |
| 8 | 12 | 12 | 311 € | 62 € | tables 1, plaque 3, mains 2, équipe 2 ✔ |
| 9 | 13 | 14 | 363 € | 60 € | tables 1, plaque 3, mains 3, équipe 2 ✔ |
| 10 | 14 | 16 | 415 € | 260 € | tables 2, plaque 3, mains 3, équipe 2 ✔ |
| 11 | 15 | 16 | 420 € | 245 € | tables 2, plaque 3, mains 3, équipe 2 ✔ |
| 12 | 16 | 17 | 467 € | 107 € | tables 2, plaque 3, mains 3, équipe 2 ✔ |
| 13 | 17 | 19 | 540 € | 233 € | tables 3, plaque 3, mains 3, équipe 3 ✔ |
| 14 | 18 | 20 | 570 € | 229 € | tables 3, plaque 3, mains 3, équipe 3 ✔ |
| 15 | 19 | 25 | 700 € | 65 € | tables 3, plaque 4, mains 3, équipe 3 ✔ |
| 16 | 20 | 26 | 729 € | 230 € | tables 3, plaque 4, mains 3, équipe 3 ✔ |
| 17 | 21 | 26 | 729 € | 15 € | tables 3, plaque 4, mains 3, équipe 3 ✔ |
| 18 | 22 | 31 | 898 € | 61 € | tables 3, plaque 4, mains 4, équipe 4 ✔ |
| 19 | 22 | 36 | 1043 € | 112 € | tables 3, plaque 4, mains 4, équipe 4 ✔ |
| 20 | 23 | 37 | 1144 € | 74 € | tables 3, plaque 4, mains 4, équipe 4 ✔ |
| 21 | 24 | 38 | 1175 € | 337 € | tables 3, plaque 4, mains 5, équipe 4 ✔ |
| 22 | 25 | 39 | 1206 € | 781 € | tables 3, plaque 4, mains 5, équipe 4 ✔ |
| 23 | 26 | 40 | 1237 € | 195 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 24 | 27 | 41 | 1268 € | 230 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 25 | 28 | 41 | 1317 € | 1084 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 26 | 29 | 42 | 1349 € | 470 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 27 | 30 | 42 | 1349 € | 1106 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 28 | 31 | 43 | 1381 € | 2444 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 29 | 32 | 44 | 1413 € | 3814 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 30 | 33 | 45 | 1445 € | 5216 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |

### Joueur virtuel « confirmé » (compétence 1.1)

| Jour | Objectif | Servis (est.) | Gain | Fin de journée | Stats |
|---|---|---|---|---|---|
| 1 | 5 | 8 | 150 € | 190 € | tables 0, plaque 2, mains 2, équipe 0 ✔ |
| 2 | 6 | 8 | 164 € | 204 € | tables 0, plaque 2, mains 2, équipe 0 ✔ |
| 3 | 7 | 13 | 285 € | 183 € | tables 0, plaque 3, mains 2, équipe 1 ✔ |
| 4 | 8 | 13 | 297 € | 134 € | tables 1, plaque 3, mains 2, équipe 1 ✔ |
| 5 | 9 | 13 | 327 € | 75 € | tables 1, plaque 3, mains 2, équipe 1 ✔ |
| 6 | 10 | 13 | 357 € | 116 € | tables 1, plaque 3, mains 2, équipe 1 ✔ |
| 7 | 11 | 14 | 371 € | 141 € | tables 1, plaque 3, mains 2, équipe 1 ✔ |
| 8 | 12 | 19 | 493 € | 239 € | tables 2, plaque 3, mains 3, équipe 2 ✔ |
| 9 | 13 | 20 | 518 € | 52 € | tables 2, plaque 3, mains 3, équipe 2 ✔ |
| 10 | 14 | 21 | 568 € | 195 € | tables 2, plaque 3, mains 3, équipe 2 ✔ |
| 11 | 15 | 23 | 631 € | 271 € | tables 2, plaque 4, mains 3, équipe 2 ✔ |
| 12 | 16 | 24 | 688 € | 134 € | tables 3, plaque 4, mains 3, équipe 2 ✔ |
| 13 | 17 | 25 | 710 € | 400 € | tables 3, plaque 4, mains 3, équipe 3 ✔ |
| 14 | 18 | 27 | 770 € | 6 € | tables 3, plaque 4, mains 3, équipe 3 ✔ |
| 15 | 19 | 29 | 812 € | 24 € | tables 3, plaque 4, mains 4, équipe 3 ✔ |
| 16 | 20 | 30 | 841 € | 331 € | tables 3, plaque 4, mains 4, équipe 3 ✔ |
| 17 | 21 | 32 | 897 € | 384 € | tables 3, plaque 4, mains 4, équipe 3 ✔ |
| 18 | 22 | 34 | 985 € | 187 € | tables 3, plaque 4, mains 4, équipe 4 ✔ |
| 19 | 22 | 36 | 1113 € | 118 € | tables 3, plaque 4, mains 4, équipe 4 ✔ |
| 20 | 23 | 38 | 1175 € | 301 € | tables 3, plaque 4, mains 5, équipe 4 ✔ |
| 21 | 24 | 41 | 1268 € | 927 € | tables 3, plaque 4, mains 5, équipe 4 ✔ |
| 22 | 25 | 43 | 1330 € | 665 € | tables 3, plaque 4, mains 5, équipe 4 ✔ |
| 23 | 26 | 46 | 1423 € | 1825 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 24 | 27 | 49 | 1515 € | 2877 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 25 | 28 | 52 | 1670 € | 3834 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 26 | 29 | 56 | 1799 € | 3670 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 27 | 30 | 58 | 1863 € | 5490 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 28 | 31 | 60 | 1927 € | 7374 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 29 | 32 | 61 | 1959 € | 9290 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 30 | 33 | 62 | 1991 € | 11238 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |

### Joueur virtuel « mode infini (jours 31-45) » (compétence 0.9)

| Jour | Objectif | Servis (est.) | Gain | Fin de journée | Stats |
|---|---|---|---|---|---|
| 31 | 34 | 51 | 1638 € | 1635 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 32 | 35 | 51 | 1638 € | 3230 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 33 | 35 | 51 | 1638 € | 4825 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 34 | 36 | 51 | 1638 € | 6420 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 35 | 37 | 52 | 1670 € | 8047 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 36 | 38 | 52 | 1670 € | 9674 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 37 | 39 | 52 | 1670 € | 11301 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 38 | 39 | 52 | 1670 € | 12928 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 39 | 40 | 53 | 1702 € | 14587 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 40 | 41 | 53 | 1702 € | 16246 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 41 | 42 | 53 | 1702 € | 17905 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 42 | 43 | 53 | 1702 € | 19564 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 43 | 43 | 54 | 1734 € | 21255 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 44 | 44 | 54 | 1734 € | 22946 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |
| 45 | 45 | 54 | 1734 € | 24637 € | tables 3, plaque 4, mains 5, équipe 5 ✔ |

## Synthèse

- Jours manqués (puis rejoués sans pénalité) sur 30 : débutant 12, moyen 1, confirmé 0.
- Mode infini (équipe et améliorations au max) : 0 jour(s) manqué(s) sur 15, la difficulté croît via `dayDef(n, true)` (objectif +0,8/jour, rythme plus serré, événements aléatoires).
- Échec doux : un jour manqué restaure l'état d'avant-service ; après 2 échecs, « Continuer avec l'aide de l'équipe » est proposé.

## Économie de la ville (boutiques)

Même modèle de débit ; seule change la façon d'acheter les améliorations (le soir, les moins chères d'abord, en gardant 30 € de réserve) :
- **catalogue** : prix fixes du tableau en liège (référence ci-dessus) ;
- **pire prix** : chaque article payé à son plafond (×1,25, indispensables ×1,15), sans remise : borne pessimiste ;
- **ville** : vrais devis de `economy.ts` (tendances, promos, ruptures, fermetures, livraison le lendemain matin), sans marchandage ni relation, sur 20 graines.

« Indispensables » = grill2, fryer2, hands2, tables_a, tables_b, training, speed1 ; « jour » = premier matin où tous sont installés.

| Joueur | Mode | Jours manqués /30 | Indispensables installés | Améliorations à J30 | Argent à J30 |
|---|---|---|---|---|---|
| débutant | catalogue | 12 | J12 | 29 | 1623 € |
| débutant | pire prix | 14 | J13 | 27 | 1873 € |
| débutant | ville (20 graines) | 9–13 | J11–13 | 29 | 84–2476 € |
| moyen | catalogue | 1 | J11 | 29 | 5216 € |
| moyen | pire prix | 2 | J12 | 29 | 1443 € |
| moyen | ville (20 graines) | 0–2 | J10–12 | 29 | 4031–6469 € |
| confirmé | catalogue | 0 | J9 | 29 | 11238 € |
| confirmé | pire prix | 0 | J10 | 29 | 8215 € |
| confirmé | ville (20 graines) | 0 | J8–10 | 29 | 10268–11651 € |

Lecture : l'écart « catalogue » → « pire prix » est le coût maximal de la ville (malchance totale sur tous les prix, aucune remise) ; la ligne « ville » est ce qu'un joueur qui ne regarde pas les prix paierait réellement. Un jour manqué est rejoué sans pénalité (échec doux).
