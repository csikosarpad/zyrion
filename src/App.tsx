import { useEffect, useRef } from 'react'
import { Game } from './game/Game'

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const game = new Game()
    void game.mount(host)

    return () => game.destroy()
  }, [])

  return (
    <main>
      <h1>Zyrion</h1>
      <p>Move and firing logic runs in the PixiJS game loop.</p>
      <div className="game-host" ref={hostRef} />
    </main>
  )
}
