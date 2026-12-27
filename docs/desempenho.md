# Relatório de desempenho local

Data UTC: 2026-12-27T14:02:12.331Z

Motor local em memória, execução sequencial, dados SQLite carregados previamente. Sem HTTP, Cloudflare ou serviços externos.

| Consultas | Tempo (ms) | Consultas/s | P50 (ms) | P95 (ms) | P99 (ms) | Falhas | CPU (ms) | RSS (MB) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 100 | 88.17 | 1134 | 0.414 | 2.76 | 4.388 | 0 | 103 | 56 |
| 1000 | 468.83 | 2133 | 0.239 | 1.644 | 2.677 | 0 | 506 | 57 |
| 5000 | 2252.36 | 2220 | 0.194 | 1.836 | 3.115 | 0 | 2293 | 62 |
| 10000 | 3167.76 | 3157 | 0.182 | 1.105 | 2.232 | 0 | 3196 | 63 |

Runtime v24.24.0 / linux. RSS é a memória residente do processo no fim de cada cenário. Os resultados não garantem capacidade de produção. O teste não mede rede, D1, limites de Workers ou concorrência distribuída. O teste de concorrência do gateway é executado separadamente em tests/gateway.test.js.
