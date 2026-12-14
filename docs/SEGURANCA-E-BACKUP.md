# Segurança, backup e plano de incidentes — JustaPro

Atualizado em 30/11/2026. Itens marcados **[você]** exigem ação no console do Google Cloud/Firebase ou nas contas de terceiros; o código não faz isso sozinho.

## 1. O que o código já faz

| Controle | Estado |
| --- | --- |
| Isolamento por escritório | Toda leitura/escrita passa pela API e filtra por `escritorioId`. O Firestore bloqueia acesso direto do navegador (`firestore.rules`: tudo negado, inclusive as coleções novas `escritorios` e `webhookEventos`). |
| Papéis | ADMIN, ADVOGADO e CLIENT. O CLIENT só acessa `/api/portal` (parcelas dele). |
| Assinatura | Conta sem assinatura ativa recebe 402 (`ASSINATURA_INATIVA`), exceto rotas de assinatura/perfil. |
| Convites | Token de uso único com validade; só o ADMIN do escritório convida; limite de vagas por plano. |
| Anti-enumeração | `/api/contratacao` e `/api/auth/esqueci-senha` respondem sempre igual, com rate limit e campo-isca (honeypot). |
| Webhook Asaas | Exige o token `ASAAS_WEBHOOK_TOKEN` e é idempotente (`webhookEventos`). |
| Auditoria | Ações de plataforma e de equipe ficam em `auditoria`. |
| Swagger | Desligado em produção (`ENABLE_DOCS`). |
| E-mails | Templates escapam entrada e só aceitam links http(s). |

## 2. Proteção contra perda de dados (o mais importante)

Para escritório de advocacia, perder dado é pior que vazar: faça isto **antes** de cobrar o primeiro cliente.

1. **[você] Point-in-time recovery (PITR) no Firestore**, que permite voltar ao estado de qualquer minuto dos últimos 7 dias:
   `gcloud firestore databases update --database="(default)" --enable-pitr --project advocacia-sistema-80239`
2. **[você] Backup agendado diário** com retenção de 30 dias (mínimo):
   `gcloud firestore backups schedules create --database="(default)" --recurrence=daily --retention=30d --project advocacia-sistema-80239`
3. **[você] Proteção contra exclusão do banco**:
   `gcloud firestore databases update --database="(default)" --delete-protection --project advocacia-sistema-80239`
4. **[você] Versionamento do bucket do Storage** (documentos e modelos) e política de ciclo de vida para apagar versões antigas depois de 90 dias:
   `gcloud storage buckets update gs://advocacia-sistema-80239.firebasestorage.app --versioning`
5. **[você] Exportação semanal para outro bucket/região** (cópia fora do banco principal):
   `gcloud firestore export gs://SEU-BUCKET-DE-BACKUP --project advocacia-sistema-80239`
6. **Teste de restauração** a cada trimestre: restaure em um banco separado e confira. Backup que nunca foi restaurado não é backup.
7. **Exclusão lógica**: clientes arquivados ficam preservados (já é o comportamento). Não implemente exclusão definitiva pelo usuário sem retenção de 30 dias.

## 3. Segredos e acessos

- **[você] Secret Manager** para `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN` e `RESEND_API_KEY`, ligados ao serviço do Cloud Run (`--set-secrets`), em vez de variáveis em texto.
- **[você] Conta do proprietário com 2FA** (Google, GitHub, Asaas, Resend, registro do domínio). É o vetor de ataque mais provável.
- **[você]** Revisar IAM: a conta de serviço do Cloud Run só precisa de Firestore, Storage e Secret Manager.
- **[você]** Desativar provedores de login não usados no Firebase Auth (deixe só e-mail/senha).
- **[você]** Definir `PLATFORM_ADMIN_UIDS` somente com o seu UID.
- **[você]** Considerar o Firebase App Check para barrar chamadas que não vêm do seu site.
- **[você]** Alertas de orçamento no Google Cloud (uma tela de login atacada pode gerar custo).
- Girar a chave do Asaas e do Resend se alguém sem necessidade tiver visto.

## 4. E-mail (SPF, DKIM, DMARC)

Sem isso, os convites caem no spam. No Resend, adicione o domínio e publique os registros DNS que ele mostrar (SPF e DKIM); depois crie um DMARC (`v=DMARC1; p=none; rua=mailto:...`) e suba para `quarantine` quando estável. Use `MAIL_FROM` com esse domínio.

## 5. Plano de resposta a incidentes (resumo)

1. **Conter**: revogar sessões (Firebase Auth → revogar tokens do usuário), girar chaves, suspender o escritório afetado em `/plataforma`.
2. **Avaliar**: o que vazou, de quais escritórios, desde quando (use `auditoria` e os logs do Cloud Run).
3. **Comunicar**: a LGPD (art. 48) exige comunicar a ANPD e os titulares quando houver risco ou dano relevante, em prazo razoável (a ANPD indica 3 dias úteis como referência). Pelo contrato, o JustaPro (operador) deve avisar os escritórios (controladores) sem demora, em até 48 horas depois de saber. Esse prazo está na minuta do contrato.
4. **Registrar** causa, correção e lições. Guarde o registro.

## 6. Retenção sugerida

| Dado | Retenção |
| --- | --- |
| Conta ativa | Enquanto a assinatura existir |
| Após cancelamento | 90 dias em modo restrito para exportação; depois eliminação |
| Backups | Até 30 dias (podem conter dado já eliminado até expirar) |
| Auditoria e cobrança | 5 anos (obrigação fiscal/defesa em juízo) |
| Convites expirados | Eliminar após 90 dias |

## 7. Pendências de código recomendadas (não feitas)

- Exportação completa dos dados do escritório (JSON/CSV) por botão para o ADMIN, para cumprir o direito de portabilidade e a devolução no encerramento.
- Job de eliminação dos escritórios cancelados há mais de 90 dias.
- Verificação periódica do webhook (reconciliação de cobranças com a API da Asaas).
- Testes de segurança automatizados nas rotas por papel (CLIENT não acessa rotas de equipe).
