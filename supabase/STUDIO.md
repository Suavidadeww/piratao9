# Painel e reprodução

## Ativação

1. Use o projeto dedicado e o primeiro administrador conforme o [guia do banco](README.md). Aplique as migrations em ordem, até 20261222025000_public_seo.sql. Faça backup antes de migrar. A atualização mantém os registros dos players existentes e exige nova confirmação dos direitos antes de qualquer exibição pública.
2. Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY em .env.local e no ambiente de build do Cloudflare Pages. Use a chave pública do projeto. Nunca inclua credenciais privadas no build. Para importar, siga também o [guia TMDB](TMDB.md).
3. Execute npm ci, npm run build e publique dist e as Pages Functions conforme o [guia de publicação](../PUBLICACAO.md). O servidor local do Vite não aplica os cabeçalhos do Cloudflare Pages. Confira os cabeçalhos HTTP da implantação antes de abrir o acesso.
4. Acesse /admin. Cadastre filmes e séries ou importe pelo TMDB. Crie temporadas antes de seus episódios. Edite o conteúdo para agendar a publicação em horário local. Os controles em lote atuam nos itens selecionados. A remoção de um título exclui dependências por cascata. A auditoria registra as operações de escrita.

## Players

Use o atalho Players na linha do filme, série ou episódio. Cole um link por linha, confirme a autorização e clique em Publicar. O destino já vem preenchido. O sistema reconhece o provedor, mantém a fonte principal existente e usa o primeiro link como principal quando ainda não existe um. Para enviar um arquivo .torrent, configurar legendas, salvar rascunhos ou agendar, use Cadastro completo. A aba Players também permite consultar o conjunto completo.

Escolha o filme, série ou episódio no campo Destino. Preencha nome, idioma, qualidade, ordem, tipo e URL. Informe apenas um resumo público da autorização. Nunca inclua contratos, tokens nem dados pessoais. Marque a autorização somente depois de verificar a licença. Disponível e Publicado devem estar ativos para disponibilizar a fonte. Um administrador pode testar fontes autorizadas em rascunho pelo ícone de reprodução. A seleção de Principal substitui a anterior no mesmo destino em uma transação. Se nenhuma estiver marcada, a primeira fonte disponível na ordem será selecionada.

O responsável pela publicação deve confirmar direitos territoriais, permissão de incorporação e vigência. Desmarque a autorização ou a disponibilidade ao perder os direitos. A integração não verifica contratos automaticamente. Não publique arquivos privados em buckets públicos.

| Fonte | Formato permitido |
| --- | --- |
| MP4, HLS e legenda VTT | https://REF.supabase.co/storage/v1/object/public/BUCKET/arquivo.mp4 ou .m3u8 ou .vtt |
| WebTorrent | Link magnet público v1, arquivo .torrent público de até 2 MiB ou URL HTTPS de um .torrent público do Supabase Storage |
| YouTube | https://www.youtube.com/watch?v=ID ou https://youtu.be/ID ou https://www.youtube-nocookie.com/embed/ID |
| Vimeo | https://vimeo.com/ID ou https://player.vimeo.com/video/ID |
| Bunny Stream | https://iframe.mediadelivery.net/embed/BIBLIOTECA/UUID |
| Link oficial | HTTPS em www.netflix.com, www.disneyplus.com, www.primevideo.com, tv.apple.com, www.max.com, play.hbomax.com ou globoplay.globo.com |

Os buckets de imagens do app não aceitam vídeo. Use um bucket de mídia próprio com escrita administrativa, CORS adequado, MIME correto e suporte a requisições por intervalos. Para HLS hospede manifesto, variantes e segmentos na mesma origem. Não use segredos de acesso em URLs. Para novos domínios atualize em conjunto src/services/sources.ts, a constraint valid_source em uma migration e public/_headers. Verifique a [diretiva frame-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-src).

