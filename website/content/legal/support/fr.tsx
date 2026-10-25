import Link from "next/link";

import type { LegalDoc, LegalSection } from "@/components/legal/legal-page";
import { localeHref } from "@/lib/i18n";
import { legal } from "@/lib/site";

// Traduction française de en.tsx (mêmes ancres). Les noms des boutons et menus reprennent le texte
// français de l’app (src/i18n/locales/fr.ts).

const href = (path: string) => localeHref("fr", path);
const mail = (address: string) => <a href={`mailto:${address}`}>{address}</a>;

const sections: LegalSection[] = [
  {
    id: "getting-started",
    title: "Premiers pas",
    content: (
      <>
        <h3>Comment fonctionne une simulation ?</h3>
        <p>
          Choisissez un modèle de visage, décrivez votre peau avec vos mots (à l’écrit, ou à la voix avec le micro) ou choisissez des
          préoccupations, puis scannez un produit de soin. Neem lit l’étiquette du produit, montre sa pertinence pour vos préoccupations et
          génère un aperçu de l’aspect que pourrait avoir la peau du modèle aux jours 0, 30, 60 et 90.
        </p>
        <h3>Dois-je envoyer un selfie ?</h3>
        <p>
          Non. Neem ne vous demande jamais de photo de vous. Les simulations s’affichent sur des modèles de visage IA réalistes. Vous pouvez
          changer de modèle à tout moment depuis le menu : <strong>Menu → Votre modèle de visage</strong>.
        </p>
        <h3>Est-ce un avis médical ?</h3>
        <p>
          Non. Les simulations, les profils de peau et les routines sont des aperçus et des conseils générés par l’IA, pas un diagnostic ni un
          traitement. Les résultats réels varient. Pour un problème de peau ou une réaction à un produit, consultez un dermatologue. Avant votre
          première simulation, l’app vous demande de confirmer que vous l’avez compris ; vous ne le voyez qu’une fois.
        </p>
      </>
    ),
  },
  {
    id: "scanning",
    title: "Scanner un produit",
    content: (
      <>
        <h3>Conseils pour un bon scan</h3>
        <ul>
          <li>Photographiez le devant du produit sous une bonne lumière, avec le nom et la marque nets.</li>
          <li>Si Neem le demande, ajoutez une photo de la liste des ingrédients ou de l’étiquette arrière.</li>
          <li>Photographiez le produit seul, sans personnes ni documents dans le cadre.</li>
        </ul>
        <h3>« Nous n’avons pas pu lire cette étiquette »</h3>
        <p>
          Essayez une photo du devant plus nette et mieux éclairée, ajoutez une photo de la liste des ingrédients, ou touchez{" "}
          <strong>Saisir le nom</strong> pour indiquer le produit vous-même.
        </p>
        <h3>« Ce n’est pas un soin de la peau »</h3>
        <p>
          Neem simule les soins du visage, comme les nettoyants, sérums, crèmes hydratantes et écrans solaires. Scanner autre chose n’utilise pas
          votre simulation gratuite.
        </p>
      </>
    ),
  },
  {
    id: "simulations",
    title: "Simulations et historique",
    content: (
      <>
        <h3>Ma simulation ne s’est pas terminée</h3>
        <p>
          Vérifiez votre connexion et touchez <strong>Réessayer</strong>. Les jours déjà générés sont conservés, et seuls les jours manquants
          sont refaits. Votre simulation gratuite n’est utilisée qu’une fois qu’une simulation est terminée.
        </p>
        <h3>Puis-je fermer l’app pendant la préparation ?</h3>
        <p>
          Oui. La simulation continue sur nos serveurs. Rouvrez Neem plus tard pour reprendre là où vous en étiez ; votre simulation terminée
          est aussi enregistrée dans l’<strong>Historique</strong>.
        </p>
        <h3>Où sont mes anciennes simulations ?</h3>
        <p>
          Dans l’onglet <strong>Historique</strong>. Chaque simulation est enregistrée automatiquement dès qu’elle est prête, et vous pouvez la
          rouvrir à tout moment. Chaque carte affiche le jour de son enregistrement, le jour 0 à côté du jour 90, les préoccupations pour
          lesquelles elle a été créée et le produit utilisé. Sur une simulation, touchez <strong>ⓘ</strong> pour voir le produit utilisé.
        </p>
        <h3>Comment comparer deux simulations ?</h3>
        <p>
          Avec Neem Plus, ouvrez une simulation et touchez le bouton de comparaison juste sous <strong>ⓘ</strong>, puis choisissez une autre
          simulation enregistrée. Une simulation faite sur un autre visage porte la mention <strong>Autre visage</strong> : une partie de la
          différence vient alors du visage, pas seulement du produit. En mode <strong>Superposition</strong>, faites glisser la ligne sur le
          visage ; en mode <strong>Côte à côte</strong>, les deux visages sont l’un à côté de l’autre. Faites défiler du jour 0 au jour 90 pour
          faire évoluer les deux à la fois, et touchez <strong>Comparer avec une autre</strong> pour en choisir une différente.
        </p>
        <h3>Qu’est-ce que l’analyse détaillée ?</h3>
        <p>
          Avec Neem Plus, touchez <strong>Analyse détaillée</strong> sous le résumé de la chronologie d’une simulation. Pour chaque
          préoccupation du profil de peau utilisé, vous voyez dans quelle mesure elle s’atténue aux jours 30, 60 et 90, sur quoi cela repose
          dans l’étiquette du produit (un ingrédient, une allégation ou seulement le type de produit), et à quelle vitesse ce type de
          préoccupation réagit en général. Elle explique la simulation ; ce n’est ni une prédiction ni un avis médical.
        </p>
        <h3>Pourquoi les jours 30 et 60 sont-ils verrouillés ?</h3>
        <p>
          La simulation gratuite comprend le jour 0 et le jour 90. Neem Plus débloque la chronologie complète, y compris pour votre simulation
          gratuite.
        </p>
      </>
    ),
  },
  {
    id: "report",
    title: "Rapport de soin (PDF)",
    content: (
      <>
        <h3>Comment obtenir mon Rapport de soin ?</h3>
        <p>
          Avec Neem Plus, ouvrez <strong>Menu → Rapport de soin</strong>, ou touchez <strong>Rapport de soin</strong> en haut de l’onglet{" "}
          <strong>Historique</strong>. Choisissez le <strong>Rapport de soin complet</strong> (tout votre historique) ou un{" "}
          <strong>Rapport de parcours périodique</strong> sur les 7, 30 ou 90 derniers jours, puis touchez{" "}
          <strong>Générer le rapport PDF</strong>. Vous pouvez aussi le demander à l’assistant Neem IA, par exemple « Crée mon rapport de soin
          », puis toucher <strong>Créer le PDF</strong> sur la carte qu’il affiche.
        </p>
        <h3>Puis-je obtenir le rapport d’une seule simulation ?</h3>
        <p>
          Oui. Dans l’onglet <strong>Historique</strong>, touchez <strong>Télécharger le PDF</strong> sur la carte de la simulation. Neem crée
          aussitôt un Rapport de simulation, dans le même style : les jours de cette simulation, le profil de peau utilisé, le produit et ce qui
          a été lu sur son étiquette, et la routine du produit si vous en avez créé une. Puis votre feuille de partage s’ouvre.
        </p>
        <h3>Que contient-il ?</h3>
        <p>
          Votre profil de peau, les produits que vous avez scannés et ce qui a été lu sur leur étiquette, votre routine et vos rappels actuels,
          une chronologie de votre activité, vos simulations enregistrées avec leurs images, et un résumé de votre activité. Il est dans la
          langue de l’app : anglais, français ou arabe.
        </p>
        <h3>Comment l’enregistrer ou l’envoyer ?</h3>
        <p>
          Quand le PDF est prêt, la feuille de partage de votre téléphone s’ouvre : enregistrez-le dans Fichiers, imprimez-le, ou envoyez-le par
          e-mail ou message. Touchez <strong>Partager ou enregistrer</strong> pour la rouvrir, ou <strong>Aperçu</strong> pour le consulter
          d’abord. Neem n’en garde pas de copie : enregistrez-le si vous voulez le retrouver plus tard.
        </p>
        <h3>Mon rapport périodique semble vide</h3>
        <p>
          Un rapport périodique ne liste que ce qui s’est passé pendant cette période. Si rien de nouveau n’a été enregistré, il montre tout de
          même votre profil de peau et votre routine actuels. Choisissez une période plus longue ou le rapport complet pour tout voir.
        </p>
      </>
    ),
  },
  {
    id: "routines",
    title: "Routines et rappels",
    content: (
      <>
        <h3>Comment créer une routine ?</h3>
        <p>
          Après une simulation, touchez <strong>Créer ma routine</strong>. Choisissez le matin, le soir ou les deux, et suivez les
          recommandations du produit ou choisissez vos propres jours. Vos étapes apparaissent ensuite sur <strong>Accueil</strong>, où vous
          pouvez les cocher.
        </p>
        <h3>Je ne reçois pas de rappels</h3>
        <ul>
          <li>Vérifiez qu’une heure de rappel est définie pour cette routine (la cloche sur l’écran de la routine).</li>
          <li>
            Vérifiez que les notifications sont activées pour Neem : <strong>Menu → Notifications</strong> ouvre les réglages de votre
            téléphone.
          </li>
          <li>Les rappels n’arrivent que les jours où vous utilisez le produit, et pas pendant qu’une routine est en pause.</li>
        </ul>
        <p>Depuis un rappel, vous pouvez le reporter de 15 minutes ou d’une heure.</p>
        <h3>Puis-je modifier ou mettre en pause une routine ?</h3>
        <p>
          Oui. Ouvrez le produit sur l’Accueil pour modifier ses jours, ses horaires et ses rappels, ou le mettre en pause. Les changements
          s’appliquent à partir d’aujourd’hui, et vos coches passées sont conservées.
        </p>
      </>
    ),
  },
  {
    id: "assistant",
    title: "L’assistant Neem IA",
    content: (
      <>
        <h3>Que peut faire l’assistant ?</h3>
        <p>
          Ouvrez l’onglet <strong>Neem IA</strong> (Neem Plus). Écrivez ou dites votre question sur votre peau, un produit scanné, votre
          routine, les tâches du jour ou une simulation passée : l’assistant les connaît déjà, inutile de les expliquer. Il peut aussi proposer
          de lancer une simulation, de mettre en pause ou de reprendre une routine, ou de cocher une tâche. Rien ne se passe tant que vous ne
          touchez pas <strong>Confirmer</strong> sur sa carte.
        </p>
        <h3>Puis-je parler au lieu d’écrire ?</h3>
        <p>
          Oui. Touchez le <strong>micro</strong> dans le champ de message et parlez ; vos mots s’affichent au fur et à mesure, avec une onde en
          direct. Touchez <strong>✓</strong> quand vous avez fini pour placer le texte dans le champ, vérifiez-le, puis envoyez-le, ou{" "}
          <strong>✕</strong> pour annuler. La première fois, autorisez le micro (et la reconnaissance vocale sur iPhone). Si la saisie vocale
          n’est pas disponible, activez <strong>Siri et dictée</strong> dans les réglages de votre iPhone, ou les services vocaux de Google sur
          Android. Le même micro se trouve dans le champ où vous décrivez votre peau.
        </p>
        <h3>Il me demande de scanner un produit</h3>
        <p>
          L’assistant ne peut utiliser que les produits que vous avez scannés et dont l’étiquette a pu être lue. Touchez{" "}
          <strong>Scanner un produit</strong>, puis posez à nouveau votre question.
        </p>
        <h3>Comment enregistrer ou effacer une conversation ?</h3>
        <p>
          Touchez <strong>⋯</strong> en haut de l’assistant. <strong>Enregistrer la conversation</strong> la garde dans les{" "}
          <strong>Conversations enregistrées</strong>, qui apparaissent dans le même menu dès que vous en avez enregistré une.{" "}
          <strong>Effacer la conversation</strong> supprime une conversation que vous n’avez pas enregistrée ; une conversation enregistrée reste
          dans votre liste jusqu’à ce que vous la retiriez.
        </p>
        <h3>Comment signaler un contenu créé par l’IA ?</h3>
        <p>
          Tout ce que crée l’IA de Neem peut être signalé là où vous le voyez. Sous une réponse de l’assistant, touchez{" "}
          <strong>Signaler cette réponse</strong>. Sur une simulation, touchez <strong>ⓘ</strong>, puis{" "}
          <strong>Signaler un problème avec cette simulation</strong>. Les écrans du résumé de la chronologie, du profil de peau, de l’analyse du
          produit et de la pertinence ont chacun un lien <strong>Signaler un problème</strong> en bas. Choisissez ce qui ne va pas (par exemple
          inexact, dangereux ou offensant), ajoutez une note si vous le souhaitez, et envoyez : le signalement va directement à l’équipe Neem.
        </p>
        <h3>Il ne répond pas à ma question</h3>
        <p>
          L’assistant ne répond qu’aux questions sur le soin de la peau et sur vos données Neem. Ses réponses sont des informations générales,
          pas un avis médical : pour un problème de peau ou une réaction à un produit, consultez un dermatologue. Il existe aussi une limite
          quotidienne de messages ; si vous l’atteignez, réessayez le lendemain.
        </p>
      </>
    ),
  },
  {
    id: "plus",
    title: "Neem Plus et facturation",
    content: (
      <>
        <h3>Que comprend Neem Plus ?</h3>
        <p>
          Jusqu’à 5 simulations sur 24 heures (chacune se libère 24 heures après son lancement ; le menu et votre profil indiquent combien il
          vous en reste), la chronologie complète du jour 0 au jour 90 avec l’analyse détaillée de chaque préoccupation, l’assistant Neem IA,
          votre Rapport de soin (et le rapport de toute simulation) en PDF, et la comparaison de deux simulations côte à côte. Vous pouvez
          choisir une offre mensuelle ou annuelle.
        </p>
        <h3>Comment résilier ?</h3>
        <p>
          Neem Plus est facturé par l’App Store ou Google Play. Résiliez dans les réglages de votre compte de store au moins 24 heures avant le
          renouvellement. Dans l’app, <strong>Profil → Gérer l’abonnement</strong> vous y emmène. Supprimer l’app ou votre compte Neem ne
          résilie pas l’abonnement.
        </p>
        <h3>J’ai payé mais je n’ai pas Plus</h3>
        <p>
          Ouvrez <strong>Profil → Restaurer les achats</strong> en étant connecté avec le même identifiant Apple ou compte Google que celui
          utilisé pour payer. Si cela ne fonctionne toujours pas, contactez-nous en indiquant la date d’achat.
        </p>
        <h3>Remboursements</h3>
        <p>
          Les paiements sont gérés par Apple ou Google : les remboursements se demandent donc auprès d’eux, via{" "}
          <a href="https://reportaproblem.apple.com">reportaproblem.apple.com</a> pour l’App Store, ou depuis votre historique de commandes
          Google Play.
        </p>
      </>
    ),
  },
  {
    id: "account",
    title: "Compte et confidentialité",
    content: (
      <>
        <h3>Je n’arrive pas à me connecter</h3>
        <p>
          Utilisez la même option que lors de votre inscription (e-mail, Apple ou Google). Avec un e-mail, touchez{" "}
          <strong>Mot de passe oublié ?</strong> sur l’écran de connexion pour le réinitialiser. Cochez <strong>Se souvenir de moi</strong>
          pour que votre e-mail soit prérempli la prochaine fois sur cet appareil.
        </p>
        <h3>Comment changer mon mot de passe ?</h3>
        <p>
          Si vous vous êtes inscrit avec un e-mail, ouvrez votre profil, puis <strong>Modifier le profil</strong> →{" "}
          <strong>Changer le mot de passe</strong>. Saisissez votre mot de passe actuel, puis le nouveau deux fois. Mot de passe actuel oublié ?
          Touchez <strong>Mot de passe actuel oublié ?</strong> : nous vous envoyons un code à 6 chiffres par e-mail, puis vous choisissez le
          nouveau mot de passe. Vos autres appareils sont déconnectés. Les comptes Apple et Google n’ont pas de mot de passe Neem : ils se
          connectent avec Apple ou Google.
        </p>
        <h3>Quel âge faut-il avoir ?</h3>
        <p>
          Il faut avoir {legal.minimumAge} ans ou plus pour utiliser Neem. Vous le confirmez en créant votre compte. Voir nos{" "}
          <Link href={href("/terms#eligibility")}>Conditions d’utilisation</Link>.
        </p>
        <h3>Comment changer la langue ou l’apparence ?</h3>
        <p>
          Ouvrez le menu : <strong>Langue</strong> permet de passer de l’anglais au français ou à l’arabe, et <strong>Apparence</strong> de
          choisir Clair, Sombre ou Système.
        </p>
        <h3>Comment supprimer mon compte ?</h3>
        <p>
          Allez dans <strong>Profil → Supprimer le compte</strong>. Votre compte, vos profils de peau, scans, simulations, routines, conversations
          avec l’assistant et images sont définitivement supprimés. Si vous vous êtes connecté avec Apple sur iPhone, Apple vous demande de
          confirmer, afin que l’accès « Se connecter avec Apple » de Neem soit aussi retiré. Pensez à résilier tout abonnement dans votre compte
          de store. Voir notre <Link href={href("/privacy#retention")}>Politique de confidentialité</Link> pour plus de détails.
        </p>
        <h3>L’app me demande de la mettre à jour</h3>
        <p>
          Votre version de Neem est trop ancienne pour continuer à fonctionner avec notre service. Touchez <strong>Mettre à jour Neem</strong>{" "}
          pour ouvrir l’App Store ou Google Play, installez la dernière version, puis rouvrez Neem. Votre compte et vos simulations restent
          inchangés.
        </p>
        <h3>Un problème est survenu et l’app s’est arrêtée</h3>
        <p>
          Touchez <strong>Réessayer</strong> pour relancer Neem. Nous sommes prévenus du problème automatiquement. Si cela se reproduit,
          utilisez <strong>Menu → Signaler un problème</strong> ou contactez-nous.
        </p>
      </>
    ),
  },
  {
    id: "contact",
    title: "Nous contacter",
    content: (
      <>
        <p>
          Vous n’avez pas trouvé votre réponse ? <Link href={href("/contact")}>Écrivez-nous depuis la page de contact</Link>, ou directement à{" "}
          {mail(legal.supportEmail)}. Pour que nous puissions vous aider plus vite, indiquez :
        </p>
        <ul>
          <li>l’adresse e-mail de votre compte Neem ;</li>
          <li>
            le modèle de votre téléphone et la version de l’app (indiquée sous <strong>À propos de Neem</strong> dans le menu) ;
          </li>
          <li>ce qui s’est passé, et une capture d’écran si possible.</li>
        </ul>
        <p>
          Pour les demandes liées à la vie privée, écrivez à {mail(legal.privacyEmail)}. Nous répondons en général sous 2 jours ouvrés.
        </p>
      </>
    ),
  },
];

export const doc: LegalDoc = {
  metaTitle: "Aide et assistance",
  metaDescription: "Les réponses aux questions fréquentes sur Neem, et comment nous joindre.",
  eyebrow: "Aide · Assistance",
  title: "Aide et assistance",
  intro: <p>Les réponses aux questions que l’on nous pose le plus souvent, et comment nous joindre quand vous avez besoin d’aide.</p>,
  highlights: [
    { title: "Scan", body: "Des conseils pour une photo nette, et que faire quand une étiquette ne peut pas être lue." },
    { title: "Simulations", body: "Que faire si une simulation ne se termine pas, et où retrouver votre historique." },
    { title: "Neem Plus", body: "Restaurer un achat, résilier ou demander un remboursement." },
    { title: "Contact", body: "Toujours bloqué ? Écrivez-nous depuis la page de contact et nous vous aiderons." },
  ],
  sections,
};
