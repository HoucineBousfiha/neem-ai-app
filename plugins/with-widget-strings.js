// The widget pickers show each widget's name and description in the phone's language.
// Android: react-native-android-widget writes the English descriptions (app.json); this adds the
// names in English, French and Arabic and the descriptions in French and Arabic.
// iOS: expo-widgets writes the English names, descriptions and Quick Actions options (app.json)
// as Swift string literals, which SwiftUI and App Intents look up as keys in the extension's
// Localizable.strings. This adds those files (en, fr, ar) to the widget extension once it exists.
const fs = require("fs");
const path = require("path");
const { IOSConfig, withDangerousMod, withFinalizedMod } = require("expo/config-plugins");

const STRINGS = {
  values: {
    widget_neemroutine_label: "Neem Routine",
    widget_neemquickactions_label: "Neem Quick Actions",
    widget_neemsimulations_label: "Neem Simulations",
  },
  "values-fr": {
    widget_neemroutine_label: "Routine Neem",
    widget_neemquickactions_label: "Actions rapides Neem",
    widget_neemsimulations_label: "Simulations Neem",
    widget_neemroutine_description: "Les étapes de soin du jour, à cocher depuis l’écran d’accueil.",
    widget_neemquickactions_description: "Demandez à Neem IA ou scannez un produit en un geste.",
    widget_neemsimulations_description: "Votre dernière simulation de peau par IA et votre rapport de soin.",
  },
  "values-ar": {
    widget_neemroutine_label: "روتين نيم",
    widget_neemquickactions_label: "إجراءات نيم السريعة",
    widget_neemsimulations_label: "محاكاة نيم",
    widget_neemroutine_description: "خطوات العناية ببشرتك اليوم، تضع عليها علامة من الشاشة الرئيسية.",
    widget_neemquickactions_description: "اسأل نيم AI أو امسح منتجًا بلمسة واحدة.",
    widget_neemsimulations_description: "أحدث محاكاة لبشرتك بالذكاء الاصطناعي وتقرير العناية الخاص بك.",
  },
};

// expo-widgets' extension target, and its English strings (app.json) in the order of the lists below.
const IOS_TARGET = "ExpoWidgetsTarget";
const IOS_KEYS = [
  "Neem Routine",
  "Today’s skincare steps, ticked off from your Home Screen.",
  "Neem Quick Actions",
  "Ask Neem AI or scan a product in one tap.",
  "Neem Simulations",
  "Your latest AI skin simulation and your Skincare Report.",
  // The Quick Actions configuration (long-press → Edit Widget).
  "Neem Quick Actions Configuration",
  "The action a small or Lock Screen widget opens.",
  "Action",
  "Scan a product",
  "Ask Neem AI",
];
const IOS_STRINGS = {
  en: IOS_KEYS,
  fr: [
    "Routine Neem",
    "Les étapes de soin du jour, à cocher depuis l’écran d’accueil.",
    "Actions rapides Neem",
    "Demandez à Neem IA ou scannez un produit en un geste.",
    "Simulations Neem",
    "Votre dernière simulation de peau par IA et votre rapport de soin.",
    "Réglages des actions rapides Neem",
    "L’action qu’ouvre un petit widget ou un widget de l’écran verrouillé.",
    "Action",
    "Scanner un produit",
    "Demander à Neem IA",
  ],
  ar: [
    "روتين نيم",
    "خطوات العناية ببشرتك اليوم، تضع عليها علامة من الشاشة الرئيسية.",
    "إجراءات نيم السريعة",
    "اسأل نيم AI أو امسح منتجًا بلمسة واحدة.",
    "محاكاة نيم",
    "أحدث محاكاة لبشرتك بالذكاء الاصطناعي وتقرير العناية الخاص بك.",
    "إعدادات إجراءات نيم السريعة",
    "الإجراء الذي تفتحه الأداة الصغيرة أو أداة شاشة القفل.",
    "الإجراء",
    "امسح منتجًا",
    "اسأل نيم AI",
  ],
};