Video.js carrega sob demanda para MP4 nos navegadores compatíveis. O HLS usa reprodução nativa ou HLS.js com seletor de variantes. Em foco, use K para pausa, J e L para saltos, M para som e F para tela cheia. Picture-in-picture, legendas, qualidade, velocidade e acesso ao progresso dependem do dispositivo e do provedor. O iframe autorizado mantém seus próprios controles. Links oficiais abrem outra aba. A retomada fica no dispositivo. Trailers oficiais usam a rota separada /titulo/ID/trailer. O TMDB fornece metadados, sem criar players.

## WebTorrent

Use exclusivamente vídeo com permissão explícita de compartilhamento P2P. O painel permite enviar um manifesto público ao bucket p9-torrents ao salvar uma fonte disponível e publicada. O manifesto contém metadados e referências, sem o vídeo. Não inclua dados privados. Para retirar o arquivo de circulação no Storage, remova também o objeto correspondente no bucket após desvincular todas as fontes que o utilizam.

O leitor aceita torrents públicos v1 com um único MP4 ou WebM, blocos de 16 KiB a 8 MiB e codecs compatíveis com o navegador. Mantenha uma fonte ativa. O manifesto deve incluir o tracker wss://tracker.openwebtorrent.com com participantes WebRTC ou uma web seed HTTPS apontando diretamente para um MP4 ou WebM público do Supabase Storage. Outras origens são descartadas. Trackers privados, pacotes de episódios e pares exclusivamente TCP ou UDP não são compatíveis.

Para magnet, cole o link completo no cadastro rápido ou escolha WebTorrent no cadastro completo. O painel extrai o identificador BTIH de 40 caracteres hexadecimais ou 32 em Base32 e salva apenas a referência interna. O leitor usa exclusivamente wss://tracker.openwebtorrent.com para localizar pares WebRTC com os metadados e o vídeo. Parâmetros extras como nome, trackers e URLs de download são descartados. Nunca cadastre torrents privados. Após o visitante aceitar, a reprodução inicia assim que houver dados. Alguns navegadores exigem um segundo toque no vídeo.

O visitante escolhe se deseja participar da rede. A reprodução exige HTTPS ou localhost, service worker e transferência de ReadableStream. Se houver uma atualização da PWA pendente, use Atualizar aplicativo antes de testar. O vídeo é lido em janelas de memória, sem armazenamento offline. Ofereça uma fonte alternativa para navegadores incompatíveis. Ao atualizar a biblioteca, valide a integração com a versão usada do armazenamento em memória. A distribuição ESM de navegador do WebTorrent 3.0.21 e a licença estão em src/vendor/webtorrent.

## Métricas e publicação

- Visualização é a abertura de uma ficha ou de uma rota individual. Impressão exige carregamento da imagem e pelo menos metade do anúncio visível. Cliques contam a ativação do link. Os eventos são indicadores operacionais, sujeitos a bloqueadores, repetição e limites. Não os use sozinhos para faturamento.
- Para anúncios use serve_ad e measure_ad. Para visualizações, a rotina record_event aceita até 120 eventos por minuto por origem informada pelo proxy. Sem o cabeçalho cf-connecting-ip o limite é compartilhado. Configure a proteção de tráfego da implantação antes de operar em escala. O dashboard mostra relatos de players ainda pendentes. Relatórios permite classificar e resolver problemas.
- Em Configurações, crie um registro por chave e publique. Cores usam #RRGGBB. Imagens e redes sociais usam URLs HTTPS. As Pages Functions geram metadados no HTML e o cliente os atualiza durante a navegação. Em Banners, associe o registro a um título publicado. Um banner pode substituir a arte mobile e adicionar uma chamada à ação aos controles padrão.
- As políticas de [segurança por linha](https://supabase.com/docs/guides/database/postgres/row-level-security) controlam a escrita administrativa no servidor. Teste em homologação com administrador ativo, usuário revogado e visitante. Verifique fontes permitidas, troca de qualidade, janela da campanha e resultados com mídia licenciada antes da publicação.