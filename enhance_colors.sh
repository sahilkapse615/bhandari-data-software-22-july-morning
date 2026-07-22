sed -i 's/bg-slate-50 font-sans/bg-gradient-to-br from-slate-50 via-slate-100 to-indigo-50\/30 font-sans/g' src/App.tsx
sed -i 's/bg-gradient-to-r from-white to-slate-50 border-b border-slate-200\/60/bg-white\/70 backdrop-blur-md border-b border-indigo-100\/60/g' src/App.tsx
sed -i 's/bg-slate-900 text-slate-300/bg-[#0A0F1C] text-slate-300/g' src/App.tsx

sed -i 's/bg-gradient-to-br from-white to-slate-50\/80 border border-slate-200\/60/bg-gradient-to-br from-white to-slate-50\/50 border border-indigo-100\/50 shadow-\[0_2px_10px_-3px_rgba(6,81,237,0.05)\]/g' src/components/*.tsx
sed -i 's/bg-gradient-to-br from-white to-slate-50\/80 rounded-2xl border border-slate-200\/60/bg-gradient-to-br from-white to-slate-50\/50 rounded-2xl border border-indigo-100\/50 shadow-\[0_2px_10px_-3px_rgba(6,81,237,0.05)\]/g' src/components/*.tsx

sed -i 's/bg-white p-4 rounded-xl border border-slate-100/bg-gradient-to-br from-white to-sky-50\/20 p-4 rounded-xl border border-indigo-50 shadow-\[0_2px_10px_-3px_rgba(6,81,237,0.05)\]/g' src/components/*.tsx
sed -i 's/bg-white rounded-xl border border-slate-100/bg-gradient-to-br from-white to-sky-50\/20 rounded-xl border border-indigo-50 shadow-\[0_2px_10px_-3px_rgba(6,81,237,0.05)\]/g' src/components/*.tsx
sed -i 's/bg-white rounded-2xl border border-slate-100/bg-gradient-to-br from-white to-sky-50\/20 rounded-2xl border border-indigo-50 shadow-\[0_2px_10px_-3px_rgba(6,81,237,0.05)\]/g' src/components/*.tsx
sed -i 's/bg-white border border-slate-100/bg-gradient-to-br from-white to-sky-50\/20 border border-indigo-50 shadow-\[0_2px_10px_-3px_rgba(6,81,237,0.05)\]/g' src/components/*.tsx

sed -i 's/hover:bg-slate-50\/50/hover:bg-indigo-50\/30/g' src/components/*.tsx
sed -i 's/bg-slate-50 text-slate-500 text-\[10px\] uppercase font-mono tracking-wider border-b border-slate-100/bg-indigo-50\/50 text-indigo-900\/60 text-\[10px\] uppercase font-mono tracking-wider border-b border-indigo-100\/50/g' src/components/*.tsx

