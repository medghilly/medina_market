import { Routes, Route } from 'react-router-dom'
import Header from './components/Header.jsx'
import RemonterEnHaut from './components/RemonterEnHaut.jsx'
import Introuvable from './pages/Introuvable.jsx'

// Chaque page gère son conteneur (.page), pour que le bandeau d'erreur
// serveur puisse s'afficher sur toute la largeur sous l'en-tête.
export default function App() {
  return (
    <>
      <RemonterEnHaut />
      <Header />
      <main>
        <Routes>
          <Route path="*" element={<Introuvable />} />
        </Routes>
      </main>
    </>
  )
}