// Android string resources: XML-escaped, with apostrophes and quotes escaped as well.
const escape = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "\\'").replace(/"/g, '\\"');

// iOS .strings entries: backslashes and quotes escaped.
const quote = (text) => `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

const withAndroidStrings = (config) =>
  withDangerousMod(config, [
    "android",
    (config) => {
      const res = path.join(config.modRequest.platformProjectRoot, "app/src/main/res");
      for (const [folder, strings] of Object.entries(STRINGS)) {
        const dir = path.join(res, folder);
        fs.mkdirSync(dir, { recursive: true });
        const items = Object.entries(strings)
          .map(([name, text]) => `  <string name="${name}">${escape(text)}</string>`)
          .join("\n");
        fs.writeFileSync(path.join(dir, "widget_strings.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${items}\n</resources>\n`);
      }
      return config;
    },
  ]);

// A finalized mod: it runs after expo-widgets has generated the extension folder (which it empties on
// every prebuild) and written its target into the Xcode project, whatever the plugins' order.
const withIosStrings = (config) =>
  withFinalizedMod(config, [
    "ios",
    (config) => {
      const { projectRoot, platformProjectRoot } = config.modRequest;
      const targetDir = path.join(platformProjectRoot, IOS_TARGET);
      if (!fs.existsSync(targetDir)) return config;

      for (const [lang, values] of Object.entries(IOS_STRINGS)) {
        const dir = path.join(targetDir, `${lang}.lproj`);
        fs.mkdirSync(dir, { recursive: true });
        const lines = IOS_KEYS.map((key, i) => `${quote(key)} = ${quote(values[i])};`).join("\n");
        fs.writeFileSync(path.join(dir, "Localizable.strings"), `${lines}\n`);
      }

      const project = IOSConfig.XcodeUtils.getPbxproj(projectRoot);
      const targetUuid = project.findTargetKey(IOS_TARGET);
      const objects = project.hash.project.objects;
      const groupUuid = Object.keys(objects.PBXGroup).find((key) => objects.PBXGroup[key].name === IOS_TARGET);
      if (!targetUuid || !groupUuid) return config;
      const group = objects.PBXGroup[groupUuid];
      if (group.children.some((child) => child.comment === "Localizable.strings")) return config;

      // Localizable.strings as a variant group with one file per language, in the target's resources.
      objects.PBXVariantGroup = objects.PBXVariantGroup ?? {};
      const variantUuid = project.generateUuid();
      const children = Object.keys(IOS_STRINGS).map((lang) => {
        const uuid = project.generateUuid();
        objects.PBXFileReference[uuid] = {
          isa: "PBXFileReference",
          lastKnownFileType: "text.plist.strings",
          name: lang,
          path: `${lang}.lproj/Localizable.strings`,
          sourceTree: '"<group>"',
        };
        objects.PBXFileReference[`${uuid}_comment`] = lang;
        return { value: uuid, comment: lang };
      });
      objects.PBXVariantGroup[variantUuid] = { isa: "PBXVariantGroup", children, name: "Localizable.strings", sourceTree: '"<group>"' };
      objects.PBXVariantGroup[`${variantUuid}_comment`] = "Localizable.strings";
      group.children.push({ value: variantUuid, comment: "Localizable.strings" });

      const buildFileUuid = project.generateUuid();
      objects.PBXBuildFile[buildFileUuid] = { isa: "PBXBuildFile", fileRef: variantUuid, fileRef_comment: "Localizable.strings" };
      objects.PBXBuildFile[`${buildFileUuid}_comment`] = "Localizable.strings in Resources";
      const { buildPhase } = project.addBuildPhase([], "PBXResourcesBuildPhase", "Resources", targetUuid);
      buildPhase.files.push({ value: buildFileUuid, comment: "Localizable.strings in Resources" });

      for (const lang of Object.keys(IOS_STRINGS)) project.addKnownRegion(lang);
      fs.writeFileSync(project.filepath, project.writeSync());
      return config;
    },
  ]);

module.exports = (config) => withIosStrings(withAndroidStrings(config));
