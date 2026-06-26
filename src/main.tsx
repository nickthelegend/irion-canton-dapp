import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ConnectKitProvider } from './canton-connect-kit'
import type { ConnectKitConfig } from './canton-connect-kit'
import App from './App.tsx'
import './index.css'

// The dApp passes NO ledger URL — the Carpincho wallet owns the ledger
// endpoint (walletServiceRpcUrl), so we only declare app identity + the
// CIP-0103 network label. No walletConnectProjectId: this dApp targets the
// injected Carpincho extension path (mode='extension').
const connectKitConfig: ConnectKitConfig = {
  appName: 'Irion on Canton',
  appDescription: 'Private BNPL & credit on the Canton Network',
  network: 'canton:irion-sandbox',
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConnectKitProvider config={connectKitConfig}>
      <App />
    </ConnectKitProvider>
  </StrictMode>,
)
