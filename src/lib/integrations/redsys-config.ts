import "server-only";
import { env, isSimulation } from "@/lib/env";
import type { RedsysConfig } from "./redsys";

/**
 * El TPV virtual solo existe cuando el banco ha dado sus tres claves y hay base de datos real.
 * Sin ellas, la app no ofrece tarjeta ni Bizum y no llama a nadie.
 */
export function redsysConfig(): RedsysConfig | null {
  if (isSimulation || !env.redsysMerchantCode || !env.redsysSecretKey) return null;
  return { merchantCode: env.redsysMerchantCode, terminal: env.redsysTerminal, secretKey: env.redsysSecretKey, env: env.redsysEnv };
}

/** Bizum es un medio de pago aparte dentro del TPV: el banco lo activa por separado. */
export function bizumEnabled(): boolean {
  return !!redsysConfig() && env.redsysBizum;
}
