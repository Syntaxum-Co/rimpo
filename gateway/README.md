# rimpo Agent Gateway

O Gateway usa uma conta Matrix existente por agente. A API administrativa roda separada da PWA e escuta em loopback no Compose. O homeserver fica fora do projeto. O worker roda ao lado da API em um único processo Uvicorn e não depende de um cliente Matrix aberto.

## Implantação

1. Crie uma conta e uma sessão Matrix dedicadas por agente no homeserver. Salve o token da sessão em `<id>.token` no diretório indicado por `RIMPO_MATRIX_TOKEN_DIR`. Use um diretório de segredos provisionado fora do repositório, de preferência por um gerenciador de segredos ou em memória. Os arquivos precisam ser legíveis pelo UID 65532 do contêiner. Preserve a mesma sessão Matrix enquanto o cursor de sync estiver em uso.
2. Configure `RIMPO_GATEWAY_ADMIN_FILE` com o caminho para um arquivo que contém um token de administração gerado com `openssl rand -hex 32`. Configure as chaves dos provedores como segredos do deployment, conforme a tabela abaixo. Mantenha os arquivos externos ao Git e fora de backups de configuração sem criptografia.
3. Configure `MATRIX_HOMESERVER` com a URL Client-Server HTTPS. Execute `docker compose -f compose.agents.yaml up --build -d`. MongoDB e Redis ficam na rede interna. Use um único Gateway para esse conjunto de agentes e mantenha os volumes. No Dokploy, mantenha a porta administrativa privada e forneça os mesmos caminhos e mounts.
4. Faça a conta Matrix do agente ingressar nas salas autorizadas. Avise os participantes de que o comando marcado envia somente o texto selecionado e a instrução do agente ao provedor autorizado para a sala. Configure usuários e salas que aceitaram esse uso. O Gateway não aceita convites automaticamente.

## Provedores de IA

Escolha **AI provider** e informe o **Model ID** conforme o catálogo do provedor. A configuração é por agente. No Compose, aponte `RIMPO_PROVIDER_KEYS_DIR` para o diretório de segredos do host. Disponibilize apenas os arquivos dos provedores que pretende usar.

| Provedor             | ID           | Arquivo no diretório | Variável para arquivo de segredo em execução direta |
| -------------------- | ------------ | -------------------- | --------------------------------------------------- |
| OpenRouter           | `openrouter` | `openrouter.token`   | `OPENROUTER_API_KEY_FILE`                           |
| OpenAI               | `openai`     | `openai.token`       | `OPENAI_API_KEY_FILE`                               |
| Anthropic            | `anthropic`  | `anthropic.token`    | `ANTHROPIC_API_KEY_FILE`                            |
| Qwen / Alibaba Cloud | `qwen`       | `qwen.token`         | `QWEN_API_KEY_FILE`                                 |
| DeepSeek             | `deepseek`   | `deepseek.token`     | `DEEPSEEK_API_KEY_FILE`                             |

Os arquivos devem ser legíveis pelo UID do Gateway. As chaves permanecem no servidor. Para Qwen, ajuste `RIMPO_QWEN_REGION` para `international` (padrão), `us` ou `china`, de acordo com a região da chave DashScope. Os adaptadores de OpenAI, Qwen e DeepSeek usam Chat Completions. O adaptador Anthropic usa Messages. Em modelos OpenAI de raciocínio das famílias GPT-5, o1, o3 e o4, o Gateway usa os padrões de temperatura do provedor.

Para migrar de um Compose que usava `RIMPO_OPENROUTER_KEY_FILE`, disponibilize a mesma chave como `openrouter.token` no novo diretório. Execuções diretas continuam aceitando `OPENROUTER_API_KEY_FILE`. Autorizações antigas `share_with_openrouter: true` continuam válidas para OpenRouter.

Cada política `share_with_provider` precisa corresponder ao provedor do agente. A solicitação também leva o marcador do destino, como `--openai`, `--anthropic`, `--qwen` ou `--deepseek`. Ao trocar de provedor, autorize novamente as salas. Pedidos já enfileirados ficam vinculados ao provedor confirmado na origem. O histórico registra custo quando disponível. Os adaptadores diretos registram tokens sem estimar um valor em dólares.

## Cadastro pela API

A API usa `Authorization: Bearer` com o segredo de administração. `GET /health` retorna apenas a prontidão das dependências. Cadastre o agente com `PUT /v1/agents/notes` e um documento como o seguinte.

```json
{
  "id": "notes",
  "matrix_user_id": "@notes:example.org",
  "name": "Notas",
  "description": "Organiza anotações avulsas.",
  "system_prompt": "Ajude a organizar o texto fornecido.",
  "provider": "openrouter",
  "model": "openai/gpt-4.1-mini",
  "temperature": 0.3,
  "max_tokens": 512,
  "daily_request_limit": 20,
  "enabled": true,
  "rooms": {
    "!notes:example.org": {
      "share_with_provider": "openrouter",
      "allowed_senders": ["@alice:example.org"]
    }
  }
}
```

Para enviar o arquivo `agent.json` a partir do host, alimente o cabeçalho via stdin.

```sh
printf 'header = "Authorization: Bearer %s"\n' "$(cat "$RIMPO_GATEWAY_ADMIN_FILE")" |
  curl --fail-with-body --silent --show-error --config - \
    --request PUT --json @agent.json http://127.0.0.1:8010/v1/agents/notes
```

Use `GET /v1/agents` para listar configurações e `GET /v1/agents/notes/executions` para obter os últimos 50 registros. Envie `!agent notes --openrouter Organize estas anotações` após o primeiro sync do agente. Outra opção é iniciar a mensagem com `--openrouter` e mencionar a conta do agente com o seletor de menções do cliente. O marcador indica envio externo e é obrigatório nos dois formatos.

