# CHARACTER BIBLE — Pixel Bistro

> Dépend de `GAME_DESIGN_BIBLE.md` et `STORY_BIBLE.md`. Les identifiants (`id`) sont ceux utilisés dans `src/data/`.
> Règles : personne ne meurt ; pas de romance au cœur du récit (amitiés profondes) ; aucune romance possible avec un personnage mineur (Théo, Hugo). Chaque personnage a une **couleur signature** et une **silhouette** lisibles en pixel 3D.

Paliers de relation : 0 Inconnu · 15 Connaissance · 35 Habitué · 60 Ami · 85 Proche.

---

## 1. Protagoniste — `player`
- **Personnalisation** : prénom (défaut « Camille »), pronoms il/elle/iel (accords dans les dialogues FR), teint, coiffure, couleur de cheveux, tablier (couleur), accessoire (lunettes, foulard, casquette, aucun). Visible dans le miroir du restaurant, sur les photos d'événements et dans les épilogues.
- **Passé** : 27 ans, commis·e dans une brasserie lyonnaise, épuisé·e par un métier où l'on ne voit jamais les clients. Élevé·e par Claire, sans connaître son grand-père (« ton grand-père est loin, et c'est mieux comme ça »).
- **Voix** : le joueur choisit les répliques ; trois tons récurrents dans les choix (chaleureux, curieux, pince-sans-rire), jamais méchant gratuitement.
- **Arc** : de « je vends dans un mois » à « c'est chez moi ».

## 2. Famille

### Lucien Ferrand — `lucien` (absent jusqu'au j.30)
- 74 ans, ancien chef du Comptoir (1972–2026). Grand, voûté, moustache blanche, gilet vert bouteille (couleur signature : **vert bouteille**).
- **Voix** : présent par ses lettres, son carnet, ses annotations. Phrases courtes, formules de cuisine (« Mange chaud, pense lentement »).
- **Histoire** : a tenu le Comptoir après ses parents, cofondateur du Pacte, a voté contre Gérard en 1994, a perdu Claire la même année. Têtu, généreux, incapable de demander pardon en face.
- **Goûts** : soupe à l'oignon, tarte des Saules, mots croisés.
- **Arc** : se rachète à distance par le jeu de piste ; revient au j.30. Selon `call_tone` et la relation avec Claire, il revient seul ou avec elle.

### Claire Ferrand — `claire` (téléphone)
- 51 ans, mère du protagoniste, infirmière à Lyon. Couleur : **bleu ciel** (sa photo de profil).
- **Voix** : directe, drôle, pudique sur son père.
- **Arc** : appels jours 1, 6, 15, 20, 25, 29. Elle découvre la vérité en même temps que toi au j.15 et doit choisir de revoir Lucien. Épilogue selon `call_tone` et le nombre d'appels pris (4 sur 6 au moins pour qu'elle vienne au j.30).

## 3. Personnages principaux de Vernelle

