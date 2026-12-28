import { createRoot } from 'react-dom/client'
import OzDesktop from './OzDesktop.jsx'

const mode = new URLSearchParams(location.search).get('desktop')
createRoot(document.getElementById('root')).render(<OzDesktop mode={mode} />)
