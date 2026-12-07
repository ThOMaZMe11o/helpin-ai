import { createRoot } from 'react-dom/client'
import SiteLayout from '../SiteLayout.jsx'
import Documentation from '../../src/renderer/src/documentation/Documentation'

createRoot(document.getElementById('root')).render(
  <SiteLayout page="documentation">
    <Documentation downloadHref="../#download" />
  </SiteLayout>
)
