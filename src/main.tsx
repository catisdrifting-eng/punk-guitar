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

// 홈 화면 설치(PWA): 배포 버전에서만 서비스 워커를 켜요
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
