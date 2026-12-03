import { atom, read, update } from 'claude-code'
import type { Register, SessionRateLimit } from 'claude-code'

import type { Weekly } from '../types'

const weekly = atom({ plugin: 'weekly-usage', key: 'weekly' } as const, null)
const contextPct = atom({ plugin: 'weekly-usage', key: 'contextPct' } as const, null)

// Above this context fill, the band suggests /suite.
const SUITE_HINT_AT = 30
// From this many context tokens, the next typed message moves to a new page by itself.
const AUTO_SUITE_TOKENS = 150_000

const contextTokens = atom({ plugin: 'weekly-usage', key: 'contextTokens' } as const, null)
const autoDone = atom({ plugin: 'weekly-usage', key: 'autoDone' } as const, false)

const REPO = 'https://github.com/AugusteNzR/claude-mods'

// The next page runs on a fresh machine: tell it how to bring the mod back.
const CARRY_MODS =
  `Mods : lance \`git ls-remote ${REPO}\`. S'il répond, ajoute au prompt de la nouvelle session : « D'abord, si \`claude plugin list\` montre weekly-usage, ne fais rien de plus pour les mods ; sinon charge le skill plugin-authoring, ` +
  `clone ${REPO} dans le scratchpad et copie son dossier weekly-usage (sans .git) dans le dossier de mods que le skill indique, puis continue. » ` +
  "Sinon, lis les fichiers du mod (plugin.json, hooks/hooks.json, hooks/register.tsx, types/index.d.ts) sous le dossier de mods de cette session et ajoute au prompt : " +
  "« D'abord, charge le skill plugin-authoring et écris ces fichiers à l'identique dans un dossier weekly-usage du dossier de mods qu'il indique : » + leur contenu exact."

const NUMBERING =
  "Sujet de base : le titre exact de cette session (get_session sans session_id), sans un éventuel suffixe « (k) » final. " +
  "list_sessions avec mine: true (pagine si has_more) ; parmi les titres égaux au sujet de base ou à « sujet de base (k) », " +
  "n = plus grand k + 1 (sans suffixe = 1). Le nouveau titre est « sujet de base (n) », donc « (2) » pour la première suite."

function autoContext(tokens: number): string {
  return [
    `[Suite automatique : le contexte atteint ${Math.round(tokens / 1000)}k tokens. Ne réponds PAS au message ici.]`,
    NUMBERING,
    "Rédige un résumé de passation de 250 mots maximum (objectif, décisions, état actuel, chemins/liens utiles, prochaine étape).",
    CARRY_MODS,
    "create_session avec ce titre, sans model ni environment_id, et prompt = (consigne mods) + « Suite de la page précédente. Contexte : » + résumé + « Message à traiter : » + le message de l'utilisateur mot pour mot.",
    "Puis réponds ici en une ligne : « Suite ouverte : <titre> — https://claude.ai/code/<session_id> ».",
  ].join('\n')
}

function suitePrompt(sujet: string): string {
  return [
    'Nouvelle page (commande /suite). Fais ceci sans rien me demander, en dépensant le moins de tokens possible :',
    '1-2. ' + (sujet ? `Sujet de base : « ${sujet} » (ignore la première phrase qui suit). ` : '') + NUMBERING,
    "3. Rédige un résumé de passation de 250 mots maximum, en français : objectif, décisions prises, état actuel, chemins/fichiers/liens utiles, prochaine étape. Pas de détails déjà inutiles.",
    '4. ' + CARRY_MODS,
    "5. create_session avec title « sujet (n) », sans model ni environment_id (hérités), et prompt = (consigne mods) + « Suite de la page précédente. Contexte : » + le résumé + « Attends ma prochaine demande. »",
    '6. Réponds en une ou deux lignes : le titre créé et son lien https://claude.ai/code/<session_id>.',
  ].join('\n')
}

function pick(limits: SessionRateLimit[]): Weekly | null {
  const w = limits.find(l => l.kind === 'seven_day')
  return w ? { percentUsed: w.percentUsed, resetsAt: w.resetsAt } : null
}

