import type { FamiliaFirmware } from "../api/tipos";

// Firmware da mesa. Ninguém lê o número exato pelo protocolo: o que se sabe com certeza é a FAMÍLIA, pelo jeito que a
// mesa conecta. A 1.0.3 ou mais nova pede o handshake (desafio 0xA1); a anterior não. O mapa de IDs do painel é o do 1.0.3.

/** Mesmo texto do servidor (painel/servidor/mesa.py, MOTIVO_FIRMWARE_ANTIGO): com firmware anterior o painel só olha. */
export const MOTIVO_FIRMWARE_ANTIGO =
  "A mesa está com firmware anterior ao 1.0.3. Este painel foi feito para o 1.0.3 e, nas versões anteriores, vários ajustes " +
  "ficam em outros números: mexer por aqui poderia mudar o ajuste errado. O painel só mostra a mesa até ela ser atualizada para o 1.0.3.";

export function textoFirmware(f: FamiliaFirmware | null | undefined): string {
  if (f === "novo") return "1.0.3 ou mais novo";
  if (f === "antigo") return "anterior ao 1.0.3";
  return "não identificado";
}

/** Explicação curta de onde vem a informação, para quem quiser saber. */
export function explicacaoFirmware(f: FamiliaFirmware | null | undefined): string {
  if (f === "novo") return "A mesa pediu a verificação de conexão que só existe a partir do 1.0.3. O painel foi testado com o 1.0.3.";
  if (f === "antigo") return "A mesa conectou sem a verificação que existe a partir do 1.0.3.";
  return "O painel descobre o firmware ao conectar na mesa de verdade. Na mesa simulada ou sem conexão, ele não aparece.";
}
