# Meridra — Estudo de caso

## Problema

Uma loja virtual precisa comparar fretes e prazos em seus próprios sistemas, controlar custos de integração e acompanhar o uso por aplicação.

## Solução

O Meridra oferece uma API REST com regras próprias para tarifas, cubagem, cobertura e dias úteis. O gateway controla as credenciais, a autorização e a franquia de cada empresa. O portal reúne documentação, testes, consumo, aplicações e faturamento simulado.

## Jornada demonstrada

O gestor cadastra a empresa e escolhe um plano. O desenvolvedor cria uma aplicação, gera uma chave e executa uma cotação no playground. A resposta apresenta opções e composição de preço. O consumo fica registrado no período vigente. Ao esgotar a franquia, o gateway responde 429. A renovação inicia outro período e a revogação bloqueia a chave anterior.

## Decisões técnicas

A separação dos serviços internos permite evoluir preço e prazo de forma independente. O D1 mantém os registros transacionais e o trigger protege a cota em chamadas concorrentes. As chaves não são armazenadas em texto aberto. O processamento em lote usa uma fila persistente com recuperação agendada.

## Evidências

Os testes automatizados locais estão em tests. O script de verificação funcional remota está em scripts/e2e-remote.js. O relatório docs/desempenho.md contém medições reais do motor local, com seus limites. Os dados históricos exibidos no painel são sintéticos e separados das métricas de chamadas reais.

## Limitações

As tarifas e transportadoras são fictícias. Não há cobrança ou integração com transportadoras reais. A medição local não representa uma garantia de vazão em produção. Para operação comercial real, são necessários identidade verificada, gestão de segredos, política de retenção e observabilidade contínua adequadas ao negócio.
