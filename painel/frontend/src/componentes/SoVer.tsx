/** Aviso curto de que este perfil vê esta parte do canal, mas não muda. Os controles ao lado ficam apagados. */
export function SoVer({ partes }: { partes: string }) {
  return <p class="so-ver">Só para ver: seu perfil não muda {partes}.</p>;
}