// Relative time avoids showing the container's timezone.
function formatReset(iso: string | undefined, now: number): string {
  if (!iso) return ''
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  const mins = Math.max(0, Math.round((t - now) / 60000))
  const d = Math.floor(mins / 1440)
  const h = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  const txt = d > 0 ? `${d} j ${h} h` : h > 0 ? `${h} h ${m} min` : `${m} min`
  return `réinit. dans ${txt}`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await $.command.register({
      name: 'suite',
      description: 'Ouvre une nouvelle page « sujet (n) » avec un résumé court, pour économiser des tokens',
      argumentHint: '[sujet]',
    })
    await $.command.register({
      name: 'hebdo',
      description: "Affiche de nouveau l'utilisation hebdomadaire",
    })
    const usage = await $.session.usage()
    const w = pick(usage.rateLimits)
    if (w) await update($, weekly, () => w)
    const c = usage.context.percent ?? null
    await update($, contextPct, () => c)
    const t = usage.context.tokens ?? null
    await update($, contextTokens, () => t)
    return result
  })

  on('command.run', { command: 'hebdo' }, async $ => {
    const usage = await $.session.usage()
    const w = pick(usage.rateLimits) ?? (await read($, weekly))
    await update($, weekly, () => w)
    if (w === null) {
      return { text: "Utilisation hebdo : aucune donnée pour l'instant (abonnement Claude requis, après une première réponse)." }
    }
    const reset = formatReset(w.resetsAt, await $.clock.now())
    const text = `Utilisation hebdo : ${w.percentUsed}%${reset ? ` · ${reset}` : ''}`
    $.ui.toast(text)
    return { text: `${text}\nSi la bande au-dessus de la saisie est repliée, clique sur [+] ou fais ctrl+x ctrl+a.` }
  })

  on('command.run', { command: 'suite' }, async ($, e) => {
    const sujet = (e.args ?? '').trim()
    await $.prompt.submit({ text: suitePrompt(sujet), consent: 'Typed /suite' })
    return { text: 'Création de la nouvelle page…' }
  })

  on('prompt.submit', async ($, e, next) => {
    const typed = e.origin.kind === 'composer' || e.origin.kind === 'bridge'
    if (!typed || e.command || e.isMeta) return next(e)
    const tokens = await read($, contextTokens)
    if (tokens === null || tokens < AUTO_SUITE_TOKENS || (await read($, autoDone))) return next(e)
    await update($, autoDone, () => true)
    $.ui.toast('Contexte chargé : ouverture automatique d\'une nouvelle page…')
    return next({ ...e, context: [...(e.context ?? []), autoContext(tokens)] })
  })

  on('session.measure', async ($, e, next) => {
    const w = pick(e.rateLimits)
    await update($, weekly, () => w)
    const c = e.context.percent ?? null
    await update($, contextPct, () => c)
    const t = e.context.tokens ?? null
    await update($, contextTokens, () => t)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const w = await read($, weekly)
    const { Box, Text } = $.ui.resolve(e)

    if (w === null) {
      return (
        <Box flexDirection="row">
          <Text dimColor wrap="truncate">Utilisation hebdo : en attente de la première réponse…</Text>
        </Box>
      )
    }

    const pct = w.percentUsed
    const color = pct >= 90 ? 'red' : pct >= 70 ? 'yellow' : 'green'
    const fill = Math.max(0, Math.min(100, pct))
    const reset = formatReset(w.resetsAt, await $.clock.now())
    const ctx = await read($, contextPct)

    return (
      <Box flexDirection="row" alignItems="center" columnGap={1}>
        <Text dimColor wrap="truncate">Hebdo</Text>
        <Box flexDirection="row" width={20} height={1} flexShrink={0} backgroundColor="gray">
          <Box width={`${fill}%`} height={1} backgroundColor={color} />
        </Box>
        <Text color={color} bold tabular>{`${pct}%`}</Text>
        {reset ? <Text dimColor wrap="truncate">{`· ${reset}`}</Text> : null}
        {ctx !== null && ctx >= SUITE_HINT_AT ? (
          <Text color="yellow" wrap="truncate">{`· contexte ${Math.round(ctx)}% → /suite`}</Text>
        ) : null}
      </Box>
    )
  })
}
