import type { Cat } from "@/app/lib/cats";
import { contactInfo } from "@/app/lib/site";

// Configurações e textos do gerador de posts para o Instagram (só admins).

/**
 * Fonte dos textos escritos na moldura (nome e informações da capa).
 * A Childos Arabic é paga e precisa de licença para uso em sites. Se o gatil
 * tiver essa licença, coloque o arquivo em web/public/fonts/ e informe o caminho
 * aqui, por exemplo: "/fonts/childos-arabic.otf".
 * Com null, o gerador usa a Chewy (a mesma fonte dos títulos do site).
 */
export const postFontFile: string | null = null;

/** Hashtags no fim da legenda. Edite à vontade (sem o #). */
export const postHashtags = [
  "adoteumgato",
  "adotenaocompre",
  "adocaoresponsavel",
  "gatosparaadocao",
  "adocaodegatos",
  "gatosdorio",
  "adocaorj",
  "riodejaneiro",
  "gatosdefrancisca",
];

/** "Fêmea"/"Macho", como aparece na barra de informações da capa. */
export const sexLabel = (sex: Cat["sex"]) => (sex === "F" ? "Fêmea" : "Macho");

/** Idade curta para a barra da capa: 0 → "Filhote", 5 → "5 meses", 28 → "2 anos". */
export function shortAge(months: number) {
  if (months < 1) return "Filhote";
  if (months < 12) return months === 1 ? "1 mês" : `${months} meses`;
  const years = Math.floor(months / 12);
  return years === 1 ? "1 ano" : `${years} anos`;
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** ["Calma", "Carinhosa", "Gosta de colo"] → "calma, carinhosa e gosta de colo" */
function joinList(items: string[]) {
  const list = items.map(lowerFirst);
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} e ${list.at(-1)}`;
}

/** Primeiras frases da história, até ~280 caracteres, sem cortar no meio. */
function storyExcerpt(story: string) {
  const text = story.replace(/\s+/g, " ").trim();
  if (text.length <= 280) return text;
  const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [];
  let out = "";
  for (const s of sentences) {
    if ((out + s).length > 280) break;
    out += s;
  }
  return (out || `${text.slice(0, 277)}…`).trim();
}

/**
 * Legenda pronta para o post: apresenta o gatinho, convida a adotar e a
 * compartilhar (o que mais aumenta o alcance) e termina com as hashtags.
 */
export function buildCaption(cat: Cat, ageText: string) {
  const female = cat.sex === "F";
  const art = female ? "a" : "o";
  const kitty = female ? "uma gatinha" : "um gatinho";

  const parts = [`🐾 ${cat.name} está procurando um lar! 🐾`];

  const intro = `${cat.name} é ${kitty} de ${ageText}`;
  parts.push(cat.traits.length ? `${intro}: ${joinList(cat.traits)} 🧡` : `${intro} 🧡`);

  if (cat.story.trim()) parts.push(storyExcerpt(cat.story));
  if (cat.vetCare.length) parts.push(`✅ ${cat.vetCare.join(" • ")}`);

  parts.push(
    `💛 Quer adotar ${art} ${cat.name}? Preencha o formulário de adoção no link da nossa bio ou mande uma mensagem no WhatsApp ${contactInfo.whatsappLabel}.`,
    `🔁 Não pode adotar agora? Compartilhe este post e marque aqui quem precisa conhecer ${art} ${cat.name}. Cada compartilhamento aumenta as chances de um final feliz!`,
    postHashtags.map((h) => `#${h}`).join(" "),
  );

  return parts.join("\n\n");
}
