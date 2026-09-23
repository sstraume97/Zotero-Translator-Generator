{
	"translatorID": "b7e3c1a2-5d4f-4e6a-9c8b-1f2e3d4c5b6a",
	"label": "Regjeringen.no (eksempel)",
	"creator": "Sondre Bogen-Straume",
	"target": "^https?://www\\.regjeringen\\.no/",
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
	nou: 'book',
	proposisjon: 'book',
	melding: 'book',
	rundskriv: 'statute',
	dokument: 'document',
	default: 'webpage'
};

function getVariant(doc) {
	if (/^nou$/i.test(attr(doc, 'meta[name="DC.Type"]', 'content'))) return 'nou';
	if (/^(budsjett)?proposisjon$/i.test(attr(doc, 'meta[name="DC.Type"]', 'content'))) return 'proposisjon';
	if (/^(melding til stortinget|stortingsmelding)$/i.test(attr(doc, 'meta[name="DC.Type"]', 'content'))) return 'melding';
	if (/^(rundskriv|instruks|kongelig ?resolusjon|reglement|forskrift)$/i.test(attr(doc, 'meta[name="DC.Type"]', 'content'))) return 'rundskriv';
	if (/^(tolkningsuttalelse|retningslinjer?|veiledning|rapport|brev)$/i.test(attr(doc, 'meta[name="DC.Type"]', 'content'))) return 'dokument';
	return 'default';
}

function detectWeb(doc, url) {
	if (doc.querySelector('meta[name="DC.Title"]')) {
		return ITEM_TYPES[getVariant(doc, url)];
	}
	return false;
}

async function doWeb(doc, url) {
	await scrape(doc, url);
}

