import { atom, read, update } from 'claude-code'
import type { Register, SessionRateLimit } from 'claude-code'

import type { Weekly } from '../types'

const weekly = atom({ plugin: 'weekly-usage', key: 'weekly' } as const, null)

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
      name: 'hebdo',
      description: "Affiche de nouveau l'utilisation hebdomadaire",
    })
    const w = pick((await $.session.usage()).rateLimits)
    if (w) await update($, weekly, () => w)
    return result
  })

  on('command.run', { command: 'hebdo' }, async $ => {
    const w = pick((await $.session.usage()).rateLimits) ?? (await read($, weekly))
    await update($, weekly, () => w)
    if (w === null) {
      return { text: "Utilisation hebdo : aucune donnée pour l'instant (abonnement Claude requis, après une première réponse)." }
    }
    const reset = formatReset(w.resetsAt, await $.clock.now())
    const text = `Utilisation hebdo : ${w.percentUsed}%${reset ? ` · ${reset}` : ''}`
    $.ui.toast(text)
    return { text: `${text}\nSi la bande au-dessus de la saisie est repliée, clique sur [+] ou fais ctrl+x ctrl+a.` }
  })

  on('session.measure', async ($, e, next) => {
    const w = pick(e.rateLimits)
    await update($, weekly, () => w)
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

    return (
      <Box flexDirection="row" alignItems="center" columnGap={1}>
        <Text dimColor wrap="truncate">Hebdo</Text>
        <Box flexDirection="row" width={20} height={1} flexShrink={0} backgroundColor="gray">
          <Box width={`${fill}%`} height={1} backgroundColor={color} />
        </Box>
        <Text color={color} bold tabular>{`${pct}%`}</Text>
        {reset ? <Text dimColor wrap="truncate">{`· ${reset}`}</Text> : null}
      </Box>
    )
  })
}
