import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { featured, selectTitles, getGenres, upcoming, paginate } from '../src/modules/catalog'
import data from '../src/modules/catalog.json'
import { titleSchema } from '../src/types/title'
const titles = titleSchema.array().parse(data)
describe('Catálogo inicial', () => {
  it('separa os lançamentos por data local e limita páginas', () => {
    const t = { ...titles[0], release_date: '2027-01-02' }
    expect(upcoming(t, new Date(2027, 0, 1, 23, 59))).toBe(true)
    expect(upcoming(t, new Date(2027, 0, 2, 0, 0))).toBe(false)
    expect(paginate(titles, '-1').page).toBe(1)
    expect(paginate(titles, '200').page).toBe(5)
    expect(paginate([], '1').items).toEqual([])
  })
  it('tem IDs únicos e imagens locais', () => {
    expect(new Set(titles.map((t) => t.id)).size).toBe(titles.length)
    for (const t of titles) {
      for (const path of [t.poster, t.backdrop, t.logo])
        if (path) expect(existsSync('public' + path)).toBe(true)
    }
  })
  it('busca sem diferenciar caixa e acentos e combina gênero e tipo', () => {
    const results = selectTitles(
      titles,
      '/series',
      new URLSearchParams('q=invencivel&genero=Ação'),
      [],
    )
    expect(results.map((t) => t.title)).toEqual(['Invencível'])
    expect(getGenres(titles)).toContain('Ação')
  })
  it('prioriza os destaques e funciona com catálogo vazio', () => {
    expect(featured(titles)[0].title).toBe('Duna: Parte Dois')
    expect(featured([])).toEqual([])
    const imports = titles.slice(0, 6).map((t, i) => ({
      ...t,
      featured: 0,
      created_at: new Date(2026, 0, i + 1).toISOString(),
    }))
    expect(featured(imports)).toEqual(imports.slice(1).reverse())
    const pinned = { ...titles[7], featured: 1 }
    expect(featured([pinned, ...imports]).slice(0, 2)).toEqual([pinned, imports[5]])
    expect(selectTitles(imports, '/destaques', new URLSearchParams(), [])[0]).toEqual(imports[5])
  })
  it('preserva a ordem da lista pessoal e ignora títulos removidos', () => {
    const ids = [titles[3].id, titles[0].id]
    expect(
      selectTitles(titles, '/minha-lista', new URLSearchParams(), ['removido', ...ids]).map(
        (t) => t.id,
      ),
    ).toEqual(ids)
  })
  it('rejeita links inseguros e identificadores de vídeo inválidos', () => {
    for (const patch of [
      { video: 'javascript:alert(1)' },
      { trailer: 'https://url' },
      { poster: '//site.com' },
    ])
      expect(titleSchema.safeParse({ ...titles[0], ...patch }).success).toBe(false)
  })
})
