import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { captureInvite } from './lib/invite'
import './index.css'

captureInvite()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
