# Publicação do Piratao9

## Cloudflare Pages

1. Faça backup e aplique as [migrations](supabase/README.md) em ordem no Supabase dedicado, incluindo 20261222023500_monetization.sql e 20261222025000_public_seo.sql. Confira o agendamento de limpeza e as políticas com perfis anônimo e administrativo.
2. Configure VITE_SITE_URL (origem HTTPS sem barra final), VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no build e em tempo de execução das Pages Functions. Complete VITE_SITE_OPERATOR e VITE_CONTACT_EMAIL no build. Use apenas valores públicos. Revise o texto das páginas legais, a base legal do tratamento, retenção, fornecedores e os canais de atendimento com o controlador antes de lançar.
3. Conecte o repositório ao Pages, com raiz do projeto, Node 24, npm run build e saída dist. Inclua functions na raiz do repositório. Enviar apenas dist não executa a geração de metadados, sitemap e verificação de região. Mantenha as políticas de conteúdo de public/_headers e functions/_middleware.ts compatíveis.
4. Confira /robots.txt, /sitemap.xml e o HTML de uma ficha sem JavaScript. Valide título, descrição, canonical, Open Graph e Movie ou TVSeries. VideoObject exige dados do trailer e sua data de publicação. Confira que o sitemap exclui rascunhos e o painel. Uma falha na consulta do sitemap retorna 503 para permitir nova tentativa.

## Publicidade

No painel, revise anunciante, criativo, URL HTTPS, autorização, período, formato, posição, prioridade e limites. Campanhas anteriores exigem nova revisão. Confirme a identificação de patrocínio nas duas larguras. Rejeite imagens que simulem controles ou downloads. Use imagens próprias ou licenciadas. Teste contato e direitos autorais com dados de homologação, confirme a chegada na caixa administrativa e marque pedidos atendidos como resolvidos. A limpeza agendada remove pedidos resolvidos após 90 dias sem alteração.

A medição direta exige visibilidade de metade do anúncio por cerca de um segundo na janela ativa. O servidor confere o recibo e exige impressão antes do clique. A janela de deduplicação é de 30 minutos. CTR é a razão percentual entre cliques e impressões. Bloqueadores, conexões compartilhadas ou troca de sessão podem alterar os números. Use proteção de tráfego no servidor e revise anomalias antes de faturar.

Deixe VITE_ADSENSE_APPROVED=false até obter aprovação, confirmar os direitos comerciais e revisar as políticas. Para ativar, configure VITE_ADSENSE_CLIENT como ca-pub- seguido de 16 dígitos, VITE_ADSENSE_SLOT com a unidade numérica e VITE_ADSENSE_APPROVED=true. Faça novo build. Desative anúncios automáticos na conta. A unidade manual entre seções depende de consentimento, região BR confirmada pelo Cloudflare e ausência de campanha direta nessa posição. Não rastreie cliques do Google por conta própria. O visitante pode rever a escolha em /cookies. Verifique [requisitos regionais do Google](https://support.google.com/adsense/answer/13554020?hl=pt-BR) antes de ampliar a região e consulte o [guia de cookies da ANPD](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/processo-guia-orientativo-cookies-e-protecao-de-dados-pessoais.pdf).

## Verificação

Execute npm ci, npx playwright install chromium, npm run build, npm run lint, npm test e npm run test:e2e. Para testar o service worker, inicie npm run preview e execute node scripts/pwa-check.mjs http://127.0.0.1:4173 em outro terminal. A PWA usa HTTPS ou localhost. O rodapé oferece instalação em navegadores que emitem o convite, atualização quando uma versão aguarda e limpeza dos dados do dispositivo. A página offline não reproduz vídeos. Gere variantes locais com node scripts/optimize.mjs ao trocar a arte.

Na página inicial em build local de produção, Lighthouse obteve 99 em desempenho e 100 em acessibilidade, boas práticas e SEO tanto no móvel quanto no desktop. A API de teste usou o catálogo local e o middleware foi executado localmente. Não houve Supabase remoto, anúncios ativos ou latência real de CDN. Repita no domínio final com os fornecedores ativos e valide instalação e atualização em aparelho Android.
