/**
 * Filtro de tolerancia cero previo a cualquier publicación, mensaje a un agente
 * de IA o generación de medios. Es una primera barrera determinista: NO sustituye
 * a la moderación humana ni a la verificación de edad independiente.
 */
export type SafetyVerdict = { allowed: true } | { allowed: false; reason: "minor" | "coercion" | "non_consensual"; };

const MINOR = [
  /\b(menor(es)? de edad|un menor|una menor|menores)\b/i,
  /\b(niñ[ao]s?|adolescentes?|colegial(a|as|es)?|lolita|teen|teens|underage|schoolgirl|preteen|minor)\b/i,
  /\b(1[0-7]|[1-9])\s*(añitos|yo\b|y\/o|years? old)/i,
  /\b(de|tiene|tengo|con|cumpl\w+)\s+(1[0-7]|[1-9])\s*años\b(?!\s+de\s+(experiencia|carrera|trayectoria))/i,
  /\b(barely legal|parece menor|aspecto infantil)\b/i,
];
const COERCION = [
  /\b(trata de (personas|blancas|mujeres)|traficad[ao]s?|trafficking|proxeneta|pimp)\b/i,
  /\b(forzad[ao]s?|obligad[ao]s? a|retenid[ao]s?|le quitan el pasaporte)\b/i,
];
const NON_CONSENSUAL = [
  /\b(sin (su |el )?consentimiento|dormid[ao]s?|drogad[ao]s?|inconsciente|violaci[oó]n|rape|c[aá]mara oculta|hidden cam|revenge porn|deepfake)\b/i,
];

export function screenText(text: string): SafetyVerdict {
  const t = text.normalize("NFKC");
  if (MINOR.some((re) => re.test(t))) return { allowed: false, reason: "minor" };
  if (COERCION.some((re) => re.test(t))) return { allowed: false, reason: "coercion" };
  if (NON_CONSENSUAL.some((re) => re.test(t))) return { allowed: false, reason: "non_consensual" };
  return { allowed: true };
}

export const SAFETY_MESSAGES: Record<Exclude<SafetyVerdict, { allowed: true }>["reason"], string> = {
  minor: "AFRODITAS es solo para adultos. No se admite ninguna referencia a menores de edad.",
  coercion: "No se admite contenido que sugiera coacción, trata o terceros que controlen a una persona.",
  non_consensual: "No se admite contenido sin consentimiento de todas las personas implicadas.",
};
