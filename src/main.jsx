import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
// Police Tajawal embarquée (fonctionne hors ligne, sans Google Fonts).
import '@fontsource/tajawal/400.css'
import '@fontsource/tajawal/500.css'
import '@fontsource/tajawal/700.css'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
