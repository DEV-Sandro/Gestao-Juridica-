# JustaPro — documentação do sistema

> Referência técnica e funcional do repositório `DEV-Sandro/Gestao-Juridica-`.
>
> Esta documentação descreve o que está implementado no código. Páginas legais, preços e fluxos comerciais marcados como informativos não substituem contrato, revisão jurídica ou operação de suporte.

## 1. Visão geral

O **JustaPro** é um sistema de gestão para escritórios de advocacia. Ele reúne processos, clientes, agenda, documentos, financeiro, apontamento de horas, equipe e suporte em uma única aplicação web.

O produto tem duas áreas principais:

| Área | Objetivo |
| --- | --- |
| Site público | Apresentar o sistema, funcionalidades, planos informativos, ajuda e documentos legais. |
| Área autenticada | Permitir que a equipe do escritório administre sua operação diária. |

O endereço público configurado é `https://advocacia-sistema-80239.web.app`.

## 2. Arquitetura

```mermaid
flowchart LR
  U[Usuário] --> F[Angular no Firebase Hosting]
  F -->|/api/*| R[Rewrite do Firebase Hosting]
  R --> B[API Node.js / Express no Cloud Run]
  F --> A[Firebase Authentication]
  B --> D[Cloud Firestore]
  B --> S[Cloud Storage]
  F --> V[ViaCEP]
  F --> C[BrasilAPI CNPJ]
```

| Camada | Tecnologia | Responsabilidade |
| --- | --- | --- |
| Frontend | Angular 21, Angular Material, RxJS | Interface, formulários, navegação, tema claro/escuro e geração de documentos no navegador. |
| Hospedagem | Firebase Hosting | Entrega do frontend e encaminhamento de `/api/**` para a API. |
| Backend | Node.js 20, Express 5 | Regras de negócio, autenticação de requisições, permissões, isolamento por escritório e integrações com Firebase. |
| API hospedada | Cloud Run, região `southamerica-east1` | Execução do serviço `gestao-juridica-api`. |
| Autenticação | Firebase Authentication | Identidade do usuário e emissão de token de acesso. |
| Banco | Cloud Firestore | Processos, clientes, usuários, convites, financeiro, horas, auditoria, suporte e metadados de modelos. |
| Arquivos | Cloud Storage for Firebase | Avatares, anexos de suporte e modelos DOCX privados. |

O frontend em produção chama a API com caminho relativo (`/api`). O Firebase Hosting encaminha esse caminho para o serviço Cloud Run configurado em [`firebase.json`](firebase.json).

## 3. Multi-tenant: como os escritórios são separados

### Regra principal

Cada **escritório é um tenant**. Os usuários da mesma equipe enxergam e trabalham sobre os mesmos processos, clientes, lançamentos, horas e modelos do escritório. Usuários de outro escritório não devem acessar esses dados.

Um usuário não recebe um tenant isolado por padrão: ele pertence a um escritório. O primeiro usuário pode representar o escritório inicial; membros adicionais entram pelo fluxo de convite e passam a compartilhar o mesmo `escritorioId`.

```mermaid
flowchart TD
  A[Administrador do escritório] -->|cria convite| B[Membro recebe convite]
  B -->|aceita convite| C[Membro vinculado ao escritório]
  C --> D[Mesmos dados do escritório]
  E[Outro escritório] --> F[Outro escritorioId]
  F -. sem acesso .-> D
```

### Como o tenant é obtido

1. O usuário se autentica pelo Firebase Authentication.
2. A API valida o token recebido no cabeçalho `Authorization: Bearer <token>`.
3. A API busca o perfil em `usuarios/{uid}`.
4. Se houver `escritorioId`, ele é usado.
5. Para contas antigas sem esse campo, a API tenta localizar o convite aceito; se não encontrar, usa o próprio UID como identificação de escritório legado.

Cada novo registro operacional criado pela API recebe o `escritorioId` do usuário autenticado. Nas leituras e alterações, a API compara o `escritorioId` do registro com o do usuário.

### Proteção dos dados

- O frontend não acessa diretamente coleções operacionais do Firestore. As regras do Firestore bloqueiam essas leituras e escritas diretas.
- O backend usa o Firebase Admin SDK e faz a validação de tenant antes de listar, abrir, editar ou remover itens.
- Modelos DOCX são privados no Storage e só são baixados pela API após conferência do escritório.
- Dados antigos sem vínculo identificável não são atribuídos automaticamente a outro escritório. Eles ficam indisponíveis até revisão manual.

### Papéis de acesso

