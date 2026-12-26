import { isMagnetPath, magnetPath, magnetUri } from '../services/magnet'
import { providers } from '../services/sources'
import { database } from '../services/client'
import type { Records } from '../types/database'
import type { Title } from '../types/title'
import { sections } from '../modules/catalog'
export const modules = {
  movies: 'Filmes',
  series: 'Séries',
  seasons: 'Temporadas',
  episodes: 'Episódios',
  players: 'Players',
  trailers: 'Trailers',
  custom_buttons: 'Botões',
  banners: 'Banners',
  advertisements: 'Publicidade',
  advertisers: 'Anunciantes',
  site_settings: 'Configurações',
  content_reports: 'Relatórios',
  admin_audit_logs: 'Atividades',
  inquiries: 'Mensagens',
}
export type Table = keyof typeof modules
export type Row = { id: string; [key: string]: unknown }
export const states = {
  publicado: 'Publicado',
  rascunho: 'Rascunho',
  agendado: 'Agendado',
  arquivado: 'Arquivado',
}
export const reasons = {
  reproducao: 'Reprodução',
  indisponivel: 'Indisponível',
  remocao: 'Remoção',
  outro: 'Outro',
  contato: 'Contato',
  privacidade: 'Privacidade',
  direitos: 'Direitos autorais',
}
export const keys = {
  site_name: 'Nome do site',
  logo: 'Logotipo',
  favicon: 'Favicon',
  accent: 'Cor de destaque',
  action: 'Cor dos botões',
  description: 'Descrição SEO',
  seo_title: 'Título SEO',
  instagram: 'Instagram',
  facebook: 'Facebook',
  contact: 'Contato',
  support_url: 'Suporte',
}
export type Field = [string, string, (string | Record<string, string>)?, boolean?]
export async function all(table: Table) {
  const list: Row[] = []
  for (;;) {
    const { data, error } = await database()
      .from(table)
      .select('*')
      .order('created_at', { ascending: false })
      .order('id')
      .range(list.length, list.length + 199)
    if (error) throw error
    list.push(...(data ?? []))
    if (!data || data.length < 200) return list
  }
}
export type Options = Record<string, string>
export function fields(t: Table, titles: Title[], refs: Record<string, Options>): Field[] {
  const movies: Options = {},
    series: Options = {}
  for (const item of titles)
    (item.kind === 'filme' ? movies : series)[item.id] = item.title + ' · ' + item.year
  const targets: Options = {}
  for (const [prefix, options] of Object.entries({
    movie_id: movies,
    series_id: series,
    ...(t === 'banners' ? {} : { episode_id: refs.episodes ?? {} }),
    ...(t === 'custom_buttons'
      ? { page_path: { '/': 'Início', '/creditos': 'Créditos', ...sections } }
      : {}),
  }))
    for (const [id, label] of Object.entries(options)) targets[prefix + ':' + id] = label
  const target: Field = ['target', 'Destino', targets]
  const order: Field = ['position', 'Ordem', 'number']
  const name: Field = ['label', 'Nome']
  const url: Field = ['url', 'URL HTTPS', 'url']
  const image: Field = ['image', 'Imagem desktop', 'asset']
  const primary: Field = ['primary', 'Principal', 'checkbox']
  const dates: Field[] = [
    ['publish_at', 'Início', 'datetime-local', true],
    ['expires_at', 'Término', 'datetime-local', true],
  ]
  const specs: Partial<Record<Table, Field[]>> = {
    seasons: [
      ['series_id', 'Série', series],
      ['number', 'Número', 'number'],
      ['title', 'Nome'],
    ],
    episodes: [
      ['season_id', 'Temporada', refs.seasons ?? {}],
      ['number', 'Número', 'number'],
      ['title', 'Nome'],
      ['synopsis', 'Descrição', 'textarea', true],
      ['runtime', 'Duração em minutos', 'number', true],
      ['air_date', 'Lançamento', 'date', true],
      ['still', 'Imagem', 'asset', true],
    ],
    players: [
      target,
      name,
      ['provider', 'Tipo', providers],
      ['url', 'Link HTTPS ou magnet', 'url'],
      ['language', 'Idioma'],
      ['quality', 'Qualidade'],
      ['sort_order', 'Ordem', 'number'],
      primary,
      ['subtitles', 'Legendas WebVTT (URL HTTPS)', 'url', true],
      ['availability', 'Informações de disponibilidade', 'text', true],
      ['rights', 'Autorização ou licença (sem dados privados)'],
      ['available', 'Disponível', 'checkbox'],
      ['authorized', 'Confirmo que tenho autorização para reproduzir esta fonte', 'checkbox'],
    ],
    trailers: [
      target,
      name,
      ['youtube_id', 'ID do trailer oficial no YouTube'],
      ['uploaded_on', 'Data de publicação no YouTube', 'date', true],
      primary,
    ],
    custom_buttons: [
      target,
      name,
      url,
      [
        'icon',
        'Ícone',
        {
          link: 'Link',
          play: 'Play',
          ticket: 'Ingresso',
          star: 'Estrela',
          globe: 'Globo',
          info: 'Informações',
          tv: 'TV',
          gift: 'Presente',
        },
      ],
      ['color', 'Cor', 'color'],
      ['behavior', 'Comportamento', { new: 'Nova aba', same: 'Mesma aba', copy: 'Copiar' }],
      order,
    ],
    banners: [
      target,
      ['title', 'Título'],
      ['description', 'Descrição', 'textarea'],
      image,
      ['mobile_image', 'Imagem mobile', 'asset', true],
      ['cta', 'Texto do botão', 'text', true],
      ['destination', 'Destino do botão', 'url', true],
      order,
      ...dates,
    ],
    advertisers: [name, ['contact', 'Contato', 'text', true]],
    advertisements: [
      name,
      ['advertiser_id', 'Anunciante', refs.advertisers ?? {}],
      [
        'slot',
        'Posição',
        {
          home: 'Início',
          between: 'Entre seções',
          details: 'Ficha',
          player: 'Abaixo do player',
          sidebar: 'Lateral desktop',
          search: 'Pesquisa',
          footer: 'Rodapé',
        },
      ],
      [
        'format',
        'Formato',
        {
          banner: 'Banner de imagem',
          responsive: 'Anúncio responsivo',
          card: 'Card patrocinado',
          sponsored: 'Conteúdo patrocinado',
          button: 'Botão patrocinado',
          linked: 'Banner com link externo',
        },
      ],
      ['headline', 'Título público', 'text', true],
      ['copy_text', 'Descrição', 'textarea', true],
      ['image', 'Imagem desktop', 'asset', true],
      ['mobile_image', 'Imagem mobile', 'asset', true],
      ['url', 'Destino HTTPS (opcional para banner de imagem)', 'url', true],
      ['priority', 'Prioridade (0 a 9999)', 'number'],
      ['impression_limit', 'Limite de impressões', 'number', true],
      ['click_limit', 'Limite de cliques', 'number', true],
      [
        'reviewed',
        'Revisei a peça e o destino. Não há controles falsos, redirecionamentos forçados ou rastreadores.',
        'checkbox',
      ],
      ...dates,
    ],
    site_settings: [
      ['key', 'Configuração', keys],
      ['value', 'Valor (texto, URL HTTPS ou cor #RRGGBB)'],
    ],
    inquiries: [['resolved', 'Marcar como resolvida', 'checkbox']],
    content_reports: [['resolved', 'Marcar como resolvido', 'checkbox']],
  }
  const result = specs[t] ?? []
  if (result.length && !['content_reports', 'inquiries', 'advertisers'].includes(t)) {
    result.push(['status', 'Visibilidade', states])
    if (!result.some((f) => f[0] === 'publish_at'))
      result.push(['publish_at', 'Data de agendamento', 'datetime-local', true])
  }
  return result
}
export function initial(row: Row | undefined, k: string) {
  if (k === 'target') {
    const f = ['series_id', 'movie_id', 'episode_id', 'page_path'].find((x) => row?.[x])
    return f ? f + ':' + row?.[f] : ''
  }
  if (k === 'url' && row?.provider === 'torrent' && isMagnetPath(String(row.url)))
    return magnetUri(String(row.url))
  if (k === 'primary') return row?.position === 0
  const defaults: Record<string, unknown> = {
    priority: 0,
    format: 'banner',
    position: 1,
    sort_order: 1,
    available: true,
    status: 'rascunho',
    language: 'pt-BR',
    quality: 'Automática',
    color: '#7c3aed',
  }
  const value = row?.[k] ?? defaults[k] ?? ''
  if (value && ['publish_at', 'expires_at'].includes(k)) {
    const date = new Date(String(value))
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  }
  return value
}
export function readForm(form: HTMLFormElement, spec: Field[], table: Table) {
  const data = new FormData(form)
  const row: Record<string, unknown> = {}
  for (const [k, , type] of spec) {
    const value = String(data.get(k) ?? '').trim()
    if (k === 'target') {
      const [key, id] = value.split(':')
      if (!['movie_id', 'series_id', 'episode_id', 'page_path'].includes(key) || !id)
        throw Error('Selecione o destino.')
      Object.assign(row, {
        movie_id: null,
        series_id: null,
        episode_id: null,
        ...(table === 'custom_buttons' ? { page_path: null } : {}),
        [key]: id,
      })
    } else if (
      table === 'players' &&
      k === 'url' &&
      data.get('provider') === 'torrent' &&
      /^magnet:/i.test(value)
    ) {
      const path = magnetPath(value)
      if (!path) throw Error('Informe um magnet com identificador BTIH válido.')
      row.url = path
    } else if (k === 'primary') row.position = value ? 0 : 1
    else if (type === 'checkbox') row[k] = !!value
    else if (!value) row[k] = null
    else if (type === 'number') row[k] = Number(value)
    else if (type === 'datetime-local') row[k] = new Date(value).toISOString()
    else {
      if (
        (type === 'url' || type === 'asset') &&
        !/^https:\/\/[a-z0-9.-]+(\/[^\s<>"]*)?$/i.test(value) &&
        !(type === 'asset' && /^\/(?!\/)[\w./-]+$/.test(value))
      )
        throw Error('Informe uma URL HTTPS válida.')
      row[k] = value
    }
  }
  if (row.status === 'agendado' && !row.publish_at) throw Error('Escolha a data de publicação.')
  if (row.publish_at && row.expires_at && row.expires_at <= row.publish_at)
    throw Error('O término deve ser posterior ao início.')
  if (table === 'banners' && !!row.cta !== !!row.destination)
    throw Error('Preencha texto e destino do botão.')
  if (
    table === 'site_settings' &&
    ['logo', 'favicon', 'instagram', 'facebook', 'support_url'].includes(String(row.key)) &&
    !/^https:\/\//.test(String(row.value))
  )
    throw Error('Use uma URL HTTPS.')
  if (table === 'advertisements') {
    if (row.format !== 'banner' && !row.url) throw Error('Informe a URL HTTPS de destino.')
    if (!row.url && row.click_limit) throw Error('Remova o limite de cliques do banner sem link.')
    if (row.status !== 'rascunho' && !row.reviewed)
      throw Error('Revise a campanha antes de publicar.')
    if (row.format !== 'button' && !row.image) throw Error('Informe a imagem da campanha.')
    if (row.format === 'responsive' && !row.mobile_image)
      throw Error('Informe também a imagem mobile.')
    for (const src of [row.image, row.mobile_image])
      if (
        src &&
        !/^(\/[\w./-]+|https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[\w./-]+)\.(webp|png|jpg|jpeg|avif)$/.test(
          String(src),
        )
      )
        throw Error('Use uma imagem local ou do Supabase Storage, sem parâmetros.')
    if (['card', 'sponsored', 'button'].includes(String(row.format)) && !row.headline)
      throw Error('Preencha o título público.')
    if (row.format === 'sponsored' && !row.copy_text) throw Error('Preencha a descrição.')
    if (Number(row.priority) > 9999 || row.click_limit === 0 || row.impression_limit === 0)
      throw Error('Use prioridade até 9999 e deixe os limites em branco para não limitar.')
    if (/assistir|download|baixar|reproduzir|play agora|clique aqui/i.test(String(row.headline)))
      throw Error('O título não pode simular ações do site.')
  }
  return row
}
export type Asset = Records['players']
