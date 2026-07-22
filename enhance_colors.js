const fs = require('fs');
const glob = require('glob');

const replaceInFiles = (pattern, replacements) => {
  const files = glob.sync(pattern);
  files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    let original = content;
    
    replacements.forEach(([regex, replacement]) => {
      content = content.replace(regex, replacement);
    });
    
    if (content !== original) {
      fs.writeFileSync(file, content);
      console.log(`Updated ${file}`);
    }
  });
};

replaceInFiles('src/App.tsx', [
  [/bg-slate-50 font-sans/g, "bg-gradient-to-br from-slate-50 via-slate-100 to-indigo-50/30 font-sans"],
  [/bg-gradient-to-r from-white to-slate-50 border-b border-slate-200\/60/g, "bg-white/70 backdrop-blur-md border-b border-indigo-100/60"],
  [/bg-slate-900 text-slate-300/g, "bg-[#0A0F1C] text-slate-300"],
]);

const componentReplacements = [
  [/bg-gradient-to-br from-white to-slate-50\/80 border border-slate-200\/60/g, "bg-gradient-to-br from-white to-slate-50/50 border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)]"],
  [/bg-gradient-to-br from-white to-slate-50\/80 rounded-2xl border border-slate-200\/60/g, "bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)]"],
  [/bg-white p-4 rounded-xl border border-slate-100/g, "bg-gradient-to-br from-white to-sky-50/20 p-4 rounded-xl border border-indigo-50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)]"],
  [/bg-white rounded-xl border border-slate-100/g, "bg-gradient-to-br from-white to-sky-50/20 rounded-xl border border-indigo-50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)]"],
  [/bg-white rounded-2xl border border-slate-100/g, "bg-gradient-to-br from-white to-sky-50/20 rounded-2xl border border-indigo-50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)]"],
  [/bg-white border border-slate-100/g, "bg-gradient-to-br from-white to-sky-50/20 border border-indigo-50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)]"],
  [/hover:bg-slate-50\/50/g, "hover:bg-indigo-50/30"],
  [/bg-slate-50 text-slate-500 text-\[10px\] uppercase font-mono tracking-wider border-b border-slate-100/g, "bg-indigo-50/50 text-indigo-900/60 text-[10px] uppercase font-mono tracking-wider border-b border-indigo-100/50"],
];

replaceInFiles('src/components/*.tsx', componentReplacements);

