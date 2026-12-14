import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../auth.service';
import { UserRole } from '../models/app-user.model';

/**
 * Guard funcional que aceita uma lista de roles permitidos.
 * Aguarda a sessão e o perfil virem da API antes de decidir (senão o papel provisório
 * "CLIENT" bloquearia administradores ao recarregar a página).
 */
export function roleGuard(...rolesPermitidos: UserRole[]): CanActivateFn {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);

    const user = await auth.whenReady();
    if (!user) return router.createUrlTree(['/login']);
    if (rolesPermitidos.includes(user.role)) return true;
    return router.createUrlTree([user.role === 'CLIENT' ? '/cliente' : '/login']);
  };
}

/** Guard simples: exige apenas estar autenticado. */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const user = await auth.whenReady();
  return user ? true : router.createUrlTree(['/login']);
};

/** Somente quem administra a plataforma (lista de UIDs no servidor). */
export const platformGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const user = await auth.whenReady();
  if (!user) return router.createUrlTree(['/login']);
  return user.platformAdmin ? true : router.createUrlTree(['/advogado/dashboard']);
};
