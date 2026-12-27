# Publicação Netlify

O frontend estático em `dist` usa a API `meridra-public-gateway` e o D1 `meridra-netlify`. Os serviços de preço e prazo são vinculados pelo Worker. O banco original do ChatGPT Sites permanece independente.

Execute `npm run build` e `npm test` antes de publicar. O build calcula a integridade SHA-384 do módulo e gera `dist/_headers`. A política permite scripts com hash confiável e `strict-dynamic`, sem habilitar scripts inline. A política de estilos permite os estilos inline usados pela interface.

No D1 novo, aplique os arquivos na ordem `schema.sql`, `queue.sql`, `operator-quotes.sql`, `tenancy.sql`, `seed.sql` e `analytics.sql`. As migrações com `ALTER TABLE` devem ser aplicadas uma única vez. O separador `-- @statement` delimita instruções para a API D1.

Ao selecionar um perfil de demonstração, a interface preenche o e-mail e a senha. O gateway cria um espaço isolado por navegador e mantém a seleção de espaço durante a troca de perfil na mesma aba. O token do espaço e a sessão ficam em sessionStorage. Os perfis públicos usam a senha fictícia `Meridra2026!`. A API limita a criação de espaços e as tentativas de acesso. Contas cadastradas mantêm o acesso restrito à empresa.

As tabelas de histórico originais são dados fictícios. A aplicação utiliza agregações para os indicadores. A limpeza de espaços de demonstração antigos deve ser planejada antes de uma operação prolongada.
