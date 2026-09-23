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

var DOMSTOLER = {
	hr: 'Norges Høyesterett',
	lb: 'Borgarting lagmannsrett',
	la: 'Agder lagmannsrett',
	lf: 'Frostating lagmannsrett',
	lg: 'Gulating lagmannsrett',
	le: 'Eidsivating lagmannsrett',
	lh: 'Hålogaland lagmannsrett',
	toslo: 'Oslo tingrett'
};

var DOKUMENTTYPER = {
	lov: 'Lov',
	forskrift: 'Forskrift'
};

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
		item.nameOfAct = fillTemplate('{type} {dato} [nr. {nr}] {tittel}', { type: DOKUMENTTYPER[(url.match(/\/(lov|forskrift)\//) || [])[1] || ''] || ((url.match(/\/(lov|forskrift)\//) || [])[1] || ''), dato: formatDate((getValueByLabel(doc, 'Dato').match(/\d{4}-\d{2}-\d{2}/) || [])[0] || '', 'nb'), nr: (getValueByLabel(doc, 'Dato').match(/\d{4}-\d{2}-\d{2}-(\d+)/) || [])[1] || '', tittel: (ZU.trimInternal(text(doc, 'title')).replace(/\s*[-–|]\s*Lovdata\s*$/g, '')).replace(/^(Lov|Forskrift)\s+/g, '') });
	}
	if (variant == 'avgjorelse') {
		item.caseName = ZU.trimInternal(text(doc, '#metaField_publisert'));
	}
	if (variant == 'default') {
		item.title = (attr(doc, 'meta[property="og:title"]', 'content') || ZU.trimInternal(text(doc, 'title'))).replace(/\s*[-–|]\s*Lovdata\s*$/g, '');
	}
	if (variant == 'lov') {
		item.shortTitle = getValueByLabel(doc, 'Korttittel').replace(/\s*[–-]\s*\w+\.\s*$/g, '');
		item.codeNumber = getValueByLabel(doc, 'Dato');
		item.dateEnacted = (getValueByLabel(doc, 'Dato').match(/\d{4}-\d{2}-\d{2}/) || [])[0] || '';
	}
	if (variant == 'avgjorelse') {
		let court = (url.match(/\/avgjorelse\/([a-z]+)-/) || [])[1] || '';
		item.court = DOMSTOLER[court] || court;
		let dateDecided = ZU.trimInternal(text(doc, '#metaField_dato'));
		item.dateDecided = ZU.strToISO(dateDecided) || dateDecided;
		item.docketNumber = ZU.trimInternal(text(doc, '#metaField_publisert'));
		item.history = ZU.trimInternal(text(doc, '#metaField_saksgang'));
	}
	item.abstractNote = (getTextWithout(doc, '.dokument-intro.snl-summary', 'h2, .snl-lastchanged, .snl-readmore') || getTextWithout(doc, '#metaField_sammendrag', '.lovhenvisningLabel, .reference, .lovhenvisningSeparator')).replace(/[\s,]+$/g, '');
	if (variant == 'lov') {
		item.extra = 'Historie:\n' + (Array.from(doc.querySelectorAll('p.morTag_mf'), el => ZU.trimInternal(el.textContent)).filter(Boolean).join('\n'));
	}
	item.language = 'no';
	item.url = url;
	if (variant == 'lov') {
		let authorName = getValueByLabel(doc, 'Departement');
		if (authorName) item.creators.push({ lastName: authorName, creatorType: 'author', fieldMode: 1 });
	}
	if (variant == 'avgjorelse') {
		for (let creator of doc.querySelectorAll('#metaField_rettsmedlemmer')) {
			for (let name of creator.textContent.split(/,\s*|\s+og\s+/i)) {
				name = (ZU.trimInternal(name).replace(/^(Dommerne|Dommer|Høyesterettsjustitiarius|Høyesterettsdommer|Lagdommer|Tingrettsdommer|Meddommere?:?)\s+/g, '')).replace(/\.$/g, '');
				if (name) item.creators.push(ZU.cleanAuthor(name, 'author'));
			}
		}
		for (let creator of doc.querySelectorAll('#metaField_parter')) {
			item.creators.push({ lastName: ZU.trimInternal(creator.textContent), creatorType: 'counsel', fieldMode: 1 });
		}
	}
	for (let name of getTextWithout(doc, '#metaField_stikkord', 'a').split(/\.\s*/)) {
		name = ZU.trimInternal(name);
		if (name) item.tags.push(name);
	}
	if (variant == 'avgjorelse') {
		let note = ZU.trimInternal(text(doc, '#metaField_henvisning')).replace(/\s*\|\s*/g, '\n');
		if (note) item.notes.push({ note: '<h2>Henvisninger i teksten</h2><p>' + ZU.htmlSpecialChars(note).replace(/\n/g, '<br>') + '</p>' });
	}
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

function fillTemplate(template, values) {
	let fill = text => text.replace(/\{(\w+)\}/g, (_, name) => values[name] || '');
	// Optional parts in [ ] are left out when one of their values is empty
	let kept = template.replace(/\[([^\]]*)\]/g, (_, inner) => ((inner.match(/\{\w+\}/g) || []).every(part => values[part.slice(1, -1)]) ? inner : ''));
	return ZU.trimInternal(fill(kept));
}

function formatDate(date, locale) {
	let iso = ZU.strToISO(date);
	if (!iso) return date;
	let [year, month, day] = iso.split('-').map(Number);
	let months = locale == 'en'
		? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
		: ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
	if (!month) return String(year);
	if (!day) return months[month - 1] + ' ' + year;
	return locale == 'en' ? months[month - 1] + ' ' + day + ', ' + year : day + '. ' + months[month - 1] + ' ' + year;
}

/** BEGIN TRANSLATOR GENERATOR SPEC **
{
	"generator": "zotero-translator-generator",
	"version": 1,
	"codeHash": "fd85f967",
	"spec": {
		"version": 3,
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
				"id": "sp18ii8a",
				"name": "Lov",
				"itemType": "statute",
				"condition": {
					"kind": "url",
					"pattern": "/(lov|forskrift)/\\d{4}-\\d{2}-\\d{2}"
				}
			},
			{
				"id": "ema92n6d",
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
				"id": "zn1f4f5l",
				"field": "title",
				"source": {
					"kind": "template",
					"template": "{type} {dato} [nr. {nr}] {tittel}",
					"parts": [
						{
							"name": "type",
							"source": {
								"kind": "url"
							},
							"fallbacks": [],
							"transforms": [
								{
									"kind": "regex",
									"pattern": "/(lov|forskrift)/"
								},
								{
									"kind": "map",
									"name": "Dokumenttyper",
									"entries": [
										[
											"lov",
											"Lov"
										],
										[
											"forskrift",
											"Forskrift"
										]
									],
									"unmatched": "keep"
								}
							]
						},
						{
							"name": "dato",
							"source": {
								"kind": "label",
								"label": "Dato"
							},
							"fallbacks": [],
							"transforms": [
								{
									"kind": "regex",
									"pattern": "\\d{4}-\\d{2}-\\d{2}"
								},
								{
									"kind": "formatDate",
									"locale": "nb"
								}
							]
						},
						{
							"name": "nr",
							"source": {
								"kind": "label",
								"label": "Dato"
							},
							"fallbacks": [],
							"transforms": [
								{
									"kind": "regex",
									"pattern": "\\d{4}-\\d{2}-\\d{2}-(\\d+)"
								}
							]
						},
						{
							"name": "tittel",
							"source": {
								"kind": "selector",
								"selector": "title",
								"attribute": ""
							},
							"fallbacks": [],
							"transforms": [
								{
									"kind": "replace",
									"pattern": "\\s*[-–|]\\s*Lovdata\\s*$",
									"replacement": ""
								},
								{
									"kind": "replace",
									"pattern": "^(Lov|Forskrift)\\s+",
									"replacement": ""
								}
							]
						}
					]
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"sp18ii8a"
				]
			},
			{
				"id": "j9lmgyh1",
				"field": "title",
				"source": {
					"kind": "selector",
					"selector": "#metaField_publisert",
					"attribute": ""
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"ema92n6d"
				]
			},
			{
				"id": "w00e8upz",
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
				"id": "iydouxdm",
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
					"sp18ii8a"
				]
			},
			{
				"id": "zhanslt4",
				"field": "codeNumber",
				"source": {
					"kind": "label",
					"label": "Dato"
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"sp18ii8a"
				]
			},
			{
				"id": "kjg798uo",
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
					"sp18ii8a"
				]
			},
			{
				"id": "ptjib32c",
				"field": "court",
				"source": {
					"kind": "url"
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "regex",
						"pattern": "/avgjorelse/([a-z]+)-"
					},
					{
						"kind": "map",
						"name": "Domstoler",
						"entries": [
							[
								"hr",
								"Norges Høyesterett"
							],
							[
								"lb",
								"Borgarting lagmannsrett"
							],
							[
								"la",
								"Agder lagmannsrett"
							],
							[
								"lf",
								"Frostating lagmannsrett"
							],
							[
								"lg",
								"Gulating lagmannsrett"
							],
							[
								"le",
								"Eidsivating lagmannsrett"
							],
							[
								"lh",
								"Hålogaland lagmannsrett"
							],
							[
								"toslo",
								"Oslo tingrett"
							]
						],
						"unmatched": "keep"
					}
				],
				"rules": [
					"ema92n6d"
				]
			},
			{
				"id": "3yyymol7",
				"field": "date",
				"source": {
					"kind": "selector",
					"selector": "#metaField_dato",
					"attribute": ""
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "date"
					}
				],
				"rules": [
					"ema92n6d"
				]
			},
			{
				"id": "5sp2rcm7",
				"field": "docketNumber",
				"source": {
					"kind": "selector",
					"selector": "#metaField_publisert",
					"attribute": ""
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"ema92n6d"
				]
			},
			{
				"id": "ebh7r2yf",
				"field": "history",
				"source": {
					"kind": "selector",
					"selector": "#metaField_saksgang",
					"attribute": ""
				},
				"fallbacks": [],
				"transforms": [],
				"rules": [
					"ema92n6d"
				]
			},
			{
				"id": "w5rb9dbg",
				"field": "abstractNote",
				"source": {
					"kind": "selector",
					"selector": ".dokument-intro.snl-summary",
					"attribute": "",
					"exclude": "h2, .snl-lastchanged, .snl-readmore"
				},
				"fallbacks": [
					{
						"kind": "selector",
						"selector": "#metaField_sammendrag",
						"attribute": "",
						"exclude": ".lovhenvisningLabel, .reference, .lovhenvisningSeparator"
					}
				],
				"transforms": [
					{
						"kind": "replace",
						"pattern": "[\\s,]+$",
						"replacement": ""
					}
				],
				"rules": []
			},
			{
				"id": "7h3uav3w",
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
					"sp18ii8a"
				]
			},
			{
				"id": "943jpd0u",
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
		"creators": [
			{
				"id": "vsuqzfrr",
				"creatorType": "author",
				"from": "value",
				"selector": "",
				"attribute": "",
				"value": {
					"kind": "label",
					"label": "Departement"
				},
				"split": "",
				"transforms": [],
				"nameFormat": "single",
				"rules": [
					"sp18ii8a"
				]
			},
			{
				"id": "u41g9hug",
				"creatorType": "author",
				"from": "elements",
				"selector": "#metaField_rettsmedlemmer",
				"attribute": "",
				"value": {
					"kind": "selector",
					"selector": "",
					"attribute": ""
				},
				"split": ",\\s*|\\s+og\\s+",
				"transforms": [
					{
						"kind": "replace",
						"pattern": "^(Dommerne|Dommer|Høyesterettsjustitiarius|Høyesterettsdommer|Lagdommer|Tingrettsdommer|Meddommere?:?)\\s+",
						"replacement": ""
					},
					{
						"kind": "replace",
						"pattern": "\\.$",
						"replacement": ""
					}
				],
				"nameFormat": "firstLast",
				"rules": [
					"ema92n6d"
				]
			},
			{
				"id": "ou1hy6q9",
				"creatorType": "counsel",
				"from": "elements",
				"selector": "#metaField_parter",
				"attribute": "",
				"value": {
					"kind": "selector",
					"selector": "",
					"attribute": ""
				},
				"split": "",
				"transforms": [],
				"nameFormat": "single",
				"rules": [
					"ema92n6d"
				]
			}
		],
		"tags": {
			"from": "value",
			"selector": "",
			"attribute": "",
			"value": {
				"kind": "selector",
				"selector": "#metaField_stikkord",
				"attribute": "",
				"exclude": "a"
			},
			"split": "\\.\\s*",
			"transforms": []
		},
		"notes": [
			{
				"id": "duc21854",
				"title": "Henvisninger i teksten",
				"source": {
					"kind": "selector",
					"selector": "#metaField_henvisning",
					"attribute": ""
				},
				"fallbacks": [],
				"transforms": [
					{
						"kind": "replace",
						"pattern": "\\s*\\|\\s*",
						"replacement": "\n"
					}
				],
				"rules": [
					"ema92n6d"
				]
			}
		],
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
