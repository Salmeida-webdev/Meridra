# Meridra

Plataforma demonstrativa de APIs comerciais de cotação de fretes e prazos. Inclui site comercial, portal por perfil, gateway, serviços internos, persistência Cloudflare D1 e Durable Objects, playground e faturamento simulado.

## Homologação

- Site público https://meridra.netlify.app
- Site de teste original https://meridra.boundlessanchovy32.chatgpt.site
- Gateway público https://meridra-public-gateway.lmxsds.workers.dev/health
- Selecione um perfil no login para preencher automaticamente a conta demonstrativa.
- Senha dos perfis fictícios: Meridra2026!
- O plano Demonstração tem dez consultas por período. Renove a assinatura para repetir o cenário.

## Desenvolvimento

Requer Node 24. Não há dependências externas de execução.

    npm test
    npm run build
    npm run serve
    node scripts/benchmark.js

Após o build, execute `node scripts/test-durable.js` para validar a camada SQLite operacional. A configuração Cloudflare e a separação entre catálogo D1 e persistência operacional estão em docs/publicacao-netlify.md e wrangler.public.jsonc.

O ambiente local usa SQLite em memória. O diretório dist contém o frontend estático. Os módulos src/prices.js e src/deadlines.js são serviços internos. src/worker.js implementa o gateway e o portal.

## Contratos

A especificação OpenAPI está em dist/openapi.json e a coleção Postman em dist/postman.json. Ambos podem ser baixados na documentação do portal. Crie uma aplicação e uma chave antes de chamar a API. Para lote assíncrono, envie Prefer: respond-async e acompanhe o identificador retornado.

## Verificação

Os testes locais cobrem regras de cálculo, calendário, concorrência de franquia, revogação e CORS. O script scripts/e2e-remote.js executa verificações funcionais limitadas na API própria, criando empresas QA identificadas e cancelando suas assinaturas ao terminar. Não é um teste de carga. O relatório de desempenho local está em docs/desempenho.md.

## Documentação

- docs/arquitetura.md
- docs/desempenho.md
- docs/estudo-de-caso.md
- db/schema.sql e db/queue.sql

Todas as transportadoras, tarifas, empresas históricas e cobranças são demonstrativas.

Desenvolvido por LMX Soluções Digitais/Segundo Almeida
