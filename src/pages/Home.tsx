import {
  Bookmark,
  CalendarDays,
  Clapperboard,
  Film,
  Flame,
  History,
  LayoutGrid,
  Star,
  TrendingUp,
  Tv,
  ChevronRight,
} from 'lucide-react'
import { Ads } from '../ads/Ads'
import { Fragment } from 'react'
import { Preferences } from '../ads/Consent'
import { useBanners } from '../components/Publishing'
import { Link } from 'react-router-dom'
import { TitleView } from '../components/TitleView'
import { Shelf } from '../components/Posters'
import { useCatalog } from '../hooks/useCatalog'
import { featured, getGenres, selectTitles } from '../modules/catalog'
export default function Home() {
  const { titles, list, device } = useCatalog()
  const banners = useBanners(titles)
  const by = (path: string) => {
    const [route, query] = path.split('?')
    return selectTitles(titles, route, new URLSearchParams(query), list, device)
  }
  const rows = [
    { heading: 'Destaques', icon: Star, to: '/destaques' },
    { heading: 'Filmes recém-lançados', icon: Film, to: '/lancamentos?tipo=filme' },
    { heading: 'Séries recém-lançadas', icon: Tv, to: '/lancamentos?tipo=serie' },
    { heading: 'Tendências', icon: TrendingUp, to: '/em-alta' },
    {
      heading: 'Próximas estreias',
      icon: CalendarDays,
      to: '/proximas-estreias',
      empty: 'Ainda não há estreias agendadas.',
    },
    {
      heading: 'Mais populares',
      icon: Flame,
      to: '/mais-populares',
      hint: 'Por número de avaliações',
    },
    {
      heading: 'Mais acessados',
      icon: Clapperboard,
      to: '/mais-acessados',
      hint: 'Neste dispositivo',
      empty: 'Os títulos que você mais abrir aparecerão aqui.',
    },
    {
      heading: 'Continuar assistindo',
      icon: History,
      to: '/continuar',
      empty: 'Comece um vídeo para retomá-lo aqui.',
    },
    {
      heading: 'Minha lista',
      icon: Bookmark,
      to: '/minha-lista',
      empty: 'Use o marcador nos cartazes para guardar seus favoritos.',
    },
  ]
  return (
    <>
      <TitleView items={banners.length ? banners : featured(titles)} />
      <Preferences inline />
      <Ads slot="home" />
      {rows.map((row, i) => (
        <Fragment key={row.to}>
          <Shelf {...row} items={by(row.to)} />
          {i === 2 && <Ads slot="between" />}
        </Fragment>
      ))}
      <section className="shelf wrap" aria-label="Categorias por gênero">
        <h2 className="flex gap-3 items-center mb-5">
          <LayoutGrid className="accent" />
          Categorias por gênero
        </h2>
        <div className="category-links">
          {getGenres(titles).map((g) => (
            <Link key={g} to={'/catalogo?genero=' + encodeURIComponent(g)}>
              {g}
              <ChevronRight size={18} />
            </Link>
          ))}
        </div>
      </section>
    </>
  )
}
