{
	"translatorID": "d1e2f3a4-b5c6-4d7e-8f9a-0b1c2d3e4f5a",
	"label": "Lovdata (eksempel)",
	"creator": "Sondre Bogen-Straume",
	"target": "^https?://(www\\.)?lovdata\\.no/",
	"minVersion": "5.0",
	"maxVersion": "",
	"priority": 100,
	"inRepository": true,
	"translatorType": 4,
	"browserSupport": "gcsibv",
	"lastUpdated": "2026-09-23 10:00:00"
}

/*
	***** BEGIN LICENSE BLOCK *****

	Copyright © 2026 Sondre Bogen-Straume

	This file is part of Zotero.

	Zotero is free software: you can redistribute it and/or modify
	it under the terms of the GNU Affero General Public License as published by
	the Free Software Foundation, either version 3 of the License, or
	(at your option) any later version.

	Zotero is distributed in the hope that it will be useful,
	but WITHOUT ANY WARRANTY; without even the implied warranty of
	MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
	GNU Affero General Public License for more details.

	You should have received a copy of the GNU Affero General Public License
	along with Zotero. If not, see <http://www.gnu.org/licenses/>.

	***** END LICENSE BLOCK *****
*/

var ITEM_TYPES = {
	lov: 'statute',
	avgjorelse: 'case',
	default: 'webpage'
};

function getVariant(doc, url) {
	if (/\/(lov|forskrift)\/\d{4}-\d{2}-\d{2}/.test(url)) return 'lov';
	if (/\/avgjorelse\/[a-z]+-\d{4}/.test(url)) return 'avgjorelse';
	return 'default';
}

function detectWeb(doc, url) {
	return ITEM_TYPES[getVariant(doc, url)];
}

async function doWeb(doc, url) {
	await scrape(doc, url);
}

async function scrape(doc, url = doc.location.href) {
	let variant = getVariant(doc, url);
	let item = new Zotero.Item(ITEM_TYPES[variant] || 'webpage');
	if (variant == 'lov') {
		item.nameOfAct = (attr(doc, 'meta[property="og:title"]', 'content') || ZU.trimInternal(text(doc, 'title'))).replace(/\s*[-–|]\s*Lovdata\s*$/g, '');
	}
	if (variant == 'avgjorelse') {
		item.caseName = (attr(doc, 'meta[property="og:title"]', 'content') || ZU.trimInternal(text(doc, 'title'))).replace(/\s*[-–|]\s*Lovdata\s*$/g, '');
	}
	if (variant == 'default') {
		item.title = (attr(doc, 'meta[property="og:title"]', 'content') || ZU.trimInternal(text(doc, 'title'))).replace(/\s*[-–|]\s*Lovdata\s*$/g, '');
	}
	if (variant == 'lov') {
		item.shortTitle = getValueByLabel(doc, 'Korttittel').replace(/\s*[–-]\s*\w+\.\s*$/g, '');
		item.codeNumber = getValueByLabel(doc, 'Dato');
		item.dateEnacted = (getValueByLabel(doc, 'Dato').match(/\d{4}-\d{2}-\d{2}/) || [])[0] || '';
	}
	item.abstractNote = getTextWithout(doc, '.dokument-intro.snl-summary', 'h2, .snl-lastchanged, .snl-readmore');
	if (variant == 'lov') {
		item.extra = 'Historie:\n' + (Array.from(doc.querySelectorAll('p.morTag_mf'), el => ZU.trimInternal(el.textContent)).filter(Boolean).join('\n'));
	}
	item.language = 'no';
	item.url = url;
	item.attachments.push({ title: 'Snapshot', document: doc });
	item.complete();
}

function getValueByLabel(doc, label) {
	label = label.toLowerCase();
	for (let el of doc.querySelectorAll('dt, th, td, strong, b, label, span, div')) {
		if (ZU.trimInternal(el.textContent).replace(/:$/, '').toLowerCase() != label) continue;
		if (el.nextElementSibling) return ZU.trimInternal(el.nextElementSibling.textContent);
		let rest = ZU.trimInternal(el.parentNode.textContent.replace(el.textContent, ''));
		if (rest) return rest.replace(/^:\s*/, '');
	}
	return '';
}

