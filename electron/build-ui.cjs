const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process'),postcss=require('postcss');
require('esbuild').buildSync({entryPoints:[__dirname+'/ui.jsx'],outfile:__dirname+'/ui.bundle.js',bundle:true,minify:true,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
const tailwind=args=>execFileSync(process.execPath,[require.resolve('tailwindcss/lib/cli.js'),...args],{cwd:__dirname,stdio:'inherit'});
tailwind(['-c','tailwind.config.cjs','-i','ui-tailwind.css','-o','ui.generated.css','--minify']);
// The shadcn lighting studio gets its own sheet. The hand-written stylesheets
// that load before it are not layered, so a layered sheet could never override
// their element rules; the cascade layers are therefore unwrapped after the
// build. Tailwind's universal --tw-* defaults are scoped to the studio, or they
// would reset every HeroUI transform and shadow on the other pages.
const studio=path.join(__dirname,'ui.studio.css');
tailwind(['-c','tailwind.studio.config.cjs','-i','ui-studio.css','-o','ui.studio.css','--minify']);
const unwrap={postcssPlugin:'unwrap-cascade-layers',Once(root){
 const layers=[];root.walkAtRules('layer',rule=>layers.push(rule));for(const rule of layers)rule.replaceWith(rule.nodes);
 root.walkRules(rule=>{if(/^(\*|::?before|::?after)(,\s*(\*|::?before|::?after))*$/.test(rule.selector)&&rule.nodes.every(node=>node.type==='decl'&&node.prop.startsWith('--tw-')))rule.selector=':where(#lighting-studio,.studio-portal) :is(*,:before,:after)';});
}};
const unwrapped=postcss([unwrap]).process(fs.readFileSync(studio,'utf8'),{from:studio});
for(const warning of unwrapped.warnings())console.warn(String(warning));
fs.writeFileSync(studio,unwrapped.css);
