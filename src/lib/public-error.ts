const PUBLIC_ERROR = Symbol.for("gorila.public-error");

/** Erro cuja mensagem pode ser mostrada ao cliente sem expor detalhes internos do servidor. */
export function publicError(message: string) {
  return Object.assign(new Error(message), { [PUBLIC_ERROR]: true });
}

export function isPublicError(error: unknown): error is Error {
  return Boolean(error && typeof error === "object" && PUBLIC_ERROR in error);
}

/** Devolve apenas mensagens marcadas como públicas; o resto é registrado no servidor e trocado por uma mensagem genérica. */
export function publicErrorMessage(error: unknown, fallback: string) {
  if (isPublicError(error)) return error.message;
  console.error("Erro interno em função de servidor", {
    name: error instanceof Error ? error.name : typeof error,
    message: error instanceof Error ? error.message : undefined,
  });
  return fallback;
}
