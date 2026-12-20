import { signal } from "@preact/signals";
import type { FamiliaFirmware } from "../api/tipos";

/** Família do firmware da mesa conectada (vem do servidor do PC ou do app direto). null = não identificado. */
export const firmwareMesa = signal<FamiliaFirmware | null>(null);
