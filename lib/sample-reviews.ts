// Sample reviews for testing how reviews look. They are made on the spot, never saved, only sent to
// signed-in staff, always labelled "Sample", and never counted in star ratings, search data or feeds.
export type SampleReview = { id: string; rating: number; title: string; body: string; name: string; verified: false; createdAt: string; sample: true };

const POOL: Record<"en" | "fr" | "ar", { titles: string[]; bodies: string[]; name: string }> = {
  en: {
    name: "Test customer",
    titles: ["Sample: short title", "Sample: a longer title to test wrapping on phones", "Sample review", "Sample: works for me", "Sample: would buy again"],
    bodies: [
      "Sample text for testing. This is a short review.",
      "Sample text for testing. This is a medium review, long enough to run over two lines on a phone so the spacing and line height can be checked.",
      "Sample text for testing. This is a long review. It runs over several lines to check how a long paragraph looks in the list, where the text wraps, and how much room it takes before the next review starts. It has more than one sentence. It ends here.",
      "Sample text for testing.\nThis one has a line break to check paragraphs.",
    ],
  },
  fr: {
    name: "Client test",
    titles: ["Exemple : titre court", "Exemple : un titre plus long pour tester le retour à la ligne", "Avis d'exemple", "Exemple : me convient", "Exemple : je rachèterais"],
    bodies: [
      "Texte d'exemple pour les tests. Ceci est un avis court.",
      "Texte d'exemple pour les tests. Ceci est un avis moyen, assez long pour tenir sur deux lignes sur un téléphone afin de vérifier l'espacement.",
      "Texte d'exemple pour les tests. Ceci est un avis long. Il s'étend sur plusieurs lignes pour vérifier l'affichage d'un long paragraphe dans la liste, l'endroit où le texte passe à la ligne et la place qu'il prend avant l'avis suivant. Il se termine ici.",
      "Texte d'exemple pour les tests.\nCelui-ci contient un retour à la ligne.",
    ],
  },
  ar: {
    name: "عميل تجريبي",
    titles: ["نموذج: عنوان قصير", "نموذج: عنوان أطول لاختبار انتقال النص إلى سطر جديد", "تقييم تجريبي", "نموذج: يناسبني", "نموذج: سأشتريه مجدداً"],
    bodies: [
      "نص تجريبي للاختبار. هذا تقييم قصير.",
      "نص تجريبي للاختبار. هذا تقييم متوسط الطول، يكفي ليمتد على سطرين في الهاتف للتحقق من المسافات وارتفاع السطر.",
      "نص تجريبي للاختبار. هذا تقييم طويل يمتد على عدة أسطر للتحقق من شكل الفقرة الطويلة في القائمة، ومن مكان انتقال النص إلى سطر جديد، ومن المساحة التي يأخذها قبل التقييم التالي. وينتهي هنا.",
      "نص تجريبي للاختبار.\nهذا التقييم فيه سطر جديد للتحقق من الفقرات.",
    ],
  },
};

const seed = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** 3 to 5 sample reviews for a product, the same each time, rated 4 or 5. The first ones are in the page's language, then one in each other language. */
export function sampleReviews(slug: string, lang: "en" | "fr" | "ar"): SampleReview[] {
  let h = seed(slug);
  const next = (n: number) => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h % n; };
  const order = [lang, ...(["en", "ar", "fr"] as const).filter((l) => l !== lang)];
  const langs = [order[0], order[0], order[1], order[2], order[0]].slice(0, 3 + next(3));
  return langs.map((l, i) => {
    const p = POOL[l];
    const d = new Date(Date.UTC(2026, 10, 28 - next(40)));
    return { id: `sample-${i}`, rating: next(3) === 0 ? 4 : 5, title: p.titles[next(p.titles.length)], body: p.bodies[next(p.bodies.length)], name: `${p.name} ${i + 1}`, verified: false as const, createdAt: d.toISOString(), sample: true as const };
  });
}
