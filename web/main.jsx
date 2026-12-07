import { createRoot } from 'react-dom/client'
import logo from '../src/main/assets/logotype.png'
import App from './App.jsx'
import './styles.css'

const favicon = document.createElement('link')
favicon.rel = 'icon'
favicon.href = logo
document.head.append(favicon)

createRoot(document.getElementById('root')).render(<App />)
