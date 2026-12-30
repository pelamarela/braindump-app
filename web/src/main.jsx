import { createRoot } from 'react-dom/client'
// the React version's own copy of the styles (the live app keeps ../public/*.css)
import './styles/tokens.css'
import './styles/styles.css'
import './styles/board.css'
import './styles/folders.css'
import './styles/gifts.css'
import './styles/shop.css'
import './styles/brand.css'
import './styles/calendar.css'
import './styles/work.css'
import './styles/home.css'
import './styles/settings.css'
import './styles/pregled.css'
import './styles/art.css'
import './styles/icon-buttons.css'
import './styles/components.css'
import App from './App.jsx'
import './content/contentRoot.jsx'
import './extras/draw.jsx'

// No StrictMode for now: the screens that have not moved yet start once and must not start twice.
createRoot(document.getElementById('root')).render(<App />)