## Diretório estático opcional

Para implantações sem `agentManager` no `config.json`, a opção pública `agents` permite mostrar **Ask an agent** na sala. Use a mesma conta Matrix e as mesmas salas permitidas no Gateway. O arquivo publica apenas nome, conta e IDs de sala. A autorização final de remetentes continua no Gateway.

```json
{
  "agents": [
    {
      "matrixUserId": "@notes:example.org",
      "name": "Notas",
      "roomIds": ["!notes:example.org"],
      "provider": "openrouter"
    }
  ]
}
```

A ação fica oculta quando a conta do agente está fora da sala ou a sala usa E2EE. O diálogo mostra que o texto será publicado na sala e poderá seguir para o provedor selecionado. Para respostas, o cliente reconhece relatórios versão 1 enviados por uma conta configurada naquela sala. A mensagem Matrix convencional continua visível.

## Agent Manager Web

Para habilitar a gestão em **Settings → Agents**, defina `RIMPO_MATRIX_ADMINS` com os IDs Matrix completos dos administradores permitidos, separados por vírgula. O Gateway verifica a sessão de cada requisição com o endpoint `whoami` do homeserver configurado. Informe no `config.json` a URL Client-Server exata usada no login e em `MATRIX_HOMESERVER`.

```json
{
  "agentManager": {
    "homeserverUrl": "https://matrix.empresa.example"
  }
}
```

Inclua o proxy de mesma origem no deployment Web. Ao usar Docker Compose, ative os três arquivos juntos.

```sh
docker compose -f compose.yaml -f compose.agents.yaml -f compose.workspace.yaml up --build -d
```

Sirva o cliente por HTTPS. O proxy encaminha somente o namespace `/rimpo-gateway/v1/workspace/`. Em Dokploy ou outro proxy, encaminhe esse namespace para `/v1/workspace/` no Gateway, preserve o cabeçalho `Authorization` e desative cache de respostas. A interface usa a sessão Matrix atual. O token administrativo de CLI, as chaves dos provedores e os tokens das contas dos agentes continuam no servidor.

A interface permite cadastrar, editar, ativar e desativar agentes e consultar as últimas execuções. Para ativar um agente, provisione a conta e o arquivo de token conforme o guia acima. Com `agentManager` configurado, o botão da sala usa o diretório autenticado do Gateway. O cliente atualiza o diretório ao abrir a sala, ao retornar à janela e a cada 30 segundos. Alterações feitas no Agent Manager também atualizam o diretório na mesma janela. A opção estática `agents` continua disponível para implantações sem o proxy de gestão. A gestão via WebViews nativas fica para uma próxima etapa.

O diretório dinâmico verifica a sessão Matrix, o vínculo atual do usuário e da conta do agente com a sala, a política de remetentes e o estado de criptografia. Ele retorna somente nome e ID Matrix. Quando o diretório não lista uma conta, relatórios daquela conta continuam disponíveis pelas mensagens de fallback do Matrix. A autorização do Gateway é verificada novamente na hora da execução.

## Atualização de implantações anteriores

Para reutilizar os volumes existentes, execute o Compose com o mesmo nome de projeto usado no deploy anterior, por exemplo `docker compose -p syntaxum -f compose.agents.yaml up --build -d`. Renomeie as variáveis de caminhos de segredo para os nomes `RIMPO_*` acima. Use `RIMPO_MONGODB_URI=mongodb://mongo:27017/syntaxum?w=majority&journal=true` e `RIMPO_REDIS_PREFIX=syntaxum` enquanto estiver usando o banco e os contadores anteriores. Pare o Gateway anterior antes de iniciar o novo processo.

Relatórios novos usam `com.rimpo.agent.report`. As mensagens de fallback dos relatórios anteriores ficam no histórico da sala. O novo identificador do aplicativo nativo cria uma instalação separada nos sistemas que usam esse identificador para isolar dados. Planeje entrar novamente e recuperar as chaves do dispositivo conforme necessário.

## Comportamento e limites

O Gateway ignora o backlog do primeiro sync, mensagens editadas, respostas de agentes registrados e salas criptografadas. Antes de chamar o provedor, confirma a conta do agente, os dois vínculos de sala e a política de envio. O operador pode desativar o agente pelo mesmo PUT. Uma chamada ao provedor já iniciada pode terminar depois da desativação. A verificação se repete antes da publicação.

Envios usam texto simples com `m.notice` e um aviso sobre o provedor. O evento `com.rimpo.agent.report` versão 1 referencia esse fallback. O texto do usuário fica na fila MongoDB até ser consumido ou até o worker expirá-lo, sem aparecer no histórico administrativo. Jobs em execução após uma interrupção ficam no estado `processing` para reconciliação manual, porque a cobrança anterior pode ter ocorrido. O worker preserva a deduplicação caso o sync seja reentregue. O limite diário controla o número de chamadas, e o histórico registra custo em USD quando o provedor o informa.

## Testes

Em `gateway/`, instale `requirements-dev.txt` em um ambiente virtual e execute `python -m pytest`. Para o teste com infraestrutura real, informe `GATEWAY_TEST_MATRIX`, `GATEWAY_TEST_MONGODB_URI`, `GATEWAY_TEST_REDIS_URL` e `GATEWAY_TEST_PASSWORD`. Use uma URI MongoDB sem banco predefinido, serviços descartáveis e contas Matrix `alice` e `bob` com essa senha. O teste cria salas e um banco MongoDB exclusivo. A chamada HTTP ao OpenRouter usa um transporte simulado apenas nesse teste.
