import { Routes, Route } from 'react-router-dom'
import Header from './components/Header.jsx'
import RemonterEnHaut from './components/RemonterEnHaut.jsx'
import Catalogue from './pages/Catalogue.jsx'
import Recherche from './pages/Recherche.jsx'
import Produit from './pages/Produit.jsx'
import Panier from './pages/Panier.jsx'
import EspaceClient from './pages/EspaceClient.jsx'
import Commande from './pages/Commande.jsx'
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
          <Route path="/" element={<Catalogue />} />                    {/* F1 */}
          <Route path="/recherche" element={<Recherche />} />           {/* F2 */}
          <Route path="/produits/:id" element={<Produit />} />          {/* F3 */}
          <Route path="/panier" element={<Panier />} />                 {/* F4 */}
          <Route path="/compte" element={<EspaceClient />} />           {/* F5 */}
          <Route path="/commandes/:numero" element={<Commande />} />    {/* F5 */}
          <Route path="*" element={<Introuvable />} />
        </Routes>
      </main>
    </>
  )
}
