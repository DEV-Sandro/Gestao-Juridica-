# Deploy do JustaPro

Como a publicacao funciona:

| Ambiente | Projeto Google | Como publica |
|---|---|---|
| **Teste** | `justapro-teste` | Automatico a cada push na `main` (se ligado) ou manual |
| **Producao** | `advocacia-sistema-80239` | **Somente manual**, e pausa esperando a sua aprovacao |

O deploy e feito pelo GitHub Actions (`.github/workflows/deploy.yml`). O login no Google Cloud e **sem chave**
(Workload Identity Federation): nao existe arquivo de senha guardado no GitHub.
Os testes (`.github/workflows/ci.yml`) rodam antes de qualquer publicacao, e se falharem nada e publicado.

> Dica de seguranca: deixe o repositorio **privado** (Settings > General > Danger Zone > Change visibility).

---

## Parte 1. Preparar o Google Cloud (uma vez por projeto)

Faca primeiro no **teste** (`justapro-teste`). Depois repita trocando o projeto para producao.
Precisa do `gcloud` instalado e logado com a sua conta (`gcloud auth login`). PowerShell:

```powershell
$PROJECT = "justapro-teste"        # na producao: advocacia-sistema-80239
$REPO    = "DEV-Sandro/Gestao-Juridica-"
$NUM     = gcloud projects describe $PROJECT --format="value(projectNumber)"
$SA      = "github-deploy@$PROJECT.iam.gserviceaccount.com"

gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com iamcredentials.googleapis.com firebasehosting.googleapis.com firebaserules.googleapis.com secretmanager.googleapis.com --project $PROJECT

gcloud iam service-accounts create github-deploy --display-name "Deploy pelo GitHub" --project $PROJECT

foreach ($r in "roles/run.admin","roles/iam.serviceAccountUser","roles/cloudbuild.builds.editor","roles/artifactregistry.writer","roles/storage.admin","roles/serviceusage.serviceUsageConsumer","roles/firebasehosting.admin","roles/firebaserules.admin","roles/datastore.indexAdmin") {
  gcloud projects add-iam-policy-binding $PROJECT --member "serviceAccount:$SA" --role $r --condition=None | Out-Null
}

gcloud iam workload-identity-pools create github --location=global --display-name "GitHub" --project $PROJECT

gcloud iam workload-identity-pools providers create-oidc github-provider --location=global --workload-identity-pool=github --issuer-uri="https://token.actions.githubusercontent.com" --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" --attribute-condition="assertion.repository=='$REPO'" --project $PROJECT

gcloud iam service-accounts add-iam-policy-binding $SA --role roles/iam.workloadIdentityUser --member "principalSet://iam.googleapis.com/projects/$NUM/locations/global/workloadIdentityPools/github/attribute.repository/$REPO" --project $PROJECT

"WIF_PROVIDER         = projects/$NUM/locations/global/workloadIdentityPools/github/providers/github-provider"
"WIF_SERVICE_ACCOUNT  = $SA"
```

Guarde os dois valores impressos no fim (`WIF_PROVIDER` e `WIF_SERVICE_ACCOUNT`): vao para o GitHub na Parte 3.

Se o projeto de teste ainda **nao tem** o servico do Cloud Run, o primeiro deploy cria. O Firebase Hosting precisa
estar ativado no projeto (Console Firebase > Hosting > Comecar).

## Parte 2. Guardar as chaves no Secret Manager (nunca no GitHub, nunca no chat)

Crie um segredo por chave. Exemplo para a chave do Asaas (cole a chave **no prompt**, nao dentro das aspas):

```powershell
gcloud secrets create asaas-api-key --replication-policy=automatic --project $PROJECT

$k = Read-Host "Cole a chave e tecle Enter"
[IO.File]::WriteAllText("$env:TEMP\segredo.txt", $k)
gcloud secrets versions add asaas-api-key --data-file="$env:TEMP\segredo.txt" --project $PROJECT
Remove-Item "$env:TEMP\segredo.txt"

# permite que o Cloud Run leia o segredo
gcloud secrets add-iam-policy-binding asaas-api-key --member "serviceAccount:$NUM-compute@developer.gserviceaccount.com" --role roles/secretmanager.secretAccessor --project $PROJECT
```

Repita para os outros: `asaas-webhook-token` (invente um valor longo e aleatorio) e `resend-api-key` (e-mails).

