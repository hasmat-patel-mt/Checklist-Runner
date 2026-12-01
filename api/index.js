// Vercel entry point: the whole checklist runner (start page + /run) as one serverless function.
// Hosted mode switches on automatically on Vercel (VERCEL=1): Vercel/Live links only, no local
// project, production build or COB checks, team password (QA_PASSWORD), PageSpeed via the
// Google API (PAGESPEED_API_KEY).
module.exports = require('../checklist-runner/server').handler;
