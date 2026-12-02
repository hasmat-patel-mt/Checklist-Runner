// Approved per-project exceptions to checklist rules, for the cases where the design or the
// client needs something a rule normally forbids.
//
// <project>/_ai-workflow/exceptions.json:
// [{ "rule": "CSS-06", "match": "capitalize", "reason": "Headings are capitalized in the design",
//    "approvedBy": "Name", "date": "2026-12-02" }]
//
// "match" is optional: only problems containing that text are covered. An exception never turns
// a problem into PASS; it becomes CHECK, with the reason shown, so a person still sees it.
const fs = require('fs');
const path = require('path');

function loadExceptions(root) {
	if (!root) return { list: [], error: '' };
	let raw;
	try {
		raw = fs.readFileSync(path.join(root, '_ai-workflow', 'exceptions.json'), 'utf8');
	} catch (e) {
		return { list: [], error: '' };
	}
	try {
		const all = JSON.parse(raw.replace(/^﻿/, ''));
		if (!Array.isArray(all)) throw new Error('not a list');
		const list = all.filter((x) => x && x.rule && x.reason && x.approvedBy);
		return { list, error: list.length < all.length ? (all.length - list.length) + ' exception(s) ignored: each needs "rule", "reason" and "approvedBy".' : '' };
	} catch (e) {
		return { list: [], error: 'exceptions.json is not valid, so no exceptions were applied.' };
	}
}

// Changes matching failures in place; returns how many were changed.
function applyExceptions(issues, list) {
	let n = 0;
	for (const i of issues) {
		if (i.severity !== 'fail') continue;
		const x = list.find((e) => e.rule === i.id && (!e.match || String(i.detail).toLowerCase().includes(String(e.match).toLowerCase())));
		if (!x) continue;
		i.severity = 'warn';
		i.detail += ' | Allowed on this project: ' + x.reason + ' (approved by ' + x.approvedBy + (x.date ? ', ' + x.date : '') + ')';
		i.fix = 'No change needed if it matches what was approved.';
		n++;
	}
	return n;
}

module.exports = { loadExceptions, applyExceptions };
