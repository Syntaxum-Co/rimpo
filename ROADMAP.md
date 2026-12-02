# Roadmap

## 1. Fundação

- [x] Revisar releases e fixar a origem do fork e do SDK.
- [x] Validar no Chromium login, sync, mensagens bidirecionais e persistência após recarga com Synapse 1.166.0 e Tuwunel 2.1.0.
- [x] Validar no Chromium E2EE em duas sessões independentes e a presença exclusiva de eventos de mensagem criptografados na timeline do homeserver usado para o teste.
- [x] Montar o wrapper Tauri 2 e a matriz de builds GitHub Actions.
- [ ] Validar verificação de dispositivos, recuperação de chaves e mídia autenticada.
- [ ] Validar inicialização do Tauri 2 em WebView2, WebKitGTK, WKWebView e Android System WebView.
- [ ] Integrar o armazenamento seguro de sessão nativo.

## 2. Agentes

- [x] Implementar Gateway opcional, cadastro administrativo, identidades Matrix, adaptador OpenRouter e evento de relatório com fallback.
- [x] Validar o worker sem cliente aberto em Synapse e Tuwunel com MongoDB e Redis reais e transporte de teste para o provedor.
- [x] Permitir selecionar OpenRouter ou as APIs diretas de OpenAI, Anthropic, Qwen e DeepSeek, com autorização por provedor.
- [ ] Validar chamadas reais aos provedores com credenciais de teste e modelos autorizados.
- [x] Adicionar ação de envio com aviso de compartilhamento externo e renderizar relatórios de contas configuradas.
- [x] Implementar Agent Manager Web com cadastro, edição, histórico e autorização por sessão Matrix.
- [x] Publicar o diretório da sala a partir do Gateway, com autorização por usuário e sala.
- [ ] Adicionar gestão nativa de agentes.
- [ ] Validar uma sessão durável para agentes em salas criptografadas.

## 3. Orquestração

- Permissões, MCP, aprovações verificadas no servidor, auditoria, memória e delegação.
- Testar repetição, concorrência, expiração, limites de orçamento e tentativas de aprovação sem permissão.

## 4. Distribuição

- Navegação própria para mobile, notificações, dashboard de custos, builds, revisão de segurança e documentação.
- Verificar imagem Nginx e PWA, EXE/MSI, AppImage/DEB, DMG arm64/x64 e APK/AAB.
- Em cada plataforma, instalar o artefato e testar autenticação, troca de mensagens, sessão persistente, arquivos e E2EE antes de marcar conclusão.
