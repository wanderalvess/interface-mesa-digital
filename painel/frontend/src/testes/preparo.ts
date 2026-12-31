import { afterAll } from "vitest";

// O Preact adia a limpeza dos efeitos para depois do próximo quadro (até 35 ms, por setTimeout). Sem esperar, ela às vezes rodava
// com o jsdom já desmontado ("document is not defined") e a execução falhava com todos os testes aprovados.
const esperar = globalThis.setTimeout; // o de verdade, mesmo que o arquivo use relógio falso
afterAll(() => new Promise<void>((pronto) => void esperar(pronto, 60)));