| Papel | Acesso previsto |
| --- | --- |
| `ADMIN` | Gerencia equipe, convites e papéis; trabalha com processos, clientes, documentos, financeiro e horas. |
| `ADVOGADO` | Trabalha com processos, clientes, documentos, financeiro, horas e modelos; pode consultar a equipe. |
| `CLIENT` | Acesso restrito às áreas destinadas ao cliente e a seus próprios itens quando a API disponibiliza essa visualização. Não cria lançamentos, processos ou modelos. |

O administrador convida pessoas e pode alterar o papel ou desativar membros da equipe. O papel é conferido pela API, não apenas pela interface.

## 4. Páginas e funcionalidades

### Site público

| Rota | Conteúdo |
| --- | --- |
| `/` | Página de apresentação: proposta do JustaPro, funcionalidades, visão ilustrativa, planos e links de contato/ajuda. |
| `/login` | Entrada no sistema. |
| `/convite/aceitar` | Aceitação de convite de equipe. |
| `/ajuda` | Central de ajuda pesquisável com dúvidas frequentes. |
| `/politica-de-privacidade` | Minuta de política de privacidade e link para PDF. |
| `/termos-de-servico` | Minuta de termos. |
| `/aviso-de-cookies` | Aviso de cookies e armazenamento local. |
| `/politica-de-reembolso` | Política informativa de reembolso. |

O site apresenta valores **informativos por escritório**: mensal de R$ 189,99, primeiro mês de novos assinantes por R$ 79,99 e anual de R$ 1.823,88 em parcela única, equivalente a R$ 151,99/mês. Não há checkout nem cobrança implementados no site.

### Área do advogado/escritório

A área autenticada usa o caminho `/advogado/:secao` e possui navegação lateral no computador e navegação própria em telas menores.

| Seção | O que oferece |
| --- | --- |
| Dashboard | Indicadores da operação, processos prioritários, prazos, agenda próxima, financeiro, horas e processos com maior esforço/custo. |
| Processos | Lista com busca, filtros, paginação, criação, edição, exclusão, urgência, status e abertura de detalhes. Aceita número CNJ, cliente, tipo, tribunal/vara, prazos e observações. |
| Detalhes do processo | Histórico, etapas, dados do caso, orçamento, conversão de orçamento em contrato e registro de documento gerado. |
| Clientes | Cadastro e edição de pessoa física ou jurídica, busca por nome/documento/e-mail, CPF/CNPJ, contatos e endereço. |
| Agenda | Calendário com filtros para processos, prazos, audiências, outros compromissos e vencimentos financeiros. |
| Documentos | Modelos padrão, geração de DOCX preenchido, modelos próprios do escritório e registro de documentos no processo. |
| Financeiro | Honorários, despesas, reembolsos, parcelas, vencimentos, status, resultado, resumo por período e vinculação a processo. |
| Horas | Apontamento de tempo por processo, valor/hora e custo/hora, usado nos indicadores de produtividade e custo. |
| Calculadoras | Ferramentas de apoio para prazo em dias úteis, honorários e consulta orientativa da tabela da OAB. Os resultados devem ser conferidos pelo advogado. |
| Meu perfil | Nome, cargo, telefone, OAB e avatar. |
| Equipe | Listagem, convite, alteração de papel e desativação de membros. Disponível ao administrador. |
| Suporte | Abertura e acompanhamento de chamados de bug, dúvida, sugestão ou privacidade, com anexo opcional. |

### Jornada do cliente

A rota `/cliente` existe para a visão autenticada de cliente. O acesso é protegido pela autenticação e deve mostrar apenas dados que pertençam ao cliente autenticado, quando a API disponibiliza a informação.

### Interação e acessibilidade

- Tema claro e escuro.
- Layout adaptado para celular, inclusive navegação móvel.
- Link para pular ao conteúdo, foco visível e preferência de redução de movimento.
- Botões de voltar nas páginas públicas e preservação de rota de origem ao abrir detalhes do processo.
- Central de ajuda com busca local.

## 5. APIs e serviços externos

| Serviço | Uso | Dados enviados | Observações |
| --- | --- | --- | --- |
| Firebase Authentication | Login e identidade do usuário | Credenciais/fluxo de autenticação do Firebase | Fornece o token validado pelo backend. |
| Cloud Firestore | Banco de dados | Dados operacionais cadastrados no sistema | O acesso operacional ocorre pela API. |
| Cloud Storage | Arquivos privados | Avatares, anexos e modelos DOCX | Arquivos privados, entregues após validação de acesso. |
| ViaCEP | Preenchimento de endereço a partir do CEP | Somente CEP com 8 dígitos | Preenche logradouro, bairro, cidade e UF; o usuário pode completar manualmente. |
| BrasilAPI — CNPJ | Consulta de dados cadastrais da pessoa jurídica | CNPJ informado no formulário | Busca razão social e campos de endereço disponíveis; a consulta é opcional. |
| Firebase Hosting / Cloud Run | Infraestrutura de entrega e API | Requisições do usuário ao produto | Hosting encaminha `/api/**` ao Cloud Run. |

