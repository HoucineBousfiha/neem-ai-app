// The Android widget picker shows each widget's name and description from string resources, so
// they follow the phone's language. react-native-android-widget writes the English descriptions
// (app.json); this adds the names in English, French and Arabic and the descriptions in French and
// Arabic. (iOS shows the names from app.json's expo-widgets entries, in English.)
const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("expo/config-plugins");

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

// Android string resources: XML-escaped, with apostrophes and quotes escaped as well.
const escape = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "\\'").replace(/"/g, '\\"');

module.exports = (config) =>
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
