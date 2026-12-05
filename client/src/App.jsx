import { Suspense, lazy } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { TerminatedScreen } from '@/pages/TerminatedScreen'

const ScanEntryPage = lazy(() => import('@/pages/ScanEntryPage'))
const DiningSessionPage = lazy(() => import('@/pages/DiningSessionPage'))

export function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div className="min-h-dvh bg-background" />}>
        <Routes>
          <Route path="/scan/:tableNumber" element={<ScanEntryPage />} />
          <Route path="/session/:uniqueToken" element={<DiningSessionPage />} />
          <Route path="/" element={<TerminatedScreen />} />
          <Route path="*" element={<TerminatedScreen />} />
        </Routes>
      </Suspense>
      <Toaster
        position="top-center"
        toastOptions={{
          className: 'font-sans text-sm border-border bg-card text-card-foreground rounded-xl shadow-md',
        }}
      />
    </BrowserRouter>
  )
}

export default App
