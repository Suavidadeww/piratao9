# TMDB no Piratao9

## Antes de ativar

Use o projeto Supabase dedicado do Piratao9. Siga o [guia do banco](README.md) para configurar Auth, o primeiro administrador, a conexão pública e aplicar as migrations em ordem. Verifique se Cron, pg_net e Vault estão disponíveis. A migration de agendamento instala as extensões, registra o job piratao9-tmdb e deixa a sincronização desligada.

1. Solicite acesso à [API oficial](https://www.themoviedb.org/settings/api). Confira os [termos](https://www.themoviedb.org/api-terms-of-use) e a [FAQ de licenciamento](https://developer.themoviedb.org/docs/faq). Antes de operar comercialmente, obtenha a licença comercial junto ao TMDB. A configuração registra a declaração do responsável pelo app e não comprova licença. Mantenha o logotipo e a declaração em /creditos. As imagens são referências ao CDN do TMDB. Confira as autorizações aplicáveis a cada uso.
2. No projeto pit9, o Vault guarda tmdb_api_key (chave v3) e tmdb_usage (modalidade de uso). Para trocar a chave, edite o segredo no Vault. A função lê esses dois valores somente com service_role. Como alternativa, use variáveis de ambiente do servidor, que têm prioridade sobre o Vault. Copie supabase/functions/.env.example para supabase/functions/.env, ignorado pelo Git. Em TMDB_READ_TOKEN, coloque o API Read Access Token sem o prefixo Bearer ou use TMDB_API_KEY para a chave v3. Defina TMDB_USAGE como noncommercial para uso não comercial autorizado ou commercial-licensed após obter a licença. Em TMDB_CRON_SECRET, use um segredo exclusivo de 32 bytes aleatórios codificados em hexadecimal. Guarde-o no gerenciador de senhas.
3. No Vault do projeto, cadastre project_url com a origem HTTPS do projeto no formato https://REF.supabase.co sem barra final. Cadastre tmdb_cron_secret com o mesmo valor de TMDB_CRON_SECRET. Nunca use o token do TMDB como segredo do cron.
4. Confirme o projeto vinculado antes de executar os comandos na raiz.

```sh
npx supabase migration list
npx supabase secrets set --env-file supabase/functions/.env
npx supabase functions deploy tmdb --no-verify-jwt
```

O gateway aceita chamadas do Cron sem JWT. A função verifica o segredo do Vault exclusivamente para a ação sync. Para as demais ações, valida a sessão com Auth e consulta admins sob RLS do próprio usuário. As credenciais SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY são fornecidas pelo ambiente das Edge Functions. Mantenha as credenciais privadas fora do Vite, Cloudflare Pages e Git. Rotacione o segredo no Vault e na função em conjunto. Consulte o [agendamento de Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions).

## Operação

Em /admin, entre em Importar do TMDB. Selecione o tipo e pesquise por nome ou ID numérico. Também é possível escolher uma lista e paginar. A publicação de novos títulos fica marcada por padrão na importação manual. Desmarque para salvar como rascunho. A página inicial prioriza destaques definidos pelo administrador e preenche as vagas do banner com os títulos adicionados mais recentemente. Banners personalizados continuam tendo prioridade. O lote processa uma página por vez, sequencialmente. Mantenha o painel aberto até concluir. Uma falha individual não invalida os demais itens. Consulte Histórico de importações e repita falhas após verificar as causas.

Comece com um filme e uma série em rascunho. Verifique créditos, imagens, datas brasileiras quando disponíveis e trailers oficiais do YouTube em português ou, na ausência, inglês. A API pode não fornecer todos os campos. Sem título, data ou gêneros, o item é recusado. Metadados não concedem direitos de exibição. Nenhum player é criado. A exibição de episódios no player requer fontes licenciadas cadastradas separadamente.

Importar novamente mantém o status de publicação, o agendamento editorial e os players. O sistema protege os campos alterados em relação à última importação, inclusive os créditos. A proteção de cada campo persiste após a próxima sincronização. Temporadas e episódios são acrescentados quando novos, preservando os registros existentes. IDs antigos com prefixo numérico do TMDB são associados pelo tipo e prefixo, preservando os dados editoriais. Títulos cadastrados manualmente com UUID não têm correspondência automática por nome.

Em Sincronização diária, selecione hora UTC e 1 a 5 páginas por lista, marque as listas desejadas e salve. Sem listas, a rotina revisita somente os títulos importados. A publicação automática diária e a manual são independentes e valem apenas para novos registros. A sincronização de séries recentes usa 45 dias e a de estreias futuras usa 180 dias. As posições de popularidade e tendência diária valem 30 horas, as semanais valem sete dias.

O Cron verifica a fila a cada minuto. A partir da hora escolhida, prepara o lote uma vez por dia UTC. Cada chamada inicia até seis tarefas, com reserva de cinco minutos e até três tentativas por tarefa. Desativar pausa o consumo da fila. Consulte Cron, os logs da função e o histórico no painel para acompanhar falhas. Listas e buscas ficam em cache por 15 minutos, fichas e temporadas por seis horas. O limite interno é de 180 chamadas externas por minuto por projeto e 60 ações por administrador por minuto. Respostas 429 e falhas transitórias recebem espera limitada e novas tentativas. Séries extensas podem exigir nova tentativa após o preenchimento do cache.

## Validação

Execute npm test, npm run test:e2e, npm run lint, npm run build e npx deno check supabase/functions/tmdb/index.ts. O teste PostgreSQL usa PGlite com interfaces simuladas de Auth, Storage, Vault, Cron e pg_net. Em homologação, confirme a negativa de acesso sem sessão, importe um rascunho duas vezes, edite a sinopse e repita. Verifique que há apenas um registro com a edição preservada, que o visitante não vê o rascunho e que nenhum player foi adicionado. Habilite a rotina e confira uma execução real no histórico antes de liberar a publicação automática.
