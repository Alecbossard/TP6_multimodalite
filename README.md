# TP6 — Multimodalité en sortie

Mini-moteur de fission multimodale en HTML, CSS et JavaScript, réalisé d’après les
[consignes du TP](https://github.com/truillet/upssitech/blob/master/SRI/5A/IHM/TP/lab6_multimodalite.md).

## Lancer le projet

Ouvrir `index.html` dans Edge ou Chrome sur ordinateur, avec le son activé.
Aucune installation, compilation ou serveur n’est nécessaire.
La synthèse utilise l’API vocale du navigateur et les voix disponibles sur la machine.
Une voix française locale est sélectionnée en priorité ; les voix « Online » nécessitent Internet.

Le document **Toulouse** est chargé au démarrage. Son texte vient de
[l’exemple fourni](https://github.com/truillet/upssitech/blob/master/SRI/5A/IHM/TP/Code/Toulouse.html)
et se trouve dans le `template` de `index.html`.
Le bouton de fichier permet de lire un autre document HTML encodé en UTF-8.

1. Choisir le mode et la voix.
2. Cliquer sur **Lecture**.
3. **Pause** suspend la voix ; **Reprendre** poursuit le même énoncé.
4. **Retour au début** arrête la lecture et revient au premier segment.

Changer de document, de mode ou de voix arrête également la lecture et revient au début.
À la fin, **Lecture** permet de relire le document. Les commandes sont accessibles au clavier
avec Tab puis Entrée ou Espace.

## Modes de restitution

| Mode | Synthèse vocale | Plage braille |
| --- | --- | --- |
| Concurrent | Attributs, puis texte | Mêmes attributs pendant tout l’énoncé |
| Synergique — attributs énoncés | Attributs, puis texte | Vide |
| Synergique — prosodie | Texte avec débit, hauteur et volume adaptés | Vide |
| Synergique — braille | Texte seul | Attributs du segment pendant l’énoncé |

Par exemple, un titre de niveau 1 devient « titre de niveau 1 : Toulouse, Ville Rose »
en mode concurrent ou oral. En mode concurrent, le titre est aussi indiqué en braille.
En mode synergique braille, la voix dit seulement « Toulouse, Ville Rose ».
Le texte courant est annoncé comme « texte normal » dans les modes qui énoncent les attributs.

### Prosodie

Les paramètres de base sont : débit `1`, hauteur `1`, volume `0.8`.

| Attribut | Modification |
| --- | --- |
| Titre de niveau n | Débit × `0.85`, hauteur + `(7 − n) × 0.04` |
| Gras | Débit × `0.8`, volume `1` |
| Italique | Hauteur + `0.15` |
| Souligné | Débit × `0.9` |
| Élément de liste | Débit × `0.95` |

Les effets se cumulent pour les attributs imbriqués. Les paramètres de base sont rétablis
pour le texte normal. Le rendu précis dépend de la voix choisie.

### Convention de la plage braille

La plage comporte dix cellules braille simulées à l’écran. Elle affiche seulement les attributs,
jamais le contenu du texte. Il s’agit d’un codage pédagogique propre au TP, pas d’une
transcription intégrale selon les règles du braille français.

| Cellule | Indication |
| --- | --- |
| 1 à 3 | `⠞⠼` puis chiffre braille de 1 à 6 : titre et niveau |
| 4 | `⠛` : g, gras |
| 5 | `⠊` : i, italique |
| 6 | `⠎` : s, souligné |
| 7 | `⠇` : l, élément de liste |
| 8 à 10 | Libres |

Une cellule vide indique l’absence de l’attribut. Les indicateurs changent à l’événement
`start` de chaque énoncé vocal. Ils restent affichés pendant la pause, puis sont effacés
au retour au début, en fin de lecture et en cas d’erreur vocale.

## Fonctionnement du moteur

`moteur.js` analyse le HTML avec `DOMParser`. Il produit une suite de segments composés
du texte, des attributs actifs et d’un repère de bloc. Les attributs des balises imbriquées
sont transmis aux enfants. Les titres `h1` à `h6`, `b`/`strong`, `i`/`em`, `u` et `li`
sont reconnus, ainsi que les styles en ligne `font-weight`, `font-style` et le soulignement
de `text-decoration`. Les feuilles CSS et classes externes ne sont pas interprétées.
Les scripts, métadonnées et éléments explicitement masqués sont ignorés.

La fonction `plan` répartit les informations entre la voix et le braille selon le mode.
La classe `Reader` gère l’enchaînement des énoncés et les commandes de lecture.
Les segments longs sont découpés en énoncés de 220 caractères maximum.
Un identifiant de lecture permet d’ignorer les événements tardifs d’un énoncé annulé.

`app.js` relie le moteur aux contrôles et construit l’aperçu avec des éléments texte,
sans exécuter le HTML importé. `style.css` contient la présentation.
La voix du navigateur remplace ici ppilot5 et la plage à l’écran remplace l’agent braille :
le langage et les outils étant libres dans l’énoncé, Ivy n’est pas nécessaire à cette version.

## Lien avec CARE

En mode concurrent, l’attribut a la même signification sur les deux médias : c’est
l’**équivalence d’effet** étudiée dans le TP. La redondance entre voix et braille concerne
uniquement les attributs ; le texte n’est transmis que par la voix.

En mode synergique braille, les deux sorties se complètent : la voix fournit le contenu,
la plage fournit sa structure typographique. La variante orale rassemble ces informations
dans un énoncé, au prix d’une lecture plus longue et d’une mémorisation des attributs.
La prosodie évite les annonces mais demande d’apprendre les variations associées aux styles.

L’**équivalence fonctionnelle** concerne la précision, la facilité d’usage et le coût cognitif
des représentations. L’**équivalence d’usage** concerne l’usage entre utilisateurs.
Le fonctionnement technique peut être testé ici ; ces deux dernières propriétés demanderaient
une évaluation avec des utilisateurs. Une simulation visuelle du braille ne remplace pas
une plage tactile pour un utilisateur non-voyant.

## Vérification

Ouvrir `tests/tests.html` dans le navigateur : les 30 tests doivent réussir.
Ils vérifient l’analyse du HTML, les attributs imbriqués, les quatre répartitions de sortie,
les paramètres prosodiques, la pause/reprise, le retour au début, la fin de lecture,
les changements de document et de mode, les événements tardifs et les erreurs vocales.
La synthèse y est simulée pour piloter les événements de manière reproductible.

Vérifié le 4 novembre 2026 sous Edge 156 sur Windows : 30 tests réussis et lecture
complète de Toulouse dans les quatre modes avec la voix locale Microsoft Hortense
(120 segments démarrés et terminés dans l’ordre, sorties vocales et braille contrôlées).
Pause/reprise, retour au début, changements de mode et de voix, import pendant une
lecture, fichier vide et ouverture d’une seconde fenêtre ont également été testés.

Pour tester les sorties réelles, ouvrir `index.html` et lire Toulouse dans chaque mode.
Vérifier en particulier que le gras ralentit et renforce la voix en mode prosodique,
que les titres indiquent leur niveau sur la plage, et que celle-ci redevient vide pour
le texte normal. Essayer aussi pause/reprise et retour au début pendant une phrase.
