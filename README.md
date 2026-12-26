# Piratao9

App de filmes e séries em PT-BR com React, TypeScript, React Router, Vite, Tailwind CSS, Lucide e Supabase. O visitante pode explorar o catálogo, buscar por título, ano ou gênero, ver trailers e salvar a lista no navegador. Favoritos, histórico, acessos, ordenação e preferência de rotação ficam no navegador. Não há sincronização entre dispositivos.

[Guia de publicação, PWA, SEO e publicidade](PUBLICACAO.md)

## Descoberta e reprodução

- O banner alterna a cada nove segundos. Há pausa manual, navegação por toque e preferência por movimento reduzido. Nas fileiras, use as setas laterais, deslize ou navegue entre cartazes com as teclas direcionais, Home e End.
- Em /buscar, as sugestões surgem após 300 ms. Use as setas para selecionar e Enter para abrir um título ou confirmar o termo. Filtros e paginação de 12 itens ficam na URL. A ordenação preferida é aplicada ao catálogo, à busca e às páginas de filmes e séries.
- Em /destaques, a prioridade segue o campo de destaque. Em /em-alta, as tendências seguem a ordem editorial do catálogo, configurável no painel. A popularidade segue a quantidade de avaliações. Os acessos contam visitas a títulos neste dispositivo.
- A ordem de lançamentos considera a data de estreia ou o ano, quando só ele estiver disponível. As próximas estreias usam o calendário local e as [previsões da Cineart](https://cineart.com.br/em-breve). As datas do acervo inicial podem mudar e devem ser revisadas no painel.
- O histórico local mantém até 200 registros. A fileira Continuar assistindo recupera o último vídeo incompleto de cada título. O progresso dos trailers depende da [API do YouTube](https://developers.google.com/youtube/iframe_api_reference) e do suporte à incorporação. Arquivos próprios precisam aceitar requisições HTTP de intervalo para permitir a retomada.
- As chaves locais são `piratao9:list:v1` e `piratao9:device:v1`. Limpar os dados do site remove os dados deste dispositivo.

## Desenvolvimento

Use Node.js 24 e npm. Execute na raiz do projeto.

```sh
npm ci
npm run dev
```

Abra a URL informada pelo Vite. Em desenvolvimento sem variáveis de ambiente, o aplicativo usa o catálogo de leitura em `src/modules/catalog.json` e a administração fica inativa. Se uma conexão configurada falhar, o app apresenta um erro com nova tentativa. Um catálogo remoto vazio permanece vazio.

## Ativar o Supabase

Siga a [instalação do banco e do primeiro administrador](supabase/README.md). Use todas as migrations pendentes na ordem indicada. Em produção sem configuração, o catálogo fica indisponível. Apenas o servidor de desenvolvimento sem variáveis usa o acervo local. A aplicação não substitui erros nem dados remotos ausentes por informações de teste.

## Mídia e marca

- Cartaz em proporção 2 por 3, fundo horizontal de pelo menos 1280 × 720 e arte opcional em WebP transparente. Use caminhos em `public` iniciados em / ou URLs HTTPS.
- Informe o ID de 11 caracteres de um trailer do YouTube. A disponibilidade depende do canal, da região e da permissão de incorporação. Há link direto no player.
- Para filmes, use uma URL HTTPS para vídeo MP4 compatível com o navegador. Para séries, informe um episódio por linha, por exemplo `T1 E1 — Chegada | https://example.org/episodio-1.mp4`. O catálogo inicial oferece trailers. Os vídeos completos devem ser fornecidos pelo administrador. O player usa controles nativos. A publicação expõe as URLs dos vídeos, sem DRM.
- Os dados, as notas e as artes promocionais iniciais vêm do [TMDB](https://www.themoviedb.org/). A imagem de fundo de Duna vem de [HDQWalls](https://hdqwalls.com/wallpaper/3440x1440/timothee-chalamet-as-paul-atreides-in-dune-2). O projeto não é certificado nem endossado pelo TMDB. Os títulos e materiais de divulgação pertencem aos respectivos titulares. Antes da publicação, confirme direitos de uso ou substitua as artes e os dados. Para excluir o acervo de desenvolvimento da distribuição, substitua o JSON por uma lista vazia, remova as imagens de `public/art`.
- A marca está em `public/logo.svg`. Para regenerar os ícones a partir de `public/favicon.svg`, execute `node scripts/icons.mjs`. O manifesto oferece modo independente e ícones para instalação. O catálogo e os vídeos não são armazenados para uso offline.

## Verificações

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run preview
```

O Vitest testa o catálogo e executa a migração em PostgreSQL local via PGlite, com simulação de `auth.uid()`. O Playwright verifica o Chromium nas portas 4199 e 4200 com APIs simuladas para Auth, PostgREST e API do YouTube. Use Tab, setas, Enter e Esc ou Voltar em navegadores compatíveis. A navegação dentro do player incorporado é controlada pelo YouTube.

## GitHub e Cloudflare Pages

A branch principal é `main`. O workflow em `.github/workflows/ci.yml` verifica mudanças e pull requests. Adicione o repositório ao GitHub e conecte a branch ao Cloudflare Pages.

| Configuração | Valor |
| --- | --- |
| Diretório raiz | Raiz do repositório |
| Build | `npm run build` |
| Saída | `dist` |
| Node | 24 |
| Ambiente | Variáveis de build e Functions conforme PUBLICACAO.md |

O Cloudflare Pages oferece [roteamento de SPA](https://developers.cloudflare.com/pages/configuration/serving-pages/) na ausência de um arquivo 404.html no nível superior. O arquivo `public/_headers` define a política de conteúdo. Se o Supabase usar um domínio personalizado, inclua sua origem em `connect-src`. Alterações em variáveis do Vite exigem novo build. Valide o acesso direto a /filmes, /admin e /titulo/693134-dune-part-two depois do deploy.

## Organização

- `src/components` reúne cabeçalho, cartazes, destaques e estados compartilhados.
- `src/pages` contém início, navegação, detalhes, reprodução e administração.
- `src/hooks` trata a navegação por teclado, o carregamento e a lista local.
- `src/modules` contém os filtros, a ordenação e o catálogo inicial.
- `src/services` concentra o cliente Supabase e as operações de dados.
- `src/types` valida os títulos no carregamento e antes de salvar.
- `supabase` contém as migrations e as configurações do ambiente local.

## TMDB

[Configuração, licenciamento, importação e sincronização diária](supabase/TMDB.md)

## Painel e reprodução

[Ativação, formatos aceitos, métricas e segurança](supabase/STUDIO.md)
