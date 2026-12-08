import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ToastProvider } from './components/ToastProvider'
import { ImageViewerProvider } from './components/ImageViewerProvider'
import { installBusyButtons } from './lib/busyButtons'

installBusyButtons()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <ImageViewerProvider>
        <App />
      </ImageViewerProvider>
    </ToastProvider>
  </StrictMode>,
)

