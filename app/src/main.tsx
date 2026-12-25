import { StrictMode, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import Shell from './components/Shell'
import './index.css'
import './lib/install'
import AboutPage from './pages/AboutPage'
import LostPage from './pages/LostPage'
import MapPage from './pages/MapPage'
import MissingPage from './pages/MissingPage'
import RegisterPage from './pages/RegisterPage'
import SentPage from './pages/SentPage'
import TreePage from './pages/TreePage'
import WaitingPage from './pages/WaitingPage'

const AddPage = lazy(() => import('./pages/AddPage'))

const pages = (): RouteObject[] => [
  { index: true, element: <MapPage /> },
  { path: 'register', element: <RegisterPage /> },
  { path: 'lost', element: <LostPage /> },
  { path: 'tree/:id', element: <TreePage /> },
  { path: 'add', element: <AddPage /> },
  { path: 'sent', element: <SentPage /> },
  { path: 'waiting', element: <WaitingPage /> },
  { path: 'about', element: <AboutPage /> },
  { path: '*', element: <MissingPage /> },
]

const router = createBrowserRouter(
  [
    {
      element: <Shell />,
      children: [
        { path: '/dv', children: pages() },
        { path: '/', children: pages() },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
