export type AcaoAssistenteTipo =
  | 'ABRIR_PROCESSO'
  | 'CONFIRMAR_PRAZO'
  | 'IR_FINANCEIRO'
  | 'IR_PROCESSOS'
  | 'IR_RENTABILIDADE';

export interface AcaoAssistente {
  tipo: AcaoAssistenteTipo;
  rotulo: string;
  processoId?: string;
  parametro?: string;
}

export interface AgendaAssistente {
  titulo: string;
  data: string;
  detalhes: string;
}

export interface ItemAssistente {
  id: string;
  grupo: string;
  severidade: 1 | 2 | 3;
  icone: string;
  titulo: string;
  detalhe: string;
  processoId?: string;
  confirmado?: boolean;
  agenda?: AgendaAssistente;
  acoes: AcaoAssistente[];
}

export interface GrupoAssistente {
  chave: string;
  titulo: string;
  icone: string;
  total: number;
  ocultos: number;
  itens: ItemAssistente[];
}

export interface CentralAssistente {
  geradoEm: string;
  hoje: string;
  total: number;
  urgentes: number;
  tudoEmDia: boolean;
  grupos: GrupoAssistente[];
}

export type SituacaoRentabilidade = 'OK' | 'BAIXA' | 'PREJUIZO' | 'SEM_RECEITA' | 'SEM_HORAS';

export interface LinhaRentabilidade {
  processoId?: string;
  clienteId?: string | null;
  titulo?: string;
  nome?: string;
  clienteNome?: string | null;
  honorariosRecebidos: number;
  honorariosAReceber: number;
  reembolsosRecebidos: number;
  despesasPagas: number;
  custoHoras: number;
  horas: number;
  margem: number;
  margemPercentual: number | null;
  valorRealizadoHora: number | null;
  valorContratadoHora: number | null;
  custoMedioHora: number | null;
  situacao: SituacaoRentabilidade;
  motivo: string;
}

export interface HoraSuspeita {
  id: string;
  data: string;
  minutos: number;
  descricao: string;
  processoTitulo: string;
  motivo: string;
}

export interface Rentabilidade {
  periodo: { de: string | null; ate: string | null };
  metaHora: number;
  totais: LinhaRentabilidade;
  semVinculo: LinhaRentabilidade;
  clientes: LinhaRentabilidade[];
  processos: LinhaRentabilidade[];
  atencao: { clientes: number; processos: number };
  semHoras: { clientes: number; processos: number };
  horasSuspeitas: HoraSuspeita[];
}
