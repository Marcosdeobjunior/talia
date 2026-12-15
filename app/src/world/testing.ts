/**
 * Só para os testes: devolve a vez ao laço de eventos. Gerar um planeta prende o
 * processo por vários segundos; um teste que gera vários seguidos sem pausa pode
 * passar de 60 s sem que o Vitest leia as respostas do processo principal, e ele
 * acusa "Timeout calling onTaskUpdate" mesmo com todos os testes passando.
 */
export const yieldToEvents = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
