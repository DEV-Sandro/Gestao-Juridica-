import { Component } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { aplicarTema, AppTheme } from '../shared/theme';

type Visao = 'processos' | 'agenda' | 'financeiro';

interface PlanoVitrine {
  id: string;
  nome: string;
  publico: string;
  usuarios: string;
  mensal: number | null;
  anual: number | null;
  vagas: number | null;
  destaque?: boolean;
}

// Mesma tabela da API (backend/src/config/planos.js). Se mudar um valor, mude nos dois.
const PLANOS_VITRINE: PlanoVitrine[] = [
  { id: 'SOLO', nome: 'Solo', publico: 'Para quem advoga sozinho', usuarios: '1 usuário', mensal: 99, anual: 990, vagas: 1 },
  { id: 'ESCRITORIO', nome: 'Escritório', publico: 'Para escritórios pequenos', usuarios: 'Até 5 usuários', mensal: 189.99, anual: 1823.88, vagas: 5, destaque: true },
  { id: 'BANCA', nome: 'Banca', publico: 'Para equipes maiores', usuarios: 'Até 15 usuários', mensal: 389, anual: 3736, vagas: 15 },
  { id: 'GRANDE', nome: 'Grande', publico: 'Mais de 15 usuários', usuarios: '16+ usuários', mensal: null, anual: null, vagas: null }
];

@Component({
  selector: 'app-apresentacao',
  standalone: true,
  imports: [RouterLink, MatIconModule, CurrencyPipe],
  templateUrl: './apresentacao.component.html',
  styleUrl: './apresentacao.component.scss'
})
export class ApresentacaoComponent {
  temaAtual: AppTheme = aplicarTema(localStorage.getItem('justapro-theme'));
  visaoAtiva: Visao = 'processos';
  menuAberto = false;
  ciclo: 'MENSAL' | 'ANUAL' = 'ANUAL';
  readonly diasTeste = 7;
  readonly planos = PLANOS_VITRINE;

  precoExibido(plano: PlanoVitrine): number | null {
    return this.ciclo === 'ANUAL' ? plano.anual : plano.mensal;
  }

  equivalenteMensal(plano: PlanoVitrine): number | null {
    return plano.anual == null ? null : Math.round((plano.anual / 12) * 100) / 100;
  }

  economiaNoAno(plano: PlanoVitrine): number | null {
    return plano.anual == null || plano.mensal == null ? null : Math.round((plano.mensal * 12 - plano.anual) * 100) / 100;
  }

  /** Preço diluído por dia: ajuda a comparar com o custo de um prazo perdido, sem prometer nada. */
  precoPorDia(plano: PlanoVitrine): number | null {
    const valor = this.precoExibido(plano);
    if (valor == null) return null;
    return Math.round((valor / (this.ciclo === 'ANUAL' ? 365 : 30)) * 100) / 100;
  }

  precoPorUsuarioMes(plano: PlanoVitrine): number | null {
    if (plano.vagas == null || plano.vagas < 2) return null;
    const mensal = this.ciclo === 'ANUAL' ? plano.anual : plano.mensal;
    if (mensal == null) return null;
    const porMes = this.ciclo === 'ANUAL' ? mensal / 12 : mensal;
    return Math.round((porMes / plano.vagas) * 100) / 100;
  }

  rolarPara(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  readonly dores = [
    { icone: 'alarm_off', titulo: 'Um prazo esquecido', texto: 'Uma data perdida pode custar o processo, o cliente e a reputação. A agenda do celular não foi feita para isso.' },
    { icone: 'folder_off', titulo: 'Informação espalhada', texto: 'Planilha aqui, WhatsApp ali, pasta no computador. Na hora do aperto, ninguém acha nada.' },
    { icone: 'money_off', titulo: 'Honorários sem controle', texto: 'Quem pagou? Quem está atrasado? Quanto tempo foi gasto em cada caso? Sem resposta rápida, dinheiro fica na mesa.' }
  ];

  readonly passos = [
    { n: 1, titulo: 'Crie sua conta', texto: 'Informe os dados do escritório e valide o cartão. Nada é cobrado nos 7 dias.' },
    { n: 2, titulo: 'Cadastre seus processos', texto: 'Clientes, prazos e audiências em poucos campos.' },
    { n: 3, titulo: 'Receba os avisos', texto: 'O painel destaca o que está atrasado e o que vence primeiro.' }
  ];

  readonly confianca = [
    { icone: 'credit_card', texto: 'Nada cobrado nos 7 dias' },
    { icone: 'lock', texto: 'Dados do escritório isolados' },
    { icone: 'smartphone', texto: 'Funciona no celular' },
    { icone: 'support_agent', texto: 'Suporte em português' }
  ];

  readonly perguntas = [
    { p: 'Preciso informar cartão para testar? Vão me cobrar?', r: 'Pedimos o cartão só para confirmar que ele é válido. Nada é cobrado durante os 7 dias de teste. No oitavo dia o plano que você escolheu é cobrado automaticamente nesse cartão, a menos que você cancele antes: é um clique em Assinatura, sem ligar para ninguém e sem multa.' },
    { p: 'Posso cancelar quando quiser?', r: 'No plano mensal, sim, a qualquer momento. No anual, valem as regras da política de reembolso e dos Termos de Serviço, que você pode ler antes de contratar.' },
    { p: 'Meus clientes ocupam vaga no plano?', r: 'Não. Os clientes acessam o portal de pagamentos sem ocupar vaga. As vagas do plano são para a equipe do escritório (advogados e administradores).' },
    { p: 'Os dados de outros escritórios aparecem para mim?', r: 'Não. Cada escritório tem acesso próprio e isolado: você só vê o que é do seu escritório.' },
    { p: 'Preciso instalar alguma coisa?', r: 'Não. Funciona no navegador, no computador ou no celular, com modos claro e escuro.' },
    { p: 'E se meu escritório crescer?', r: 'Fale com a gente pela Central de Ajuda e ajustamos o plano para o novo tamanho da equipe. Para mais de 15 usuários, montamos um plano sob medida.' }
  ];

  alternarTema(): void {
    this.temaAtual = aplicarTema(this.temaAtual === 'light' ? 'dark' : 'light');
  }

  selecionarVisao(visao: Visao): void {
    this.visaoAtiva = visao;
  }

  fecharMenu(): void {
    this.menuAberto = false;
  }
}
