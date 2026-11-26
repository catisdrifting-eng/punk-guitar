import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './design/global.css'
import App from './App'

// 개발용 스테이지 에디터는 /editor 주소에서만 열려요
const Editor = lazy(() => import('./editor/Editor'))
const isEditor = location.pathname.replace(/\/+$/, '') === '/editor'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isEditor ? (
      <Suspense fallback={null}>
        <Editor />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
