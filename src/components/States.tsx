import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Clapperboard } from 'lucide-react'
export function Notice({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <div className="notice wrap flex flex-col items-center gap-4 text-center">
      <Clapperboard className="accent" size={42} />
      <h1>{title}</h1>
      {description && <p className="muted">{description}</p>}
      {children ?? (
        <Link to="/" className="btn primary">
          Voltar ao início
        </Link>
      )}
    </div>
  )
}
export function Loading() {
  return (
    <div className="wrap page min-h-screen" role="status">
      <span className="sr-only">Carregando catálogo</span>
      <div className="skeleton h-64 mb-8" />
      <div className="posters">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton aspect-[2/3]" />
        ))}
      </div>
    </div>
  )
}
