import { definirVolumeDemo, iniciarSomDemo, pararSomDemo, somDemoDisponivel, somDemoTocando, volumeDemo } from "../estado/demoSom";
import { mostrarAviso } from "../estado/avisos";
import { modoDemo } from "../estado/mesa";

/** Só aparece no Modo Demonstração: liga a música de treino e ajusta o volume do aparelho. */
export function SomDemo() {
  if (!modoDemo.value || !somDemoDisponivel()) return null;
  const tocando = somDemoTocando.value;

  const alternar = async () => {
    if (tocando) {
      pararSomDemo();
      return;
    }
    const ok = await iniciarSomDemo();
    if (!ok) mostrarAviso("Não foi possível tocar o som da demonstração neste aparelho.", "erro");
  };

  return (
    <span class="som-demo" role="group" aria-label="Som da demonstração">
      <button
        type="button"
        class={`botao botao-fantasma som-demo-botao${tocando ? " som-demo-ligado" : ""}`}
        aria-pressed={tocando}
        aria-label={tocando ? "Parar som" : "Tocar música"}
        title="A música é de treino e só toca neste aparelho. A mesa não recebe nada."
        onClick={alternar}
      >
        {tocando ? (
          <>
            Parar<span class="so-largo"> som</span>
          </>
        ) : (
          <>
            <span class="so-largo">Tocar </span>música
          </>
        )}
      </button>
      <input
        type="range"
        class="som-demo-volume"
        min={0}
        max={100}
        step={1}
        value={Math.round(volumeDemo.value * 100)}
        aria-label="Volume da demonstração"
        onInput={(e) => definirVolumeDemo(Number((e.currentTarget as HTMLInputElement).value) / 100)}
      />
    </span>
  );
}
