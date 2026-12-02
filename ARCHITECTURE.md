# Arquitetura do rimpo

## Linha de base

| Projeto       | Referência revisada                                                                                                     | Decisão                                                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cinny         | [v4.12.8](https://github.com/cinnyapp/cinny/releases/tag/v4.12.8), `1e6412ed5b639607a8c7485f7d0b447f073fa09c`           | Fork local da release estável. React, TypeScript, Vite, PWA e Nginx vêm da mesma árvore. A tag aponta diretamente para um commit.                                                             |
| Cinny Desktop | [v4.12.8](https://github.com/cinnyapp/cinny-desktop/releases/tag/v4.12.8), `58800607f734f7625bcb4f6cb1d4e16f18f002d9`   | Reaproveitar a configuração de empacotamento Tauri 2 e o padrão de carregar a UI compilada. O wrapper trabalha na própria árvore do fork, sem submódulo nem endpoint de atualização upstream. |
| Matrix JS SDK | [v45.2.0](https://github.com/matrix-org/matrix-js-sdk/releases/tag/v45.2.0), `be4be3b1ef80082a9963afbfaa462a2b1e39feff` | Revisado como referência de API. A base Cinny fixa 41.7.0. Preservar inicialmente as APIs compatíveis com o fork, ajustar por advisory e testar antes de migrar.                              |

O Cinny [anuncia um SDK próprio](https://github.com/cinnyapp/cinny/issues/257#issuecomment-3714406704). Antes de adotá-lo, comparar login, sync, mídia autenticada, eventos customizados, interoperabilidade E2EE e migração das sessões existentes. A inicialização atual usa IndexedDB e Rust Crypto via WASM. Testar uma instância de SDK por sessão/origem e persistência de chaves após reiniciar o cliente.

O cliente e o código derivado de Cinny Desktop seguem AGPL-3.0-only. Preservar LICENSE, autoria e avisos upstream. O Matrix JS SDK declara Apache-2.0. Distribuições e serviços públicos devem disponibilizar o código-fonte correspondente à versão entregue.

## Revisão de dependências

A consulta ao npm audit encontrou 37 ocorrências no lockfile original. A atualização compatível de dependências reduziu o total para 16, incluindo uma crítica em `tar` na cadeia opcional de build de `canvas`, duas altas, doze moderadas e uma baixa. A revisão é parcial e a linha de base continua com pendências para distribuição. Avaliar atualizações maiores de Vite e plugins, i18next e React Router separadamente. O servidor Vite de desenvolvimento usa loopback por padrão.

## Cliente e servidor Matrix

A interface compartilhada acessa diretamente as APIs Client-Server do homeserver configurado. Configuração pública vem de `config.json`. As rotas da PWA preservam a navegação do Cinny. O wrapper usa hash routing e assets empacotados pelo protocolo do Tauri, com CSP e sem capacidades IPC adicionais. A seleção da origem nativa afeta o registro do service worker usado por parte da mídia autenticada. Cada WebView exige validação de origem segura, IndexedDB, WASM, SSO, download, notificações e mídia autenticada. O armazenamento atual do Cinny mantém tokens Matrix no localStorage. A distribuição nativa depende da integração com Keychain, Credential Manager, Secret Service e Android Keystore e da migração das sessões.

## Gateway independente

O Agent Gateway em `gateway/` executa FastAPI e um worker assíncrono no mesmo processo. Cada agente usa uma conta Matrix provisionada no homeserver configurado. O cliente Matrix continua acessando o homeserver diretamente. O worker lê `/sync` pela API Client-Server, persiste seu cursor após enfileirar os eventos e descarta o backlog do primeiro sync. A primeira implementação atende salas sem criptografia. A entrada em salas E2EE dependerá de um SDK com armazenamento de chaves validado.

O MongoDB guarda configurações, cursores, fila durável e histórico. Uma chave derivada da identidade Matrix, sala e evento deduplica reentregas. O Redis sinaliza trabalho disponível e contabiliza o limite diário. O worker consulta a fila persistida mesmo quando o sinal se perde. A retirada é atômica e remove o texto da fila. Uma execução interrompida depois dessa retirada fica em `processing` para reconciliação manual. O Gateway usa IDs de transação derivados da execução para publicar no Matrix.

O Gateway possui adaptadores para OpenRouter e para as APIs diretas de OpenAI, Anthropic, Qwen e DeepSeek, por trás de uma interface tipada. Os segredos vêm de arquivos externos e só são lidos pelo serviço. O operador cadastra a autorização de envio por sala, remetente e provedor. A solicitação confirma o destino com um marcador como `--openrouter` ou `--anthropic`. O job preserva o provedor confirmado e a execução verifica a configuração vigente antes do envio. O worker confirma a identidade e os vínculos de sala e consulta o estado de criptografia antes da requisição externa. Ele publica um `m.notice` como fallback e um `com.rimpo.agent.report` versão 1 referenciando o fallback. O cliente usa um diretório público no config.json para oferecer o diálogo de envio e renderizar relatórios de contas conhecidas na sala. O Gateway continua responsável pela autorização. O Agent Manager Web usa um proxy de mesma origem opcional e a sessão Matrix atual. O Gateway consulta whoami no homeserver configurado e valida uma lista de administradores controlada pelo operador. As credenciais dos agentes e dos provedores ficam no Gateway. O mesmo proxy oferece um diretório por sala para membros autorizados. O cliente consulta os agentes ativos que a sessão pode solicitar. Implantações sem o proxy podem continuar declarando o diretório estático.

## Execução e aprovação

O modelo sugere ações. Um avaliador determinístico valida tipo, esquema, agente, sala e permissões. MCP usa servidores autorizados e execução isolada com rede e recursos limitados. Ferramentas sensíveis começam negadas. Aprovações registram ação e parâmetros imutáveis, risco, expiração e identidade. O backend valida a sessão com o homeserver configurado e a permissão vigente do aprovador. A transição é atômica e vinculada a uma execução. Logs de auditoria registram decisões e custos com redação de segredos. Texto Matrix, resultados MCP e anexos entram como dados não confiáveis.

Delegações usam IDs de execução e relação pai/filho. Uma cadeia tem limite de profundidade, detecção de agentes repetidos, expiração e orçamento compartilhado. O Gateway reserva orçamento antes de enfileirar e concilia custos com uso observado.

Eventos timeline `com.rimpo.agent.{task,status,tool_call,tool_result,approval,report,delegation}` levam versão do esquema, ID de execução e payload tipado. O cliente os renderiza depois da descriptografia e verifica o remetente vinculado ao agente. O Gateway publica também `m.room.message` com resumo relacionado, adequado aos clientes convencionais, mantendo dados sensíveis fora dos fallbacks.
