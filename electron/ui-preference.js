'use strict';
const fs=require('node:fs'),path=require('node:path');
const languages=['en','ru'];
// The language of the interface. Without a saved choice it follows the system.
class UiPreference {
  constructor(directory,locale){this.file=path.join(directory,'ui-preference.json');this.locale=String(locale||'').toLowerCase();}
  read(){try{return JSON.parse(fs.readFileSync(this.file,'utf8')).language;}catch(error){if(error.code==='ENOENT'||error instanceof SyntaxError)return null;throw error;}}
  language(){const saved=this.read();if(languages.includes(saved))return saved;return this.locale.startsWith('ru')?'ru':'en';}
  setLanguage(language){if(!languages.includes(language))throw new RangeError('Expected English or Russian');fs.mkdirSync(path.dirname(this.file),{recursive:true});const temp=this.file+'.tmp';fs.writeFileSync(temp,JSON.stringify({language},null,2));fs.renameSync(temp,this.file);return language;}
}
module.exports={UiPreference};
