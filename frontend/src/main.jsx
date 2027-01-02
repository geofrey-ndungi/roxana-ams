import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import '@fontsource-variable/inter/wght.css'
import './styles/tokens.css'
import './styles/ui.css'
import './index.css'
import './i18n'
import App from './App.jsx'
import AppError from './layout/AppError.jsx'

// The pages are in App.jsx. This kind of router can also stop someone from leaving
// a page, which useLeaveQuestion needs.
const router = createBrowserRouter([
  { path: '*', element: <App />, errorElement: <AppError /> },
])

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
