import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import Header from './components/Header.jsx'
import PiedDePage from './components/PiedDePage.jsx'
import RemonterEnHaut from './components/RemonterEnHaut.jsx'
import Catalogue from './pages/Catalogue.jsx'
import Recherche from './pages/Recherche.jsx'
import Produit from './pages/Produit.jsx'
import Panier from './pages/Panier.jsx'
import EspaceClient from './pages/EspaceClient.jsx'
import Inscription from './pages/Inscription.jsx'
import Commande from './pages/Commande.jsx'
import Introuvable from './pages/Introuvable.jsx'

// Le tableau de bord (et la bibliothèque de graphiques Recharts) n'est
// téléchargé qu'à la première visite de la page.
const TableauDeBord = lazy(() => import('./pages/TableauDeBord.jsx'))

const attente = (
  <div className="page"><div className="squelette-bloc" style={{ height: 480 }} aria-busy="true" /></div>
)

// Chaque page gère son conteneur (.page), pour que le bandeau d'erreur
// serveur puisse s'afficher sur toute la largeur sous l'en-tête.
export default function App() {
  return (
    <>
      <RemonterEnHaut />
      <Header />
      <main>
        <Suspense fallback={attente}>
          <Routes>
            <Route path="/" element={<Catalogue />} />                    {/* F1 */}
            <Route path="/recherche" element={<Recherche />} />           {/* F2 */}
            <Route path="/produits/:id" element={<Produit />} />          {/* F3 */}
            <Route path="/panier" element={<Panier />} />                 {/* F4 */}
            <Route path="/compte" element={<EspaceClient />} />           {/* F5 */}
            <Route path="/inscription" element={<Inscription />} />       {/* F5 */}
            <Route path="/commandes/:numero" element={<Commande />} />    {/* F5 */}
            <Route path="/tableau-de-bord" element={<TableauDeBord />} /> {/* F6 */}
            <Route path="*" element={<Introuvable />} />
          </Routes>
        </Suspense>
      </main>
      <PiedDePage />
    </>
  )
}
