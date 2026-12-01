# Convenções do Syntaxum

- Leia ARCHITECTURE.md e ROADMAP.md. Mantenha as referências upstream, a licença AGPL-3.0-only e as atribuições.
- Reaproveite os fluxos do Cinny e APIs do SDK Matrix. Encapsule adaptações de plataforma e integrações opcionais. Use TypeScript para o cliente, Pydantic para validação no Gateway e contratos versionados para eventos.
- Mantenha decisões de autorização e limite no servidor. Redija tokens, parâmetros sensíveis e conteúdo privado em logs. Não inclua arquivos de segredos no Git.
- Use Node conforme .node-version, `npm ci`, `npm run typecheck`, `npm run check:eslint` e `npm run build`. Use Cargo com lockfile para o wrapper. Formate arquivos alterados com as ferramentas do projeto.
- Registre quais ambientes, artefatos e fluxos Matrix foram exercitados. Diferencie build, teste de integração e validação em dispositivo.
