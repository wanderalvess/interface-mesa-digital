import { TEMAS, aplicarTema, tema } from "../estado/tema";

/** Escolha do tema visual. Vale para o aparelho todo e fica salva nele. */
export function SeletorTema({ class: classe }: { class?: string }) {
  return (
    <span class={classe}>
      <label class="so-leitor" for="seletor-tema">
        Tema
      </label>
      <select id="seletor-tema" class="seletor" value={tema.value} onChange={(e) => aplicarTema((e.target as HTMLSelectElement).value)}>
        {TEMAS.map((t) => (
          <option key={t.id} value={t.id}>
            {t.rotulo}
          </option>
        ))}
      </select>
    </span>
  );
}
