export interface RegraSenha {
  texto: string;
  ok: boolean;
}

/** Mesmas regras validadas pela API (convite) — mostra ao usuário o que falta. */
export function regrasDaSenha(senha: string): RegraSenha[] {
  return [
    { texto: 'Pelo menos 8 caracteres', ok: senha.length >= 8 },
    { texto: 'Uma letra maiúscula', ok: /[A-Z]/.test(senha) },
    { texto: 'Uma letra minúscula', ok: /[a-z]/.test(senha) },
    { texto: 'Um número', ok: /\d/.test(senha) },
    { texto: 'Um caractere especial (!@#$…)', ok: /[^A-Za-z0-9]/.test(senha) }
  ];
}

export function senhaValida(senha: string): boolean {
  return regrasDaSenha(senha).every((regra) => regra.ok);
}
