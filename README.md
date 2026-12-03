# claude-mods

Mods pour Claude Code.

## weekly-usage

- **Barre « Hebdo »** au-dessus de la zone de saisie : pourcentage utilisé de la limite sur 7 jours (vert, jaune à 70 %, rouge à 90 %) et temps restant avant la remise à zéro. Indique aussi « contexte XX% → /suite » quand la conversation devient lourde.
- **`/hebdo`** : réaffiche l'utilisation hebdomadaire.
- **`/suite [sujet]`** : ouvre une nouvelle session « sujet (n) » avec un résumé court de la conversation, pour dépenser moins de tokens.
- **Suite automatique** : au-delà de 150k tokens de contexte, le message suivant est transmis à une nouvelle session « titre (n) » avec un résumé et le mod lui-même.

Les chiffres d'utilisation n'existent qu'avec un abonnement Claude.

### Installation

À l'invite d'une session Claude Code :

```
/plugin install weekly-usage --marketplace AugusteNzR/claude-mods
```

Répondre `y` pour ajouter le marketplace, puis choisir la portée.

Depuis un terminal :

```bash
claude plugin install weekly-usage --marketplace AugusteNzR/claude-mods
```

Dans l'application de bureau : + à côté de la zone de saisie, Plugins, Add marketplace avec `AugusteNzR/claude-mods`, puis Add plugin.
