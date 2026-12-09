/** Una persona de la casa: Dirección, Amante o Amado. */
export type PersonRole = "admin" | "professional" | "member";
/**
 * `temple` es la cuenta de un club (Templo). No es una persona de la red: no ve el feed, ni perfiles, ni mensajes,
 * ni ninguna pantalla de la app. Solo tiene su panel (`/templo`) y el permiso `temple.own`.
 */
export type Role = PersonRole | "temple";

export const PERMISSIONS = {
  "post.create": ["professional", "admin"],
  "post.react": ["member", "professional", "admin"],
  "comment.create": ["member", "professional", "admin"],
  "message.send": ["member", "professional", "admin"],
  "contact.request": ["member"],
  "studio.view": ["professional"],
  // Su presentación, su frase y su historia: solo la dueña de la cuenta.
  "profile.edit": ["professional"],
  "agenda.manage": ["professional"],
  "agent.run": ["professional"],
  "media.generate": ["professional"],
  "social.connect": ["professional"],
  "report.create": ["member", "professional", "admin"],
  "moderation.act": ["admin"],
  "admin.view": ["admin"],
  "experience.choose": ["member", "professional"],
  "flame.light": ["member"],
  "flame.answer": ["professional"],
  "encounter.create": ["professional"],
  "encounter.note": ["member", "professional"],
  "vault.manage": ["professional"],
  "cupid.ask": ["member"],
  "redoor.enter": ["member", "professional"],
  "redoor.propose": ["member"],
  "redoor.decide": ["professional"],
  // El palacio de El Portal Rojo: convenio y bóveda (la Amante), cámara (los dos), pedir (el Amado) y revisar (dirección).
  "redvault.manage": ["professional"],
  "redvault.record": ["member", "professional"],
  "redvault.request": ["member"],
  "redvault.moderate": ["admin"],
  // Planes de placer (solo contenido y servicios a distancia) y «Tus Finanzas».
  "plan.offer": ["professional"],
  "plan.order": ["member"],
  "finance.own": ["professional"],
  "finance.manage": ["admin"],
  // Facturación, contrato, domiciliación y cobros.
  "billing.own": ["member", "professional"],
  "billing.manage": ["admin"],
  "membership.request": ["member", "professional"],
  "membership.manage": ["admin"],
  "referral.create": ["professional"],
  "referral.answer": ["member"],
  "commission.pay": ["admin"],
  "temple.view": ["member", "professional", "admin"],
  "temple.stamp": ["member"],
  // La presencia en un Templo solo la anuncia y la quita la propia Amante. Ningún otro rol tiene este permiso.
  "temple.presence": ["professional"],
  "temple.review": ["member", "professional"],
  "conformity.give": ["member", "professional"],
  "help.request": ["professional"],
  "temple.manage": ["admin"],
  // La cuenta de un club: su ficha, su logotipo, su compromiso y su lista de Amantes invitadas. Nada más.
  "temple.own": ["temple"],
  // Contestar a la invitación de una casa y dejarla: solo la propia Amante.
  "temple.join": ["professional"],
  // Publicidad del modo gratis: Dirección revisa y activa campañas; el Amado marca (o no) qué le interesa.
  "ads.manage": ["admin"],
  "ads.preferences": ["member"],
  // El muro de fantasías: las escribe el Amado, con su apodo. Las revisa moderación (`moderation.act`).
  "fantasy.share": ["member"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export class ForbiddenError extends Error {
  constructor(permission: string) {
    super(`Permiso denegado: ${permission}`);
    this.name = "ForbiddenError";
  }
}

export function assertCan(role: Role | undefined | null, permission: Permission): void {
  if (!can(role, permission)) throw new ForbiddenError(permission);
}