Não há Google Analytics, pixel de anúncios ou outro script de tracking configurado no frontend. O aviso de cookies informa uso necessário para sessão e preferência de tema.

## 6. Integrações de preenchimento

### CEP

No formulário de cliente, ao informar um CEP válido, o frontend consulta o ViaCEP diretamente. O token de login não acompanha essa chamada. O retorno pode preencher:

- logradouro;
- bairro;
- cidade;
- UF.

Se o serviço estiver indisponível ou o CEP não existir, o formulário mantém o preenchimento manual disponível.

### CNPJ

No modo de pessoa jurídica, o usuário pode solicitar consulta à BrasilAPI. O retorno pode preencher razão social e endereço. A API é usada como conveniência; o usuário deve validar os dados antes de salvar.

## 7. Documentos e modelos DOCX

O sistema fornece modelos internos e permite incluir modelos próprios por escritório.

### Modelos padrão

Os modelos distribuídos no projeto incluem:

- contrato de honorários;
- declaração de hipossuficiência;
- procuração.

Os documentos são gerados no navegador com preenchimento de dados do caso e do cliente. Todo documento gerado deve ser revisado pelo advogado antes do uso.

### Modelos do escritório

- Disponíveis em **Documentos → Biblioteca de modelos → Incluir novo modelo DOCX**.
- Apenas `ADMIN` e `ADVOGADO` podem incluir e listar modelos.
- Limite de 40 modelos por escritório.
- Limite de 2 MB por arquivo.
- Aceita somente DOCX válido; arquivos com macro ou conteúdo incorporado são recusados.
- O modelo fica disponível à equipe do mesmo escritório.
- Quem criou o modelo ou o administrador pode removê-lo.

Os campos de preenchimento devem ser conferidos no modelo e no arquivo gerado. O escritório é responsável pelos direitos de uso do conteúdo que carregar.

## 8. Financeiro e produtividade

### Lançamentos

Os tipos de lançamento são `HONORARIO`, `DESPESA` e `REEMBOLSO`. Um lançamento pode estar vinculado a um processo e parcelado em até 60 parcelas.

Status possíveis:

| Status | Significado |
| --- | --- |
| `PENDENTE` | Ainda não baixado e sem atraso identificado. |
| `PAGO` | Pagamento registrado. |
| `CANCELADO` | Lançamento cancelado. |
| `ATRASADO` | Status calculado pela data de vencimento; não é gravado como status fixo. |

### Horas e custos

O apontamento de horas registra processo, descrição, data, duração em minutos, valor/hora e custo/hora. Esses dados permitem que o dashboard destaque processos que consomem mais tempo e estimar custos internos da operação.

## 9. Suporte e chamados

Usuários autenticados podem abrir chamados dos tipos `BUG`, `DUVIDA`, `SUGESTAO` ou `PRIVACIDADE`.

| Item | Regra atual |
| --- | --- |
| Assunto | De 5 a 120 caracteres. |
| Descrição | De 20 a 4.000 caracteres. |
| Anexo | Opcional; PDF, PNG, JPG ou WEBP. |
| Tamanho do anexo | Até 2,5 MB. |
| Acesso | Quem abriu vê seus próprios chamados. |
| Caixa da plataforma | Requer configurar a variável `PLATFORM_SUPPORT_UIDS` com os UIDs dos responsáveis. |

Essa configuração ainda é necessária para que os donos do software consultem a fila central de chamados no produto.

## 10. Endpoints principais da API

Todas as rotas abaixo usam o prefixo `/api`. Salvo as rotas públicas de convite e login, elas exigem token Firebase. A documentação interativa, quando a API está acessível, fica em `/api/docs`.

| Grupo | Exemplos de endpoints |
| --- | --- |
| Autenticação | `POST /login-seguro` |
| Perfil | `GET /me`, `PUT /me`, `POST /me/avatar`, `DELETE /me/avatar` |
| Equipe | `GET /equipe`, `POST /equipe/convidar`, `PUT /equipe/:uid/role`, `DELETE /equipe/:uid` |
| Convites | `GET /convites/:token`, `POST /convites/verificar-email`, `POST /convites/aceitar` |
| Clientes | `GET/POST /clientes`, `PUT/DELETE /clientes/:id` |
| Processos | `GET/POST /processos`, `GET/PUT/DELETE /processos/:id`, etapas, histórico, orçamento e documentos registrados |
| Financeiro | `GET/POST /lancamentos`, `PUT/DELETE /lancamentos/:id`, `GET /financeiro/resumo`, `GET /honorarios` |
| Horas | `GET/POST /apontamentos`, `DELETE /apontamentos/:id` |
| Modelos | `GET/POST /modelos`, `GET /modelos/:id/arquivo`, `DELETE /modelos/:id` |
| Suporte | `GET/POST /suporte/chamados`, `GET /suporte/chamados/:id/anexo`, `GET /suporte/chamados-plataforma` |

