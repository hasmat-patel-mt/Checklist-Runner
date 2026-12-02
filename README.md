# Checklist Runner

A QA tool for Jekyll website projects. It checks a site against the project checklist during development, so fewer issues reach the client at handover.

**Online:** https://checklist-runner.vercel.app/ (team password required)

## What it does

- Checks one page, the full site, or every page in `sitemap.xml`
- Compares phone, email and address with the client brief (COB), which is required
- Compares the new site with the live site
- Runs PageSpeed on the landing page
- Gives one results page with pass/fail for every checklist row, plus a PDF report
- Validates HTML with the W3C validator (every checked page on a PC, first 10 online)
- Supports approved [project exceptions](checklist-runner/README.md#project-exceptions), for example when the design needs something a rule forbids

## AI features (optional)

Need a Claude or Gemini API key. Without one, the rest of the tool works as before.

- **AI review:** spelling, grammar and client brief conflicts on one page, listed for a person to check
- **Ask the checklist:** a chat for rule and client feedback questions, with screenshot upload

Get approval before sending client content to an AI company. See [API keys](checklist-runner/README.md#api-keys) for setup. Online, AI also needs the team password to be set.

## Run it on your PC

Needs Node.js and Google Chrome or Edge.

```bash
cd checklist-runner
npm install
node server.js
```

On Windows you can also double-click `checklist-runner/Start Checklist.bat`. The PC version adds local links, code checks and the production build.

## More

- [How to use the runner](checklist-runner/README.md)
- [Deploy to Vercel](DEPLOY.md)
- [Project standards](PROJECT-STANDARDS.md)
- [Checklist workflow](ai-workflow/README.md)

Do not commit client documents, reports, passwords or API keys.