function getTextWithout(doc, selector, exclude) {
	let el = doc.querySelector(selector);
	if (!el) return '';
	el = el.cloneNode(true);
	for (let child of el.querySelectorAll(exclude)) child.remove();
	return ZU.trimInternal(el.textContent);
}

/** BEGIN TRANSLATOR GENERATOR SPEC **
{
	"generator": "zotero-translator-generator",
	"version": 1,
	"codeHash": "c0702500",
	"spec": {
		"version": 2,
		"meta": {
			"translatorID": "d1e2f3a4-b5c6-4d7e-8f9a-0b1c2d3e4f5a",
			"label": "Lovdata (eksempel)",
			"creator": "Sondre Bogen-Straume",
			"target": "^https?://(www\\.)?lovdata\\.no/",
			"priority": 100
		},
		"itemType": "webpage",
		"typeRules": [
			{
				"id": "lmu9j9he",
				"name": "Lov",
				"itemType": "statute",
				"condition": {
					"kind": "url",
					"pattern": "/(lov|forskrift)/\\d{4}-\\d{2}-\\d{2}"
				}
			},
			{
				"id": "r4o5vwi8",
				"name": "Avgjørelse",
				"itemType": "case",
				"condition": {
					"kind": "url",
					"pattern": "/avgjorelse/[a-z]+-\\d{4}"
				}
			}
		],
		"ruleFallback": "default",
		"useEM": false,
		"detection": {
			"urlPattern": "",
			"selector": ""
		},
		"fields": [
			{
				"id": "2q1ss3my",
				"field": "title",
				"source": {
					"kind": "selector",
					"selector": "meta[property=\"og:title\"]",
					"attribute": "content"
				},
				"fallbacks": [
					{
						"kind": "selector",
						"selector": "title",
						"attribute": ""
					}
				],
				"transforms": [
					{
						"kind": "replace",
						"pattern": "\\s*[-–|]\\s*Lovdata\\s*$",
						"replacement": ""
					}
				],
				"rules": []
			},
			{
				"id": "xd5u0scd",
				"field": "shortTitle",
				"source": {
					"kind": "label",
					"label": "Korttittel"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "replace",
						"pattern": "\\s*[–-]\\s*\\w+\\.\\s*$",
						"replacement": ""
					}
				],
				"rules": [
					"lmu9j9he"
				]
			},
			{
				"id": "xvo5ft8e",
				"field": "codeNumber",
				"source": {
					"kind": "label",
					"label": "Dato"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"lmu9j9he"
				]
			},
			{
				"id": "b0v6z5j7",
				"field": "dateEnacted",
				"source": {
					"kind": "label",
					"label": "Dato"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "regex",
						"pattern": "\\d{4}-\\d{2}-\\d{2}"
					}
				],
				"rules": [
					"lmu9j9he"
				]
			},
			{
				"id": "9nw9bp9b",
				"field": "abstractNote",
				"source": {
					"kind": "selector",
					"selector": ".dokument-intro.snl-summary",
					"attribute": "",
					"exclude": "h2, .snl-lastchanged, .snl-readmore"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": []
			},
			{
				"id": "faoxn53e",
				"field": "extra",
				"source": {
					"kind": "selector",
					"selector": "p.morTag_mf",
					"attribute": "",
					"all": true,
					"join": "\n"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "prefix",
						"value": "Historie:\n"
					}
				],
				"rules": [
					"lmu9j9he"
				]
			},
			{
				"id": "o5ydxvn0",
				"field": "language",
				"source": {
					"kind": "constant",
					"value": "no"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": []
			}
		],
		"creators": [],
		"tags": {
			"selector": "",
			"attribute": "",
			"split": ""
		},
		"attachments": {
			"snapshot": true,
			"files": []
		},
		"multiple": {
			"enabled": false,
			"rowSelector": ""
		},
		"testUrls": []
	}
}
** END TRANSLATOR GENERATOR SPEC **/

/** BEGIN TEST CASES **/
var testCases = []
/** END TEST CASES **/
