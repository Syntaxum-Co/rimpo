# Syntaxum Agent Gateway

O Gateway usa uma conta Matrix existente por agente. A API administrativa roda separada da PWA e escuta em loopback no Compose. O homeserver fica fora do projeto. O worker roda ao lado da API em um único processo Uvicorn e não depende de um cliente Matrix aberto.

## Implantação

1. Crie uma conta e uma sessão Matrix dedicadas por agente no homeserver. Salve o token da sessão em `<id>.token` no diretório indicado por `SYNTAXUM_MATRIX_TOKEN_DIR`. Use um diretório de segredos provisionado fora do repositório, de preferência por um gerenciador de segredos ou em memória. Os arquivos precisam ser legíveis pelo UID 65532 do contêiner. Preserve a mesma sessão Matrix enquanto o cursor de sync estiver em uso.
2. Configure `SYNTAXUM_GATEWAY_ADMIN_FILE` com o caminho para um arquivo que contém um token de administração gerado com `openssl rand -hex 32` e `SYNTAXUM_OPENROUTER_KEY_FILE` com o arquivo que contém a chave do OpenRouter. Disponibilize ambos como segredos do deployment. Mantenha os arquivos externos ao Git e fora de backups de configuração sem criptografia.
3. Configure `MATRIX_HOMESERVER` com a URL Client-Server HTTPS. Execute `docker compose -f compose.agents.yaml up --build -d`. MongoDB e Redis ficam na rede interna. Use um único Gateway para esse conjunto de agentes e mantenha os volumes. No Dokploy, mantenha a porta administrativa privada e forneça os mesmos caminhos e mounts.
4. Faça a conta Matrix do agente ingressar nas salas autorizadas. Avise os participantes de que o comando marcado envia somente o texto selecionado e a instrução do agente ao OpenRouter e ao provedor do modelo. Configure usuários e salas que aceitaram esse uso. O Gateway não aceita convites automaticamente.

A API usa `Authorization: Bearer` com o segredo de administração. `GET /health` retorna apenas a prontidão das dependências. Cadastre o agente com `PUT /v1/agents/notes` e um documento como o seguinte.

```json
{
  "id": "notes",
  "matrix_user_id": "@notes:example.org",
  "name": "Notas",
  "description": "Organiza anotações avulsas.",
  "system_prompt": "Ajude a organizar o texto fornecido.",
  "model": "openai/gpt-4.1-mini",
  "temperature": 0.3,
  "max_tokens": 512,
  "daily_request_limit": 20,
  "enabled": true,
  "rooms": {
    "!notes:example.org": {
      "share_with_openrouter": true,
      "allowed_senders": ["@alice:example.org"]
    }
  }
}
```

Para enviar o arquivo `agent.json` a partir do host, alimente o cabeçalho via stdin.

```sh
printf 'header = "Authorization: Bearer %s"\n' "$(cat "$SYNTAXUM_GATEWAY_ADMIN_FILE")" |
  curl --fail-with-body --silent --show-error --config - \
    --request PUT --json @agent.json http://127.0.0.1:8010/v1/agents/notes
```

Use `GET /v1/agents` para listar configurações e `GET /v1/agents/notes/executions` para obter os últimos 50 registros. Envie `!agent notes --openrouter Organize estas anotações` após o primeiro sync do agente. Outra opção é iniciar a mensagem com `--openrouter` e mencionar a conta do agente com o seletor de menções do cliente. O marcador indica envio externo e é obrigatório nos dois formatos.

## Comportamento e limites

O Gateway ignora o backlog do primeiro sync, mensagens editadas, respostas de agentes registrados e salas criptografadas. Antes de chamar o provedor, confirma a conta do agente, os dois vínculos de sala e a política de envio. O operador pode desativar o agente pelo mesmo PUT. Uma chamada ao provedor já iniciada pode terminar depois da desativação. A verificação se repete antes da publicação.

Envios usam texto simples com `m.notice` e um aviso sobre o provedor. O evento `com.syntaxum.agent.report` versão 1 referencia esse fallback. O texto do usuário fica na fila MongoDB até ser consumido ou até o worker expirá-lo, sem aparecer no histórico administrativo. Jobs em execução após uma interrupção ficam no estado `processing` para reconciliação manual, porque a cobrança anterior pode ter ocorrido. O worker preserva a deduplicação caso o sync seja reentregue. O limite diário controla o número de chamadas, e o histórico registra custo em USD quando o provedor o informa.

## Testes

Em `gateway/`, instale `requirements-dev.txt` em um ambiente virtual e execute `python -m pytest`. Para o teste com infraestrutura real, informe `GATEWAY_TEST_MATRIX`, `GATEWAY_TEST_MONGODB_URI`, `GATEWAY_TEST_REDIS_URL` e `GATEWAY_TEST_PASSWORD`. Use uma URI MongoDB sem banco predefinido, serviços descartáveis e contas Matrix `alice` e `bob` com essa senha. O teste cria salas e um banco MongoDB exclusivo. A chamada HTTP ao OpenRouter usa um transporte simulado apenas nesse teste.
