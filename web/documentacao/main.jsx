import { createRoot } from 'react-dom/client'
import SiteLayout, { MICROSOFT_STORE_URL } from '../SiteLayout.jsx'
import Documentation from '../../src/renderer/src/documentation/Documentation'

createRoot(document.getElementById('root')).render(
  <SiteLayout page="documentation">
    <Documentation downloadHref={MICROSOFT_STORE_URL} />
  </SiteLayout>
)
