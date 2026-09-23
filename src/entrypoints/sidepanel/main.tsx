import { render } from 'preact';
import { setLanguage } from '@/lib/i18n';
import { setSchemaLocale } from '@/lib/schema';
import { App } from './App';

const lang = browser.i18n.getUILanguage();
setLanguage(lang);
setSchemaLocale(lang);
document.documentElement.lang = lang;

render(<App />, document.getElementById('app')!);
