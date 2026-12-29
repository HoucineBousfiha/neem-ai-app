import Link from "next/link";

import type { LegalDoc, LegalSection } from "@/components/legal/legal-page";
import { localeHref } from "@/lib/i18n";
import { legal } from "@/lib/site";

// Traduction française de en.tsx (même structure et mêmes ancres). La version anglaise fait foi.

const href = (path: string) => localeHref("fr", path);
const mail = (address: string) => <a href={`mailto:${address}`}>{address}</a>;

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Qui nous sommes",
    content: (
      <>
        <p>
          La présente Politique de confidentialité explique comment {legal.entityName} (« <strong>Neem</strong> », « <strong>nous</strong> »),
          établi à {legal.entityAddress.fr}, traite les données personnelles lorsque vous utilisez l’application mobile Neem et les
          services associés (le « <strong>Service</strong> »), et lorsque vous consultez ce site.
        </p>
        <p>
          Au sens de la réglementation sur la protection des données, nous sommes le responsable du traitement des données personnelles décrites
          dans cette politique. Pour toute question à son sujet, contactez-nous à {mail(legal.privacyEmail)}.
        </p>
        <p>
          Cette politique doit être lue avec nos <Link href={href("/terms")}>Conditions d’utilisation</Link>.
        </p>
      </>
    ),
  },
  {
    id: "information-we-collect",
    title: "Les données que nous collectons",
    content: (
      <>
        <p>Nous ne collectons que ce qui est nécessaire au fonctionnement du Service. Selon votre utilisation de Neem, cela comprend :</p>
        <table>
          <thead>
            <tr>
              <th>Catégorie</th>
              <th>Contenu</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Données de compte</td>
              <td>
                Votre adresse e-mail, vos prénom et nom, et votre photo de profil, tels que fournis lors de votre inscription par e-mail, avec
                Apple ou avec Google, ou tels que vous les modifiez ensuite dans l’app (une photo que vous choisissez est stockée par notre
                prestataire de connexion et vous pouvez la retirer à tout moment) ; un identifiant de compte unique ; la langue choisie pour
                l’app ; et la date à laquelle vous avez confirmé, avant votre première simulation, que les simulations sont des illustrations
                par IA et non un avis médical. Si vous utilisez « Masquer mon adresse e-mail » d’Apple, nous recevons l’adresse relais
                qu’Apple nous transmet.
              </td>
            </tr>
            <tr>
              <td>Profil de peau</td>
              <td>
                La description de votre peau que vous écrivez (ou dictez, avec la saisie vocale), les préoccupations que vous sélectionnez (par
                exemple acné, taches brunes ou rougeurs), et le profil que notre IA en déduit : la sévérité de chaque préoccupation et les zones du
                visage concernées.
              </td>
            </tr>
            <tr>
              <td>Photos de produits</td>
              <td>
                Les photos que vous prenez ou choisissez du devant d’un produit de soin et, facultativement, de son étiquette ou de sa liste
                d’ingrédients, ainsi que ce qui en est lu (marque, nom, catégorie, ingrédients, mode d’emploi).
              </td>
            </tr>
            <tr>
              <td>Contenu des simulations</td>
              <td>
                Le modèle de visage que vous choisissez, les images générées pour vous (votre jour 0 personnalisé, les aperçus affichés pendant
                sa création, et les images des jours 30, 60 et 90), les scores de pertinence, les résumés de chronologie et l’historique de vos
                simulations enregistrées. Les jours 30 et 60 sont créés comme des étapes entre vos images du jour 0 et du
                jour 90.
              </td>
            </tr>
            <tr>
              <td>Routines</td>
              <td>
                Les produits que vous ajoutez à votre planning, les moments de la journée et les jours où vous les utilisez, les heures de rappel,
                l’état de pause et les tâches que vous cochez.
              </td>
            </tr>
            <tr>
              <td>Conversations avec l’assistant</td>
              <td>
                Si vous utilisez l’Assistant Neem (Neem Plus) : les messages que vous lui envoyez, ses réponses, les actions qu’il propose (comme
                lancer une simulation ou mettre une routine en pause) et si vous les avez confirmées, et si vous avez enregistré une
                conversation. Une conversation enregistrée porte le nom de votre premier message.
              </td>
            </tr>
            <tr>
              <td>Vos villes</td>
              <td>
                Les villes dont vous voulez voir les produits et celle où vont vos commandes, que vous les ayez choisies vous-même ou avec{" "}
                <strong>Utiliser ma position</strong>. Elles sont conservées dans votre compte, pour être les mêmes sur votre téléphone et sur
                ce site.
              </td>
            </tr>
            <tr>
              <td>Appareil et notifications</td>
              <td>
                Si vous autorisez les notifications : un jeton de notification push, la plateforme de votre appareil (iOS ou Android), la langue
                de l’app et le fuseau horaire, pour que les rappels arrivent à la bonne heure locale et dans votre langue. L’app conserve aussi la
                liste des notifications que nous vous avons envoyées (quel rappel ou quel résultat, et si vous l’avez lu), affichée dans l’écran
                Notifications de l’app.
              </td>
            </tr>
            <tr>
              <td>Statut d’abonnement</td>
              <td>
                Si vous avez Neem Plus, l’offre (mensuelle ou annuelle), sa date de renouvellement ou d’expiration et le store où elle a été
                achetée. Nous ne recevons pas les données de votre carte de paiement : les paiements sont gérés par Apple ou Google.
              </td>
            </tr>
            <tr>
              <td>Événements d’utilisation</td>
              <td>
                Les étapes de l’app que vous avez atteintes et quand : l’inscription, la description de votre peau, le scan d’un produit, le début
                et la fin d’une simulation, l’enregistrement d’une routine, l’affichage de l’écran Neem Plus, et le début ou la fin de Neem Plus.
                Chacune s’accompagne de quelques détails, comme le résultat d’un scan ou le fait que vous ayez reçu la simulation gratuite, et
                votre inscription enregistre le domaine de votre adresse e-mail (par exemple gmail.com), jamais l’adresse elle-même. Ils sont
                conservés dans notre propre base de données, jamais dans un service d’analyse tiers.
              </td>
            </tr>
            <tr>
              <td>Diagnostics</td>
              <td>
                Rapports de plantage, journaux d’erreurs, traces de performance, l’utilisation et le coût de chaque requête d’IA, le nombre de
                recherches et d’actions de l’Assistant Neem (jamais le contenu de vos messages, sauf si vous signalez une réponse, comme décrit
                ci-dessous pour Sentry) et, pour un échantillon de sessions, une rediffusion masquée des écrans de l’app. Ces données sont liées
                à votre seul identifiant de compte, et non à votre nom ou à votre e-mail.
              </td>
            </tr>
          </tbody>
        </table>
        <h3>Stocké uniquement sur votre appareil</h3>
        <p>
          Votre session de connexion est conservée dans le stockage sécurisé de votre appareil (le trousseau sur iOS, un stockage adossé au
          Keystore sur Android). Votre langue, votre apparence (clair, sombre ou système) et quelques préférences d’affichage sont enregistrées
          dans un petit fichier sur votre appareil et ne nous sont pas envoyées. Si vous cochez <strong>Se souvenir de moi</strong> lors d’une
          connexion par e-mail, votre adresse e-mail y est aussi enregistrée pour préremplir l’écran de connexion la fois suivante ; l’app
          n’enregistre jamais votre mot de passe. Si vous la décochez, l’adresse est supprimée et vous êtes déconnecté à la prochaine
          ouverture de l’app.
        </p>
        <p>
          L’app garde aussi une copie des dernières listes de produits de la boutique, pour les villes et les filtres que vous avez consultés,
          afin de s’ouvrir aussitôt. Elle n’y met ni les mots que vous recherchez, ni les produits que vous ouvrez.
        </p>
        <p>
          Lorsque vous créez un Rapport de soin (Neem Plus), le PDF est créé sur votre appareil et conservé dans le stockage privé de l’app
          uniquement tant que l’écran ou la carte qui l’a créé est ouvert, puis supprimé au plus tard au bout d’une heure. Nous n’en recevons et
          n’en conservons aucune copie (voir <a href="#skincare-report">Le Rapport de soin</a>).
        </p>
      </>
    ),
  },
  {
    id: "what-we-dont-collect",
    title: "Ce que nous ne collectons pas",
    content: (
      <>
        <p>Neem est conçu pour fonctionner sans les données les plus sensibles :</p>
        <ul>
          <li>
            <strong>Aucune photo de vous.</strong> Neem ne demande jamais de selfie. Les simulations s’affichent sur des modèles de visage
            synthétiques créés par IA ; nous ne collectons donc aucune image de votre visage ni aucune donnée biométrique.
          </li>
          <li>
            <strong>Aucun enregistrement vocal.</strong> Le micro n’est utilisé que pendant que vous parlez, après votre autorisation : pour un
            message à l’Assistant Neem ou pour la description de votre peau. La reconnaissance vocale de votre téléphone transforme vos mots en
            texte (celle d’Apple sur iPhone, celle de Google sur Android) : sur l’appareil lui-même lorsque votre langue y est installée, sinon
            via le service de reconnaissance vocale d’Apple ou de Google, selon leurs conditions de confidentialité. Neem ne reçoit ni ne
            conserve jamais l’audio ; seul le texte que vous choisissez de garder nous parvient, comme du texte écrit.
          </li>
          <li>
            <strong>Votre position reste sur votre appareil.</strong> Si vous touchez <strong>Utiliser ma position</strong>, dans l’app ou sur
            ce site, votre téléphone ou votre navigateur vous demande d’abord l’autorisation. Il détermine ensuite à peu près où vous êtes,
            avec son propre service de localisation, et Neem y trouve la ville la plus proche, sur votre appareil. La position n’est jamais
            envoyée, ni à nous ni à personne d’autre, et n’est pas enregistrée : nous ne recevons que la ville. Elle est lue une seule fois à
            chaque demande, jamais en arrière-plan, et vous pouvez aussi choisir votre ville vous-même. Pour les rappels, nous utilisons
            également le fuseau horaire de votre appareil.
          </li>
          <li>
            <strong>Ni publicité ni pistage.</strong> Neem ne contient aucun SDK publicitaire ni aucun outil d’analyse tiers. Nous ne vous
            suivons pas sur les apps ou sites d’autres entreprises, et nous ne vendons ni ne « partageons » vos données personnelles à des fins
            de publicité comportementale.
          </li>
        </ul>
        <p>
          L’accès à l’appareil photo et à la photothèque n’est utilisé que lorsque vous choisissez de photographier ou de sélectionner un
          produit, et seule cette photo est envoyée. Photographiez le produit seul et évitez de cadrer des personnes, des visages ou des
          documents.
        </p>
      </>
    ),
  },
  {
    id: "how-we-use",
    title: "Comment nous utilisons vos données",
    content: (
      <>
        <p>Nous utilisons les données personnelles pour :</p>
        <ul>
          <li>créer et sécuriser votre compte, et maintenir votre connexion ;</li>
          <li>établir votre profil de peau, analyser les produits que vous scannez et évaluer leur pertinence pour vos préoccupations ;</li>
          <li>générer, enregistrer et afficher vos simulations et leurs résumés de chronologie, dans la langue que vous choisissez ;</li>
          <li>enregistrer vos routines et envoyer les rappels et les notifications « votre simulation est prête » que vous demandez ;</li>
          <li>
            répondre à vos questions dans l’Assistant Neem à partir de vos propres données Neem, et exécuter les actions que vous y confirmez
            (Neem Plus) ;
          </li>
          <li>
            rassembler vos données pour le Rapport de soin que vous demandez, un PDF créé sur votre appareil (Neem Plus), depuis l’app ou
            l’Assistant Neem ;
          </li>
          <li>fournir Neem Plus, vérifier votre statut d’abonnement et restaurer vos achats ;</li>
          <li>
            appliquer équitablement les règles du Service, par exemple accorder une seule simulation gratuite par personne et faire respecter
            les limites d’usage raisonnable des générations ;
          </li>
          <li>diagnostiquer les plantages et les erreurs, assurer la fiabilité et la sécurité du Service, et prévenir les abus ;</li>
          <li>répondre à vos demandes et respecter nos obligations légales.</li>
        </ul>
        <p>
          <strong>Aucun profilage produisant des effets juridiques.</strong> Notre IA produit des aperçus et des suggestions cosmétiques. Elle
          n’est pas utilisée pour prendre à votre sujet des décisions produisant des effets juridiques ou des effets significatifs similaires.
        </p>
      </>
    ),
  },
  {
    id: "ai-processing",
    title: "Comment nos fonctionnalités d’IA utilisent vos données",
    content: (
      <>
        <p>
          Les fonctionnalités d’IA de Neem reposent sur OpenAI, qui agit en tant que prestataire. Pour les fournir, nos serveurs n’envoient à
          OpenAI que ce dont chaque étape a besoin :
        </p>
        <ul>
          <li>votre description de peau et vos préoccupations sélectionnées, pour établir votre profil de peau ;</li>
          <li>vos photos de produits, pour identifier le produit et lire son étiquette ;</li>
          <li>
            l’image du modèle de visage et vos préoccupations, pour générer et vérifier votre jour 0 personnalisé et vos images des jours 30, 60
            et 90 ;
          </li>
          <li>
            pour l’Assistant Neem : votre message, les derniers messages de la conversation, votre prénom, la langue et la date de l’app, un
            court résumé de votre compte (par exemple le nombre de produits que vous avez scannés), et uniquement les parties de vos données Neem
            dont une question a besoin (voir ci-dessous).
          </li>
        </ul>
        <p>
          Nous n’envoyons jamais votre adresse e-mail à OpenAI, et nous n’envoyons votre prénom qu’à l’Assistant Neem, pour qu’il puisse
          s’adresser à vous. Pour l’analyse de texte et d’image et pour l’Assistant Neem, nous demandons à OpenAI de ne pas conserver la requête
          sur sa plateforme. Selon les conditions de l’API d’OpenAI, les données envoyées via son API ne servent pas à entraîner les modèles
          d’OpenAI et peuvent être conservées par OpenAI pendant une durée limitée pour la surveillance des abus. Nous n’utilisons pas vos
          photos, descriptions ou résultats pour entraîner nos propres modèles d’IA.
        </p>
        <p>
          Lorsqu’un produit est identifié avec un niveau de confiance élevé, sa marque, son nom et sa catégorie sont ajoutés à un catalogue de
          produits partagé qui aide à reconnaître ce même produit pour d’autres utilisateurs. Votre photo et votre identité n’y sont jamais
          ajoutées.
        </p>
        <p>
          Un jour 0 personnalisé ne montre que l’un de nos modèles de visage synthétiques avec les préoccupations d’un profil de peau. Lorsqu’un
          autre utilisateur a déjà obtenu le même modèle de visage avec exactement les mêmes préoccupations, nous pouvons vous donner une copie
          de cette image au lieu d’en générer une nouvelle, et un jour 0 créé pour vous peut être copié pour un autre utilisateur de la même
          façon. La copie est stockée dans le dossier privé de cet utilisateur. Elle ne contient jamais de photo de vous, votre description,
          votre nom ou quoi que ce soit qui vous identifie, et l’autre utilisateur ne sait jamais qu’elle provient d’un autre compte.
        </p>
        <h3>L’Assistant Neem</h3>
        <ul>
          <li>
            <strong>Seulement ce dont une question a besoin.</strong> Pour répondre, l’assistant consulte les parties utiles de vos propres
            données : votre profil de peau, les produits que vous avez scannés et ce qui a été lu sur leur étiquette, vos routines et les tâches
            du jour, et vos simulations. Il ne peut pas voir les données de quelqu’un d’autre, et il relit vos données à chaque fois au lieu de se
            fier à d’anciens messages.
          </li>
          <li>
            <strong>Rien ne se passe sans vous.</strong> L’assistant peut proposer de lancer une simulation, de mettre en pause ou de reprendre
            une routine, ou de cocher une tâche. Rien n’est fait tant que vous ne touchez pas Confirmer sur sa carte, et les mêmes règles
            s’appliquent alors que partout ailleurs dans l’app (Neem Plus, limites d’usage raisonnable). Il ne modifie jamais votre profil de peau
            ni vos simulations enregistrées.
          </li>
          <li>
            <strong>Rapports.</strong> Si vous demandez un rapport de vos soins, l’assistant affiche une carte Rapport de soin. Il ne lit ni ne
            résume vos données pour le créer : le PDF est créé sur votre appareil, à partir de vos données, lorsque vous touchez la carte.
          </li>
          <li>
            <strong>Uniquement le soin de la peau.</strong> L’assistant répond aux questions sur le soin de la peau et sur vos données Neem, et
            décline les autres sujets. Ses réponses sont des informations générales, pas un avis médical.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "skincare-report",
    title: "Le Rapport de soin",
    content: (
      <>
        <p>
          Avec Neem Plus, vous pouvez créer un Rapport de soin : un PDF de votre profil de peau, des produits que vous avez scannés et de ce qui
          a été lu sur leur étiquette, de votre routine et de vos rappels actuels, d’une chronologie de votre activité enregistrée, de vos
          simulations enregistrées avec leurs images et du décompte de votre activité. Vous choisissez un rapport complet ou les 7, 30 ou 90
          derniers jours. Depuis l’onglet Historique, vous pouvez aussi créer le rapport d’une seule simulation enregistrée : cette simulation
          avec ses images, le produit utilisé et ce qui a été lu sur son étiquette, et la routine de ce produit. Tout ce qui suit s’applique aux
          deux.
        </p>
        <ul>
          <li>
            <strong>Créé sur votre appareil.</strong> Nos serveurs envoient à l’app vos propres données (et des liens signés de courte durée vers
            vos images), et l’app met en page et crée le PDF sur votre appareil. Aucune requête d’IA n’est faite pour le créer, et aucune
            simulation n’est générée à nouveau.
          </li>
          <li>
            <strong>Non conservé par nous.</strong> Nous ne stockons pas le PDF et ne le publions à aucune adresse web. Sur votre appareil, il
            reste dans le stockage privé de l’app et est supprimé lorsque vous fermez le rapport ou en créez un autre, ou au plus tard au bout
            d’une heure.
          </li>
          <li>
            <strong>Vous décidez où il va.</strong> L’app ouvre la feuille de partage de votre appareil, où vous pouvez enregistrer le PDF dans
            vos fichiers, l’imprimer ou l’envoyer à quelqu’un. Une fois enregistrée ou envoyée, la copie est hors de Neem, et l’app ou le service
            que vous avez choisi (ainsi que les personnes à qui vous l’envoyez) la traitent selon leurs propres conditions. Le rapport contient la
            description de votre peau et d’autres données personnelles : ne le partagez qu’avec des personnes de confiance.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "legal-bases",
    title: "Bases légales (EEE, Royaume-Uni et lois similaires)",
    content: (
      <>
        <p>Lorsque le RGPD, le RGPD britannique ou une loi similaire s’applique, nous nous fondons sur les bases légales suivantes :</p>
        <table>
          <thead>
            <tr>
              <th>Base légale</th>
              <th>Utilisée pour</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Exécution d’un contrat</td>
              <td>
                Votre compte, votre profil de peau, l’analyse des produits, les simulations, les routines, les rappels, l’Assistant Neem, le
                Rapport de soin et Neem Plus.
              </td>
            </tr>
            <tr>
              <td>Consentement</td>
              <td>
                Les notifications push, l’accès à l’appareil photo ou aux photos, votre position lorsque vous touchez Utiliser ma position, et l’accès au micro et à la reconnaissance vocale pour la saisie
                vocale (donné via les demandes d’autorisation de votre appareil, et révocable à tout moment dans ses réglages). Lorsque votre
                description de peau, ou ce que vous dites de votre peau à l’Assistant Neem, peut être considéré comme une donnée de santé, nous la
                traitons sur la base de votre consentement explicite, que vous donnez en la saisissant, et que vous pouvez retirer en modifiant
                votre profil, en effaçant la conversation ou en supprimant votre compte.
              </td>
            </tr>
            <tr>
              <td>Intérêts légitimes</td>
              <td>
                Les diagnostics et la sécurité, la prévention des abus de la simulation gratuite, la compréhension, grâce aux événements
                d’utilisation, des étapes où les personnes s’arrêtent, et l’amélioration de la fiabilité du Service. Nous mettons ces intérêts en
                balance avec vos droits et minimisons les données utilisées (par exemple en masquant les rediffusions de diagnostic).
              </td>
            </tr>
            <tr>
              <td>Obligation légale</td>
              <td>La conservation des documents que nous sommes tenus de garder, et la réponse aux demandes légales.</td>
            </tr>
          </tbody>
        </table>
      </>
    ),
  },
  {
    id: "sharing",
    title: "Comment nous partageons les données",
    content: (
      <>
        <p>
          Nous ne vendons pas vos données personnelles. Nous les partageons uniquement avec les prestataires qui nous aident à faire fonctionner
          Neem, dans le cadre de contrats qui limitent leur usage à la fourniture de leurs services :
        </p>
        <table>
          <thead>
            <tr>
              <th>Prestataire</th>
              <th>Finalité et données</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Clerk</td>
              <td>Connexion et gestion du compte : e-mail, nom, photo de profil, méthode de connexion et sessions.</td>
            </tr>
            <tr>
              <td>Apple, Google</td>
              <td>« Se connecter avec Apple » et « Continuer avec Google », si vous les choisissez ; distribution de l’app et achats intégrés.</td>
            </tr>
            <tr>
              <td>Neon</td>
              <td>Hébergement de la base de données de votre compte, de vos profils de peau, scans, simulations et routines.</td>
            </tr>
            <tr>
              <td>Expo (EAS)</td>
              <td>Hébergement de nos serveurs applicatifs, qui traitent chaque requête de l’app.</td>
            </tr>
            <tr>
              <td>Inngest</td>
              <td>Exécution des tâches en arrière-plan (simulations, rappels, suppression de compte) avec les identifiants nécessaires.</td>
            </tr>
            <tr>
              <td>ImageKit</td>
              <td>Stockage privé et diffusion de vos photos de produits et des images générées.</td>
            </tr>
            <tr>
              <td>OpenAI</td>
              <td>Analyse par IA, génération d’images et réponses de l’Assistant Neem, comme décrit ci-dessus.</td>
            </tr>
            <tr>
              <td>RevenueCat</td>
              <td>Gestion des abonnements Neem Plus : votre identifiant de compte et votre historique d’achats de l’App Store ou de Google Play.</td>
            </tr>
            <tr>
              <td>Google Firebase</td>
              <td>Envoi des notifications push : votre jeton de notification et le texte du rappel.</td>
            </tr>
            <tr>
              <td>Sentry</td>
              <td>
                Rapports de plantage, suivi des performances, journaux et rediffusions de session masquées, liés à votre identifiant de compte ;
                et les signalements de problème que vous envoyez depuis l’app, avec votre nom, votre e-mail, toute capture d’écran que vous
                choisissez de joindre et, pour un signalement concernant un contenu généré par l’IA (une simulation, un résumé, un profil de peau,
                une analyse de produit, un résultat de pertinence ou une réponse de l’assistant), le contenu concerné et, pour une réponse de
                l’assistant, le texte de cette réponse.
              </td>
            </tr>
          </tbody>
        </table>
        <p>
          Lorsque vous partagez un Rapport de soin depuis la feuille de partage de votre appareil, vous l’envoyez vous-même, à l’app ou à la
          personne de votre choix ; nous n’intervenons pas dans ce transfert.
        </p>
        <p>
          Nous pouvons aussi communiquer des données si la loi ou une demande légale valide l’exige, pour protéger les droits, la sécurité ou les
          biens de nos utilisateurs, du public ou de Neem, ou dans le cadre d’une fusion, d’une acquisition ou d’une cession d’actifs, auquel cas
          nous veillerons à ce que vos données restent protégées par une politique au moins aussi protectrice que celle-ci.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "Conservation et suppression",
    content: (
      <>
        <p>
          Nous conservons vos données tant que votre compte est ouvert. Vos simulations enregistrées restent disponibles jusqu’à ce que vous
          les supprimiez avec votre compte.
        </p>
        <p>
          <strong>Photos de produits.</strong> Nous conservons telles quelles les photos que vous prenez d’un produit pendant 30 jours. Ensuite,
          la photo de son étiquette ou de sa liste d’ingrédients est supprimée, et la photo de son devant est remplacée par une copie réduite,
          qui permet d’afficher le produit dans votre historique, vos routines et vos rapports. Ce qui a été lu sur l’étiquette reste avec votre
          scan.
        </p>
        <p>
          <strong>Conversations avec l’assistant.</strong> Votre conversation en cours est conservée jusqu’à ce que vous l’effaciez. Effacer une
          conversation non enregistrée la supprime, avec ses messages et ses actions. Une conversation enregistrée est conservée jusqu’à ce que
          vous la retiriez de vos conversations enregistrées ou supprimiez votre compte. Les simulations lancées pour vous par l’assistant restent
          dans votre historique comme les autres.
        </p>
        <h3>Supprimer votre compte</h3>
        <p>Vous pouvez supprimer votre compte à tout moment dans l’app (Profil → Supprimer le compte). Nous :</p>
        <ul>
          <li>supprimons votre compte chez notre prestataire de connexion, ce qui vous déconnecte aussi sur tous vos appareils ;</li>
          <li>
            si vous vous êtes connecté avec Apple sur iPhone, demandons à Apple de révoquer l’accès « Se connecter avec Apple » de Neem, afin que
            votre identifiant Apple ne soit plus lié à Neem (l’app vous demande de confirmer auprès d’Apple lors de la suppression ; si vous
            fermez cette étape, rien n’est supprimé, et si la révocation ne peut pas aboutir, votre compte est tout de même supprimé et vous
            pouvez retirer Neem dans les réglages de votre identifiant Apple, sous « Se connecter avec Apple ») ;
          </li>
          <li>
            supprimons, en une seule opération, votre fiche de compte, vos profils de peau, scans, simulations, visages personnalisés, routines,
            tâches cochées, conversations avec l’Assistant Neem (avec leurs messages et actions), historique de notifications, appareils de
            notification et données d’abonnement de notre base de données ;
          </li>
          <li>supprimons votre fiche client et votre historique d’achats chez RevenueCat ;</li>
          <li>
            supprimons d’ImageKit le dossier contenant vos photos de produits et les images générées, quelques minutes plus tard, une fois
            terminée toute tâche déjà en cours.
          </li>
        </ul>
        <p>
          <strong>Ce que nous conservons.</strong> Pour que chaque personne ne reçoive qu’une seule simulation gratuite, nous conservons une
          empreinte cryptographique à sens unique de votre adresse e-mail normalisée. Elle ne permet pas de retrouver votre e-mail et n’est liée
          à aucune autre donnée vous concernant. Vos événements d’utilisation restent dans nos décomptes sans votre identifiant de compte, et ne
          se rapportent donc plus à vous.
        </p>
        <p>
          La déconnexion de l’app supprime le jeton de notification de votre appareil. Les données de diagnostic sont conservées par Sentry
          pendant 90 jours, et des copies résiduelles peuvent subsister dans les sauvegardes chiffrées de nos prestataires jusqu’à{" "}
          30 jours avant d’être écrasées. Supprimer votre compte Neem ne résilie pas un abonnement acheté via l’App Store ou Google Play ;
          résiliez-le dans votre compte de store.
        </p>
      </>
    ),
  },
  {
    id: "security",
    title: "Sécurité",
    content: (
      <>
        <p>Nous protégeons vos données par des mesures qui comprennent :</p>
        <ul>
          <li>le chiffrement en transit (HTTPS) entre l’app, nos serveurs et nos prestataires ;</li>
          <li>la vérification de votre jeton de session signé à chaque requête vers nos serveurs ;</li>
          <li>
            un stockage privé des images : vos photos et images générées ne sont pas publiques, et l’app les affiche via des liens signés qui
            expirent ;
          </li>
          <li>des clés secrètes conservées uniquement sur nos serveurs, jamais dans l’app ;</li>
          <li>votre session stockée dans le stockage sécurisé de votre appareil ;</li>
          <li>
            des diagnostics configurés pour exclure par défaut les données personnelles, avec le texte et les images masqués dans les
            rediffusions de session.
          </li>
        </ul>
        <p>
          Aucun système n’est totalement sûr. Si nous avons connaissance d’une violation touchant vos données personnelles, nous vous en
          informerons, ainsi que les autorités lorsque la loi l’exige.
        </p>
      </>
    ),
  },
  {
    id: "your-rights",
    title: "Vos choix et vos droits",
    content: (
      <>
        <h3>Dans l’app</h3>
        <ul>
          <li>
            <strong>Modifiez</strong> votre profil de peau à tout moment ; les simulations déjà réalisées conservent le profil à partir duquel
            elles ont été créées.
          </li>
          <li>
            <strong>Conversations avec l’assistant</strong> : effacez la conversation en cours, ou retirez une conversation enregistrée, depuis le
            menu de l’assistant.
          </li>
          <li>
            <strong>Rapport de soin</strong> (Neem Plus) : créez à tout moment un PDF lisible de votre profil de peau, de vos produits, de votre
            routine, de votre activité et de vos simulations, depuis le menu, l’onglet Historique ou l’Assistant Neem, et le rapport de toute
            simulation enregistrée depuis sa carte dans l’onglet Historique.
          </li>
          <li>
            <strong>Notifications</strong> : désactivez les rappels d’une routine, ou les notifications dans les réglages de votre appareil ;
            supprimez une notification, ou effacez-les toutes, dans l’écran Notifications de l’app.
          </li>
          <li>
            <strong>Appareil photo, photos et micro</strong> : modifiez l’accès dans les réglages de votre appareil (sur iPhone, la
            reconnaissance vocale aussi).
          </li>
          <li>
            <strong>Position</strong> : désactivez-la dans les réglages de votre appareil ou de votre navigateur, et changez vos villes à tout
            moment avec le bouton de la ville, en haut de la boutique.
          </li>
          <li>
            <strong>Supprimez</strong> votre compte et vos données, comme décrit ci-dessus.
          </li>
        </ul>
        <h3>Sur demande</h3>
        <p>
          Selon votre lieu de résidence, vous pouvez avoir le droit d’accéder à vos données personnelles, de les rectifier, de les effacer ou
          d’en recevoir une copie, de vous opposer à certains traitements ou d’en demander la limitation, et de retirer votre consentement à tout
          moment (sans remettre en cause les traitements antérieurs). Pour exercer ces droits, écrivez à {mail(legal.privacyEmail)} depuis
          l’adresse liée à votre compte. Une demande de copie de vos données est ouverte à tous, avec ou sans Neem Plus, et couvre toutes les
          données personnelles que nous détenons à votre sujet, pas seulement ce que montre le Rapport de soin. Nous répondrons dans le délai
          prévu par la loi (en général un mois) et pourrons d’abord devoir vérifier votre identité.
        </p>
        <p>
          Si vous résidez dans l’EEE ou au Royaume-Uni, vous pouvez aussi introduire une réclamation auprès de votre autorité de protection des
          données. Les résidents de Californie et d’autres États américains dotés de lois sur la vie privée disposent des
          droits décrits ci-dessus ; nous ne vendons ni ne partageons de données personnelles, et nous ne vous discriminerons pas si vous exercez
          vos droits.
        </p>
      </>
    ),
  },
  {
    id: "international-transfers",
    title: "Transferts internationaux",
    content: (
      <p>
        Nos prestataires peuvent traiter des données aux États-Unis et dans d’autres pays que le vôtre. Notre base de données
        est hébergée aux États-Unis (AWS, est des États-Unis) et notre serveur applicatif fonctionne sur le réseau mondial de Cloudflare. Lorsque des données sont transférées hors de l’EEE, du Royaume-Uni ou de la
        Suisse, nous nous appuyons sur des garanties appropriées, comme les clauses contractuelles types de la Commission européenne ou une
        décision d’adéquation.
      </p>
    ),
  },
  {
    id: "children",
    title: "Enfants",
    content: (
      <p>
        Neem n’est pas destiné aux personnes de moins de {legal.minimumAge} ans, et nous ne collectons pas sciemment de données personnelles
        auprès d’enfants. Si vous pensez qu’un enfant nous a communiqué des données personnelles, contactez-nous à {mail(legal.privacyEmail)} et
        nous les supprimerons.
      </p>
    ),
  },
  {
    id: "this-website",
    title: "Ce site",
    content: (
      <>
        <p>
          Les pages de présentation de Neem, le blog et cette politique ne déposent aucun cookie. La boutique, où vous parcourez les
          produits, commandez et vous connectez, utilise quelques cookies et conserve certaines informations dans votre navigateur. Tout cela
          sert uniquement à la faire fonctionner : nous n’utilisons ni cookies publicitaires, ni traceurs, ni outils d’analyse d’autres
          entreprises.
        </p>
        <h3>Cookies</h3>
        <table className="cookies">
          <thead>
            <tr>
              <th>Cookie</th>
              <th>À quoi il sert</th>
              <th>Durée</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <bdi dir="ltr">neem_city</bdi>
              </td>
              <td>Les villes que vous avez choisies et celle où vont vos commandes, pour afficher les bons produits et frais de livraison.</td>
              <td data-label="Durée">6 mois</td>
            </tr>
            <tr>
              <td>
                <bdi dir="ltr">neem_city_asked</bdi>
              </td>
              <td>Que vous avez déjà répondu à la question sur votre ville, pour ne pas la reposer.</td>
              <td data-label="Durée">6 mois</td>
            </tr>
            <tr>
              <td>
                <bdi dir="ltr">neem_fresh</bdi>
              </td>
              <td>L’heure à partir de laquelle notre serveur doit relire les prix et les produits, pour que vous voyiez les plus récents.</td>
              <td data-label="Durée">1 minute</td>
            </tr>
            <tr>
              <td>
                <bdi dir="ltr">__session, __client…</bdi>
              </td>
              <td>Déposés par Clerk, notre prestataire de connexion : savoir si vous êtes connecté et vous garder connecté.</td>
              <td data-label="Durée">Jusqu’à 1 an</td>
            </tr>
            <tr>
              <td>
                <bdi dir="ltr">__cf_bm, _cfuvid</bdi>
              </td>
              <td>Déposés par le réseau de Clerk au chargement des outils de connexion, pour distinguer les personnes des robots.</td>
              <td data-label="Durée">30 minutes, ou jusqu’à la fermeture du navigateur</td>
            </tr>
          </tbody>
        </table>
        <h3>Conservé dans votre navigateur</h3>
        <p>La boutique utilise aussi le stockage de votre navigateur, qui n’est pas envoyé avec chaque page comme un cookie :</p>
        <ul>
          <li>votre choix d’apparence (clair, sombre ou système) ;</li>
          <li>votre panier, les produits et boutiques que vous avez ouverts, et les avis que vous avez signalés ;</li>
          <li>le nom, le numéro de téléphone et l’adresse de votre dernière commande depuis ce navigateur, pour remplir la suivante ;</li>
          <li>si vous commandez sans compte, les liens privés vers ces commandes ;</li>
          <li>un numéro de visiteur aléatoire, pour que nos serveurs puissent vous répondre, et limiter les abus, lorsque vous n’êtes pas connecté ;</li>
          <li>si vous êtes connecté, et des informations techniques dont Clerk a besoin pour la connexion.</li>
        </ul>
        <p>Les pages nous envoient ce dont elles ont besoin : par exemple votre panier, pour afficher ses prix du moment. Lorsque vous vous connectez, votre panier et votre historique de navigation rejoignent aussi votre compte.</p>
        <h3>Vous gardez la main</h3>
        <p>Vous pouvez supprimer les cookies et les informations stockées dans les réglages de votre navigateur à tout moment. La boutique continue de fonctionner, mais elle oublie vos villes, un panier qui n’est pas dans un compte et les liens vers les commandes passées sans compte : gardez donc le lien d’une commande si vous en avez besoin. Sur un ordinateur partagé, supprimez-les quand vous avez terminé.</p>
        <p>Notre hébergeur peut traiter des journaux de serveur standards, comme les adresses IP, pour diffuser et protéger le site.</p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Modifications de cette politique",
    content: (
      <p>
        Nous pouvons mettre à jour cette politique à mesure que Neem évolue. Nous publierons la nouvelle version ici avec une nouvelle date de
        « Dernière mise à jour » et, si les changements sont importants, nous vous en informerons dans l’app ou par e-mail avant leur entrée en
        vigueur.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Nous contacter",
    content: (
      <p>
        {legal.entityName}
        <br />
        {legal.entityAddress.fr}
        <br />
        E-mail : {mail(legal.privacyEmail)}
      </p>
    ),
  },
];

export const doc: LegalDoc = {
  metaTitle: "Politique de confidentialité",
  metaDescription: "Comment Neem collecte, utilise, partage et protège vos données, et les choix dont vous disposez.",
  eyebrow: "Légal · Confidentialité",
  title: "Politique de confidentialité",
  intro: (
    <p>
      Votre peau, c’est personnel. Neem est conçu pour utiliser le moins de données possible, ne demande jamais de photo de vous, et vous
      permet de tout supprimer depuis l’app à tout moment.
    </p>
  ),
  highlights: [
    { title: "Pas de selfie", body: "Les simulations utilisent des modèles de visage IA, jamais des photos de vous." },
    { title: "Ni publicité ni pistage", body: "Aucun SDK publicitaire, aucun outil d’analyse tiers, aucune vente de données." },
    { title: "Privé par défaut", body: "Vos photos et résultats sont stockés de façon privée, derrière des liens qui expirent." },
    { title: "Supprimez à tout moment", body: "Un geste dans l’app supprime votre compte, vos données et vos images." },
  ],
  lastUpdated: legal.privacyUpdated,
  sections,
};
