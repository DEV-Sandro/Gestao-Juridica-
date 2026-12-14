# JustaPro

Aplicacao com frontend Angular no Firebase Hosting e backend Node.js/Express no Cloud Run.

## Estrutura

- `front`: SPA Angular publicada no Firebase Hosting.
- `backend`: API Express publicada no Cloud Run.
- `scripts`: scripts auxiliares do projeto.

## GitHub

Este projeto pode ser conectado ao repositorio de teste:

`https://github.com/DEV-Sandro/Gestao-Juridica-.git`

## Deploy

Antes de publicar o frontend, publique as regras de acesso, depois a API. O frontend usa
somente a API para dados de processos, clientes e financeiro. Registros antigos sao
atribuidos ao escritorio de quem os criou (incluindo membros que aceitaram convites).
Registros antigos sem autor identificavel ficam indisponiveis ate revisao manual; nao
devem ser atribuidos automaticamente a outro escritorio.

```powershell
firebase deploy --only firestore:rules,storage --project advocacia-sistema-80239
```

### 1. Publicar a API no Cloud Run

Use o projeto Firebase/GCP `advocacia-sistema-80239` e publique o backend com o servico `gestao-juridica-api`:

```powershell
gcloud run deploy gestao-juridica-api `
  --source backend `
  --project advocacia-sistema-80239 `
  --region southamerica-east1 `
  --allow-unauthenticated `
  --set-env-vars CORS_ORIGINS=https://advocacia-sistema-80239.web.app,https://advocacia-sistema-80239.firebaseapp.com,FIREBASE_PROJECT_ID=advocacia-sistema-80239,FIREBASE_STORAGE_BUCKET=advocacia-sistema-80239.firebasestorage.app
```

### 2. Gerar o build do frontend

```powershell
Set-Location front
npm install
npm run build
Set-Location ..
```

### 3. Publicar no Firebase Hosting

```powershell
firebase deploy --only hosting --project advocacia-sistema-80239
```

## Publicacao para teste (ordem importa)

1. **Migracao dos dados antigos** (antes de publicar a API nova). Primeiro simule, depois aplique:

```powershell
Set-Location backend
node scripts/migrar-escritorio-id.js            # dry-run, nao grava nada
node scripts/migrar-escritorio-id.js --aplicar  # grava escritorioId e cria os docs em escritorios
Set-Location ..
```

2. Regras e API (`firebase deploy --only firestore:rules,storage` e `gcloud run deploy ...` acima), acrescentando estas variaveis de ambiente (de preferencia via Secret Manager as chaves):

| Variavel | Para que serve |
| --- | --- |
| `FRONTEND_URL` | URL publica (links dos e-mails e logos em `/assets/email-logo*.png`) |
| `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_REPLY_TO` | Envio de e-mails (dominio verificado no Resend) |
| `ASAAS_API_KEY`, `ASAAS_BASE_URL`, `ASAAS_WEBHOOK_TOKEN` | Cobranca. Em teste use o sandbox da Asaas |
| `PLATFORM_ADMIN_UIDS` | UID(s) do dono, que acessam `/plataforma` |
| `TERMOS_VERSAO` | Versao dos termos gravada no aceite |
| `ENABLE_DOCS` | `true` apenas para liberar o Swagger |

3. Webhook da Asaas: cadastre `https://SEU-DOMINIO/api/webhooks/asaas` com o mesmo token de `ASAAS_WEBHOOK_TOKEN` (cabecalho `asaas-access-token`).
4. Frontend (`npm run build` em `front` e `firebase deploy --only hosting`).
5. Testes: `cd backend && npm test`.

## Documentos

- `docs/SEGURANCA-E-BACKUP.md`: backup, segredos, incidentes.
- `docs/CONTRATO-SAAS-E-DPA-MINUTA.md`: minuta de contrato e DPA (revisar com advogado).
- `docs/RISCOS-JURIDICOS-E-PUBLICACAO.md`: pendencias juridicas.

## Observacoes

- Em producao, o frontend usa chamadas relativas para `/api`, entao o Firebase Hosting encaminha essas rotas para o Cloud Run.
- O backend ja aceita os dominios padrao `web.app` e `firebaseapp.com` do projeto, alem de `localhost`.
- Para preview channels do Firebase Hosting, o backend tambem aceita dominios `https://advocacia-sistema-80239--<canal>.web.app`.
