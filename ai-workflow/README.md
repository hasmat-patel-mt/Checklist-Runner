# AI workflow: master copy

These are the master files. Copy them into each Jekyll project to use them there.

| File | What it is |
|---|---|
| `agent.md` | The agent's role, inputs, fix-or-ask rules, client comments, report format |
| `standard.md` | Coding, SEO, accessibility, performance and legal-content standards |
| `skill.md` | Procedures SK-01…SK-15 (new page, update, audit, live content, PageSpeed, client comments…) |
| `checklist.md` | The verification points for every page (edit this to change the checks) |
| `project-brief.template.md` | Per-project facts: COB, live URL, page map, open questions |
| `client-communication.md` | Message and one-page process summary for clients |

## Install in a project
1. Copy `agent.md`, `standard.md`, `skill.md`, `checklist.md` and `project-brief.template.md` into `<project>/_ai-workflow/`. The underscore means Jekyll does not publish the folder.
2. Copy `project-brief.template.md` to `_ai-workflow/project-brief.md` and fill it in.
3. Add `<project>/.claude/CLAUDE.md` pointing to these files (see `C:\Jekyll\robert-muir\.claude\CLAUDE.md` for an example).
4. Put the COB in `checklist/COB/<project folder name>/`.

## Example prompts
- `New page: /estate-planning/ . Client content: <paste>. Design: Figma frame "Practice Area"`
- `Update /about/: replace the attorney bio from Trello card item 3`
- `Full page audit: /criminal-defense/ . Live source: https://www.oldsite.com/criminal-law/`
- `Full site audit (redesign), live site https://www.oldsite.com/`
