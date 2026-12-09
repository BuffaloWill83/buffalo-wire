import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/source-serif-4'
import { App } from './App'
import './theme.css'
import './styles.css'

createRoot(document.getElementById('root')!).render(<App />)
