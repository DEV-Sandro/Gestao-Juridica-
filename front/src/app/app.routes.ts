import { Routes } from '@angular/router';
import { LoginComponent } from './login/login';
import { ApresentacaoComponent } from './apresentacao/apresentacao.component';
import { AjudaComponent } from './ajuda/ajuda';
import { DetalhesProcessoComponent } from './detalhes-processo/detalhes-processo';
import { ModuloAdvogadoComponent } from './modulo-advogado/modulo-advogado';
import { ModuloClienteComponent } from './modulo-cliente/modulo-cliente';
import { AcceptInviteComponent } from './features/invite/accept-invite.component';
import { PoliticaPrivacidadeComponent } from './politica-privacidade/politica-privacidade';
import { InformacoesLegaisComponent } from './informacoes-legais/informacoes-legais';
import { authGuard, platformGuard, roleGuard } from './guards/role.guard';

export const routes: Routes = [
  { path: '', component: ApresentacaoComponent, pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'convite/aceitar', component: AcceptInviteComponent },
  {
    path: 'contratar',
    loadComponent: () => import('./features/contratar/contratar.component').then((m) => m.ContratarComponent)
  },
  {
    path: 'esqueci-senha',
    loadComponent: () => import('./features/senha/esqueci-senha.component').then((m) => m.EsqueciSenhaComponent)
  },
  {
    path: 'redefinir-senha',
    loadComponent: () => import('./features/senha/redefinir-senha.component').then((m) => m.RedefinirSenhaComponent)
  },
  { path: 'ajuda', component: AjudaComponent },
  { path: 'politica-de-privacidade', component: PoliticaPrivacidadeComponent },
  { path: 'termos-de-servico', component: InformacoesLegaisComponent, data: { documento: 'termos' } },
  { path: 'aviso-de-cookies', component: InformacoesLegaisComponent, data: { documento: 'cookies' } },
  { path: 'politica-de-reembolso', component: InformacoesLegaisComponent, data: { documento: 'reembolso' } },
  {
    path: 'suporte',
    canActivate: [roleGuard('ADMIN', 'ADVOGADO', 'CLIENT')],
    loadComponent: () => import('./suporte/suporte').then((m) => m.SuporteComponent)
  },

  // Rotas da Jornada
  { path: 'advogado', redirectTo: 'advogado/dashboard', pathMatch: 'full' },
  { path: 'advogado/:secao', component: ModuloAdvogadoComponent, canActivate: [roleGuard('ADMIN', 'ADVOGADO')] },
  { path: 'cliente', component: ModuloClienteComponent, canActivate: [roleGuard('CLIENT')] },
  { path: 'processo/:id', component: DetalhesProcessoComponent, canActivate: [roleGuard('ADMIN', 'ADVOGADO')] },

  // Assinatura do escritório e painel de quem administra a plataforma
  {
    path: 'assinatura',
    canActivate: [roleGuard('ADMIN', 'ADVOGADO')],
    loadComponent: () => import('./features/assinatura/assinatura.component').then((m) => m.AssinaturaComponent)
  },
  {
    path: 'plataforma',
    canActivate: [platformGuard],
    loadComponent: () => import('./features/plataforma/plataforma.component').then((m) => m.PlataformaComponent)
  },

  // Perfil & Equipe (lazy loading)
  {
    path: 'perfil',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/perfil/meu-perfil/meu-perfil.component').then(
        (m) => m.MeuPerfilComponent
      )
  },
  {
    path: 'equipe',
    canActivate: [roleGuard('ADMIN')],
    loadComponent: () =>
      import('./features/perfil/equipe/equipe.component').then((m) => m.EquipeComponent)
  },

  // Rota antiga (vamos desativar em breve)
  { path: 'dashboard', redirectTo: 'advogado/dashboard', pathMatch: 'full' }
];
