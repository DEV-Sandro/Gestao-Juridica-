import { ApplicationConfig, provideZoneChangeDetection, inject, Injector } from '@angular/core';
import { provideRouter, withInMemoryScrolling, Router } from '@angular/router';
import {
  provideHttpClient,
  withInterceptors,
  HttpInterceptorFn
} from '@angular/common/http';

import { from, throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';

// Firebase
import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideAuth, getAuth, Auth } from '@angular/fire/auth';
import { provideStorage, getStorage } from '@angular/fire/storage';
import { provideAnimations } from '@angular/platform-browser/animations';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';

import { routes } from './app.routes';
import { environment } from '../environments/environment';

const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Credenciais do escritório devem acompanhar apenas chamadas à API própria.
  if (!req.url.startsWith(`${environment.apiUrl}/api/`)) {
    return next(req);
  }
  const auth = inject(Auth);
  const injector = inject(Injector);

  // Assinatura vencida/suspensa: leva quem administra para a tela de plano; os demais veem o aviso.
  const tratar402 = (erro: any) => {
    if (erro?.status === 402 && erro?.error?.codigo === 'ASSINATURA_INATIVA') {
      const router = injector.get(Router);
      if (!router.url.startsWith('/assinatura') && !router.url.startsWith('/cliente')) {
        router.navigate(['/assinatura']);
      }
    }
    return throwError(() => erro);
  };

  return from(auth.currentUser?.getIdToken() ?? Promise.resolve(null)).pipe(
    switchMap((token) => {
      if (!token) {
        return next(req).pipe(catchError(tratar402));
      }

      const clonedReq = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        }
      });

      return next(clonedReq).pipe(catchError(tratar402));
    })
  );
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideAnimations(),
    provideRouter(routes, withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' })),
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: {
        appearance: 'outline',
        floatLabel: 'always'
      }
    },
    provideHttpClient(
      withInterceptors([authInterceptor])
    ),

    provideFirebaseApp(() => initializeApp(environment.firebase)),
    provideAuth(() => getAuth()),
    provideStorage(() => getStorage())
  ]
};
