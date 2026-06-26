import { useEffect, useState } from 'react'
import {
  useConnect,
  useExecute,
  useParty,
  useSignMessage,
  useWalletStatus,
} from './canton-connect-kit'
import {
  IRION_ACTION_LABEL,
  buildIrionActionCommand,
  completeBnplLoan,
  fetchOperatorParty,
} from './irion/action'
import './App.css'

const SIGN_TEST_MESSAGE = 'Hello from Irion on Canton'

/** Truncate long ids (partyId, signatures) for display. */
const short = (s: string, head = 14, tail = 8): string =>
  s.length <= head + tail + 1 ? s : `${s.slice(0, head)}…${s.slice(-tail)}`

function App() {
  // Wallet lifecycle + reactive party / lock state — all driven by the kit's
  // change-event wiring, so the UI stays live without polling.
  const { connect, disconnect, isConnecting, isConnected, connectError } = useConnect()
  const { party } = useParty()
  const { isLocked } = useWalletStatus()
  const { signMessage, signature, isSigning, error: signError, reset: resetSign } = useSignMessage()
  const { execute, lastTx, isExecuting, error: execError } = useExecute()

  const [actionResult, setActionResult] = useState<string | undefined>(undefined)
  const [operator, setOperator] = useState<string | undefined>(undefined)
  const [operatorError, setOperatorError] = useState<string | undefined>(undefined)

  // Resolve the live Irion operator party once (it's the observer/counterparty on
  // the borrower's loan request). Read from the b2b-api so it survives sandbox
  // re-bootstraps where party ids change.
  useEffect(() => {
    void fetchOperatorParty()
      .then((op) => { setOperator(op); setOperatorError(undefined) })
      .catch((e: unknown) => setOperatorError(e instanceof Error ? e.message : String(e)))
  }, [])

  const onConnect = (): void => {
    // mode='extension': require the injected Carpincho provider.
    void connect('extension').catch(() => undefined)
  }

  const onDisconnect = (): void => {
    resetSign()
    setActionResult(undefined)
    void disconnect().catch(() => undefined)
  }

  const onSign = (): void => {
    void signMessage(SIGN_TEST_MESSAGE).catch(() => undefined)
  }

  const onRunAction = (): void => {
    if (party === undefined || operator === undefined) return
    const borrower = party.partyId
    setActionResult(undefined)
    void execute({ commands: [buildIrionActionCommand({ operator, borrower })] })
      .then(async (res) => {
        // The user signed the loan REQUEST; ask the operator to complete it
        // (ensure credit + accept the request → a real Loan disburses USDC).
        try {
          const loan = await completeBnplLoan(borrower)
          setActionResult(
            `✅ Loan disbursed — ${loan.amount} USDC\nloanId: ${loan.loanId}\n\nsigned request tx:\n${JSON.stringify(res, null, 2)}`,
          )
        } catch (e) {
          setActionResult(
            `Request signed ✓ — but disbursal failed:\n${e instanceof Error ? e.message : String(e)}\n\nsigned request tx:\n${JSON.stringify(res, null, 2)}`,
          )
        }
      })
      .catch(() => undefined)
  }

  return (
    <div className="app">
      <header className="hero">
        <div className="brand">
          <span className="brand-mark">◢◤</span>
          <span className="brand-name">IRION</span>
          <span className="brand-chain">on Canton</span>
        </div>
        <p className="tagline">Private BNPL &amp; credit — wallet-signed on the Canton Network.</p>
      </header>

      <div className="setup-note" role="note">
        <strong>Before connecting:</strong> set Carpincho → Settings →{' '}
        <code>walletServiceRpcUrl</code> to your local Irion wallet-service. The dApp passes no
        ledger URL — the wallet owns the ledger endpoint.
      </div>

      {/* 1 ── Connect / status ------------------------------------------------ */}
      <section className="card">
        <h2>1 · Connect Carpincho</h2>
        {!isConnected ? (
          <>
            <button className="btn primary" onClick={onConnect} disabled={isConnecting}>
              {isConnecting ? 'Connecting…' : 'Connect Carpincho'}
            </button>
            {connectError !== undefined && (
              <p className="status error">⚠ {connectError.message}</p>
            )}
          </>
        ) : (
          <dl className="kv">
            <dt>Party</dt>
            <dd>
              <code title={party?.partyId}>{party ? short(party.partyId) : '—'}</code>
            </dd>
            <dt>Network</dt>
            <dd>
              <code>{party?.network ?? '—'}</code>
            </dd>
            <dt>Status</dt>
            <dd>
              <span className={`pill ${isLocked ? 'warn' : 'ok'}`}>
                {isLocked ? '🔒 locked' : '🔓 unlocked'}
              </span>
              <span className="pill ok">● connected</span>
            </dd>
            {party?.name !== undefined && (
              <>
                <dt>Hint</dt>
                <dd>{party.name}</dd>
              </>
            )}
          </dl>
        )}
      </section>

      {/* 2 ── Sign test message ---------------------------------------------- */}
      <section className="card">
        <h2>2 · Sign test message</h2>
        <p className="muted">
          Signs <code>{SIGN_TEST_MESSAGE}</code> with the connected party — proves the wallet
          signs.
        </p>
        <button className="btn" onClick={onSign} disabled={!isConnected || isSigning}>
          {isSigning ? 'Signing…' : 'Sign test message'}
        </button>
        {signature !== undefined && (
          <pre className="output">
            <span className="output-label">signature</span>
            {signature}
          </pre>
        )}
        {signError !== undefined && <p className="status error">⚠ {signError.message}</p>}
      </section>

      {/* 3 ── Run Irion action ----------------------------------------------- */}
      <section className="card">
        <h2>3 · Run Irion action</h2>
        <p className="muted">
          Submits a <strong>real</strong> Irion command on <code>#irion-model</code> via the
          wallet&apos;s <code>prepareExecute</code> path — signed by your own Canton key.
        </p>
        <p className="placeholder-note">
          {IRION_ACTION_LABEL}. The operator later exercises{' '}
          <code>UnsecuredRequest_Accept</code> (gated on your on-chain credit score).
          {operator !== undefined && (
            <>
              {' '}· operator <code>{short(operator)}</code>
            </>
          )}
        </p>
        <button
          className="btn"
          onClick={onRunAction}
          disabled={!isConnected || isExecuting || operator === undefined}
        >
          {isExecuting ? 'Submitting…' : 'Request BNPL loan'}
        </button>
        {operatorError !== undefined && (
          <p className="status error">⚠ operator lookup: {operatorError}</p>
        )}
        {lastTx !== undefined && (
          <p className="status">
            tx: <strong>{lastTx.status}</strong>
            {lastTx.commandId !== undefined && <> · {short(lastTx.commandId)}</>}
          </p>
        )}
        {actionResult !== undefined && (
          <pre className="output">
            <span className="output-label">result</span>
            {actionResult}
          </pre>
        )}
        {execError !== undefined && <p className="status error">⚠ {execError.message}</p>}
      </section>

      {/* 4 ── Disconnect ----------------------------------------------------- */}
      {isConnected && (
        <section className="card">
          <h2>4 · Disconnect</h2>
          <button className="btn ghost" onClick={onDisconnect}>
            Disconnect
          </button>
        </section>
      )}

      <footer className="foot">
        Irion · Canton dApp SDK + Carpincho · network <code>canton:irion-sandbox</code>
      </footer>
    </div>
  )
}

export default App
