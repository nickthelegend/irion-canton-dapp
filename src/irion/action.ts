// The "Run Irion action" command — a REAL Irion BNPL loan request that the
// connected borrower self-authorizes on the live `#irion-model` package.
//
// ── Why UnsecuredRequest works from a cold wallet ─────────────────────────────
// `Irion.Bnpl:UnsecuredRequest` is `signatory borrower`, and its CREATE needs
// only { operator, borrower, amount, termSeconds } — NO pre-existing escrow/
// disburse Token. The token is consumed later, when the operator exercises
// `UnsecuredRequest_Accept` (gated on the borrower's on-chain credit score).
// So the borrower can sign the *request* with zero pre-funding. (Verified against
// the operator's own path: irion-b2b-api/src/canton.ts builds exactly this create
// as `[business]` — the borrower — with these four fields.)
//
// The operator partyId is read at runtime from the b2b-api's /v1/health, so this
// stays correct across sandbox re-bootstraps (party ids change each time).

/** Canton package reference for the deployed Irion model DAR. */
export const IRION_PACKAGE = '#irion-model'

const UNSECURED_REQUEST_TID = '#irion-model:Irion.Bnpl:UnsecuredRequest'

/** The Irion operator backend (holds the operator party; mediates accepts). */
export const B2B_API_URL =
  (import.meta.env.VITE_B2B_API_URL as string | undefined) ?? 'http://localhost:8088'

/** Fetch the live Irion operator partyId from the b2b-api health endpoint. */
export const fetchOperatorParty = async (): Promise<string> => {
  const r = await fetch(`${B2B_API_URL}/v1/health`)
  if (!r.ok) throw new Error(`operator lookup failed (${r.status}) — is the b2b-api running on :8088?`)
  const h = (await r.json()) as { operator?: string }
  if (h.operator === undefined || h.operator === '') {
    throw new Error('b2b-api /v1/health returned no operator party')
  }
  return h.operator
}

export interface IrionLoanParams {
  /** The Irion operator party (from /v1/health). */
  operator: string
  /** The connected, self-signing borrower party. */
  borrower: string
  /** USDC amount, as a Daml Decimal string. */
  amount?: string
  /** Loan term in days (→ termSeconds). */
  termDays?: number
}

/**
 * Build the real Irion action: the borrower requests an unsecured BNPL loan.
 *
 * A `CreateCommand` for `#irion-model:Irion.Bnpl:UnsecuredRequest`, authorized by
 * the borrower's own party (the connected Carpincho wallet). Typed loosely
 * (`unknown`) because the kit's `useExecute` accepts `commands: unknown[]` and
 * the wallet validates the inner shape.
 */
export const buildIrionActionCommand = ({
  operator,
  borrower,
  amount = '25.0',
  termDays = 30,
}: IrionLoanParams): unknown => ({
  CreateCommand: {
    templateId: UNSECURED_REQUEST_TID,
    createArguments: {
      operator,
      borrower,
      amount,
      termSeconds: String(termDays * 86400),
    },
  },
})

export interface BnplResult {
  status: string
  borrower: string
  loanId: string
  amount: number
}

/**
 * After the user SIGNS the UnsecuredRequest in their wallet, ask the operator to
 * complete it: ensure the borrower is credit-eligible (profile + attested score),
 * then accept the pending request — disbursing a real Loan + USDC on the ledger.
 */
export const completeBnplLoan = async (party: string): Promise<BnplResult> => {
  const r = await fetch(`${B2B_API_URL}/v1/wallet/bnpl/complete`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ party }),
  })
  const body = (await r.json().catch(() => ({}))) as Partial<BnplResult> & {
    error?: string
    detail?: string
  }
  if (!r.ok || body.error !== undefined) {
    throw new Error(body.error ?? body.detail ?? `loan completion failed (${r.status})`)
  }
  return body as BnplResult
}

/** Human-readable label describing what the action does, for the UI. */
export const IRION_ACTION_LABEL =
  'Request an unsecured Irion BNPL loan — UnsecuredRequest on #irion-model, signed by your own party'
