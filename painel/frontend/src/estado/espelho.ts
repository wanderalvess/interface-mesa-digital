import { signal } from "@preact/signals";

/** Aparelho que este está seguindo (só olhando, navegando junto). `null` = controle normal. */
export const seguindo = signal<{ id: string; usuario: string } | null>(null);
