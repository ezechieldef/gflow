/** Documentation du JSON de storyboard, destinée à être copiée telle quelle dans le prompt d'un agent IA. */
const EXAMPLE = `[
  {
    "step": 1,
    "name": "Ouverture",
    "ingredients": ["P@Sandrine"],
    "prompt": "Plan large d'une rue pluvieuse la nuit. Sandrine avance lentement vers la caméra, lumière des néons.",
    "duration": 8
  },
  {
    "step": 2,
    "name": "Gros plan",
    "ingredients": ["P@Sandrine", "V@1"],
    "prompt": "Dans la continuité de la vidéo issue de l'étape 1, gros plan sur le visage de Sandrine qui sourit.",
    "duration": 6
  }
]`

export const STORYBOARD_EXAMPLE = EXAMPLE

export function storyboardDoc(characterNames: string[] = []): string {
  const characters = characterNames.length
    ? `Personnages disponibles dans ce projet (à écrire exactement ainsi après \`P@\`) : ${characterNames.map(n => `« ${n} »`).join(', ')}.`
    : 'Ce projet n’a pas encore de personnage : n’utilisez pas de jeton `P@` tant que l’utilisateur ne vous a pas donné de noms.'
  return `# Générer un storyboard Atelier au format JSON

Atelier est une app qui génère des **vidéos** (une par étape) via Gemini. Un storyboard est une suite ordonnée d'étapes ; chaque étape produit une vidéo à partir d'un prompt et d'ingrédients (personnages, vidéos des étapes précédentes, médias). Votre tâche : produire **uniquement** un JSON valide (un tableau), sans texte autour, que l'utilisateur collera dans « Importer JSON ».

## Format

Un tableau d'objets, un objet par étape :

| Champ | Type | Obligatoire | Règle |
|---|---|---|---|
| \`step\` | entier ≥ 1 | oui | Numéro de l'étape, unique. Les étapes sont triées par ce numéro puis renumérotées 1, 2, 3… |
| \`name\` | texte | non | Titre court de l'étape. Défaut : « Étape N ». |
| \`prompt\` | texte | oui | Description de la vidéo à générer (voir « Écrire le prompt »). Peut être vide **seulement** s'il y a au moins un ingrédient. |
| \`ingredients\` | tableau de jetons | non | 10 maximum (voir « Ingrédients »). |
| \`duration\` | entier > 0 (secondes) | non | Durée demandée. Valeurs usuelles : 4, 6 ou 8. Sans ce champ, Gemini choisit. |

Tout autre champ est **refusé** (pas de \`ratio\`, \`id\`, \`title\`, \`description\`…). Le format d'image (16:9 ou 9:16) se règle dans l'app, pas dans le JSON.

## Ingrédients : jetons texte

| Jeton | Désigne | Exemple |
|---|---|---|
| \`P@Nom\` | Un personnage du projet, par son nom (casse et espaces ignorés). Ses images (portrait, corps), ses infos et sa voix sont jointes automatiquement. | \`P@Sandrine\` ou \`P@{Sandrine Martin}\` |
| \`V@N\` | La **vidéo retenue** de l'étape N. N doit être **strictement inférieur** au numéro de l'étape courante et exister. | \`V@1\` |
| \`IM@id\` | Une image du projet, par son identifiant. | \`IM@3f2a…\` |
| \`VM@id\` | Une vidéo du projet (hors étapes), par son identifiant. | \`VM@9c1b…\` |

${characters}
N'inventez jamais d'identifiant \`IM@\` / \`VM@\` : ils n'existent que dans l'app. Sans identifiant fourni par l'utilisateur, n'en mettez pas.

Une référence introuvable n'empêche pas l'import : l'ingrédient est créé « à compléter » et l'utilisateur le règle ensuite. Une erreur de **format** (jeton inconnu, \`V@\` vers une étape suivante ou absente, plus de 10 ingrédients, champ inconnu, numéro en double) bloque l'import.

## Enchaîner les étapes (continuité)

\`V@N\` fournit à Gemini la vidéo retenue de l'étape N comme référence : c'est ainsi qu'on garde le même décor, la même lumière ou le même mouvement d'une étape à l'autre. L'étape N doit avoir été générée et sa prise retenue avant de lancer l'étape qui la référence ; les étapes se génèrent donc dans l'ordre. Si une étape est indépendante, ne mettez pas de \`V@\`.

## Écrire le prompt

- Écrivez en français, en décrivant l'image et le mouvement : cadrage, action, décor, lumière, ambiance.
- **N'écrivez pas** le format ni la durée dans le prompt : Atelier ajoute lui-même « Génère une vidéo 16:9 » et « Durée souhaitée : N secondes » à partir de la configuration et de \`duration\`.
- **Ne recopiez pas** la description ni la voix d'un personnage : elles sont injectées automatiquement avec \`P@\`.
- Atelier numérote les fichiers joints (« Image 1 : Sandrine (portrait). Vidéo 2 : sortie de l'étape 1 « Ouverture » ») dans l'ordre des ingrédients ; un personnage peut joindre deux images (portrait et corps). Référez-vous donc aux ingrédients **par leur nom** (« Sandrine », « la vidéo issue de l'étape 1 »), pas par un numéro d'image.
- Une étape accepte au plus 10 fichiers joints au total.
- Une étape = un plan cohérent d'environ 4 à 8 secondes. Découpez une scène longue en plusieurs étapes.

## Exemple valide

\`\`\`json
${EXAMPLE}
\`\`\`

## Avant de répondre

1. Le résultat est un tableau JSON valide, sans commentaire ni texte autour.
2. \`step\` : entiers uniques ; chaque \`V@N\` vise une étape strictement précédente.
3. Chaque étape a un \`prompt\` non vide (ou au moins un ingrédient).
4. Aucun champ hors \`step\`, \`name\`, \`prompt\`, \`ingredients\`, \`duration\`.
`
}
