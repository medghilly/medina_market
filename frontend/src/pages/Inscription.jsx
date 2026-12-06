// F5 – Inscription : crée un compte avec les champs de la collection clients.
// Obligatoires : prénom, nom, e-mail et une adresse de livraison ; téléphone,
// date de naissance et préférences sont facultatifs. Le compte créé est
// connecté aussitôt, puis on revient à l'écran d'origine (par exemple le panier).
import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { inscription } from '../api/api.js'
import { useSession } from '../etat/session.jsx'
import { BandeauErreur, estErreurServeur } from '../components/Etats.jsx'
import { MESSAGE_EMAIL_PRIS, MESSAGE_INSCRIPTION, MESSAGES_INSCRIPTION } from '../utils/erreurs.js'
import { retourInterne } from '../utils/retour.js'

const GOUVERNORATS = ['Ariana', 'Béja', 'Ben Arous', 'Bizerte', 'Gabès', 'Gafsa', 'Jendouba', 'Kairouan', 'Kasserine',
  'Kébili', 'La Manouba', 'Le Kef', 'Mahdia', 'Médenine', 'Monastir', 'Nabeul', 'Sfax', 'Sidi Bouzid', 'Siliana',
  'Sousse', 'Tataouine', 'Tozeur', 'Tunis', 'Zaghouan']
const CATEGORIES = ['Alimentation', 'Artisanat', 'Beauté', 'Électronique', 'Maison', 'Mode']
const LIBELLES = ['Domicile', 'Travail', 'Parents']
// Villes des clients du jeu de données : choisir l'une d'elles remplit le
// gouvernorat et le code postal (chacune n'en a qu'un dans les données).
const VILLES = {
  Ariana: ['Ariana', '2080'], 'Ben Arous': ['Ben Arous', '2013'], Bizerte: ['Bizerte', '7000'], Béja: ['Béja', '9000'],
  'Djerba Houmt Souk': ['Médenine', '4180'], Gabès: ['Gabès', '6000'], Gafsa: ['Gafsa', '2100'], Hammamet: ['Nabeul', '8050'],
  Kairouan: ['Kairouan', '3100'], 'La Marsa': ['Tunis', '2070'], 'Le Kef': ['Le Kef', '7100'], Mahdia: ['Mahdia', '5100'],
  Monastir: ['Monastir', '5000'], Nabeul: ['Nabeul', '8000'], Sfax: ['Sfax', '3000'], Sousse: ['Sousse', '4000'],
  Tozeur: ['Tozeur', '2200'], Tunis: ['Tunis', '1000'],
}
const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TELEPHONE_VALIDE = /^(\+216)?\d{8}$/
// Ordre des champs à l'écran : le curseur va sur la première erreur.
const ORDRE = ['prenom', 'nom', 'email', 'telephone', 'date_naissance', 'rue', 'ville', 'code_postal', 'gouvernorat']

