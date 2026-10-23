import type { PostTranslation } from "../../types";

export const post: PostTranslation = {
  slug: "ai-face-models-skincare-privacy",
  title: "Pas besoin de selfie : pourquoi les modèles de visage IA rendent les apps de soin plus respectueuses de la vie privée",
  seoTitle: "Sans selfie : modèles de visage IA et vie privée",
  description:
    "Votre visage est une donnée biométrique. Pourquoi Neem prévisualise les résultats sur des modèles de visage IA réalistes plutôt que sur votre selfie, et ce qu’il faut vérifier dans toute app beauté.",
  tags: ["vie privée", "modèles de visage IA", "données biométriques", "apps de soin", "Neem"],
  coverAlt: "Modèle de visage IA à la peau mate portant un foulard beige clair",
  takeaways: [
    "Une photo nette de votre visage peut vous identifier, et dans de nombreux pays les données faciales utilisées pour l’identification sont des données biométriques sensibles.",
    "Pour un aperçu de soin, l’effet du produit compte plus que votre visage exact : un modèle de visage IA réaliste avec une carnation proche fonctionne tout aussi bien.",
    "Neem ne demande jamais de photo de vous : vous décrivez votre peau avec des mots et choisissez l’un des 18 modèles de visage IA, des peaux claires aux peaux foncées.",
    "Avant d’envoyer un selfie à une app beauté, vérifiez dans sa politique de confidentialité le stockage, la durée de conservation, l’entraînement des modèles et le partage.",
  ],
  faq: [
    {
      q: "Les visages de Neem sont-ils de vraies personnes ?",
      a: "Non. Ce sont des modèles de visage générés par IA pour l’app. Ils représentent une variété de carnations, d’âges et de traits, mais aucun n’est la photo d’une personne réelle.",
    },
    {
      q: "Une simulation sur un modèle est-elle moins utile qu’une simulation sur mon selfie ?",
      a: "Pour des décisions cosmétiques, non. Le rôle de la simulation est de montrer ce qu’un produit pourrait faire pour des préoccupations comme les taches, la texture ou la brillance. Choisir un modèle proche de votre carnation et décrire précisément votre peau vous l’apporte, sans le bruit de l’éclairage et de l’appareil photo d’un selfie.",
    },
    {
      q: "Puis-je supprimer mes données de Neem ?",
      a: "Oui. Vous pouvez supprimer votre compte et vos données depuis l’app. Consultez la Politique de confidentialité de ce site pour savoir ce qui est stocké et pendant combien de temps.",
    },
  ],
  body: `
La plupart d’entre nous hésiteraient à confier à un inconnu une photo haute définition de leur visage, accompagnée de leurs préoccupations de peau, de leur âge et de leur adresse e-mail. C’est pourtant ce que beaucoup d’apps d’analyse de peau demandent dès leur premier écran.

En concevant Neem, nous sommes partis d’une question simple : *un aperçu de soin a-t-il vraiment besoin de votre visage ?* La réponse s’est révélée être non. Cet article explique pourquoi, et ce que cela signifie pour votre vie privée.

## Votre visage n’est pas une photo comme les autres

Une photo nette, de face, est exactement ce que les systèmes de reconnaissance faciale sont conçus pour identifier. C’est pourquoi les lois sur la vie privée traitent les données faciales avec précaution. Selon le RGPD européen, les données biométriques utilisées pour identifier une personne de façon unique font partie des « catégories particulières » bénéficiant d’une protection renforcée. Plusieurs États américains, comme l’Illinois avec son Biometric Information Privacy Act, ont des règles spécifiques sur la géométrie du visage. D’autres pays suivent.

Au-delà du droit, toute photo conservée présente des risques concrets :

- **Les fuites.** Toute base de données peut fuiter. Un mot de passe divulgué peut être changé ; un visage divulgué, non.
- **Les usages secondaires.** Des photos envoyées dans un but peuvent finir par entraîner des modèles ou être partagées avec des partenaires si les conditions le permettent.
- **La conservation.** « Nous pouvons conserver vos données aussi longtemps que nécessaire » peut vouloir dire des années.

Rien de tout cela ne signifie que toute app avec un appareil photo est dangereuse. Cela signifie que la photo la plus sûre est celle qui n’est jamais prise.

## Ce dont un aperçu de soin a vraiment besoin

Pensez à ce que vous attendez d’une simulation : voir si un produit pourrait atténuer les taches, calmer les rougeurs, affiner la texture ou réduire la brillance, et dans quelle mesure en 90 jours.

Cette question porte sur le **produit** et sur vos **préoccupations**, pas sur la forme exacte de votre nez. L’aperçu a besoin de :

1. Un visage réaliste, avec une carnation et des traits assez proches des vôtres pour que vous vous y reconnaissiez.
2. Une description précise de vos préoccupations et de votre type de peau.
3. Les ingrédients et les allégations du produit.

Un selfie ajoute en réalité du bruit : l’éclairage de la salle de bains, les filtres embellissants du téléphone, l’angle, le maquillage de la veille. Un modèle de visage constant et bien éclairé supprime ces variables : la seule chose qui change entre le jour 0 et le jour 90 est l’effet simulé.

::compare

## Comment fonctionnent les modèles de visage IA de Neem

Neem propose 18 modèles de visage réalistes générés par IA, femmes et hommes, des peaux claires aux peaux foncées, d’âges et de traits différents. Vous choisissez celui dans lequel vous vous reconnaissez le plus.

![Modèle de visage IA à la peau claire et aux cheveux auburn ondulés](neem/face-models/women-v1-05.png)
![Modèle de visage IA à la peau foncée et aux cheveux courts](neem/face-models/men-v1-02.png)
![Modèle de visage IA à la peau claire légèrement olivâtre et aux cheveux bruns ondulés](neem/face-models/men-v1-05.png "Les modèles de visage de Neem sont générés par IA. Aucun n’est une personne réelle.")

Vous décrivez ensuite votre peau avec vos mots, ou à l’aide de suggestions comme « Taches brunes », « Pores dilatés » ou « Rougeurs ». L’IA de Neem en fait un profil de peau rédigé dans votre langue (anglais, français ou arabe). Quand vous scannez un produit, la simulation applique les changements plausibles au modèle choisi, uniquement pour les préoccupations que le produit cible.

> [!tip] Choisir un modèle : choisissez un modèle dont la carnation est proche de la vôtre. Le sous-ton et l’intensité comptent plus que les cheveux ou la forme du visage, car la pigmentation et les rougeurs ne se voient pas de la même façon selon la carnation.

## La vie privée dès la conception, pas seulement dans la politique

Il y a une différence entre promettre de protéger des données et ne pas les collecter du tout. L’approche de Neem :

- **Aucune photo de vous**, jamais. Les photos de produits que vous scannez montrent l’emballage, pas votre visage.
- **Aucun SDK publicitaire, aucune vente de données.**
- **Supprimez tout** depuis l’app quand vous le souhaitez.
- **Votre Rapport de soin est créé sur votre téléphone**, et Neem n’en garde pas de copie.

Les détails figurent dans notre [Politique de confidentialité](/privacy), écrite pour être lisible.

## Une liste de vérification pour toute app beauté ou de soin

Que vous utilisiez Neem ou une autre app, ces cinq questions prennent deux minutes et en valent la peine :

1. **A-t-elle besoin de mon visage ?** Si oui, pourquoi ? Existe-t-il une option sans photo ?
2. **Où les photos sont-elles stockées, et combien de temps ?** Cherchez une durée de conservation précise.
3. **Les photos servent-elles à entraîner des modèles d’IA ?** Est-ce sur option ou par défaut ?
4. **Sont-elles partagées avec des tiers ?** Y compris les « partenaires » et « affiliés ».
5. **Puis-je supprimer mes données, et la suppression est-elle réelle ?**

Si les réponses sont floues, partez du principe de l’interprétation la plus large.

## En résumé

Un aperçu de soin doit vous aider à décider quoi mettre sur votre peau, pas vous faire perdre le contrôle de votre propre visage. Les modèles de visage IA réalistes le permettent : le même aperçu utile, sans rien de votre identité à stocker, à divulguer ou à réutiliser. Pour voir comment fonctionne le reste du processus, lisez [comment fonctionne la simulation de soins par IA](/blog/ai-skincare-simulation).
`,
};