**Teste** usa a chave do Asaas **sandbox** (`$aact_hmlg_...`). **Producao** usa a chave de **producao** do Asaas.
Nunca misture.

## Parte 3. Configurar o GitHub

Em **Settings > Environments** crie dois ambientes: `teste` e `producao`.

- No `producao`, marque **Required reviewers** (voce) e em *Deployment branches* escolha **Selected branches: main**.
  Assim ninguem publica em producao sem a sua aprovacao.

Em cada ambiente, em **Environment variables**, cadastre:

| Variavel | Teste | Producao |
|---|---|---|
| `GCP_PROJECT_ID` | `justapro-teste` | `advocacia-sistema-80239` |
| `WIF_PROVIDER` | valor impresso na Parte 1 | idem (do projeto de producao) |
| `WIF_SERVICE_ACCOUNT` | idem | idem |
| `CORS_ORIGINS` | `https://justapro-teste.web.app,https://justapro-teste.firebaseapp.com` | `https://advocacia-sistema-80239.web.app,https://advocacia-sistema-80239.firebaseapp.com` |
| `CLOUD_RUN_SECRETS` | `ASAAS_API_KEY=asaas-api-key:latest,ASAAS_WEBHOOK_TOKEN=asaas-webhook-token:latest,RESEND_API_KEY=resend-api-key:latest` | idem |
| `CLOUD_RUN_EXTRA_ENV` | `ASAAS_BASE_URL=https://api-sandbox.asaas.com/v3@TESTE_EXIGE_CARTAO=true@FRONTEND_URL=https://justapro-teste.web.app` | `ASAAS_BASE_URL=https://api.asaas.com/v3@TESTE_EXIGE_CARTAO=true@FRONTEND_URL=https://SEU-DOMINIO` |

Observacoes:
- Em `CLOUD_RUN_EXTRA_ENV` o separador entre variaveis e o `@`. Acrescente `@MAIL_FROM=...@PLATFORM_ADMIN_UIDS=...` se precisar.
- Em **Settings > Secrets and variables > Actions > Variables** (variaveis do repositorio), crie
  `DEPLOY_TESTE_AUTOMATICO` = `true` para o teste publicar sozinho a cada push na `main`.
  Sem isso, o teste so publica quando voce rodar manualmente.

## Parte 4. Publicar

1. Suba o codigo para o GitHub (`git add . && git commit -m "..." && git push`). O workflow **Testes** roda sozinho nos pull requests.
2. **Teste:** push na `main` (automatico) ou *Actions > Deploy > Run workflow > ambiente = teste*.
3. Abra `https://justapro-teste.web.app`, faca a contratacao completa com cartao de teste do Asaas e confira
   a assinatura no painel do Asaas **sandbox**.
4. **Producao:** *Actions > Deploy > Run workflow > ambiente = producao*. O GitHub pausa e pede a sua aprovacao.
   Marque *Publicar tambem as regras* apenas quando `firestore.rules` ou `storage.rules` tiverem mudado.

O ultimo passo do deploy confere se `/api/planos` responde 200. Se nao responder, o workflow fica vermelho.

## Parte 5. Webhook do Asaas

No painel do Asaas (sandbox para o teste, producao para a producao): Integracoes > Webhooks > Novo.
- URL: `https://<projeto>.web.app/api/webhooks/asaas`
- Token de autenticacao: o mesmo valor do segredo `asaas-webhook-token`
- Eventos: `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `PAYMENT_CREDIT_CARD_CAPTURE_REFUSED`,
  `PAYMENT_CHARGEBACK_REQUESTED`, `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED`

## Antes da primeira publicacao em producao

- [ ] Fluxo completo testado no ambiente de **teste** (contratar, ativar por e-mail, assinatura no Asaas, webhook).
- [ ] Chave do Asaas de **producao** guardada no Secret Manager (nunca a de sandbox) e `ASAAS_BASE_URL` de producao.
- [ ] Textos juridicos revisados (termos, privacidade, reembolso) e dados da empresa preenchidos nas paginas legais.
- [ ] CAPTCHA no `/contratar` e limite de tentativas.
- [ ] Dados antigos migrados (registros sem autor identificavel ficam indisponiveis ate revisao manual).
- [ ] Rotina diaria de `backend/scripts/cancelar-contratacoes-expiradas.js` agendada (Cloud Scheduler + Cloud Run Job).
- [ ] Primeira contratacao real feita por voce, com plano barato, e cancelada em seguida.