async function scrape(doc, url = doc.location.href) {
	let variant = getVariant(doc, url);
	let item = new Zotero.Item(ITEM_TYPES[variant] || 'webpage');
	if (['nou', 'proposisjon', 'melding', 'dokument', 'default'].includes(variant)) {
		item.title = (attr(doc, 'meta[name="DC.Title"]', 'content') || attr(doc, 'meta[property="og:title"]', 'content')).replace(/\s+-\s+/g, ' ');
	}
	if (variant == 'rundskriv') {
		item.nameOfAct = (attr(doc, 'meta[name="DC.Title"]', 'content') || attr(doc, 'meta[property="og:title"]', 'content')).replace(/\s+-\s+/g, ' ');
	}
	if (['nou', 'proposisjon', 'melding'].includes(variant)) {
		item.shortTitle = attr(doc, 'meta[property="og:title"]', 'content');
	}
	if (variant == 'nou') {
		item.series = 'Norges offentlige utredninger';
		item.seriesNumber = (attr(doc, 'meta[property="og:title"]', 'content').match(/^NOU\s+(\d{4}:\s*\d+)/) || [])[1] || '';
	}
	if (['nou', 'proposisjon', 'melding', 'dokument', 'default'].includes(variant)) {
		item.publisher = attr(doc, 'meta[name="DC.Creator"]', 'content').replace(/^regjeringen\.no$/g, '');
	}
	if (variant == 'rundskriv') {
		item.code = attr(doc, 'meta[name="DC.Type"]', 'content');
	}
	if (variant == 'dokument') {
		item.type = attr(doc, 'meta[name="DC.Type"]', 'content');
	}
	if (['nou', 'proposisjon', 'melding', 'dokument', 'default'].includes(variant)) {
		item.place = 'Oslo';
		item.date = attr(doc, 'meta[name="DC.Date"]', 'content');
	}
	if (variant == 'rundskriv') {
		item.dateEnacted = attr(doc, 'meta[name="DC.Date"]', 'content');
	}
	item.language = (attr(doc, 'meta[name="DC.Language"]', 'content').match(/^[a-z]+/) || [])[0] || '';
	item.abstractNote = attr(doc, 'meta[name="DC.Description"]', 'content');
	item.url = url;
	if (variant == 'rundskriv') {
		for (let creator of doc.querySelectorAll('meta[name="DC.Creator"]')) {
			let name = ZU.trimInternal(creator.getAttribute('content') || '');
			if (name) item.creators.push({ lastName: name, creatorType: 'author', fieldMode: 1 });
		}
	}
	for (let tag of doc.querySelectorAll('meta[name="DC.Subject"]')) {
		for (let name of (tag.getAttribute('content') || '').split(/,/)) {
			name = ZU.trimInternal(name);
			if (name) item.tags.push(name);
		}
	}
	item.attachments.push({ title: 'Snapshot', document: doc });
	let seen = new Set();
	for (let link of doc.querySelectorAll('a[href*="/contentassets/"]')) {
		let fileURL = link.href;
		if (!fileURL || seen.has(fileURL) || !/\.pdf$/i.test(fileURL)) continue;
		seen.add(fileURL);
		item.attachments.push({ url: fileURL, title: ZU.trimInternal(link.textContent) || 'Fulltekst PDF', mimeType: 'application/pdf' });
		break;
	}
	if (variant == 'nou') {
		for (let link of doc.querySelectorAll('a[href*="/contentassets/"]')) {
			let fileURL = link.href;
			if (!fileURL || seen.has(fileURL) || !/\.pdf$/i.test(fileURL)) continue;
			seen.add(fileURL);
			item.attachments.push({ url: fileURL, title: ZU.trimInternal(link.textContent) || 'Vedlegg PDF', mimeType: 'application/pdf' });
		}
	}
	for (let link of doc.querySelectorAll('a[href*="/contentassets/"]')) {
		let fileURL = link.href;
		if (!fileURL || seen.has(fileURL) || !/\.docx$/i.test(fileURL)) continue;
		seen.add(fileURL);
		item.attachments.push({ url: fileURL, title: ZU.trimInternal(link.textContent) || 'Word Document', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
		break;
	}
	for (let link of doc.querySelectorAll('a[href*="/contentassets/"]')) {
		let fileURL = link.href;
		if (!fileURL || seen.has(fileURL) || !/\.epub$/i.test(fileURL)) continue;
		seen.add(fileURL);
		item.attachments.push({ url: fileURL, title: ZU.trimInternal(link.textContent) || 'EPUB', mimeType: 'application/epub+zip' });
		break;
	}
	item.complete();
}

/** BEGIN TRANSLATOR GENERATOR SPEC **
{
	"generator": "zotero-translator-generator",
	"version": 1,
	"codeHash": "499c1552",
	"spec": {
		"version": 2,
		"meta": {
			"translatorID": "b7e3c1a2-5d4f-4e6a-9c8b-1f2e3d4c5b6a",
			"label": "Regjeringen.no (eksempel)",
			"creator": "Sondre Bogen-Straume",
			"target": "^https?://www\\.regjeringen\\.no/",
			"priority": 100
		},
		"itemType": "webpage",
		"typeRules": [
			{
				"id": "d5k0d47s",
				"name": "NOU",
				"itemType": "book",
				"condition": {
					"kind": "value",
					"source": {
						"kind": "selector",
						"selector": "meta[name=\"DC.Type\"]",
						"attribute": "content"
					},
					"pattern": "^nou$"
				}
			},
			{
				"id": "8eja0dri",
				"name": "Proposisjon",
				"itemType": "book",
				"condition": {
					"kind": "value",
					"source": {
						"kind": "selector",
						"selector": "meta[name=\"DC.Type\"]",
						"attribute": "content"
					},
					"pattern": "^(budsjett)?proposisjon$"
				}
			},
			{
				"id": "qosjl8b0",
				"name": "Melding",
				"itemType": "book",
				"condition": {
					"kind": "value",
					"source": {
						"kind": "selector",
						"selector": "meta[name=\"DC.Type\"]",
						"attribute": "content"
					},
					"pattern": "^(melding til stortinget|stortingsmelding)$"
				}
			},
			{
				"id": "jp0ulvou",
				"name": "Rundskriv",
				"itemType": "statute",
				"condition": {
					"kind": "value",
					"source": {
						"kind": "selector",
						"selector": "meta[name=\"DC.Type\"]",
						"attribute": "content"
					},
					"pattern": "^(rundskriv|instruks|kongelig ?resolusjon|reglement|forskrift)$"
				}
			},
			{
				"id": "eia5i32y",
				"name": "Dokument",
				"itemType": "document",
				"condition": {
					"kind": "value",
					"source": {
						"kind": "selector",
						"selector": "meta[name=\"DC.Type\"]",
						"attribute": "content"
					},
					"pattern": "^(tolkningsuttalelse|retningslinjer?|veiledning|rapport|brev)$"
				}
			}
		],
		"ruleFallback": "default",
		"useEM": false,
		"detection": {
			"urlPattern": "",
			"selector": "meta[name=\"DC.Title\"]"
		},
		"fields": [
			{
				"id": "0p43wb09",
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
				"transforms": [
					{
						"kind": "replace",
						"pattern": "\\s+-\\s+",
						"replacement": " "
					}
				],
				"rules": []
			},
			{
				"id": "d90xxio0",
				"field": "shortTitle",
				"source": {
					"kind": "selector",
					"selector": "meta[property=\"og:title\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"d5k0d47s",
					"8eja0dri",
					"qosjl8b0"
				]
			},
			{
				"id": "t998olzm",
				"field": "series",
				"source": {
					"kind": "constant",
					"value": "Norges offentlige utredninger"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"d5k0d47s"
				]
			},
			{
				"id": "ogjzrdzp",
				"field": "seriesNumber",
				"source": {
					"kind": "selector",
					"selector": "meta[property=\"og:title\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "regex",
						"pattern": "^NOU\\s+(\\d{4}:\\s*\\d+)"
					}
				],
				"rules": [
					"d5k0d47s"
				]
			},
			{
				"id": "5g2t311l",
				"field": "publisher",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"DC.Creator\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "replace",
						"pattern": "^regjeringen\\.no$",
						"replacement": ""
					}
				],
				"rules": []
			},
			{
				"id": "xeshfmy7",
				"field": "code",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"DC.Type\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"jp0ulvou"
				]
			},
			{
				"id": "oialcqin",
				"field": "type",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"DC.Type\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"eia5i32y"
				]
			},
			{
				"id": "4l69beu5",
				"field": "place",
				"source": {
					"kind": "constant",
					"value": "Oslo"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": []
			},
			{
				"id": "5wyb0aoa",
				"field": "date",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"DC.Date\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": []
			},
			{
				"id": "2g6uj5d9",
				"field": "language",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"DC.Language\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "regex",
						"pattern": "^[a-z]+"
					}
				],
				"rules": []
			},
			{
				"id": "93iku3so",
				"field": "abstractNote",
				"source": {
					"kind": "selector",
					"selector": "meta[name=\"DC.Description\"]",
					"attribute": "content"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": []
			}
		],
		"creators": [
			{
				"id": "akscmn5b",
				"creatorType": "author",
				"selector": "meta[name=\"DC.Creator\"]",
				"attribute": "content",
				"split": "",
				"nameFormat": "single",
				"rules": [
					"jp0ulvou"
				]
			}
		],
		"tags": {
			"selector": "meta[name=\"DC.Subject\"]",
			"attribute": "content",
			"split": ","
		},
		"attachments": {
			"snapshot": true,
			"files": [
				{
					"id": "x4nyq7xw",
					"selector": "a[href*=\"/contentassets/\"]",
					"attribute": "",
					"all": false,
					"urlFilter": "\\.pdf$",
					"kind": "pdf",
					"titleFrom": "text",
					"title": "Fulltekst PDF",
					"rules": []
				},
				{
					"id": "f55am5ts",
					"selector": "a[href*=\"/contentassets/\"]",
					"attribute": "",
					"all": true,
					"urlFilter": "\\.pdf$",
					"kind": "pdf",
					"titleFrom": "text",
					"title": "Vedlegg PDF",
					"rules": [
						"d5k0d47s"
					]
				},
				{
					"id": "rk9dva5a",
					"selector": "a[href*=\"/contentassets/\"]",
					"attribute": "",
					"all": false,
					"urlFilter": "\\.docx$",
					"kind": "word",
					"titleFrom": "text",
					"title": "",
					"rules": []
				},
				{
					"id": "40n9z2d7",
					"selector": "a[href*=\"/contentassets/\"]",
					"attribute": "",
					"all": false,
					"urlFilter": "\\.epub$",
					"kind": "epub",
					"titleFrom": "text",
					"title": "",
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
