import { useState } from 'react'
import { Link } from 'react-router-dom'
import { configured, database } from '../services/public'
import { Preferences } from '../ads/Consent'
import { policies } from '../modules/seo'
const operator = import.meta.env.VITE_SITE_OPERATOR?.trim() || 'Equipe do Piratao9'
const email = import.meta.env.VITE_CONTACT_EMAIL?.trim()
function Contact({ copyright }: { copyright: boolean }) {
  const [message, tell] = useState(''),
    [busy, wait] = useState(false)
  return (
    <>
      {copyright ? (
        <>
          <p>
            Se você é titular de direitos ou representa o titular, informe a obra, o endereço da
            página no Piratao9, a relação com a obra e o motivo do pedido. Indique qual medida
            solicita, como remoção de uma imagem ou de um link.
          </p>
          <p>
            Analisaremos o material indicado e poderemos solicitar evidências adicionais antes de
            decidir sobre a retirada. Guarde o protocolo.
          </p>
        </>
      ) : (
        <p>
          Envie sugestões, dúvidas comerciais e solicitações sobre os seus dados pessoais para{' '}
          {operator}.
        </p>
      )}
      {email && <a href={'mailto:' + encodeURIComponent(email)}>{email}</a>}
      {!configured ? (
        <p>Formulário indisponível neste ambiente sem conexão com o Supabase.</p>
      ) : (
        <form
          className="form grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            const data = new FormData(form)
            if (data.get('website')) return
            wait(true)
            try {
              const { data: ticket, error } = await database().rpc('contact_site', {
                topic: copyright ? 'direitos' : String(data.get('topic')),
                reply_to: String(data.get('email')).trim(),
                body: String(data.get('body')).trim(),
              })
              if (error || !ticket) throw Error()
              tell('Mensagem recebida. Protocolo ' + ticket)
              form.reset()
            } catch {
              tell('Não foi possível enviar. Confira o e-mail e a mensagem e tente em um minuto.')
            } finally {
              wait(false)
            }
          }}
        >
          {!copyright && (
            <label>
              Assunto
              <select name="topic">
                <option value="contato">Contato geral ou comercial</option>
                <option value="privacidade">Privacidade e dados pessoais</option>
              </select>
            </label>
          )}
          <label>
            E-mail para resposta
            <input type="email" name="email" required maxLength={254} autoComplete="email" />
          </label>
          <input hidden name="website" tabIndex={-1} autoComplete="off" />
          <label>
            Mensagem
            <textarea required minLength={10} maxLength={2000} name="body" rows={6} />
          </label>
          <small>
            Não envie documentos, senhas nem dados sensíveis. Usamos seu e-mail e a mensagem para
            tratar a solicitação conforme a <Link to="/privacidade">política de privacidade</Link>.
          </small>
          <button className="btn primary justify-self-start" disabled={busy}>
            {busy ? 'Enviando…' : 'Enviar solicitação'}
          </button>
          <p role="status">{message}</p>
        </form>
      )}
    </>
  )
}
export default function Legal({ path }: { path: keyof typeof policies }) {
  return (
    <div className="wrap page legal">
      <h1>{policies[path]}</h1>
      {path === '/privacidade' && (
        <>
          <p>
            {operator} é responsável pela operação do Piratao9. Visitantes podem explorar o catálogo
            sem conta. A autenticação é reservada à administração.
          </p>
          <h2>Dados guardados no dispositivo</h2>
          <p>
            Favoritos, preferências, títulos visitados, episódios assistidos e pontos de retomada
            ficam no armazenamento local do navegador para fornecer esses recursos. Você pode
            apagá-los nas configurações do navegador. Isso também remove a escolha de cookies.
          </p>
          <h2>Dados enviados ao serviço</h2>
          <p>
            O Supabase registra a abertura de títulos para medir audiência. A publicidade direta usa
            o identificador da campanha, o tipo de evento e o horário. Os registros de audiência não
            incluem nome, e-mail ou perfil de visitante. Para limitar abuso e duplicidades, o
            servidor usa temporariamente um código derivado do endereço de rede fornecido pelo proxy
            ou de uma chave aleatória da página. Os recibos expiram em 30 minutos e os contadores de
            proteção são limpos periodicamente.
          </p>
          <p>
            Usamos essas medidas para manter o serviço, prevenir abuso e medir a entrega das
            campanhas com base em interesse legítimo. Os registros de desempenho acompanham o título
            ou campanha até sua exclusão. Você pode solicitar informações e apresentar oposição pelo
            canal de contato.
          </p>
          <p>
            Ao enviar uma solicitação, forneça apenas o necessário. O e-mail e a mensagem são usados
            para responder, atender obrigações legais ou exercer direitos, conforme o pedido.
            Mensagens resolvidas são eliminadas automaticamente após 90 dias. Relatos técnicos
            enviados na ficha ficam vinculados ao conteúdo para correção, sem necessidade de
            informar seu e-mail.
          </p>
          <h2>Parceiros e publicidade opcional</h2>
          <p>
            Cloudflare e Supabase processam solicitações de hospedagem, banco de dados e segurança.
            No WebTorrent, somente após você aceitar, outros participantes e o rastreador podem ver
            seu IP e identificar o vídeo. Seu dispositivo pode enviar partes do vídeo durante a
            sessão. Troque de fonte ou encerre o player para sair da rede. Provedores de imagens e
            de vídeo, como TMDB, YouTube e Vimeo, podem receber dados técnicos, como IP e navegador,
            quando os recursos são carregados. Alguns fornecedores operam fora do Brasil. Sites
            externos aplicam suas próprias políticas.
          </p>
          <p>
            O Google AdSense, quando habilitado, exige sua permissão nesta versão. Saiba{' '}
            <a
              href="https://policies.google.com/technologies/partner-sites?hl=pt-BR"
              target="_blank"
              rel="noopener noreferrer"
            >
              como o Google usa dados de sites parceiros
            </a>{' '}
            e <Link to="/cookies">altere ou retire sua permissão</Link>.
          </p>
          <h2>Seus direitos</h2>
          <p>
            Use o <Link to="/contato">canal de privacidade</Link> para pedir confirmação de
            tratamento, acesso, correção, informações sobre compartilhamento, portabilidade,
            bloqueio ou eliminação quando aplicáveis. Você também pode revogar consentimento e
            peticionar à <a href="https://www.gov.br/anpd/pt-br">ANPD</a>.
          </p>
        </>
      )}
      {path === '/cookies' && (
        <>
          <Preferences />
          <p>
            Preferências locais e a sessão administrativa são separadas da publicidade. A retirada
            impede novos carregamentos do AdSense e pode recarregar esta página. Para remover
            cookies que já tenham sido gravados por terceiros, use os controles do seu navegador.
          </p>
        </>
      )}
      {path === '/termos' && (
        <>
          <p>
            O Piratao9 organiza informações sobre filmes e séries e oferece acesso a trailers,
            fontes autorizadas e links oficiais quando disponíveis. Dados de catálogo não garantem
            acesso à obra. Serviços externos podem exigir assinatura ou limitar a disponibilidade
            por território.
          </p>
          <h2>Uso do serviço</h2>
          <p>
            Respeite a classificação indicativa, os direitos dos titulares e as condições dos
            provedores. Não redistribua obras sem autorização, contorne controles de acesso, simule
            tráfego ou induza cliques em anúncios.
          </p>
          <h2>Publicidade</h2>
          <p>
            Peças identificadas como patrocinadas são pagas por anunciantes. Acessar uma oferta é
            opcional. Confira as condições e a identidade do fornecedor antes de contratar um
            produto ou serviço.
          </p>
          <h2>Conteúdo e direitos</h2>
          <p>
            Marcas, artes e vídeos pertencem aos respectivos titulares. Consulte os{' '}
            <Link to="/creditos">créditos</Link> ou encaminhe uma{' '}
            <Link to="/direitos-autorais">solicitação de direitos autorais</Link>. Para outras
            questões, <Link to="/contato">fale conosco</Link>.
          </p>
        </>
      )}
      {(path === '/contato' || path === '/direitos-autorais') && (
        <Contact key={path} copyright={path === '/direitos-autorais'} />
      )}
    </div>
  )
}
