# Banco de dados do Piratao9

Veja também o [guia do painel e dos players](STUDIO.md).

## Instalação

Use um projeto Supabase dedicado com PostgreSQL 15 ou superior, Auth e Storage. Antes de migrar um banco existente, faça backup e confirme o identificador do projeto. Não aplique estas migrations em um projeto compartilhado com outro app. As permissões de autenticação afetam todo o projeto.

1. Em Authentication, desative inscrições públicas, login anônimo e provedores que não serão usados. Mantenha e-mail e senha habilitados. Cadastre a origem HTTPS real no Site URL. Não adicione redirecionamentos genéricos.
2. Na raiz, com o CLI autenticado, execute os comandos abaixo. Inspecione o histórico antes de aplicar. Em projetos com as duas primeiras migrations aplicadas manualmente, confira os esquemas e reconcilie o histórico antes de usar o CLI. Outra opção é executar no SQL Editor apenas os arquivos pendentes, em ordem numérica, cada um dentro de uma transação.

```sh
npx supabase link --project-ref REF_DO_PIRATAO9
npx supabase migration list
npx supabase db push --dry-run
npx supabase db push
```

3. Ative o hook **Custom Access Token** em Authentication → Hooks. Selecione a função Postgres `private.admin_token` do projeto. O endereço correspondente é `pg-functions://postgres/private/admin_token`. Não adicione o schema private aos schemas expostos pela Data API. O hook exige vínculo administrativo ativo para emitir ou renovar um token. As políticas RLS fazem a verificação novamente em cada consulta. Veja [Auth Hooks](https://supabase.com/docs/guides/auth/auth-hooks) e [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
4. Replique as opções de `config.jsonc` no ambiente hospedado. Aplique os [limites de Auth](https://supabase.com/docs/guides/auth/rate-limits) de 8 tentativas de entrada por IP a cada 5 minutos onde configurável, senha mínima de 14 caracteres e validade de sessão JWT de 900 segundos. O arquivo local e o comando db push não ativam as configurações remotas do Auth. Ative proteção adicional contra abuso, como CAPTCHA, se também integrar o desafio ao formulário.
5. Configure somente `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` no .env.local e nas variáveis de build do Cloudflare Pages. A chave começa com sb_publishable_. Faça novo build. Nunca coloque senha do banco, chave de serviço, token pessoal ou segredo JWT em variáveis VITE_, no repositório ou no cliente. Nenhuma chave privilegiada é necessária para o app. Para scripts de manutenção use o cofre de segredos do servidor.

## Primeiro administrador

No painel Auth → Users, crie uma conta com e-mail sob seu controle e senha única gerada por um gerenciador de senhas. Verifique a posse do e-mail antes de confirmar a conta. Copie o UUID exato do usuário. No SQL Editor privado do projeto, confirme o UUID e o e-mail e substitua os dois marcadores. O comando não aceita contas anônimas ou sem confirmação.

```sql
begin;
insert into public.admins(user_id)
select id from auth.users
where id = 'UUID_VERIFICADO'::uuid
  and lower(email) = lower('EMAIL_VERIFICADO')
  and email_confirmed_at is not null
  and not coalesce(is_anonymous,false)
returning user_id;
commit;
```

Confira que retornou exatamente o UUID esperado. O trigger cria o perfil. Não há promoção por cadastro, metadados do usuário ou formulário público. Acesse /admin e valide um rascunho em uma janela privada sem sessão. Para bloquear imediatamente a autorização no banco, execute no SQL Editor.

```sql
delete from public.admins where user_id = 'UUID_VERIFICADO'::uuid;
```

Revogue também as sessões no Auth. Um perfil desativado por `active=false` só pode ser reativado por manutenção privilegiada. Não exclua o último administrador sem um método de recuperação de acesso ao projeto.

## Modelo e compatibilidade

- As duas primeiras migrations representam o esquema original. A terceira transfere dados para 17 tabelas com RLS e mantém a cópia de origem em `private.legacy_titles`, inacessível aos clientes. Faça a reconciliação com o backup antes de decidir sobre sua retenção. O banco novo inicia vazio. O arquivo tests/legacy-seed.sql destina-se apenas ao teste da transição e não deve ser aplicado ao esquema final.
- A view `public.titles` mantém o contrato do app com security_invoker. Uma gravação do painel altera tabelas normalizadas na mesma transação. O tipo e o identificador são fixos. IDs de filmes e séries continuam sendo slugs ou UUIDs em texto para preservar URLs e favoritos. Novas entradas do painel usam UUID.
- Os estados são rascunho, publicado, agendado e arquivado. A visibilidade de um agendado começa em publish_at, em UTC, sem depender de cron. A consulta também verifica a publicação de todos os pais. O valor persistido continua agendado até uma edição. A interface converte a hora local para UTC. Recarregue o catálogo após o horário de estreia.
- Atribua exatamente um de movie_id, series_id ou episode_id a cada mídia. Posição zero identifica o vídeo e o trailer principais. Os módulos Temporadas e Episódios permitem gerenciar a estrutura completa. Mídias adicionais usam posições positivas. Para estruturas completas, use as tabelas normalizadas e os serviços tipados. Não reutilize links diretos privados como URLs do player.
- Relatórios, eventos, importações e auditoria não aceitam gravações de visitantes. A ingestão externa desses dados deve passar por um backend autorizado. Não registre tokens, senhas ou dados pessoais nos logs. A auditoria automática guarda somente ator, ação, recurso, ID e horários. Só o banco escreve o registro de auditoria.
- O limite transacional é de 240 linhas auditadas por administrador a cada minuto, incluindo alterações em cascata. Uma violação cancela a transação com PT429. Faça importações grandes em lotes. O limite não inclui solicitações recusadas ou revertidas e não substitui limitação de tráfego na borda.
- Os buckets p9-logos, p9-banners e p9-images distribuem arquivos públicos por URL. Envie somente imagens próprias ou licenciadas já liberadas para distribuição. URLs públicas continuam acessíveis mesmo que um título seja arquivado. Não use para material privado. Só administradores podem enviar, substituir, listar ou excluir pelos endpoints do Storage. O limite é de 5 MiB, com PNG, JPEG, WebP ou AVIF. Veja [controle de acesso do Storage](https://supabase.com/docs/guides/storage/security/access-control).
- A execução local com npm test usa PostgreSQL embarcado via PGlite e simula os schemas de Auth e Storage. Em homologação, valide emissão de tokens, revogação, negação de uploads anônimos e a entrega de um arquivo público pela URL. Execute os Advisors de segurança e desempenho antes do deploy. Não promova o ambiente se uma conta sem permissão receber token ou conseguir modificar conteúdo.

## Fichas individuais

Aplique 20261222013000_details.sql depois das migrations TMDB e publique novamente a função tmdb. Reimporte os títulos para preencher imagens dos episódios e títulos originais. Cadastre as plataformas oficiais autorizadas no editor, uma por linha no formato Nome | https://dominio/caminho. Não há inferência de disponibilidade pelo nome do estúdio.

Em Administração, use Botões para publicar, editar ou excluir links nas páginas públicas ou fichas. A posição define a ordem crescente no grupo de botões. No módulo Players, associe as fontes ao filme ou episódio. A ordem de exibição é independente da escolha da fonte principal.

Relatos enviados pelos visitantes ficam em public.content_reports para triagem no módulo Relatórios. O limite é de dez por hora por origem identificada no proxy. Sem o cabeçalho cf-connecting-ip o limite é compartilhado. Configure também limitação no gateway. O modo de desenvolvimento sem Supabase não envia relatos.

Apenas o catálogo local de desenvolvimento usa a adaptação de dados de episódios de TVmaze em src/modules/episodes.json, distribuída sob CC BY-SA, com atribuição em /creditos. As fichas em produção usam o catálogo do Supabase.
