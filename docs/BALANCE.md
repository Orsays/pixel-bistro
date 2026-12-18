# BALANCE

Rapport généré par `npm run balance` (2026-12-18) — modèle : `src/gameplay/balanceSim.ts`, tests : `tests/balance.test.ts`.

## Hypothèses (à lire avant les chiffres)

- **Débit = modèle analytique**, repris tel quel de l'ancien simulateur : travail manuel par client ÷ parallélisme (plaque, mains, équipe), arrivées selon le rythme du jour et la réputation, clients perdus si le joueur est trop lent. **Non calibré sur des parties réelles** : les chiffres servent à comparer des réglages, pas à prédire une partie.
- **Joueurs virtuels** : débutant (vitesse 0.7, 50 % de commandes parfaites), moyen (vitesse 0.8, 70 % de commandes parfaites), confirmé (vitesse 1.1, 85 % de commandes parfaites). La part de commandes parfaites est une hypothèse.
- **Bonus de la phase 2** simulés avec le vrai code du jeu : quêtes et collections (récompenses), maîtrise = Flow (pourboire bonus) et défis (récompenses permanentes ; attente d'un client = temps de travail par client du modèle, 30 % des commandes ratées contiennent un plat brûlé), cave (bocal du jour + 1 ingrédient rare par service, dès le jour 15). Le joueur trouve les notes dorées du jour et bavarde avec un commerçant chaque soir.
- **Jour manqué** : compté, puis la simulation continue au jour suivant (en jeu, la journée est rejouée sans pénalité ; après 2 échecs, l'aide de l'équipe est proposée). Achats du soir : améliorations les moins chères, 30 € de réserve.

## Synthèse : jours manqués

| Joueur | J2–15 sans bonus | J2–15 avec bonus | J1–30 sans bonus | J1–30 avec bonus | Quêtes (€, J1–30) | Flow (€, J1–30) | Argent J30 sans → avec | Quêtes terminées |
|---|---|---|---|---|---|---|---|---|
| débutant | 12 | 7 | 12 | 7 | 560 € | 116 € | 1623 → 3947 € | 9/9 |
| moyen | 1 | 0 | 1 | 0 | 560 € | 668 € | 5216 → 8936 € | 9/9 |
| confirmé | 0 | 0 | 0 | 0 | 560 € | 1396 € | 11238 → 15777 € | 9/9 |

Quêtes non terminées en 30 jours (débutant) : aucune.

Défis de maîtrise terminés (jour) : débutant : speedServe J5, tipCollector J12 · moyen : speedServe J5, tipCollector J10, noBurn J10, perfectChain J15 · confirmé : speedServe J3, perfectChain J5, noBurn J6, tipCollector J8.

### Part de chaque bonus (jours manqués J2–15)

| Joueur | sans bonus | quêtes seules | maîtrise seule | cave seule | tous |
|---|---|---|---|---|---|
| débutant | 12 | 12 | 8 | 11 | 7 |
| moyen | 1 | 1 | 0 | 1 | 0 |
| confirmé | 0 | 0 | 0 | 0 | 0 |

## Détail des jours 2 à 15

Servis : estimation du modèle (✗ = objectif manqué). Argent : fin de journée, après les achats du soir.

### débutant

| Jour | Objectif | Servis sans bonus | Servis avec bonus | Flow | Quêtes | Argent sans → avec | Équipement (avec bonus) |
|---|---|---|---|---|---|---|---|
| 2 | 6 | 5 ✗ | 5 ✗ | 0 € | 0 € | 87 → 87 € | tables 0, plaque 2, mains 2, équipe 0 |
| 3 | 7 | 8 | 8 | 0 € | 0 € | 66 → 66 € | tables 0, plaque 3, mains 2, équipe 1 |
| 4 | 8 | 8 | 8 | 0 € | 0 € | 135 → 135 € | tables 1, plaque 3, mains 2, équipe 1 |
| 5 | 9 | 8 ✗ | 8 ✗ | 0 € | 0 € | 111 → 111 € | tables 1, plaque 3, mains 2, équipe 1 |
| 6 | 10 | 8 ✗ | 9 ✗ | 0 € | 0 € | 75 → 101 € | tables 1, plaque 3, mains 2, équipe 1 |
| 7 | 11 | 9 ✗ | 9 ✗ | 0 € | 35 € | 177 → 88 € | tables 1, plaque 3, mains 2, équipe 1 |
| 8 | 12 | 10 ✗ | 11 ✗ | 0 € | 0 € | 121 → 48 € | tables 1, plaque 3, mains 2, équipe 2 |
| 9 | 13 | 11 ✗ | 11 ✗ | 0 € | 0 € | 61 → 148 € | tables 1, plaque 3, mains 2, équipe 2 |
| 10 | 14 | 13 ✗ | 13 ✗ | 2 € | 0 € | 33 → 122 € | tables 1, plaque 3, mains 3, équipe 2 |
| 11 | 15 | 14 ✗ | 15 | 2 € | 0 € | 186 → 203 € | tables 2, plaque 3, mains 3, équipe 2 |
| 12 | 16 | 15 ✗ | 16 | 0 € | 0 € | 263 → 87 € | tables 2, plaque 3, mains 3, équipe 2 |
| 13 | 17 | 16 ✗ | 18 | 2 € | 40 € | 204 → 225 € | tables 2, plaque 3, mains 3, équipe 3 |
| 14 | 18 | 17 ✗ | 18 | 8 € | 0 € | 275 → 192 € | tables 3, plaque 3, mains 3, équipe 3 |
| 15 | 19 | 18 ✗ | 20 | 0 € | 0 € | 125 → 18 € | tables 3, plaque 3, mains 3, équipe 3 |

### moyen

| Jour | Objectif | Servis sans bonus | Servis avec bonus | Flow | Quêtes | Argent sans → avec | Équipement (avec bonus) |
|---|---|---|---|---|---|---|---|
| 2 | 6 | 6 | 6 | 2 € | 0 € | 125 → 127 € | tables 0, plaque 2, mains 2, équipe 0 |
| 3 | 7 | 9 | 9 | 4 € | 0 € | 126 → 132 € | tables 0, plaque 3, mains 2, équipe 1 |
| 4 | 8 | 10 | 10 | 0 € | 0 € | 129 → 135 € | tables 1, plaque 3, mains 2, équipe 1 |
| 5 | 9 | 9 | 9 | 4 € | 35 € | 129 → 44 € | tables 1, plaque 3, mains 2, équipe 1 |
| 6 | 10 | 10 | 10 | 4 € | 0 € | 137 → 36 € | tables 1, plaque 3, mains 2, équipe 1 |
| 7 | 11 | 10 ✗ | 11 | 10 € | 0 € | 96 → 181 € | tables 1, plaque 3, mains 2, équipe 1 |
| 8 | 12 | 12 | 12 | 6 € | 0 € | 62 → 153 € | tables 1, plaque 3, mains 2, équipe 2 |
| 9 | 13 | 14 | 15 | 18 € | 0 € | 60 → 195 € | tables 1, plaque 3, mains 3, équipe 2 |
| 10 | 14 | 16 | 17 | 6 € | 0 € | 260 → 106 € | tables 2, plaque 3, mains 3, équipe 2 |
| 11 | 15 | 16 | 17 | 0 € | 0 € | 245 → 168 € | tables 2, plaque 3, mains 3, équipe 2 |
| 12 | 16 | 17 | 18 | 2 € | 0 € | 107 → 281 € | tables 3, plaque 3, mains 3, équipe 2 |
| 13 | 17 | 19 | 20 | 8 € | 40 € | 233 → 43 € | tables 3, plaque 3, mains 3, équipe 3 |
| 14 | 18 | 20 | 24 | 14 € | 0 € | 229 → 177 € | tables 3, plaque 4, mains 3, équipe 3 |
| 15 | 19 | 25 | 26 | 32 € | 0 € | 65 → 293 € | tables 3, plaque 4, mains 3, équipe 3 |

### confirmé

| Jour | Objectif | Servis sans bonus | Servis avec bonus | Flow | Quêtes | Argent sans → avec | Équipement (avec bonus) |
|---|---|---|---|---|---|---|---|
| 2 | 6 | 8 | 8 | 8 € | 0 € | 204 → 218 € | tables 0, plaque 2, mains 2, équipe 0 |
| 3 | 7 | 13 | 13 | 6 € | 0 € | 183 → 203 € | tables 0, plaque 3, mains 2, équipe 1 |
| 4 | 8 | 13 | 14 | 16 € | 35 € | 134 → 98 € | tables 1, plaque 3, mains 2, équipe 1 |
| 5 | 9 | 13 | 14 | 18 € | 0 € | 75 → 62 € | tables 1, plaque 3, mains 2, équipe 1 |
| 6 | 10 | 13 | 14 | 20 € | 0 € | 116 → 130 € | tables 1, plaque 3, mains 2, équipe 1 |
| 7 | 11 | 14 | 17 | 10 € | 0 € | 141 → 34 € | tables 2, plaque 3, mains 3, équipe 1 |
| 8 | 12 | 19 | 19 | 22 € | 0 € | 239 → 214 € | tables 2, plaque 3, mains 3, équipe 2 |
| 9 | 13 | 20 | 20 | 32 € | 0 € | 52 → 279 € | tables 2, plaque 3, mains 3, équipe 2 |
| 10 | 14 | 21 | 22 | 30 € | 0 € | 195 → 259 € | tables 2, plaque 3, mains 3, équipe 2 |
| 11 | 15 | 23 | 23 | 32 € | 0 € | 271 → 227 € | tables 2, plaque 4, mains 3, équipe 2 |
| 12 | 16 | 24 | 24 | 20 € | 0 € | 134 → 146 € | tables 3, plaque 4, mains 3, équipe 2 |
| 13 | 17 | 25 | 26 | 34 € | 40 € | 400 → 251 € | tables 3, plaque 4, mains 3, équipe 3 |
| 14 | 18 | 27 | 27 | 28 € | 0 € | 6 → 259 € | tables 3, plaque 4, mains 3, équipe 3 |
| 15 | 19 | 29 | 29 | 38 € | 0 € | 24 → 261 € | tables 3, plaque 4, mains 4, équipe 3 |

## Mode infini (jours 31–45, tout acheté, équipe niveau 3, maîtrise et cave)

Jours manqués : 0 sur 15 (objectifs 34 → 45, servis 51 → 59).

## Économie de la ville (sans bonus, pour rester comparable aux rapports précédents)

- **catalogue** : prix fixes ; **pire prix** : chaque achat au plafond du prix du jour ; **ville** : vrais devis (prix du jour, ruptures, fermetures, livraison le lendemain), 20 graines de partie.

| Joueur | Achats | Jours manqués (30) | Indispensables complets | Améliorations | Argent J30 |
|---|---|---|---|---|---|
| débutant | catalogue | 12 | J12 | 29 | 1623 € |
| débutant | pire prix | 14 | J13 | 27 | 1873 € |
| débutant | ville (20 graines) | 9–13 | J11–13 | 29 | 100–2489 € |
| moyen | catalogue | 1 | J11 | 29 | 5216 € |
| moyen | pire prix | 2 | J12 | 29 | 1443 € |
| moyen | ville (20 graines) | 0–2 | J10–12 | 29 | 4055–6430 € |
| confirmé | catalogue | 0 | J9 | 29 | 11238 € |
| confirmé | pire prix | 0 | J10 | 29 | 8215 € |
| confirmé | ville (20 graines) | 0 | J8–10 | 29 | 10301–11661 € |
