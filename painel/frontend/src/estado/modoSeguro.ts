import { signal } from "@preact/signals";

/**
 * Por que o painel só olha a mesa: ela respondeu como outro modelo que não a AXIOS 24S (o servidor confere a página dela).
 * null = pode escrever. O administrador pode liberar mesmo assim (POST /api/mesa/liberar-modelo).
 */
export const motivoSoLeitura = signal<string | null>(null);
