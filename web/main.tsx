import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './styles/tokens.css'
import './styles/app.css'
import './styles/knowledge.css'
import './styles/ada-product.css'
import './styles/dashboard.css'
import './styles/chat-stream.css'

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
