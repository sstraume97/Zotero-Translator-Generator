{
	"translatorID": "c4d5e6f7-8a9b-4c0d-9e1f-2a3b4c5d6e7f",
	"label": "Stortinget (eksempel)",
	"creator": "Sondre Bogen-Straume",
	"target": "^https?://www\\.stortinget\\.no/no/Saker-og-publikasjoner/",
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
	lovvedtak: 'statute',
	innstilling: 'bill',
	lovanmerkning: 'bill'
};

function getVariant(doc, url) {
	if (/\/Beslutninger\/(Lovvedtak|Odelstinget)\//.test(url)) return 'lovvedtak';
	if (/\/Innstillinger\//.test(url)) return 'innstilling';
	if (/\/Lovanmerkninger\//.test(url)) return 'lovanmerkning';
	return '';
}

function detectWeb(doc, url) {
	let variant = getVariant(doc, url);
	if (variant) {
		return ITEM_TYPES[variant];
	}
	return false;
}

async function doWeb(doc, url) {
	await scrape(doc, url);
}

async function scrape(doc, url = doc.location.href) {
	let variant = getVariant(doc, url);
	let item = new Zotero.Item(ITEM_TYPES[variant] || 'bill');
	if (variant == 'lovvedtak') {
		item.nameOfAct = attr(doc, 'meta[name="DC.Title"]', 'content') || attr(doc, 'meta[property="og:title"]', 'content');
	}
	if (['innstilling', 'lovanmerkning'].includes(variant)) {
		item.title = attr(doc, 'meta[name="DC.Title"]', 'content') || attr(doc, 'meta[property="og:title"]', 'content');
		item.shortTitle = attr(doc, 'meta[name="TITLE"]', 'content').replace(/(\d{4})-(\d{4})/g, '$1–$2');
	}
	if (['lovvedtak', 'innstilling'].includes(variant)) {
		item.code = attr(doc, 'meta[name="TITLE"]', 'content').replace(/(\d{4})-(\d{4})/g, '$1–$2');
	}
	if (variant == 'innstilling') {
		item.session = ((attr(doc, 'meta[name="TITLE"]', 'content').match(/\((\d{4}-\d{4})\)/) || [])[1] || '').replace(/-/g, '–');
	}
	if (variant == 'lovvedtak') {
		item.dateEnacted = (attr(doc, 'meta[name="DC.Date"]', 'content').match(/^\d{4}-\d{2}-\d{2}/) || [])[0] || '';
	}
	if (['innstilling', 'lovanmerkning'].includes(variant)) {
		item.date = (attr(doc, 'meta[name="DC.Date"]', 'content').match(/^\d{4}-\d{2}-\d{2}/) || [])[0] || '';
		item.legislativeBody = 'Stortinget';
	}
	item.language = attr(doc, 'meta[name="DC.Language"]', 'content');
	item.url = attr(doc, 'meta[name="DC.Identifier"]', 'content') || url;
	for (let creator of doc.querySelectorAll('meta[name="DC.Publisher"]')) {
		let name = ZU.trimInternal(creator.getAttribute('content') || '');
		if (name) item.creators.push({ lastName: name, creatorType: 'author', fieldMode: 1 });
	}
	for (let tag of doc.querySelectorAll('meta[name="DC.Subject"]')) {
		let name = ZU.trimInternal(tag.getAttribute('content') || '');
		if (name) item.tags.push(name);
	}
	let seen = new Set();
	for (let link of doc.querySelectorAll('meta[name="MA.Pdf-url"]')) {
		let fileURL = link.getAttribute('content');
		if (fileURL) fileURL = new URL(fileURL, url).href;
		if (!fileURL || seen.has(fileURL)) continue;
		seen.add(fileURL);
		item.attachments.push({ url: fileURL, title: 'Fulltekst (PDF)', mimeType: 'application/pdf' });
		break;
	}
	for (let link of doc.querySelectorAll('a[href*="/globalassets/"]')) {
		let fileURL = link.href;
		if (!fileURL || seen.has(fileURL) || !/\.pdf$/i.test(fileURL)) continue;
		seen.add(fileURL);
		item.attachments.push({ url: fileURL, title: ZU.trimInternal(link.textContent) || 'PDF', mimeType: 'application/pdf' });
	}
	item.complete();
}

/** BEGIN TRANSLATOR GENERATOR SPEC **
{
	"generator": "zotero-translator-generator",
	"version": 1,
	"codeHash": "04a00b15",
	"spec": {
		"version": 3,
		"meta": {
			"translatorID": "c4d5e6f7-8a9b-4c0d-9e1f-2a3b4c5d6e7f",
			"label": "Stortinget (eksempel)",
			"creator": "Sondre Bogen-Straume",
			"target": "^https?://www\\.stortinget\\.no/no/Saker-og-publikasjoner/",
			"priority": 100
		},
		"itemType": "bill",
		"typeRules": [
			{
				"id": "uelw6fip",
				"name": "Lovvedtak",
				"itemType": "statute",
				"condition": {
					"kind": "url",
					"pattern": "/Beslutninger/(Lovvedtak|Odelstinget)/"
				}
			},
			{
				"id": "lvjj4f7p",
				"name": "Innstilling",
				"itemType": "bill",
				"condition": {
					"kind": "url",
					"pattern": "/Innstillinger/"
				}
			},
			{
				"id": "rymrizhp",
				"name": "Lovanmerkning",
				"itemType": "bill",
				"condition": {
					"kind": "url",
					"pattern": "/Lovanmerkninger/"
				}
			}
		],
		"ruleFallback": "none",
		"useEM": false,
		"detection": {
			"urlPattern": "",
			"selector": ""
		},
		"fields": [
			{
				"id": "h8q3rgfo",
				"field": "title",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"DC.Title\"]",
					"attribute": "content"
				},
				"fallbacks": [
					{
						"kind": "selector",
						"selector": "meta[property=\"og:title\"]",
						"attribute": "content"
					}
				],
				"transforms": [],
				"rules": []
			},
			{
				"id": "uw8yhj35",
				"field": "shortTitle",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"TITLE\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "replace",
						"pattern": "(\\d{4})-(\\d{4})",
						"replacement": "$1–$2"
					}
				],
				"rules": [
					"lvjj4f7p",
					"rymrizhp"
				]
			},
			{
				"id": "1p7v7xei",
				"field": "code",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"TITLE\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "replace",
						"pattern": "(\\d{4})-(\\d{4})",
						"replacement": "$1–$2"
					}
				],
				"rules": [
					"lvjj4f7p",
					"uelw6fip"
				]
			},
			{
				"id": "estw7ae3",
				"field": "session",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"TITLE\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "regex",
						"pattern": "\\((\\d{4}-\\d{4})\\)"
					},
					{
						"kind": "replace",
						"pattern": "-",
						"replacement": "–"
					}
				],
				"rules": [
					"lvjj4f7p"
				]
			},
			{
				"id": "3zgh6v7b",
				"field": "date",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"DC.Date\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "regex",
						"pattern": "^\\d{4}-\\d{2}-\\d{2}"
					}
				],
				"rules": []
			},
			{
				"id": "jbkyqzmt",
				"field": "legislativeBody",
				"source": {
					"kind": "constant",
					"value": "Stortinget"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"lvjj4f7p",
					"rymrizhp"
				]
			},
			{
				"id": "5s03e1uv",
				"field": "language",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"DC.Language\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": []
			},
			{
				"id": "ntr2t2xr",
				"field": "url",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"DC.Identifier\"]",
					"attribute": "content"
				},
				"fallbacks": [
					{
						"kind": "url"
					}
				],
				"transforms": [],
				"rules": []
			}
		],
		"creators": [
			{
				"id": "5a3nlu09",
				"creatorType": "author",
				"from": "elements",
				"selector": "meta[name=\"DC.Publisher\"]",
				"attribute": "content",
				"value": {
					"kind": "selector",
					"selector": "",
					"attribute": ""
				},
				"split": "",
				"transforms": [],
				"nameFormat": "single",
				"rules": []
			}
		],
		"tags": {
			"from": "elements",
			"selector": "meta[name=\"DC.Subject\"]",
			"attribute": "content",
			"value": {
				"kind": "selector",
				"selector": "",
				"attribute": ""
			},
			"split": "",
			"transforms": []
		},
		"notes": [],
		"attachments": {
			"snapshot": false,
			"files": [
				{
					"id": "wzxbi5p4",
					"selector": "meta[name=\"MA.Pdf-url\"]",
					"attribute": "content",
					"all": false,
					"urlFilter": "",
					"kind": "pdf",
					"titleFrom": "fixed",
					"title": "Fulltekst (PDF)",
					"rules": []
				},
				{
					"id": "cucq5g1q",
					"selector": "a[href*=\"/globalassets/\"]",
					"attribute": "",
					"all": true,
					"urlFilter": "\\.pdf$",
					"kind": "pdf",
					"titleFrom": "text",
					"title": "PDF",
					"rules": []
				}
			]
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
