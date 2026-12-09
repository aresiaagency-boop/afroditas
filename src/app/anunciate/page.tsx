import type { Metadata } from "next";
import Link from "next/link";
import { CampaignRequestForm } from "@/components/ads/ad-forms";
import { Fold, GlassNotificationProvider } from "@/components/diamond";
import { Wordmark } from "@/components/shell/wordmark";
import { AD_CATEGORIES, AD_CATEGORY_IDS, MAX_CAMPAIGN_DAYS, MIN_AUDIENCE } from "@/lib/ads/catalog";

export const metadata: Metadata = { title: "Anúnciate", description: "Publicidad de marcas en el modo gratis de AFRODITAS, revisada por la casa." };

/** La página para empresas: qué se ofrece, qué no se admite y el formulario. No hace falta cuenta. */
export default function AdvertisePage() {
  const categories = AD_CATEGORY_IDS.map((id) => ({ id, name: AD_CATEGORIES[id].name }));
  return (
    <GlassNotificationProvider>
      <main id="contenido" className="ld-gutter mx-auto max-w-2xl py-10">
        <Wordmark size="lg" tagline />
        <p className="eyebrow mt-8">Para empresas</p>
        <h1 className="display mt-2 text-5xl sm:text-6xl">
          Anúnciate en <span className="display-italic plasma-text">la casa</span>
        </h1>
        <p className="mt-4 text-[var(--ink-soft)]">
          AFRODITAS es una red social para adultos. Las cuentas sin paquete ven publicidad de marcas; las de pago, ninguna. Si tu marca encaja,
          pide aquí tu campaña: la revisa una persona de la casa antes de que nadie la vea.
        </p>

        <div className="mt-7 grid gap-3">
          <Fold tone="lilac" title="Dónde sale y quién lo ve" hint="Inicio y Explorar, solo en cuentas sin paquete" open>
            <ul className="grid max-w-[66ch] list-disc gap-2 pl-5 text-[var(--ink-soft)]">
              <li>Tu anuncio sale como una tarjeta de texto en Inicio y en Explorar, con la palabra «Publicidad» y el nombre de tu marca.</li>
              <li>Lo ven solo personas adultas con cuenta y sin paquete activo.</li>
              <li>Se enseña primero a quien ha marcado tu categoría como interés, después por la sección y, si no, por turno entre todas las campañas.</li>
              <li>Una campaña dura hasta {MAX_CAMPAIGN_DAYS} días. El precio se acuerda con la casa antes de activarla.</li>
            </ul>
          </Fold>
          <Fold tone="lilac" title="Cómo se contrata" hint="Cinco pasos, sin cuenta">
            <ol className="grid max-w-[66ch] list-decimal gap-2 pl-5 text-[var(--ink-soft)]" data-ad-guide="empresa">
              <li>Rellenas el formulario de abajo con tu anuncio y tu contacto.</li>
              <li>Una persona de la casa lo revisa y te propone un paquete: Presentación (7 días), Presencia (30 días) o Patrocinio (90 días).</li>
              <li>Recibes presupuesto y condiciones por escrito. Si te encaja, lo aceptas por escrito.</li>
              <li>Pagas por transferencia y recibes tu factura.</li>
              <li>La casa activa tu campaña. Al terminar recibes tus cifras: veces enseñado y veces pulsado.</li>
            </ol>
          </Fold>
          <Fold tone="lilac" title="Qué datos recibes" hint="Cifras sumadas, nunca personas">
            <div className="grid max-w-[66ch] gap-3 text-[var(--ink-soft)]">
              <p>Recibes cuántas veces se ha enseñado tu anuncio y cuántas se ha pulsado. Nada más.</p>
              <p>
                No hay segmentación por gustos íntimos: la casa no usa para la publicidad lo que una persona elige, enciende o escribe. Tampoco se
                da ninguna cifra de público por debajo de {MIN_AUDIENCE} cuentas.
              </p>
              <p>Quien pulsa tu anuncio llega a tu web sin que sepas de qué pantalla viene.</p>
            </div>
          </Fold>
          <Fold tone="lilac" title="Qué no se admite" hint="Léelo antes de pedir">
            <ul className="grid max-w-[66ch] list-disc gap-2 pl-5 text-[var(--ink-soft)]">
              <li>Servicios sexuales, contactos, citas ni encuentros de ningún tipo.</li>
              <li>Juego y apuestas; préstamos, criptomonedas e inversiones.</li>
              <li>Medicamentos, potenciadores y productos con promesas de salud.</li>
              <li>Tabaco, vapeo, cannabis y alcohol de alta graduación; armas; publicidad política.</li>
              <li>Promesas absolutas («100 % garantizado») y enlaces que no sean https a tu propio dominio.</li>
            </ul>
          </Fold>
          <Fold tone="pink" title="Pedir una campaña" hint="Sin cuenta. Contestamos en el contacto que dejes" open>
            <CampaignRequestForm categories={categories} />
          </Fold>
        </div>
        <p className="mt-8">
          <Link href="/" className="ld-btn" data-variant="ghost" data-size="sm">
            Volver a la portada
          </Link>
        </p>
      </main>
    </GlassNotificationProvider>
  );
}
