// Catalogo comercial do JustaPro. Valores em reais (BRL).
// Cliente final do escritorio (perfil CLIENT) NAO conta como usuario.
const PLANOS = {
  SOLO: {
    id: 'SOLO',
    nome: 'Solo',
    descricao: 'Para o advogado que atua sozinho.',
    limiteUsuarios: 1,
    mensal: 99,
    anual: 990
  },
  ESCRITORIO: {
    id: 'ESCRITORIO',
    nome: 'Escritório',
    descricao: 'Para escritórios de até 5 usuários.',
    limiteUsuarios: 5,
    mensal: 189.99,
    anual: 1823.88
  },
  BANCA: {
    id: 'BANCA',
    nome: 'Banca',
    descricao: 'Para equipes de até 15 usuários.',
    limiteUsuarios: 15,
    mensal: 389,
    anual: 3736
  },
  GRANDE: {
    id: 'GRANDE',
    nome: 'Grande',
    descricao: 'Mais de 15 usuários, sob consulta.',
    limiteUsuarios: 50,
    mensal: null,
    anual: null
  }
};

const CICLOS = ['MENSAL', 'ANUAL'];
const DIAS_TESTE_GRATIS = 7;
const DIAS_TOLERANCIA_INADIMPLENCIA = 5;

// Planos que podem ser contratados sozinho (com valor definido).
function planoContratavel(id) {
  const plano = PLANOS[id];
  return plano && plano.mensal != null ? plano : null;
}

function valorDoPlano(planoId, ciclo) {
  const plano = planoContratavel(planoId);
  if (!plano || !CICLOS.includes(ciclo)) return null;
  return ciclo === 'ANUAL' ? plano.anual : plano.mensal;
}

function planosPublicos() {
  return Object.values(PLANOS).map((plano) => ({ ...plano }));
}

module.exports = {
  PLANOS,
  CICLOS,
  DIAS_TESTE_GRATIS,
  DIAS_TOLERANCIA_INADIMPLENCIA,
  planoContratavel,
  valorDoPlano,
  planosPublicos
};