const aujourdhuiMoins18Ans = () => {
  const d = new Date()
  d.setFullYear(d.getFullYear() - 18)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function verifier(v) {
  const e = {}
  const erreur = (champ) => { e[champ] = MESSAGES_INSCRIPTION[champ] }
  if (!v.prenom.trim()) erreur('prenom')
  if (!v.nom.trim()) erreur('nom')
  if (!EMAIL_VALIDE.test(v.email.trim())) erreur('email')
  if (v.telephone.trim() && !TELEPHONE_VALIDE.test(v.telephone.replace(/[\s.-]/g, ''))) erreur('telephone')
  if (v.date_naissance && (v.date_naissance < '1900-01-01' || v.date_naissance > aujourdhuiMoins18Ans())) erreur('date_naissance')
  if (v.rue.trim().length < 3) erreur('rue')
  if (v.ville.trim().length < 2) erreur('ville')
  if (!/^\d{4}$/.test(v.code_postal)) erreur('code_postal')
  if (!v.gouvernorat) erreur('gouvernorat')
  return e
}

// Corps de POST /clients : les champs facultatifs vides ne sont pas envoyés.
function corps(v) {
  return {
    prenom: v.prenom.trim(),
    nom: v.nom.trim(),
    email: v.email.trim(),
    adresse: { libelle: v.libelle, rue: v.rue.trim(), ville: v.ville.trim(), gouvernorat: v.gouvernorat, code_postal: v.code_postal },
    ...(v.telephone.trim() && { telephone: v.telephone.trim() }),
    ...(v.date_naissance && { date_naissance: v.date_naissance }),
    newsletter: v.newsletter,
    categories: v.categories,
  }
}

// Libellé, champ, puis l'aide ou le message d'erreur relié par aria-describedby.
function Champ({ id, libelle, obligatoire, facultatif, erreur, aide, as: Element = 'input', children, ...props }) {
  const texte = erreur ?? aide
  return (
    <div className="formulaire__champ">
      <label htmlFor={id}>
        {libelle}
        {obligatoire && <span className="obligatoire" aria-hidden="true"> *</span>}
        {facultatif && <span className="facultatif"> (facultatif)</span>}
      </label>
      <Element
        id={id} className="champ champ--grand" required={obligatoire}
        aria-invalid={Boolean(erreur)} aria-describedby={texte ? `${id}-aide` : undefined} {...props}
      >
        {children}
      </Element>
      {texte && <p id={`${id}-aide`} className={erreur ? 'aide aide--erreur' : 'aide'}>{texte}</p>}
    </div>
  )
}

export default function Inscription() {
  const { client, connecter } = useSession()
  const [params] = useSearchParams()
  const retour = retourInterne(params)
  const [valeurs, setValeurs] = useState(() => ({
    prenom: '', nom: '', email: params.get('email') ?? '', telephone: '', date_naissance: '',
    libelle: 'Domicile', rue: '', ville: '', code_postal: '', gouvernorat: '', newsletter: false, categories: [],
  }))
  const [erreurs, setErreurs] = useState({})
  const [emailPris, setEmailPris] = useState(false)
  const [messageGeneral, setMessageGeneral] = useState(null)
  const [erreurServeur, setErreurServeur] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  // Déjà connecté, ou compte tout juste créé : direction l'écran d'origine.
  if (client) return <Navigate to={retour ?? '/compte'} replace />

  const suite = new URLSearchParams()
  if (retour) suite.set('retour', retour)

  function modifier(champ, valeur) {
    setValeurs((v) => {
      const suivant = { ...v, [champ]: valeur }
      // Ville connue : gouvernorat et code postal proposés s'ils sont encore vides.
      const connue = champ === 'ville' && VILLES[valeur.trim()]
      if (connue) {
        if (!v.gouvernorat) suivant.gouvernorat = connue[0]
        if (!v.code_postal) suivant.code_postal = connue[1]
      }
      return suivant
    })
    setErreurs((e) => {
      const { [champ]: _, ...reste } = e
      if (champ === 'ville') { delete reste.gouvernorat; delete reste.code_postal }
      return reste
    })
    if (champ === 'email') setEmailPris(false)
    setMessageGeneral(null)
  }

  const saisie = (champ) => ({
    id: champ,
    value: valeurs[champ],
    onChange: (e) => modifier(champ, e.target.value),
    erreur: erreurs[champ],
  })

  function signaler(trouvees) {
    setErreurs(trouvees)
    const premiere = ORDRE.find((c) => trouvees[c])
    if (premiere) document.getElementById(premiere)?.focus()
  }

  async function valider(e) {
    e.preventDefault()
    const trouvees = verifier(valeurs)
    setEmailPris(false)
    setMessageGeneral(null)
    if (Object.keys(trouvees).length) {
      signaler(trouvees)
      return
    }
    setEnvoi(true)
    setErreurServeur(null)
    try {
      connecter(await inscription(corps(valeurs)))
    } catch (err) {
      const champ = err.details?.champ
      if (err.status === 409) {
        setEmailPris(true)
        signaler({ email: MESSAGE_EMAIL_PRIS })
      } else if (err.status === 400 && MESSAGES_INSCRIPTION[champ]) {
        signaler({ [champ]: MESSAGES_INSCRIPTION[champ] })
      } else if (err.status === 400) {
        setMessageGeneral(MESSAGE_INSCRIPTION)
      } else {
        setErreurServeur(err)
      }
    } finally {
      setEnvoi(false)
    }
  }

  function basculerCategorie(c) {
    modifier('categories', valeurs.categories.includes(c) ? valeurs.categories.filter((x) => x !== c) : [...valeurs.categories, c])
  }

  const connexionAvecEmail = new URLSearchParams(suite)
  connexionAvecEmail.set('email', valeurs.email.trim())

  return (
    <>
      <BandeauErreur erreur={estErreurServeur(erreurServeur) ? erreurServeur : null} onReessayer={() => setErreurServeur(null)} />
      <div className="page">
        <div className="carte-connexion carte-connexion--large">
          <h1>Créer un compte</h1>
          <p className="texte-secondaire">
            Quelques informations suffisent pour commander. Les champs marqués d’un astérisque (*) sont obligatoires.
          </p>
          {messageGeneral && <div role="alert" className="alerte"><p>{messageGeneral}</p></div>}
          <form onSubmit={valider} noValidate>
            <fieldset className="formulaire__groupe">
              <legend>Vos informations</legend>
              <div className="formulaire__ligne">
                <Champ {...saisie('prenom')} libelle="Prénom" obligatoire autoComplete="given-name" maxLength={50} />
                <Champ {...saisie('nom')} libelle="Nom" obligatoire autoComplete="family-name" maxLength={50} />
              </div>
              <Champ
                {...saisie('email')} type="email" libelle="Adresse e-mail" obligatoire autoComplete="email" maxLength={254}
                placeholder="prenom.nom@exemple.tn" aide="Elle vous sert à vous connecter et à suivre vos commandes."
              />
              {emailPris && (
                <p className="formulaire__suite">
                  <Link to={`/compte?${connexionAvecEmail}`}>Se connecter avec cette adresse</Link>
                </p>
              )}
              <div className="formulaire__ligne">
                <Champ
                  {...saisie('telephone')} type="tel" libelle="Téléphone" facultatif autoComplete="tel-national"
                  placeholder="20 123 456" maxLength={20} aide="8 chiffres, indicatif +216 ajouté."
                />
                <Champ
                  {...saisie('date_naissance')} type="date" libelle="Date de naissance" facultatif autoComplete="bday"
                  min="1900-01-01" max={aujourdhuiMoins18Ans()}
                />
              </div>
            </fieldset>

            <fieldset className="formulaire__groupe">
              <legend>Adresse de livraison</legend>
              <fieldset className="choix choix--libelle">
                <legend>Type d’adresse</legend>
                {LIBELLES.map((l) => (
                  <label key={l} className="choix__option">
                    <input type="radio" name="libelle" value={l} checked={valeurs.libelle === l} onChange={() => modifier('libelle', l)} />
                    {l}
                  </label>
                ))}
              </fieldset>
              <Champ
                {...saisie('rue')} libelle="Numéro et rue" obligatoire autoComplete="address-line1"
                placeholder="12 rue de Marseille" maxLength={120}
              />
              <div className="formulaire__ligne">
                <Champ
                  {...saisie('ville')} libelle="Ville" obligatoire autoComplete="address-level2" maxLength={60} list="villes"
                />
                <Champ
                  {...saisie('code_postal')} libelle="Code postal" obligatoire autoComplete="postal-code"
                  inputMode="numeric" maxLength={4} placeholder="1000"
                />
              </div>
              <datalist id="villes">
                {Object.keys(VILLES).map((v) => <option key={v} value={v} />)}
              </datalist>
              <Champ {...saisie('gouvernorat')} as="select" libelle="Gouvernorat" obligatoire autoComplete="address-level1">
                <option value="">Choisir…</option>
                {GOUVERNORATS.map((g) => <option key={g} value={g}>{g}</option>)}
              </Champ>
            </fieldset>

            <fieldset className="formulaire__groupe">
              <legend>Préférences <span className="facultatif">(facultatif)</span></legend>
              <p id="categories-libelle" className="formulaire__libelle">Catégories préférées</p>
              <div className="formulaire__puces" role="group" aria-labelledby="categories-libelle">
                {CATEGORIES.map((c) => (
                  <button
                    key={c} type="button" className="puce-filtre"
                    aria-pressed={valeurs.categories.includes(c)} onClick={() => basculerCategorie(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <label className="interrupteur">
                <span>
                  <span className="interrupteur__libelle">Recevoir la newsletter</span>
                  <span className="interrupteur__aide">Nouveautés et promotions des artisans, par e-mail.</span>
                </span>
                <input type="checkbox" checked={valeurs.newsletter} onChange={(e) => modifier('newsletter', e.target.checked)} />
              </label>
            </fieldset>

            <button type="submit" className="bouton bouton--primaire bouton--grand" disabled={envoi}>
              {envoi ? 'Création du compte…' : 'Créer mon compte'}
            </button>
          </form>
          <p className="carte-connexion__bas">
            Déjà client ? <Link to={`/compte${retour ? `?${suite}` : ''}`}>Se connecter</Link>
          </p>
        </div>
      </div>
    </>
  )
}