## 11. Segurança implementada

- Verificação de token Firebase no backend.
- Controle de papel (`ADMIN`, `ADVOGADO`, `CLIENT`).
- Isolamento por `escritorioId` na API.
- Firestore bloqueado para acesso operacional direto pelo navegador.
- Storage privado para DOCX e anexos; avatar com regra limitada ao próprio UID.
- Helmet e Content Security Policy no backend.
- CORS limitado aos domínios permitidos, localhost e canais de preview do Firebase.
- Limite de 300 requisições por IP a cada 15 minutos nas rotas de API.
- Limite de 10 tentativas de login a cada 15 minutos.
- Limite de 20 convites por hora.
- Validação de formato, assinatura e tamanho para anexos de suporte e modelos DOCX.
- Auditoria para ações sensíveis de processos, lançamentos e horas.

## 12. Dados pessoais, LGPD e limites conhecidos

O sistema pode receber dados pessoais e potencialmente sensíveis dentro dos dados jurídicos cadastrados pelo escritório. Por isso, somente dados necessários ao caso devem ser incluídos.

Já existe:

- minuta de política de privacidade em HTML e PDF;
- termos, aviso de cookies e política de reembolso informativos;
- registro de chamado de privacidade dentro do suporte;
- ausência de tracking de publicidade e analytics no frontend;
- isolamento lógico por escritório e papéis.

Ainda precisa ser definido antes de tratar o produto como operação comercial formal:

- razão social/nome, CNPJ quando aplicável, endereço e canal de contato do fornecedor;
- responsável/canal de privacidade e procedimento para atender titulares sem conta;
- papéis de controlador e operador com cada escritório;
- política de retenção, eliminação, exportação e backup;
- contratos, SLA, cobrança, cancelamento e suporte;
- plano de resposta a incidente;
- auditoria manual de acessibilidade e contraste em todos os fluxos;
- configuração de `PLATFORM_SUPPORT_UIDS` para a equipe que receberá chamados.

As calculadoras, a tabela da OAB, os textos legais de referência e os modelos não substituem análise do advogado nem fonte oficial atualizada.

## 13. Publicação e operação

### Ambiente atual

| Item | Configuração |
| --- | --- |
| Projeto Firebase/GCP | `advocacia-sistema-80239` |
| Site | `https://advocacia-sistema-80239.web.app` |
| Hosting | Firebase Hosting |
| API | Cloud Run, serviço `gestao-juridica-api` |
| Região | `southamerica-east1` |
| Repositório | `https://github.com/DEV-Sandro/Gestao-Juridica-` |

### Processo de deploy

O repositório **não possui GitHub Actions configurado**. Portanto, `git push` no GitHub não publica sozinho o sistema.

Para publicar uma atualização:

1. Atualizar o código no GitHub.
2. Publicar regras do Firestore/Storage quando elas mudarem.
3. Publicar o backend no Cloud Run quando a pasta `backend` mudar.
4. Executar o build do frontend.
5. Publicar o build no Firebase Hosting.

Os comandos de referência estão no [`README.md`](README.md). Há também o script [`scripts/deploy-firebase-rest.py`](scripts/deploy-firebase-rest.py) para publicar regras e Hosting usando token temporário do `gcloud`.

### Automação recomendada

O próximo passo operacional recomendado é criar um workflow GitHub Actions com credencial de deploy restrita. Ele pode:

1. Rodar testes e build em pull request.
2. Publicar preview para revisão.
3. Publicar produção somente após merge na `main`.
4. Publicar Cloud Run apenas se houver mudança no backend.

Isso evita depender de publicação manual e mantém uma trilha clara entre o commit e a versão em produção.

## 14. Estrutura de diretórios

```text
front/                 Aplicação Angular
backend/               API Express e regras de negócio
backend/templates/     Modelos DOCX de referência
docs/                  Documentos de risco e publicação
scripts/               Scripts de build, sincronização e deploy
firebase.json          Regras de Hosting e rewrite para API
firestore.rules        Regras de acesso ao Firestore
storage.rules          Regras de acesso ao Storage
```

## 15. Testes disponíveis

O repositório contém testes para:

- isolamento de escritório/tenant no backend;
- validação de modelo DOCX;
- consultas ViaCEP e BrasilAPI;
- validação de número CNJ;
- cálculos jurídicos;
- componentes Angular principais.

Antes de cada publicação, recomenda-se executar o build do frontend, os testes disponíveis e uma verificação manual dos fluxos de login, equipe, processo, cliente, agenda, financeiro, modelos DOCX e suporte.