### Nora Benali — `nora` · boulangère
- 29 ans. Cheveux bouclés attachés par un crayon, tablier moutarde, farine sur les avant-bras (couleur : **moutarde**).
- **Personnalité** : solaire, bavarde, impatiente, rit fort. Cache une grande fatigue.
- **Voix** : tutoie tout de suite, surnomme les gens, phrases qui rebondissent.
- **Histoire** : petite-fille d'Antoine Benali (signataire du Pacte). A repris la boulangerie familiale à 24 ans ; travaille de 4 h à 13 h ; dettes du four.
- **Goûts** : musique des années 80, randonnée, déteste le céleri. **Plat favori** : croque-monsieur avec son pain. **Cadeaux aimés** : confiture maison, fleurs des champs ; détestés : céleri.
- **Habitudes** : boulangerie le matin, terrasse du Comptoir à 15 h, bord du lac le dimanche.
- **Relations** : meilleure amie de Jade ; protectrice de Théo ; méfiante envers Adrien ; adore Rose.
- **Objectif** : savoir si elle reprend vraiment la boulangerie ou si elle part.
- **Arc** (*Le four d'Antoine*, j.2–28) : Habitué → recette du pain de campagne ; Ami → elle t'avoue vouloir vendre ; quête de réparation du vieux four à bois de la minoterie (j.16+) ; Proche → elle reste et ouvre un coin café. **Héritière** (part Benali) si Ami.

### Rose Dumas — `rose` · institutrice retraitée, mémoire de la ville
- 82 ans. Petite, cheveux blancs courts, cardigan prune, canne en bois sculpté (couleur : **prune**).
- **Personnalité** : malicieuse, précise, garde des secrets par loyauté.
- **Voix** : vouvoie puis tutoie au palier Ami ; références littéraires ; pointes d'humour sec.
- **Histoire** : veuve d'Henri Dumas (trésorier du Pacte) ; a enseigné à Claire, Adrien et Nora. A reconnu le protagoniste dès le j.2.
- **Goûts** : thé fumé, mots fléchés en compétition avec Lucien, poésie. **Plat favori** : soupe du jour. **Cadeaux** : livres anciens, miel ; déteste les choses trop sucrées.
- **Habitudes** : banc de la place de l'Église le matin, bibliothèque l'après-midi, Comptoir le jeudi midi.
- **Relations** : marraine officieuse de Théo ; respecte Sylvie ; triste pour Adrien ; vieille complicité avec Lucien.
- **Objectif** : transmettre la mémoire d'Henri avant qu'elle ne s'efface.
- **Arc** (*Les carnets d'Henri*, j.11–26) : anniversaire (j.11), archives (j.12), refus (j.17), aveu sur 1994 (j.24), boîte de l'école (j.26). **Héritière** (part Dumas) si Habitué.

### Théo Martin — `theo` · lycéen photographe (17 ans)
- Grand, maigre, casque audio autour du cou, vieil appareil argentique, sweat orange (couleur : **orange brûlé**).
- **Personnalité** : timide, passionné, curieux, très drôle par écrit.
- **Voix** : phrases courtes à l'oral, longs messages enthousiastes sur le téléphone.
- **Histoire** : vit avec sa mère, caissière à la zone commerciale. Anime le groupe « Vernelle d'hier et d'aujourd'hui ».
- **Plat favori** : burger maison. **Cadeaux** : pellicule photo, vieilles cartes postales.
- **Habitudes** : quai, minoterie (interdite, il y va quand même), mairie (stage, actes IV–V).
- **Relations** : idolâtre Nora, élève préféré de Rose, admire Adrien au début (« il a réussi, lui »).
- **Objectif** : choisir entre l'école de photographie à Lyon et l'école hôtelière (sa mère le pousse).
- **Arc** (*L'album*, j.5–20 ; *Développer*, j.21–28) : retrouve photos anciennes, mène à R2 et R5 ; le joueur peut le soutenir pour sa candidature (exposition au marché nocturne). **Héritier** (part de son arrière-grand-mère Odile Martin, signée par sa mère) si sa candidature a été soutenue.

### Malik Diallo — `malik` · maraîcher
- 42 ans. Carrure solide, casquette verte délavée, bottes de caoutchouc, sourire lent (couleur : **vert pomme**).
- **Personnalité** : calme, honnête, fier, blessé facilement par l'indifférence.
- **Voix** : peu de mots, beaucoup de proverbes de son père (du Sénégal) et de sa mère (de Haute-Savoie).
- **Histoire** : a repris une ferme à 3 km ; a perdu son principal client quand la cantine est passée au grossiste.
- **Plat favori** : soupe de légumes du jardin, ratatouille. **Cadeaux** : graines rares, outils.
- **Habitudes** : marché couvert mar./sam., ferme le reste du temps.
- **Relations** : ami de Bastien ; vieille rancune contre le grossiste Vasseur.
- **Objectif** : convertir la ferme en bio et vivre de ses ventes locales.
- **Arc** (*Le panier de Malik*, j.2–23) : fidélité de fournisseur, quête des semences anciennes (souterrains), cantine de l'école (j.23). Si `d1_supplier = vasseur`, il devient froid mais revient si la quête *Panier* est faite. **Héritier** (rachat de la part d'un signataire sans descendant) si Ami ou quête faite.

### Bastien Leroy — `bastien` · garde forestier et pêcheur
- 38 ans. Barbe rousse, polaire kaki, jumelles, chien (Pépite, un vieux braque) (couleur : **kaki**).
- **Personnalité** : drôle, maladroit avec les mots importants, connaît chaque arbre.
- **Voix** : blagues de pêcheur, s'emporte vite, s'excuse mal.
- **Histoire** : poste précaire de l'ONF ; a besoin d'un emploi stable pour garder sa maison.
- **Plat favori** : truite aux amandes. **Cadeaux** : mouches de pêche, café fort.
- **Relations** : ami de Malik, ancien camarade de classe de Nora.
- **Arc** (*Le ponton oublié*, j.14 ; fuite j.19 ; rédemption j.20–28) : a renseigné Adrien. Si `bastien_confront = kind`, il devient un allié et guide l'exploration nocturne. **Héritier** (part de son oncle) si `kind` ou Ami.

### Inès Morand — `ines` · cheffe du Belvédère (rivale)
- 31 ans. Veste de cheffe blanche impeccable, chignon serré, tatouage de brin de thym au poignet (couleur : **blanc et rouge tomate**).
- **Personnalité** : perfectionniste, compétitive, d'une loyauté excessive.
- **Voix** : précise, ironique, devient chaleureuse en parlant de Lucien.
- **Histoire** : apprentie de Lucien 2013–2017 ; a fait ses classes dans un restaurant étoilé ; Adrien a racheté ses dettes d'école et l'a embauchée.
- **Plat favori** : tarte des Saules (la recette de Lucien). **Cadeaux** : couteau japonais, herbes sauvages rares.
- **Relations** : rivale du joueur, sœur de cœur de Yasmine (même promotion), dette envers Adrien.
- **Arc** (*La recette d'Inès*, 3 étapes) : R1 (j.10), concours (j.18, D3), son propre restaurant ou sa place au Belvédère transformé (fin B). Pas d'héritage.

### Adrien Vasseur — `adrien` · antagoniste
- 46 ans. Élégant sans ostentation : veste de lin bleu marine, montre ancienne de son père, voiture électrique. Sourire facile, regard fatigué (couleur : **bleu marine**).
- **Personnalité** : charmeur, sincèrement généreux en public, blessé, convaincu d'avoir raison. Il **croit** que son projet sauvera Vernelle (emplois, tourisme) et il veut aussi, sans se l'avouer, que la ville qui a humilié son père lui doive quelque chose.
- **Voix** : chaleureuse, chiffres et anecdotes, jamais de menace explicite ; ses pressions passent par des services rendus (dettes rachetées, promesses de postes).
- **Méthodes** : grossiste à prix cassés, rachat de dettes, promesse de vente avec la maire, informateur (Bastien), calendrier accéléré si D2 = `public`.
- **Arguments justes** : la ville perd ses habitants, l'école ferme, la coopérative ne faisait plus rien depuis 20 ans.
- **Plat favori** : croûte aux morilles (plat de son enfance au Comptoir, souvenir que Lucien cuisinait pour lui). **Cadeaux** : vieilles photos de l'épicerie Vasseur (très fort effet), vin du Jura.
- **Relations** : nombreuses et ambiguës (Sylvie, Inès, Bastien, Théo l'admire).
- **Arc** : sympathique (actes I–II), inquiétant (III), humain (IV), choix final (V) : quitte Vernelle, rejoint le Pacte, ou construit le Belvédère. **Héritier** (part Gérard Vasseur) uniquement si D5 = `give`.

### Sylvie Carron — `sylvie` · maire
- 58 ans. Tailleur vert sauge, lunettes sur la tête, toujours au téléphone (couleur : **vert sauge**).
- **Personnalité** : énergique, pragmatique, sincèrement attachée à la ville ; a peur d'être la maire qui a fermé l'école.
- **Plat favori** : quiche du jour. **Cadeaux** : fleurs pour la mairie, café.
- **Arc** (*Sauver l'école autrement*, j.20–28) : R3 (promesse de vente), D4, alternative trouvée avec le joueur (cantine solidaire, marché nocturne, subventions). Pas d'héritage ; vote décisif au j.30.

### Maître Paul Aubert — `aubert` · notaire
- 66 ans, nœud papillon, très lent, très exact (couleur : **bordeaux**). Comique de répétition (« Procédons par ordre »). Gardien loyal des volontés de Lucien ; confirme R5 au j.27.

### Gérard Vasseur — `gerard`
- 78 ans, en maison de retraite à Annecy. N'apparaît qu'en photo, en lettre, et dans l'épilogue B (il revient voir le lac).

## 4. Employés

| | Hugo Pereira — `hugo` | Jade Fontaine — `jade` | Yasmine Haddad — `yasmine` | Raymond « Ray » Kessler — `ray` |
|---|---|---|---|---|
| Âge, rôle | 17 ans, commis en stage | 24 ans, serveuse | 30 ans, pâtissière | 67 ans, plongeur puis second |
| Recrutement | j.3 (ou j.4) | j.7 | j.11 | j.17 |
| Look / couleur | baskets blanches, bandana **turquoise** | carré noir, chemise **rose poudré** | toque basse, lunettes rondes, tablier **lilas** | colosse, moustache grise, maillot de corps, tablier **gris ardoise** |
| Personnalité | maladroit, enthousiaste, apprend vite | rapide, musicienne, perd patience avec les clients impolis | méticuleuse, anxieuse, drôle quand elle se détend | bougon, tendre, ancien chef étoilé tombé de haut |
| Compétences (3, de 1 à 5) | découpe, vitesse, plonge | service, mémoire, charme | pâtisserie, précision, créativité | cuisson, organisation, mentorat |
| Spécialité | double la vitesse de découpe | +patience des clients en salle | desserts parfaits automatiques | réduit les brûlures de l'équipe |
| Préférences | poste en cuisine, pause musique | jamais deux services sans pause | calme, pas de rush | horaires du matin |
| Quête personnelle | *Le CAP d'Hugo* : réviser l'examen (mini-jeu mémoire), j.8–24 | *La scène* : concert au marché nocturne j.28 | *Ma propre vitrine* : ouvrir un comptoir à desserts au Comptoir | *Le dernier service* : réconciliation avec son ancien critique |
| Interactions | Jade le taquine ; Ray l'aide | dispute avec Hugo j.22 (service perturbé si non résolue) | complice d'Inès | mentor d'Hugo, connaît Gérard |

Chaque employé a une humeur (fatigue, satisfaction), une progression (niveau 1–5 par compétence, formations payantes et quêtes) et 3 événements personnels au fil de la campagne.

## 5. Habitants secondaires (vie de la ville)
Ils ont un nom, une routine et 2 à 4 répliques évolutives ; certains donnent des petites quêtes.
- **Mme Garnier** (boucherie) : fournisseur viande, râle sur le temps, réagit aux améliorations de la façade.
- **Fernand et Lulu** : deux retraités joueurs de pétanque, commentateurs comiques de chaque événement.
- **Clémence** (fleuriste) : décoration florale, quête *Le jardin de la terrasse*.
- **Dr Okafor** (médecin) : client du soir, livre ses recettes nigérianes, recette rare.
- **Lina et Sam** (couple de jeunes parents) : soutien de l'école, commandes famille.
- **Marcel** (chauffeur de bus) : relie les zones, rumeurs de la vallée.
- **Pierre-Yves Lamarque** (critique gastronomique) : VIP, jury du j.18, revient en après-campagne.
- **Les héritiers lointains** (Mme Roussel, les frères Pignol, Léa Chautard) : convaincus au marché nocturne.

## 6. Les douze signataires du Pacte (1987) et leurs héritiers

| Signataire | Héritier 2026 | Condition de signature (j.26–29) |
|---|---|---|
| Lucien Ferrand | Protagoniste | automatique |
| Henri Dumas | Rose | Rose ≥ Habitué |
| Antoine Benali | Nora | Nora ≥ Ami |
| Gérard Vasseur | Adrien | D5 = `give` |
| Joseph Leroy | Bastien | `bastien_confront = kind` ou Bastien ≥ Ami |
| Marie Garnier | Mme Garnier | façade restaurée ou relation ≥ Habitué |
| Albert Roussel | Mme Roussel | marché nocturne réussi |
| Les Pignol (2 parts) | frères Pignol | marché nocturne réussi + réputation *Ville* ≥ 40 |
| Jeanne Chautard | Léa Chautard | quête *La dernière photo* (Théo) terminée |
| Émile Faure (sans descendant) | part rachetable par Malik | Malik ≥ Ami ou quête *Panier* |
| Odile Martin | Théo (via sa mère) | aide à la candidature de Théo |

12 parts au total (les Pignol en ont deux). Seuils des fins : voir `STORY_BIBLE.md` §6.
