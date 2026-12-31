// Modelo da mesa. O app só conhece os números dos ajustes da AXIOS 24 S; a 24 E (a que não tem letra na frente) e as outras
// podem usar os mesmos números para ajustes diferentes. Por isso, em outro modelo o app mostra a mesa e não manda nada.

export const MODELO_DO_APP = "AXIOS24S";

/** Endereço de fábrica do Wi-Fi de cada mesa. */
export const WIFI_DE_FABRICA: ReadonlyArray<{ ip: string; modelo: string; nome: string }> = [
  { ip: "172.14.45.1", modelo: "AXIOS24S", nome: "AXIOS 24 S" },
  { ip: "172.14.51.1", modelo: "AXIOS24E", nome: "AXIOS 24 E" },
  { ip: "172.14.46.1", modelo: "AXIOS16S", nome: "AXIOS 16 S" },
  { ip: "172.14.52.1", modelo: "AXIOS16E", nome: "AXIOS 16 E" },
  { ip: "172.14.30.1", modelo: "AXIOS32", nome: "AXIOS 32" },
];

const semSeparadores = (t: string): string => t.toUpperCase().replace(/[ _-]/g, "");

export function modeloPeloEndereco(ip: string): string | null {
  return WIFI_DE_FABRICA.find((m) => m.ip === ip)?.modelo ?? null;
}

/** Por que o app só olha esta mesa. null = pode escrever (é a 24 S, ou não deu para saber, como no servidor do PC). */
export function motivoOutroModelo(modelo: string | null): string | null {
  if (modelo === null || semSeparadores(modelo) === MODELO_DO_APP) return null;
  const inicio = `A mesa respondeu como ${modelo}, e este app só foi testado na AXIOS 24S. Por segurança ele só mostra: `;
  if (semSeparadores(modelo) === "AXIOS24E") {
    return inicio + "os números dos ajustes parecem ser os mesmos, mas falta testar. O administrador pode liberar para testar, com o som baixo.";
  }
  return inicio + "escrever com os números de outro modelo poderia mexer no ajuste errado. Para controlar esta mesa, abra o endereço dela no navegador.";
}
