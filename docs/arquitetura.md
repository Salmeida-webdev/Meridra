# Arquitetura Meridra

## Componentes

- Interface estática em ChatGPT Sites para homologação. O diretório dist também está preparado para publicação futura na Netlify.
- Gateway público Cloudflare Worker meridra-gateway, autenticando sessões e chaves, verificando acesso, franquias, idempotência e escopo de empresa.
- Workers internos meridra-prices e meridra-deadlines, acessíveis por service bindings. Os endereços workers.dev estão desativados para os dois serviços.
- Cloudflare D1 meridra-production para empresas, usuários, aplicações, chaves com hash, assinaturas, tarifas, cobertura, consumo, filas e auditoria.
- O lote síncrono aceita até 50 itens. Com Prefer: respond-async, o gateway cria um trabalho persistente e devolve 202. Um processamento em segundo plano inicia o trabalho e um cron de um minuto recupera pendências. Consulte GET /v1/jobs/{id}.
- O cache de tarifas é local ao isolate por até 60 segundos e verifica a revisão das transportadoras antes de reutilizar dados.
- O cache de resultados mantém até 256 entradas por isolate por até 60 segundos. A revisão de tarifas, cobertura e feriados integra a chave de cache. Cada consulta continua gerando seu registro e consumo próprios.

## Fluxo

1. O cliente autentica com X-API-Key.
2. O gateway valida a chave, empresa, aplicação, assinatura opcional e franquia.
3. Os serviços internos calculam preços e prazos.
4. Um lote transacional do D1 insere o consumo e as cotações. Um trigger rejeita a operação quando a franquia está esgotada ou o acesso foi revogado.
5. O gateway registra a requisição sem armazenar a chave integral.

## Segurança e limites

Senhas usam PBKDF2-SHA256 com salt individual e 100 mil iterações. Sessões e chaves aleatórias são armazenadas como SHA-256. As chaves completas são exibidas somente na criação. O painel demonstrativo usa usuários fictícios e seus poderes se restringem às empresas sintéticas. Empresas criadas pelo cadastro público ficam isoladas. Não há cobrança real.

A assinatura opcional usa HMAC-SHA256 sobre timestamp + ponto + JSON, com a representação hexadecimal SHA-256 da chave como chave HMAC. O timestamp tem tolerância de cinco minutos. Use Idempotency-Key para evitar reprocessamento.

Os dados históricos sintéticos ficam em tabelas separadas das requisições e do consumo reais. Os indicadores históricos são identificados na interface. A disponibilidade exibida é uma verificação atual do gateway e banco. Histórico de disponibilidade contínuo e alertas por canais externos exigem instrumentação adicional.

## Operação local

Node 24. Execute npm test, npm run build e node scripts/benchmark.js. Para a interface local, execute npm run serve e abra http://localhost:4173. O banco local é SQLite em memória e reinicia ao encerrar o servidor. O servidor local não representa a infraestrutura de produção.

## Publicação

Os fontes dos três Workers ficam em src. Execute node scripts/bundle.js para gerar os módulos em .build. Aplique db/schema.sql e db/queue.sql em um D1 novo, na ordem dos separadores -- @statement. Os dados iniciais ficam em db/seed.sql. Não reaplique a alteração de coluna em bancos já migrados. Configure o binding DB, os service bindings PRICES e DEADLINES e ALLOWED_ORIGINS no gateway. Configure o cron a cada minuto. As credenciais de infraestrutura permanecem fora do repositório.

## Indicadores históricos

O painel consulta agregações por mês, transportadora e região nas tabelas
`history_monthly`, `history_carriers` e `history_regions`. Após importar ou alterar
a base `historical_quotes`, execute novamente `db/analytics.sql` para atualizar os
totais. Se a importação remover grupos inteiros, limpe as agregações correspondentes
antes de reconstruí-las. As consultas operacionais continuam usando os dados atuais.
