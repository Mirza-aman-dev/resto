import { useEffect } from 'react'

export function TerminatedScreen() {
  useEffect(() => {
    document.title = ''
  }, [])

  return <div className="min-h-dvh bg-background" />
}

export default TerminatedScreen
