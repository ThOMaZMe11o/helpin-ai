import { createRoot } from 'react-dom/client'
import SiteLayout from '../SiteLayout.jsx'

const plans = [
  {
    id: 'free',
    name: 'Free',
    description: 'Para experimentar o assistente e tirar dúvidas pontuais.',
    price: 'Gratuito'
  },
  {
    id: 'standard',
    name: 'Standard',
    description: 'Para usar o assistente com frequência no trabalho ou nos estudos.',
    price: 'R$ 49'
  },
  {
    id: 'premium',
    name: 'Premium',
    description: 'Para quem conta com o assistente em várias tarefas ao longo do dia.',
    price: 'R$ 99'
  }
]

function PlansPage() {
  return (
    <SiteLayout page="plans">
      <main className="plans-page" id="conteudo">
        <div className="container plans-content">
          <div className="plans-intro">
            <h1>Planos do helpin.ai</h1>
            <p>Da primeira dúvida à rotina diária, conheça as opções para usar o assistente.</p>
          </div>

          <ul className="plans-grid" role="list" aria-label="Planos do helpin.ai">
            {plans.map(({ id, name, description, price }) => (
              <li className="plan-card" data-plan={id} key={id}>
                <h2>{name}</h2>
                <p className="plan-description">{description}</p>
                <p className="plan-price">{price}</p>
              </li>
            ))}
          </ul>

          <div className="plans-availability">
            <p><strong>Planos em preparação.</strong> Os limites de uso e os recursos de cada plano ainda serão definidos.</p>
            <a className="button button-secondary" href="../#app-desktop">Conhecer o app</a>
          </div>
        </div>
      </main>
    </SiteLayout>
  )
}

createRoot(document.getElementById('root')).render(<PlansPage />)
